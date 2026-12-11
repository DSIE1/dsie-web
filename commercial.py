import csv
import hashlib
import io
import json
import unicodedata
from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError

Text = Annotated[str, Field(max_length=200)]
Detail = Annotated[str, Field(max_length=3000)]
Priority = Literal["baja", "media", "alta"]
Stage = Literal[
    "identificado", "calificado", "pendiente_contacto", "contactado", "respondio",
    "reunion", "cotizacion_solicitada", "cotizacion_enviada", "negociacion", "ganado", "perdido",
]
Kind = Literal["prospectos", "sicop", "empresas", "contactos", "oportunidades", "actividades"]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Company(Record):
    empresa: Annotated[str, Field(min_length=1, max_length=160)]
    sector: Text = ""
    ubicacion: Text = ""
    sitio_web: Text = ""


class Contact(Record):
    empresa_id: UUID
    nombre: Annotated[str, Field(min_length=1, max_length=160)]
    correo: Text = ""
    telefono: Text = ""


class Prospect(Company):
    fuente: Annotated[str, Field(min_length=1, max_length=200)]
    contacto_publico: Text = ""
    correo_empresarial: Text = ""
    telefono_empresarial: Text = ""
    fecha_investigacion: date | None = None
    servicio_potencial: Text = ""
    evidencia: Detail = ""
    prioridad: Priority = "media"
    estado: Stage = "identificado"
    proxima_accion: Text = ""
    fecha_seguimiento: date | None = None
    observaciones: Detail = ""


class Opportunity(Record):
    empresa_id: UUID
    titulo: Annotated[str, Field(min_length=1, max_length=160)]
    origen: Annotated[str, Field(min_length=1, max_length=200)]
    sector: Text = ""
    prioridad: Priority = "media"
    estado: Stage = "identificado"
    proxima_accion: Text = ""
    fecha_seguimiento: date | None = None
    observaciones: Detail = ""


class Activity(Record):
    oportunidad_id: UUID
    tipo: Literal["actividad", "seguimiento", "reunion", "cotizacion"]
    fecha: datetime
    descripcion: Annotated[str, Field(min_length=1, max_length=3000)]


class Sicop(Record):
    procedimiento: Annotated[str, Field(min_length=1, max_length=100)]
    institucion: Annotated[str, Field(min_length=1, max_length=200)]
    objeto: Annotated[str, Field(min_length=1, max_length=3000)]
    presupuesto: Annotated[float, Field(ge=0, le=1e15, allow_inf_nan=False)] | None = None
    fecha_publicacion: date | None = None
    fecha_limite: datetime | None = None
    requisitos: Detail = ""
    estado: Text = ""
    enlace_oficial: Text = ""
    compatibilidad_tecnica: Detail = ""
    prioridad: Priority = "media"
    responsable: Text = ""
    proxima_accion: Text = ""


MODELS = {
    "prospectos": Prospect, "sicop": Sicop, "empresas": Company,
    "contactos": Contact, "oportunidades": Opportunity, "actividades": Activity,
}
RELATIONS = {
    "contactos": ("empresa_id", "empresas"),
    "oportunidades": ("empresa_id", "empresas"),
    "actividades": ("oportunidad_id", "oportunidades"),
}
IMPORTABLE = {"prospectos", "sicop"}


class Upload(Record):
    format: Literal["csv", "json"]
    content: Annotated[str, Field(min_length=1, max_length=55000)]


def normalize(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def unique_key(kind, data):
    fields = {
        "prospectos": ("empresa", "ubicacion"), "sicop": ("procedimiento",),
        "empresas": ("empresa", "ubicacion"),
        "contactos": ("empresa_id", "nombre", "correo"),
        "oportunidades": ("empresa_id", "titulo"),
        "actividades": ("oportunidad_id", "tipo", "fecha", "descripcion"),
    }[kind]
    identity = [normalize(data[field]) for field in fields]
    return hashlib.sha256(json.dumps(identity, ensure_ascii=False).encode()).hexdigest()


def validated(kind, raw):
    return MODELS[kind].model_validate(raw).model_dump(mode="json")


def parse_upload(kind, upload):
    if upload.format == "json":
        rows = json.loads(upload.content)
    else:
        reader = csv.DictReader(io.StringIO(upload.content.removeprefix("\ufeff"), newline=""), strict=True)
        fields = reader.fieldnames or []
        if len(fields) != len(set(fields)) or set(fields) - MODELS[kind].model_fields.keys():
            raise ValueError("Encabezados CSV inválidos")
        rows = [{key: value for key, value in row.items() if value != ""} for row in reader]
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        raise ValueError("Envíe entre 1 y 100 registros")
    result = []
    for index, row in enumerate(rows, 1):
        try:
            result.append(validated(kind, row))
        except ValidationError as error:
            fields = ", ".join(str(item["loc"][0]) if item["loc"] else "registro" for item in error.errors())
            raise ValueError(f"Fila {index}: revise {fields}") from None
    return result


def csv_cell(value):
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + value
    return value


def commercial_router(database, require_member):
    router = APIRouter(prefix="/api/crm/commercial", dependencies=[Depends(require_member)])
    table = "dsie_commercial_records"

    @router.get("/schema")
    async def schema():
        return {kind: model.model_json_schema() for kind, model in MODELS.items()}

    async def read(kind, offset, limit):
        return (await database("GET", table, params={
            "select": "id,data,created_at,updated_at,parent_id", "kind": f"eq.{kind}",
            "order": "created_at.desc,id.desc", "limit": limit, "offset": offset,
        })).json()

    @router.get("/{kind}")
    async def list_records(kind: Kind, offset: Annotated[int, Field(ge=0, le=100000)] = 0):
        rows = await read(kind, offset, 51)
        return {"records": rows[:50], "more": len(rows) > 50}

    @router.get("/history/{record_id}")
    async def history(record_id: UUID, offset: Annotated[int, Field(ge=0, le=100000)] = 0):
        result = await database("GET", "dsie_commercial_history", params={
            "select": "previous_state,current_state,changed_at", "record_id": f"eq.{record_id}",
            "order": "changed_at.desc,id.desc", "limit": 51, "offset": offset,
        })
        rows = result.json()
        return {"entries": rows[:50], "more": len(rows) > 50}

    @router.get("/{kind}/export")
    async def export_records(kind: Kind):
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        fields = list(MODELS[kind].model_fields)
        writer.writerow(fields)
        offset = 0
        while True:
            rows = await read(kind, offset, 500)
            for row in rows:
                writer.writerow([csv_cell(row["data"].get(field)) for field in fields])
            if len(rows) < 500:
                break
            offset += len(rows)
        return Response("\ufeff" + buffer.getvalue(), media_type="text/csv", headers={
            "Content-Disposition": f'attachment; filename="dsie-{kind}.csv"',
        })

    def payload(kind, data):
        relation = RELATIONS.get(kind)
        return {
            "kind": kind, "data": data, "dedupe_key": unique_key(kind, data),
            "parent_id": data[relation[0]] if relation else None,
            "parent_kind": relation[1] if relation else None,
        }

    async def insert(rows):
        result = await database("POST", table, params={"on_conflict": "kind,dedupe_key"},
                                headers={"Prefer": "resolution=ignore-duplicates,return=representation"},
                                json=rows)
        return result.json()

    @router.post("/{kind}", status_code=201)
    async def create(kind: Kind, raw: dict):
        try:
            data = validated(kind, raw)
        except ValidationError:
            raise HTTPException(422, "Revise los campos del registro") from None
        rows = await insert([payload(kind, data)])
        if not rows:
            raise HTTPException(409, "El registro ya existe")
        return rows[0]

    @router.patch("/{kind}/{record_id}", status_code=204)
    async def update(kind: Kind, record_id: UUID, raw: dict):
        try:
            data = validated(kind, raw)
        except ValidationError:
            raise HTTPException(422, "Revise los campos del registro") from None
        response = await database("PATCH", table, params={"kind": f"eq.{kind}", "id": f"eq.{record_id}"},
                                  headers={"Prefer": "return=representation"},
                                  json=payload(kind, data))
        if not response.json():
            raise HTTPException(404, "Registro no encontrado")

    @router.post("/{kind}/import")
    async def import_records(kind: Kind, upload: Upload):
        if kind not in IMPORTABLE:
            raise HTTPException(404, "Importación disponible para prospectos y SICOP")
        try:
            rows = parse_upload(kind, upload)
        except (ValueError, csv.Error) as error:
            raise HTTPException(422, str(error)) from None
        unique = {unique_key(kind, data): payload(kind, data) for data in rows}
        inserted = await insert(list(unique.values()))
        return {"received": len(rows), "inserted": len(inserted), "duplicates": len(rows) - len(inserted)}

    return router
