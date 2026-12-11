# DSIE

Sitio público de Desarrollo Sólido Ingeniería Electromecánica y CRM privado.

- [Sitio público](https://dsie-ingenieria.onrender.com/)
- [CRM](https://dsie-backend.onrender.com/crm)
- [Arquitectura y diagnóstico](docs/ARCHITECTURE.md)
- [Operación del CRM](docs/CRM.md)
- [Despliegue y dominio](docs/DEPLOYMENT.md)
- [Verificación](docs/TESTING.md)
- [Intercambio de archivos comerciales](docs/COMMERCIAL-INTEGRATION.md)

## Ejecución local

Use Python 3.11 o compatible. Instale `pip install -r requirements.txt` en un entorno virtual. Configure las variables de [.env.example](.env.example) en el proceso de la API y ejecute `uvicorn app:app --host 127.0.0.1 --port 8001`. Abra el CRM en `http://localhost:8001/crm`.

Para probar el sitio, sírvalo con `python -m http.server 8002`. En una copia local de `index.html`, cambie la etiqueta `dsie-api` a `http://localhost:8001`. Incluya `http://localhost:8002` en `DSIE_WEB_ORIGINS` del proceso local. Use un Supabase aislado o datos ficticios locales según el propósito de la prueba.
