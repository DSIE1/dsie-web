# DSIE · Sitio y CRM comercial

El sitio estático se publica en dsie-ingenieria.onrender.com. El backend FastAPI sirve la API y el CRM en dsie-backend.onrender.com/crm. La web y Apify ingresan solicitudes en dsie_leads. Un miembro puede preparar una oportunidad a partir de una solicitud y completar empresa, servicio y seguimiento. La importación comercial funciona independientemente de Apify.

## Operación local

Instale requirements.txt en un entorno virtual. Arranque el backend con uvicorn app:app y sirva la web con un servidor estático. La URL pública de cotizaciones está en site.js. Para desarrollo apunte el cliente a la API local y agregue exclusivamente el origen local de pruebas a CORS. Configure los nombres de .env.example en el servidor. Use exclusivamente datos ficticios para las pruebas.

## Acceso, base y despliegue

Ejecute las migraciones en orden en el proyecto Supabase de DSIE, omitiendo las que ya estén aplicadas. La segunda crea tablas independientes y un historial transaccional. Verifique que el rol anon no tenga permisos sobre ellas. Para habilitar al propietario, utilice un usuario verificado en Supabase Auth y registre su UUID en dsie_crm_members. La recuperación de contraseña se administra desde Supabase Auth. Conserve la membresía al recuperar la cuenta.

Render usa la rama main para ambos servicios. El sitio estático publica el directorio raíz, por lo que nunca deben añadirse archivos con secretos. Verifique por servicio el SHA y el estado live, y luego pruebe la web y la API. Para revertir, despliegue el commit anterior del servicio afectado y conserve las tablas. Antes de la migración confirme el respaldo disponible en el proyecto. El acceso administrativo y la política de copias de producción requieren verificación del propietario.

## Seguridad y límites

La API valida el token con Supabase Auth y consulta membresía antes de utilizar la clave de servicio. Los usuarios autorizados comparten permisos comerciales. El navegador conserva el token en memoria. RLS y los permisos SQL impiden acceso directo de anon y authenticated. El límite de peticiones es por proceso y dirección del cliente. La API limita el tamaño de escrituras y omite el contenido de entradas inválidas al informar errores. Los archivos importados solo admiten campos definidos. Exportar CSV neutraliza prefijos de fórmulas. El historial guarda cada versión. Una revisión desactualizada produce HTTP 409.

## Dominio futuro

Al disponer del dominio, agréguelo al sitio existente en Render. Use los valores que muestre Render para la verificación y el DNS del dominio raíz y el CNAME de www. Verifique el certificado HTTPS antes de cambiar enlaces. Actualice URL canónica, Open Graph, datos estructurados, sitemap y robots y añada el origen exacto a CORS. Mantenga las URLs onrender.com y verifique el formulario antes de habilitar cualquier redirección. Search Console requiere verificación de propiedad y envío del sitemap.
