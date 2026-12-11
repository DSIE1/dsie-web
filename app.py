import os
import time
from collections import OrderedDict
from secrets import compare_digest
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from commercial import commercial_router

app = FastAPI(title="DSIE Backend", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv(
        "DSIE_WEB_ORIGINS", "https://dsie-ingenieria.onrender.com",
    ).split(",") if origin.strip()],
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
)
@app.exception_handler(RequestValidationError)
async def validation_error(request, error):
    return JSONResponse({"detail": "Revise los campos de la solicitud"}, status_code=422)


APIFY_URL = "https://api.apify.com/v2"
attempts = OrderedDict()
Stage = Literal["nuevo", "en_revision", "contactado", "cerrado"]
ShortText = Annotated[str, Field(min_length=1, max_length=160)]


class ProjectContext(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    company: ShortText
    stage: Literal["Idea", "Diseño", "Construcción", "Operación"]
    question: ShortText
    answer: Annotated[str, Field(min_length=1, max_length=500)]


class Quote(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    request_id: UUID
    service: ShortText
    province: Literal["San José", "Cartago", "Heredia", "Alajuela", "Guanacaste", "Puntarenas", "Limón"]
    name: ShortText
    contact: ShortText
    detail: Annotated[str, Field(min_length=1, max_length=2000)]
    project_context: ProjectContext | None = None
    consent: Literal[True]
    company_website: Annotated[str, Field(max_length=256)] = ""


class Credentials(BaseModel):
    email: Annotated[str, Field(min_length=3, max_length=254)]
    password: Annotated[str, Field(min_length=1, max_length=256)]


class LeadUpdate(BaseModel):
    status: Stage
    notes: Annotated[str, Field(max_length=3000)]


def setting(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise HTTPException(503, "Servicio pendiente de configuración")
    return value


async def upstream(method, url, **kwargs):
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            return await client.request(method, url, **kwargs)
    except httpx.HTTPError:
        raise HTTPException(503, "Servicio temporalmente no disponible") from None


async def database(method, table, **kwargs):
    key = setting("SUPABASE_SECRET_KEY")
    headers = {"apikey": key, **kwargs.pop("headers", {})}
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    response = await upstream(
        method, f"{setting('SUPABASE_URL').rstrip('/')}/rest/v1/{table}",
        headers=headers, **kwargs,
    )
    if response.status_code == 409 and table == "dsie_commercial_records":
        raise HTTPException(409, "Verifique la relación o si el registro ya existe")
    if not response.is_success:
        raise HTTPException(503, "Base de datos temporalmente no disponible")
    return response


async def auth(method, path, **kwargs):
    return await upstream(
        method, f"{setting('SUPABASE_URL').rstrip('/')}/auth/v1/{path}",
        headers={"apikey": setting("SUPABASE_PUBLISHABLE_KEY"), **kwargs.pop("headers", {})},
        **kwargs,
    )


async def require_member(authorization: Annotated[str | None, Header()] = None):
    if not authorization or not authorization.startswith("Bearer ") or len(authorization) > 8192:
        raise HTTPException(401, "Inicie sesión")
    user = await auth("GET", "user", headers={"Authorization": authorization})
    if user.status_code in (401, 403):
        raise HTTPException(401, "Sesión vencida o inválida")
    if not user.is_success:
        raise HTTPException(503, "Autenticación temporalmente no disponible")
    member = await database("GET", "dsie_crm_members", params={
        "select": "user_id", "user_id": f"eq.{UUID(user.json()['id'])}", "limit": 1,
    })
    if not member.json():
        raise HTTPException(403, "Cuenta sin acceso al CRM")


def throttle(request, action, limit):
    now = int(time.monotonic()) // 60
    key = (now, action, request.client.host if request.client else "")
    while attempts and (next(iter(attempts))[0] < now or len(attempts) >= 10000):
        attempts.popitem(last=False)
    count = attempts.get(key, 0)
    if count >= limit:
        raise HTTPException(429, "Intente de nuevo en un minuto")
    attempts[key] = count + 1


@app.middleware("http")
async def request_limits(request, call_next):
    if request.method in ("POST", "PATCH"):
        size = request.headers.get("content-length", "")
        limit = 65536 if request.url.path.startswith("/api/crm/commercial/") else 16384
        if not size.isdecimal() or len(size) > 5 or int(size) > limit:
            return JSONResponse({"detail": "Tamaño de solicitud inválido"}, status_code=413)
    response = await call_next(request)
    if request.url.path.startswith(("/crm", "/api/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/")
def health():
    return {"service": "DSIE Backend", "status": "online"}


@app.get("/health/apify")
async def apify_health():
    token = os.getenv("APIFY_TOKEN", "").strip()
    task_id = os.getenv("APIFY_TASK_ID", "").strip()
    missing = [name for name, value in (
        ("APIFY_TOKEN", token), ("APIFY_TASK_ID", task_id),
    ) if not value]
    if missing:
        return JSONResponse({"status": "not_configured", "missing": missing}, status_code=503)

    headers = {"Authorization": f"Bearer {token}"}
    stage = "task_runs"
    dataset_checked = False
    try:
        result = await upstream(
            "GET", f"{APIFY_URL}/actor-tasks/{task_id}/runs", headers=headers,
            params={"limit": 1, "desc": "true", "status": "SUCCEEDED"},
        )
        if result.is_success:
            runs = result.json()["data"]["items"]
            if runs:
                stage = "run"
                run_id = runs[0]["id"]
                result = await upstream(
                    "GET", f"{APIFY_URL}/actor-runs/{run_id}", headers=headers,
                )
                if result.is_success:
                    stage = "dataset"
                    dataset = result.json()["data"]["defaultDatasetId"]
                    result = await upstream(
                        "GET", f"{APIFY_URL}/datasets/{dataset}/items", headers=headers,
                        params={"limit": 1, "fields": "placeId"},
                    )
                    dataset_checked = result.is_success
    except (HTTPException, ValueError, KeyError, TypeError, IndexError):
        return JSONResponse({"status": "unavailable", "stage": stage}, status_code=503)

    hints = {
        401: "token_rejected",
        403: "insufficient_permissions",
        404: "resource_not_found_or_not_accessible",
        429: "rate_limited",
    }
    return JSONResponse({
        "status": (
            "connected" if dataset_checked else
            "no_successful_run" if result.is_success else "verification_failed"
        ),
        "stage": stage,
        "dataset_checked": dataset_checked,
        "apify_http_status": result.status_code,
        "hint": "ok" if result.is_success else hints.get(result.status_code, "check_upstream"),
    }, status_code=200 if result.is_success else 503)


@app.post("/api/quotes", status_code=201)
async def create_quote(quote: Quote, request: Request):
    throttle(request, "quote", 12)
    email_user, separator, email_host = quote.contact.partition("@")
    valid_email = (
        bool(email_user and separator and "." in email_host.strip("."))
        and all(c.isalnum() or c in ".-" for c in email_host)
        and not any(c.isspace() for c in email_user)
    )
    valid_phone = (
        7 <= sum(c.isascii() and c.isdigit() for c in quote.contact) <= 15
        and all(c in "0123456789+-(). " for c in quote.contact)
    )
    if quote.company_website or not (valid_email or valid_phone):
        raise HTTPException(422, "Solicitud inválida")
    lead = quote.model_dump(exclude={"request_id", "consent", "company_website"}, exclude_none=True)
    await database("POST", "dsie_leads", params={"on_conflict": "source,source_id"},
                   headers={"Prefer": "resolution=ignore-duplicates,return=minimal"},
                   json={**lead, "source": "web", "source_id": str(quote.request_id),
                         "consent_at": datetime.now(timezone.utc).isoformat()})
    return {"received": True}


@app.get("/crm")
def crm_page():
    return FileResponse(Path(__file__).with_name("crm.html"), headers={
        "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'",
        "X-Robots-Tag": "noindex",
    })


@app.get("/crm.js")
def crm_script():
    return FileResponse(Path(__file__).with_name("crm.js"), media_type="text/javascript")


@app.get("/commercial.js")
def commercial_script():
    return FileResponse(Path(__file__).with_name("commercial.js"), media_type="text/javascript")


@app.post("/api/crm/session")
async def login(credentials: Credentials, request: Request):
    throttle(request, "login", 10)
    result = await auth("POST", "token", params={"grant_type": "password"},
                        json=credentials.model_dump())
    if result.status_code in (400, 401, 403):
        raise HTTPException(401, "Credenciales inválidas")
    if result.status_code == 429:
        raise HTTPException(429, "Intente de nuevo más tarde")
    if not result.is_success:
        raise HTTPException(503, "Autenticación temporalmente no disponible")
    token = result.json()["access_token"]
    await require_member(f"Bearer {token}")
    return {"access_token": token}


@app.get("/api/crm/leads", dependencies=[Depends(require_member)])
async def list_leads(status: Stage | None = None, offset: Annotated[int, Field(ge=0, le=100000)] = 0):
    params = {"select": "id,source,name,contact,service,province,detail,website,address,status,notes,created_at,project_context",
              "order": "created_at.desc,id.desc", "limit": 51, "offset": offset}
    if status:
        params["status"] = f"eq.{status}"
    rows = (await database("GET", "dsie_leads", params=params)).json()
    return {"leads": rows[:50], "more": len(rows) > 50}


@app.patch("/api/crm/leads/{lead_id}", dependencies=[Depends(require_member)])
async def update_lead(lead_id: UUID, update: LeadUpdate):
    result = await database("PATCH", "dsie_leads", params={"id": f"eq.{lead_id}"},
                            headers={"Prefer": "return=representation"}, json=update.model_dump())
    if not result.json():
        raise HTTPException(404, "Registro no encontrado")
    return Response(status_code=204)


class ApifyEvent(BaseModel):
    run_id: Annotated[str, Field(pattern=r"^[A-Za-z0-9]{10,40}$")]


async def apify_get(path, **kwargs):
    response = await upstream("GET", f"{APIFY_URL}/{path}",
                              headers={"Authorization": f"Bearer {setting('APIFY_TOKEN')}"},
                              **kwargs)
    if not response.is_success:
        raise HTTPException(503, "Apify temporalmente no disponible")
    return response.json()


def business_text(item, key, limit):
    value = item.get(key)
    return value.strip()[:limit] or None if isinstance(value, str) else None


@app.post("/api/apify/import")
async def import_apify(event: ApifyEvent,
                       webhook_key: Annotated[str | None, Header(alias="X-DSIE-Webhook-Key")] = None):
    expected = os.getenv("APIFY_WEBHOOK_KEY", "")
    if not expected or not webhook_key or not compare_digest(webhook_key.encode(), expected.encode()):
        raise HTTPException(401, "Integración no autorizada")

    run = (await apify_get(f"actor-runs/{event.run_id}"))["data"]
    if run.get("status") != "SUCCEEDED" or run.get("actorTaskId") != setting("APIFY_TASK_ID"):
        raise HTTPException(403, "Ejecución fuera del alcance de DSIE")
    dataset = run["defaultDatasetId"]
    items = await apify_get(f"datasets/{dataset}/items", params={
        "clean": "true", "limit": 100,
        "fields": "placeId,title,countryCode,phone,website,address,permanentlyClosed,temporarilyClosed",
    })
    leads = {}
    for item in items:
        place_id = business_text(item, "placeId", 256)
        name = business_text(item, "title", 160)
        country = business_text(item, "countryCode", 2)
        if (not country or country.lower() != "cr" or not place_id or not name
                or item.get("permanentlyClosed") or item.get("temporarilyClosed")):
            continue
        leads[place_id] = {
            "source": "apify", "source_id": place_id, "name": name,
            "contact": business_text(item, "phone", 160),
            "website": business_text(item, "website", 1000),
            "address": business_text(item, "address", 400),
        }
    if leads:
        result = await database("POST", "dsie_leads", params={"on_conflict": "source,source_id"},
                                headers={"Prefer": "resolution=ignore-duplicates,return=representation"},
                                json=list(leads.values()))
        return {"inserted": len(result.json()), "eligible": len(leads)}
    return {"inserted": 0, "eligible": 0}


app.include_router(commercial_router(database, require_member))
