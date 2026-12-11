# Verificación

## Local

Ejecute `python -m unittest discover -s tests -v` y `node --check` sobre `site.js`, `crm.js`, `chat.js` y `commercial.js`. Los siete tests de Python cubren autenticación denegada, protección de rutas privadas, confirmación condicionada a escritura, rechazo de solicitudes, normalización de duplicados, tratamiento de fórmulas CSV y formato SICOP.

En PostgreSQL local (PGlite) se ejecutaron ambas migraciones y se verificaron permisos anónimos, claves foráneas, deduplicación e historial de estados. En Chromium con viewport móvil se verificaron carga, navegación, ancho del sitio, inicio y cierre de sesión, cotización, asistente, alta y edición de prospectos, filtro de estado, siguiente acción, fecha de seguimiento, CSV y JSON de SICOP. Los flujos de navegador usaron una API local con autenticación y datos de prueba aislados. Un segundo proceso del backend recuperó la solicitud del asistente y la próxima acción desde el almacenamiento del fixture. Esta ejecución no usó las credenciales ni la base de producción.

## Producción antes del cambio

| Consulta | Resultado |
| --- | --- |
| Frontend `/` y `site.js` | HTTP 200 |
| Backend `/` | HTTP 200, servicio en línea, tras los primeros timeouts |
| Backend `/crm` | HTTP 200 |
| Backend `/api/crm/leads` sin sesión | HTTP 401 |
| Inicio de sesión con credenciales ficticias inválidas | HTTP 401 |
| Preflight CORS de cotizaciones desde el frontend publicado | HTTP 200, origen del sitio permitido |
| `/health/apify` | HTTP 503, Apify HTTP 401 en la consulta de ejecuciones de la tarea |

## Pendiente sobre producción

La rama comercial requiere confirmar y aplicar la migración en el proyecto Supabase antes de integrar a `main`. Una vez publicados los SHAs, ingrese con un usuario autorizado, pruebe el formulario y el asistente con contactos ficticios, confirme recepción en el CRM y ejercite el alta, búsqueda, cambios de estado, seguimiento, importación y descarga. Reinicie el backend y vuelva a leer los registros para comprobar persistencia. Retire los datos de prueba por su identificador exacto y verifique el SHA activo de ambos servicios.
