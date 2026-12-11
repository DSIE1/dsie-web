# Contrato de importación comercial

En CRM → Prospectos, seguimientos y SICOP, cargue las oportunidades y elija un CSV UTF-8 con coma y encabezado o un arreglo JSON de objetos. Máximo 1 MB por archivo. El modelo Record en commercial.py define los campos válidos. Use fechas AAAA-MM-DD y los textos de estado del selector del CRM. El presupuesto acepta texto con moneda. Conserve el enlace a la evidencia pública y registre únicamente contactos empresariales autorizados.

Ejemplo mínimo de prospectos:

    tipo,empresa,ubicacion,servicio,fuente
    prospecto,PRUEBA FICTICIA,Cartago,Bombeo,Ejemplo local

Ejemplo SICOP:

    [{"tipo":"sicop","procedimiento":"PRUEBA-LOCAL","institucion":"Institución ficticia","objeto":"Prueba local","fuente":"Ejemplo local"}]

El número de procedimiento identifica una oportunidad SICOP. Para prospectos se compara empresa, ubicación y servicio, normalizados por mayúsculas y espacios. La repetición de una importación omite coincidencias. Edite el registro existente para actualizarlo. Una fila inválida interrumpe el lote e indica el número procesado. Los registros previos siguen guardados. Filtre la vista antes de exportar. Una exportación saneada para hojas de cálculo puede añadir un apóstrofo a valores que comiencen por signos de fórmula.

SICOP dispone de un módulo oficial de descarga de datos abiertos. Adapte sus columnas al contrato antes de importar. La integración no ejecuta scraping ni programa envíos. Apify usa GET para el diagnóstico y acepta un webhook autenticado con el identificador de una ejecución exitosa de la tarea configurada. La importación existente procesa hasta 100 elementos por ejecución.
