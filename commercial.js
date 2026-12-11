const commercialFields = {
    empresa:"Empresa", sector:"Sector", ubicacion:"Ubicación", sitio_web:"Sitio web",
    contacto:"Contacto público", correo:"Correo empresarial", telefono:"Teléfono empresarial",
    fuente:"Fuente", fecha_investigacion:"Fecha de investigación", servicio:"Servicio potencial",
    evidencia:"Evidencia", prioridad:"Prioridad", estado:"Estado comercial", proxima_accion:"Próxima acción",
    seguimiento:"Fecha de seguimiento", observaciones:"Observaciones", procedimiento:"Número de procedimiento",
    institucion:"Institución", objeto:"Objeto contractual", presupuesto:"Presupuesto y moneda",
    publicacion:"Fecha de publicación", fecha_limite:"Fecha límite", requisitos:"Requisitos",
    enlace_oficial:"Enlace oficial", compatibilidad:"Compatibilidad técnica", responsable:"Responsable",
    actividad:"Actividad, reunión o cotización"
};
const procurement = new Set("procedimiento institucion objeto presupuesto publicacion fecha_limite requisitos enlace_oficial compatibilidad".split(" "));
const dates = new Set("fecha_investigacion seguimiento publicacion fecha_limite".split(" "));
const funnel = ["Prospecto identificado","Prospecto calificado","Pendiente de contacto","Contactado","Respondió","Reunión programada","Cotización solicitada","Cotización enviada","Negociación","Contrato ganado","Contrato perdido"];
const editor = find("commercial-form");
let records = [], editing = null;
for (const [key,label] of Object.entries(commercialFields)) {
    const row = append(editor,"label",label);
    const choices = key === "estado" ? funnel : key === "prioridad" ? ["Media","Alta","Baja"] : null;
    const field = append(row, choices ? "select" : "input","");
    field.name = key;
    if (choices) choices.forEach(value => field.add(new Option(value,value)));
    else { field.type = dates.has(key) ? "date" : "text"; field.maxLength = key === "fuente" ? 500 : 1500; }
}
append(editor,"button","Guardar oportunidad");
function startEdit(record=null) {
    editing = record;
    editor.reset();
    if (record) for (const [key,val] of Object.entries(record.datos)) editor.elements[key].value = val ?? "";
    configure();
}
function configure() {
    const sicop = editor.elements.tipo.value === "sicop";
    for (const key of procurement) editor.elements[key].parentNode.hidden = !sicop;
    for (const key of ["empresa","procedimiento","institucion","objeto","fuente"])
        editor.elements[key].required = key === "fuente" || (key === "empresa" ? !sicop : sicop);
}
editor.elements.tipo.onchange = configure;
configure();
function visibleRecords() {
    const term = find("commercial-search").value.toLocaleLowerCase();
    return records.filter(({datos}) => (!find("kind").value || datos.tipo === find("kind").value)
        && Object.values(datos).join(" ").toLocaleLowerCase().includes(term));
}
function draw() {
    const list = find("commercial-list");
    list.replaceChildren();
    const visible = visibleRecords();
    find("counts").textContent = visible.length + " oportunidades · " + visible.filter(r=>r.datos.estado==="Contrato ganado").length + " contratos ganados";
    for (const entry of visible) {
        const box = append(list,"article","");
        const data = entry.datos;
        append(box,"h3",data.tipo === "sicop" ? data.procedimiento+" · "+data.institucion : data.empresa);
        append(box,"p",[data.estado,data.prioridad,data.proxima_accion,data.seguimiento].filter(Boolean).join(" · "));
        append(box,"button","Editar").onclick = () => { startEdit(entry); editor.scrollIntoView(); };
        const history = append(box,"p","");
        append(box,"button","Historial").onclick = async () => {
            try { const rows = await api("comercial/"+entry.id+"/historial");
                history.textContent = rows.map(r=>[r.created_at.slice(0,10),r.datos.estado,r.datos.actividad,r.datos.observaciones].filter(Boolean).join(" · ")).join("\n");
            } catch(e) { history.textContent=e.message; }
        };
    }
}
async function refreshCommercial() {
    const session = token, result = [];
    for (let offset=0; ; offset+=100) {
        const page = await api("comercial?offset="+offset);
        if (!token || token !== session) return;
        result.push(...page);
        if (page.length < 100) break;
    }
    records = result; draw();
}
function commercialAction(fn) {
    return async event => {
        event.preventDefault();
        const status=find("commercial-status");
        try { status.textContent="Procesando…"; status.textContent=await fn() || ""; }
        catch(e) { status.textContent=e.message; }
    };
}
find("refresh-commercial").onclick=commercialAction(refreshCommercial);
find("commercial-search").oninput=draw;
find("kind").onchange=draw;
editor.onsubmit=commercialAction(async () => {
    const data=Object.fromEntries(new FormData(editor));
    for(const key of dates) if(!data[key]) delete data[key];
    const res=editing ? await api("comercial/"+editing.id+"?revision="+editing.revision,"PUT",data) : await api("comercial","POST",data);
    startEdit(); await refreshCommercial();
    return res.inserted === false ? "La oportunidad ya existe." : "Guardado.";
});
find("new-commercial").onclick=()=>startEdit();
find("import-commercial").onclick=commercialAction(async()=>{
    const file=find("commercial-file").files[0];
    if(!file || file.size>1000000) throw Error("Seleccione un archivo de hasta 1 MB.");
    const raw=await file.text();
    const rows=file.name.toLowerCase().endsWith(".json") ? JSON.parse(raw) : parseCsv(raw);
    if(!Array.isArray(rows)) throw Error("Se esperaba una lista de registros.");
    let added=0, processed=0;
    for(const data of rows) {
        for(const key of dates) if(!data[key]) delete data[key];
        try {const r=await api("comercial","POST",data); if(r.inserted) added++; processed++;}
        catch(e){await refreshCommercial();throw Error("Fila "+(processed+1)+". "+e.message+" Agregados: "+added);}
    }
    await refreshCommercial();return added+" agregados, "+(processed-added)+" duplicados.";
});
function parseCsv(raw) {
    const rows=[]; let row=[], value="", quoted=false;
    raw=raw.replace(/^\uFEFF/,"");
    for(let i=0;i<raw.length;i++) {
        const ch=raw[i];
        if(ch==='"' && quoted && raw[i+1]==='"'){value+='"';i++;}
        else if(ch==='"') quoted=!quoted;
        else if(!quoted && ch===','){row.push(value);value="";}
        else if(!quoted && (ch==='\r'||ch==='\n')){if(ch==='\r' && raw[i+1]==='\n')i++;
            row.push(value);if(row.some(Boolean)) rows.push(row);row=[];value="";}
        else value+=ch;
    }
    if(quoted) throw Error("Comillas sin cerrar.");
    row.push(value);if(row.some(Boolean))rows.push(row);
    const keys=rows.shift();
    if(!keys || new Set(keys).size!==keys.length || !keys.includes("tipo"))throw Error("Cabecera CSV inválida.");
    return rows.map((r,i)=>{if(r.length!==keys.length)throw Error("Columnas inválidas en fila "+(i+2));
        return Object.fromEntries(keys.map((k,j)=>[k,r[j]]));});
}
find("export-commercial").onclick=()=>{
    const keys=["tipo",...Object.keys(commercialFields)];
    const escape=v=>'"'+String(v??"").replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
    const rows=[keys,...visibleRecords().map(r=>keys.map(k=>r.datos[k]))];
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(escape).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
    a.download="dsie-oportunidades.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
