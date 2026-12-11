# Arquitectura y diagnóstico

El sitio de Render sirve HTML, CSS, JavaScript y recursos WebP desde la raíz del repositorio. Render ejecuta el backend Python con FastAPI y Uvicorn. El sitio llama a `POST /api/quotes` y FastAPI carga las solicitudes en `public.dsie_leads` a través de PostgREST. El CRM se sirve en `/crm` y llama a rutas del mismo origen. Render tiene integrados ambos servicios con `main` y despliegue automático. El backend figura en el plan gratuito.

La auditoría del 11 de diciembre de 2026 encontró el frontend en `a9db909` y el backend en `e207c47`. Durante la auditoría, `main` y el frontend avanzaron a `e643e85`, con un asistente que completa el formulario, el correo actualizado y el sitemap. La rama comercial parte de ese commit y amplía el asistente con registro estructurado. El CRM de esa versión lista y pagina solicitudes, ofrece cuatro estados iniciales y permite editar notas. La primera migración define solicitudes y miembros, con RLS y restricciones de permisos. Render tiene las seis variables previstas para Supabase y Apify. La presencia de los nombres y la respuesta de autenticación inválida no acreditan el esquema efectivo, permisos de producción ni persistencia.

La API comercial nueva conserva la bandeja original. Usa registros con clase y contenido JSON validado por Pydantic, relaciones de empresa a contacto y oportunidad, y relación de oportunidad a actividad. La base impone unicidad y claves foráneas por clase. Un disparador registra los cambios de etapa de prospectos y oportunidades en la misma transacción. El formulario y el asistente comparten el endpoint de cotización. El asistente añade datos estructurados del proyecto y conserva la fuente web de la bandeja. Las preguntas condicionales están en `projectQuestion` de `chat.js`.

## Seguridad y operación

- Supabase Auth valida la sesión y el backend consulta la membresía antes de acceder a los datos. Los miembros comparten permisos de operación. El propietario administra membresía fuera del CRM.
- RLS y permisos limitan el acceso directo de clientes y dejan el acceso de servicio en el backend. El token de sesión vive en memoria en el navegador. El cierre local descarta el token y la vista privada.
- La API limita el tamaño del cuerpo, restringe CORS a los orígenes configurados, limita solicitudes de cotización e intentos de sesión por proceso, rechaza la trampa antispam y responde con mensajes de validación sin reproducir los valores ingresados. Los CSV protegen celdas que una hoja de cálculo podría ejecutar como fórmulas.
- El límite por proceso depende del modo en que Render expone la IP y se reinicia con el proceso. La disponibilidad de copias de seguridad programadas y las políticas aplicadas en producción requieren acceso al proyecto Supabase.
- La raíz publicada de Render contiene archivos del repositorio público. Mantenga las credenciales en los paneles de los servicios o en almacenamiento local ignorado por Git y fuera de la raíz publicada.

## Apify

`GET /health/apify` verifica la tarea, una ejecución exitosa y su dataset cuando hay datos y permisos. En producción devolvió HTTP 503 con código de Upstream 401 en `task_runs`. El token configurado fue rechazado, por lo que quedan pendientes permisos efectivos, resultados, plan y entrega del webhook. El webhook exige `X-DSIE-Webhook-Key` y comprueba la tarea y el estado de la ejecución antes de importar. La bandeja web y las importaciones CSV y JSON funcionan independientemente de Apify.
