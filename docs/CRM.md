# Operación del CRM

Ingrese con una cuenta Supabase Auth que pertenezca a `public.dsie_crm_members`. El propietario puede recuperar el acceso desde el panel de Supabase mediante el restablecimiento de Auth y corroborar la membresía usando el UUID del usuario. Conserve las membresías existentes al migrar.

- **Solicitudes web y Apify** muestra la bandeja original. Las solicitudes del asistente incluyen empresa, etapa y respuesta a la pregunta técnica. Esta bandeja conserva sus cuatro estados existentes.
- **Empresas y contactos** permite crear la empresa y luego asociarle personas. El selector de contactos y oportunidades usa empresas guardadas.
- **Oportunidades** usa los once estados solicitados, origen, sector, prioridad, notas, próxima acción y fecha. El historial muestra los cambios de etapa.
- **Actividades** permite asociar una actividad, un seguimiento, una reunión o una cotización a una oportunidad. Las horas se introducen en UTC.
- **Inteligencia comercial** gestiona prospectos públicos, evidencia, fuente y seguimiento. Se puede buscar, filtrar por estado y prioridad, e importar y exportar.
- **SICOP** admite registros manuales y archivos autorizados. Los presupuestos se introducen como cifra en la moneda consignada en los requisitos u objeto, si se necesita conservar esa distinción.
- Los indicadores muestran cantidades de la vista filtrada. Un seguimiento cuenta cuando su fecha es hoy o anterior en Costa Rica y la oportunidad sigue abierta. La exportación incluye toda la sección seleccionada.

Para registrar una oportunidad a partir de una solicitud o un prospecto, cree o seleccione su empresa y consigne la referencia en el origen de la oportunidad. Los módulos conservan cada entrada en su flujo de trabajo.
