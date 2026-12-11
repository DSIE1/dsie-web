# Despliegue y dominio

Render ejecuta `pip install -r requirements.txt` y `uvicorn app:app --host 0.0.0.0 --port $PORT` para el backend. El sitio se publica desde la raíz. Ambos servicios siguen `main` con despliegue automático.

## Publicación

1. Verifique el estado del esquema y la disponibilidad de una copia de seguridad en el proyecto Supabase existente. Aplique `202612110001_commercial.sql` después de verificar que `202612090001_crm.sql` ya está aplicado. La migración nueva añade objetos y una columna con valor por defecto.
2. Integre la rama probada. Verifique que Render muestra el SHA integrado como `live` en ambos servicios. Revise primero la salud del backend y después confirme que el frontend carga los recursos del SHA previsto.
3. Ejecute las pruebas autenticadas y de persistencia de [TESTING.md](TESTING.md). Use registros ficticios identificables y elimine solo los identificadores creados para la prueba una vez verificados. El CRM no expone borrado.
4. Si falla el despliegue, use el rollback al último despliegue operativo de cada servicio o revierta el commit en `main`. La migración aditiva puede permanecer aplicada con la versión anterior. El rollback de código no requiere borrar tablas ni datos.

## Dominio futuro

Agregue el dominio adquirido bajo **Custom Domains** del sitio de Render. Para `www`, configure el CNAME hacia `dsie-ingenieria.onrender.com`. Para el dominio raíz, configure ALIAS, ANAME o CNAME flattening al mismo destino si el proveedor lo admite, o la dirección A que indique Render en su panel. Si se añade `api`, use un CNAME a `dsie-backend.onrender.com` y regístrelo en el servicio backend. Use los valores del panel para verificación y deje que Render aprovisione HTTPS.

Tras verificar el certificado, actualice las canónicas, Open Graph, JSON-LD, sitemap, robots.txt y, si cambia el backend, la etiqueta `dsie-api`. Añada ambos orígenes del sitio a `DSIE_WEB_ORIGINS` durante la transición. Compruebe redirecciones entre raíz y `www`, HTTPS y enlaces desde las direcciones actuales. Registre la propiedad del dominio en Search Console y envíe el sitemap después del cambio.

[Instrucciones oficiales de Render](https://render.com/docs/custom-domains)
