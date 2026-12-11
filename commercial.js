const section = find("section");
const commercialStatus = find("commercial-status");
const editor = find("commercial-editor");
const records = find("commercial-records");
const commercialStage = find("commercial-stage");
const commercialPriority = find("commercial-priority");
const search = find("commercial-search");
const stageLabels = {
    identificado: "Prospecto identificado", calificado: "Prospecto calificado",
    pendiente_contacto: "Pendiente de contacto", contactado: "Contactado", respondio: "Respondió",
    reunion: "Reunión programada", cotizacion_solicitada: "Cotización solicitada",
    cotizacion_enviada: "Cotización enviada", negociacion: "Negociación",
    ganado: "Contrato ganado", perdido: "Contrato perdido",
};
for (const [value, label] of Object.entries(stageLabels)) commercialStage.add(new Option(label, value));
let schemas;
let commercialRows = [];
let commercialRevision = 0;

function labelFor(key) {
    return ({
        procedimiento: "Número de procedimiento", objeto: "Objeto contractual",
        enlace_oficial: "Enlace oficial", ubicacion: "Ubicación", telefono: "Teléfono",
        telefono_empresarial: "Teléfono empresarial", titulo: "Título", proxima_accion: "Próxima acción",
        fecha_investigacion: "Fecha de investigación", fecha_publicacion: "Fecha de publicación",
        compatibilidad_tecnica: "Compatibilidad técnica", descripcion: "Descripción", evidencia: "Evidencia de oportunidad",
    })[key] ?? key.replaceAll("_", " ").replace(/^./, first => first.toUpperCase());
}

async function allRecords(kind) {
    const rows = [];
    let more;
    do {
        const page = await api("commercial/" + kind + "?offset=" + rows.length);
        rows.push(...page.records);
        more = page.more;
    } while (more);
    return rows;
}

function renderCommercial() {
    const query = search.value.trim().toLocaleLowerCase("es");
    const shown = commercialRows.filter(({data}) =>
        (!query || Object.values(data).join(" ").toLocaleLowerCase("es").includes(query)) &&
        (!commercialStage.value || data.estado === commercialStage.value) &&
        (!commercialPriority.value || data.prioridad === commercialPriority.value)
    );
    const today = new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Costa_Rica"}).format(new Date());
    const due = shown.filter(({data}) => data.fecha_seguimiento && data.fecha_seguimiento <= today &&
        !["ganado", "perdido"].includes(data.estado)).length;
    const won = shown.filter(({data}) => data.estado === "ganado").length;
    find("indicators").textContent = shown.length + " de " + commercialRows.length +
        " registros · " + due + " seguimientos pendientes para hoy o antes · " + won + " ganados";
    records.replaceChildren();
    for (const row of shown) {
        const card = append(records, "article", "");
        const data = row.data;
        append(card, "h2", data.empresa || data.nombre || data.titulo || data.procedimiento || data.tipo);
        for (const [key, value] of Object.entries(data)) {
            if (value !== null && value !== "" && !key.endsWith("_id")) {
                append(card, "p", labelFor(key) + ": " + (key === "estado" ? stageLabels[value] ?? value : value));
            }
        }
        append(card, "button", "Editar").onclick = () => showEditor(row);
        if (["prospectos", "oportunidades"].includes(section.value)) {
            const history = append(card, "div", "");
            let offset = 0;
            const button = append(card, "button", "Ver historial");
            button.onclick = async () => {
                button.disabled = true;
                try {
                    const page = await api("commercial/history/" + row.id + "?offset=" + offset);
                    for (const entry of page.entries) {
                        const states = [entry.previous_state, entry.current_state].filter(Boolean);
                        append(history, "p", states.map(state => stageLabels[state] ?? state).join(" → ") +
                            " · " + new Date(entry.changed_at).toLocaleString("es-CR"));
                    }
                    offset += page.entries.length;
                    button.textContent = page.more ? "Cargar más historial" : "Historial cargado";
                    button.disabled = !page.more;
                } catch (error) {
                    commercialStatus.textContent = error.message;
                    button.disabled = false;
                }
            };
        }
    }
}

async function refreshCommercial() {
    const current = ++commercialRevision;
    const kind = section.value;
    find("intake").hidden = Boolean(kind);
    find("commercial").hidden = !kind;
    editor.replaceChildren();
    records.replaceChildren();
    find("indicators").textContent = "";
    if (!kind || !token) return;
    commercialStatus.textContent = "Cargando registros…";
    find("import-label").hidden = !["prospectos", "sicop"].includes(kind);
    find("new-record").disabled = true;
    try {
        schemas ??= await api("commercial/schema");
        const rows = await allRecords(kind);
        if (current !== commercialRevision) return;
        commercialRows = rows;
        commercialStage.closest("label").hidden = !["prospectos", "oportunidades"].includes(kind);
        commercialPriority.closest("label").hidden = !schemas[kind].properties.prioridad;
        renderCommercial();
        commercialStatus.textContent = "";
        find("new-record").disabled = false;
    } catch (error) {
        if (current === commercialRevision) commercialStatus.textContent = error.message;
    }
}

async function showEditor(row) {
    const kind = section.value;
    const current = commercialRevision;
    const schema = schemas[kind];
    editor.replaceChildren();
    const form = append(editor, "form", "");
    append(form, "h2", row ? "Editar registro" : "Nuevo registro");
    try {
        for (const [key, property] of Object.entries(schema.properties)) {
            const spec = property.anyOf?.find(option => option.type !== "null") ?? property;
            const label = append(form, "label", labelFor(key));
            let input;
            if (key.endsWith("_id")) {
                input = append(label, "select", "");
                input.add(new Option("Seleccione", ""));
                const linked = await allRecords(key === "empresa_id" ? "empresas" : "oportunidades");
                for (const item of linked) input.add(new Option(item.data.empresa ?? item.data.titulo, item.id));
            } else if (spec.enum) {
                input = append(label, "select", "");
                for (const value of spec.enum) input.add(new Option(stageLabels[value] ?? value, value));
            } else if (spec.maxLength > 500) {
                input = append(label, "textarea", "");
            } else {
                input = append(label, "input", "");
                if (spec.format === "date") input.type = "date";
                if (spec.format === "date-time") input.type = "datetime-local";
                if (spec.type === "number") { input.type = "number"; input.step = "any"; input.min = "0"; }
            }
            input.name = key;
            input.required = schema.required?.includes(key) ?? false;
            if (spec.maxLength) input.maxLength = spec.maxLength;
            let value = row?.data[key] ?? property.default ?? "";
            if (input.type === "datetime-local" && value) value = new Date(value).toISOString().slice(0, 16);
            if (input.type === "datetime-local") label.append(" (UTC)");
            input.value = value;
        }
    } catch (error) {
        if (current === commercialRevision) commercialStatus.textContent = error.message;
        return;
    }
    if (current !== commercialRevision) return;
    const button = append(form, "button", "Guardar");
    const cancel = append(form, "button", "Cancelar");
    cancel.type = "button";
    cancel.onclick = () => editor.replaceChildren();
    form.onsubmit = async event => {
        event.preventDefault();
        button.disabled = true;
        const data = {};
        for (const [key, value] of new FormData(form)) {
            if (!value && schema.properties[key].anyOf) data[key] = null;
            else if (form.elements[key].type === "datetime-local") data[key] = value + ":00Z";
            else if (form.elements[key].type === "number") data[key] = Number(value);
            else data[key] = value;
        }
        try {
            await api("commercial/" + kind + (row ? "/" + row.id : ""), row ? "PATCH" : "POST", data);
            if (current !== commercialRevision) return;
            await refreshCommercial();
            if (section.value === kind && !commercialStatus.textContent) commercialStatus.textContent = "Registro guardado.";
        } catch (error) {
            if (current === commercialRevision) commercialStatus.textContent = error.message;
        } finally {
            button.disabled = false;
        }
    };
    form.querySelector("input, select, textarea")?.focus();
}

section.onchange = () => {
    search.value = commercialStage.value = commercialPriority.value = "";
    refreshCommercial();
};
search.oninput = commercialStage.onchange = commercialPriority.onchange = renderCommercial;
find("new-record").onclick = () => showEditor();
find("export").onclick = async () => {
    const kind = section.value;
    try {
        const response = await api("commercial/" + kind + "/export", "GET", undefined, true);
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = "dsie-" + kind + ".csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
        commercialStatus.textContent = error.message;
    }
};
find("import").onchange = async event => {
    const input = event.target;
    const file = input.files[0];
    const kind = section.value;
    const current = commercialRevision;
    if (!file) return;
    input.disabled = true;
    try {
        if (file.size > 55000) throw new Error("Divida el archivo en lotes de hasta 55 KB.");
        const result = await api("commercial/" + kind + "/import", "POST", {
            format: file.name.toLowerCase().endsWith(".json") ? "json" : "csv",
            content: await file.text(),
        });
        if (current !== commercialRevision) return;
        await refreshCommercial();
        if (section.value === kind && !commercialStatus.textContent) {
            commercialStatus.textContent = result.inserted + " registros importados · " + result.duplicates + " duplicados.";
        }
    } catch (error) {
        if (current === commercialRevision) commercialStatus.textContent = error.message;
    } finally {
        input.disabled = false;
        input.value = "";
    }
};
document.addEventListener("dsie-session", () => {
    section.value = "";
    schemas = undefined;
    commercialRows = [];
    search.value = commercialStage.value = commercialPriority.value = "";
    refreshCommercial();
});
