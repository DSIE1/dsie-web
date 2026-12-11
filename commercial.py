"""Authenticated prospect and SICOP records backed by Supabase PostgREST."""
import hashlib
from datetime import date
from typing import Annotated, Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

Text = Annotated[str, Field(max_length=1500)]
Stage = Literal["Prospecto identificado", "Prospecto calificado", "Pendiente de contacto",
                "Contactado", "Respondió", "Reunión programada", "Cotización solicitada",
                "Cotización enviada", "Negociación", "Contrato ganado", "Contrato perdido"]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    tipo: Literal["prospecto", "sicop"]
    empresa: Text = ""
    sector: Text = ""
    ubicacion: Text = ""
    sitio_web: Text = ""
    contacto: Text = ""
    correo: Text = ""
    telefono: Text = ""
    fuente: Annotated[str, Field(min_length=1, max_length=500)]
    fecha_investigacion: date | None = None
    servicio: Text = ""
    evidencia: Text = ""
    prioridad: Literal["Alta", "Media", "Baja"] = "Media"
    estado: Stage = "Prospecto identificado"
    proxima_accion: Text = ""
    seguimiento: date | None = None
    observaciones: Text = ""
    procedimiento: Text = ""
    institucion: Text = ""
    objeto: Text = ""
    presupuesto: Text = ""
    publicacion: date | None = None
    fecha_limite: date | None = None
    requisitos: Text = ""
    enlace_oficial: Text = ""
    compatibilidad: Text = ""
    responsable: Text = ""
    actividad: Text = ""

    @model_validator(mode="after")
    def required_fields(self):
        if self.tipo == "prospecto" and not self.empresa:
            raise ValueError("Indique la empresa")
        if self.tipo == "sicop" and not all((self.procedimiento, self.institucion, self.objeto)):
            raise ValueError("Indique procedimiento, institución y objeto")
        return self

    def row(self):
        identity = self.procedimiento if self.tipo == "sicop" else self.empresa + "|" + self.ubicacion + "|" + self.servicio
        canonical = " ".join(identity.casefold().split())
        return {"tipo": self.tipo, "clave": hashlib.sha256(canonical.encode()).hexdigest(),
                "datos": self.model_dump(mode="json")}


def router(database, require_member):
    routes = APIRouter(prefix="/api/crm/comercial", dependencies=[Depends(require_member)])

    @routes.get("")
    async def list_records(offset: Annotated[int, Field(ge=0)] = 0):
        result = await database("GET", "dsie_commercial", params={
            "select": "id,datos,revision", "order": "created_at,id", "offset": offset, "limit": 100})
        return result.json()

    @routes.post("")
    async def insert(record: Record):
        result = await database("POST", "dsie_commercial", params={"on_conflict": "tipo,clave"},
                                headers={"Prefer": "resolution=ignore-duplicates,return=representation"},
                                json=record.row())
        return {"inserted": bool(result.json())}

    @routes.put("/{record_id}")
    async def edit(record_id: UUID, revision: Annotated[int, Field(ge=1)], record: Record):
        result = await database("PATCH", "dsie_commercial", params={
            "id": f"eq.{record_id}", "revision": f"eq.{revision}", "tipo": f"eq.{record.tipo}"},
            headers={"Prefer": "return=representation"}, json={**record.row(), "revision": revision + 1})
        if not result.json():
            raise HTTPException(409, "Actualice la vista antes de editar")
        return {"saved": True}

    @routes.get("/{record_id}/historial")
    async def history(record_id: UUID):
        return (await database("GET", "dsie_commercial_history", params={
            "record_id": f"eq.{record_id}", "select": "revision,datos,created_at",
            "order": "revision.desc"})).json()

    return routes
