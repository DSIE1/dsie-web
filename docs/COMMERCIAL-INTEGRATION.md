# Archivos para ChatGPT Work

Importe CSV UTF-8 con encabezados o JSON con un arreglo de objetos. Envíe hasta 100 registros por lote y mantenga el archivo por debajo de 55 KB para importarlo desde el CRM. Omita campos opcionales desconocidos. Use una fila por empresa y ubicación para prospectos, y una por número de procedimiento para SICOP. Los campos desconocidos y registros inválidos se rechazan antes de guardar el lote. Los duplicados existentes se conservan.

## Prospectos

Campos obligatorios `empresa` y `fuente`. Campos opcionales `sector, ubicacion, sitio_web, contacto_publico, correo_empresarial, telefono_empresarial, fecha_investigacion, servicio_potencial, evidencia, prioridad, estado, proxima_accion, fecha_seguimiento, observaciones`.

```csv
empresa,fuente,ubicacion,sector,fecha_investigacion,evidencia,prioridad,estado
EJEMPLO FICTICIO,Fuente empresarial autorizada,San José,Industria,2026-12-11,Ejemplo de evidencia,media,identificado
```

## SICOP

Campos obligatorios `procedimiento, institucion, objeto`. Campos opcionales `presupuesto, fecha_publicacion, fecha_limite, requisitos, estado, enlace_oficial, compatibilidad_tecnica, prioridad, responsable, proxima_accion`.

```json
[{"procedimiento":"FICTICIO-001","institucion":"Institución de ejemplo","objeto":"Revisión electromecánica ficticia","fecha_limite":"2027-01-15T16:00:00-06:00","prioridad":"media"}]
```

Use fechas `AAAA-MM-DD`, horas ISO 8601 con zona horaria y prioridades `baja`, `media` o `alta`. El embudo usa `identificado`, `calificado`, `pendiente_contacto`, `contactado`, `respondio`, `reunion`, `cotizacion_solicitada`, `cotizacion_enviada`, `negociacion`, `ganado` y `perdido`.

El CRM ofrece importación autenticada en `POST /api/crm/commercial/{prospectos|sicop}/import`, con JSON de la forma `{"format":"csv","content":"contenido del archivo"}`. La respuesta informa `received`, `inserted` y `duplicates`. Los esquemas de validación están en `GET /api/crm/commercial/schema` con sesión de miembro.

Use datos empresariales públicos autorizados e incluya el enlace de la fuente cuando esté disponible. El portal público de SICOP devolvió HTTP 403 desde el entorno de auditoría. Hasta verificar una API oficial accesible y gratuita, el flujo es manual o por archivo procedente de una fuente autorizada.
