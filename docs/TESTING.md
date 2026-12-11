# Verificación del 11 de diciembre de 2026

Local: python -m unittest discover -s tests ejecutó cinco pruebas de FastAPI sobre autorización, campos SICOP, duplicados, revisión obsoleta y error de persistencia. El acceso a datos se sustituyó por respuestas controladas.

Local: python tests/browser_smoke.py requiere Playwright y Chromium (variable opcional CHROMIUM_PATH). Probado en Chromium a 390 × 844 con asistente, consentimiento, error HTTP, reintento exitoso, acceso visual al CRM e importación/exportación CSV. La API fue simulada. Los datos son ficticios.

Base aislada: ambas migraciones se aplicaron en PostgreSQL embebido PGlite con roles de prueba. Se insertó y editó una oportunidad con el rol de servicio. Al cerrar y reabrir la base seguían las dos revisiones. El rol anónimo recibió denegación. Esta prueba no verifica el proyecto alojado en Supabase.

Producción previa al cambio: portada HTTP 200, API privada sin sesión HTTP 401. El diagnóstico de Apify obtuvo HTTP 401 token_rejected en task_runs. Pendientes de acceso administrativo y sesión autorizada: aplicar migración en Supabase, cotejar políticas y copias, validar login real, ingreso de una solicitud identificada, cambio de estado, consulta posterior a reinicio y limpieza exclusiva de la prueba.
