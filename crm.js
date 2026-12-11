const find = id => document.getElementById(id);
const notice = find("notice");
const login = find("login");
const filter = find("filter");
const stages = {nuevo: "Nuevo", en_revision: "En revisión", contactado: "Contactado", cerrado: "Cerrado"};
let token = "";
let offset = 0;
let revision = 0;

function options(select) {
    for (const [value, label] of Object.entries(stages)) select.add(new Option(label, value));
}
options(filter);

function setSession(value) {
    token = value;
    records = []; startEdit(); draw();
    find("commercial-status").textContent = "";
    find("commercial-file").value = "";
    offset = 0;
    revision++;
    login.hidden = Boolean(token);
    find("workspace").hidden = !token;
    find("logout").hidden = !token;
    find("title").textContent = token ? "Solicitudes y prospectos" : "Acceso al CRM";
    find("leads").replaceChildren();
}

async function api(path, method = "GET", body) {
    const headers = {};
    if (token) headers.Authorization = "Bearer " + token;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch("/api/crm/" + path, {
        method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(18000)
    });
    if (response.ok) return response.status === 204 ? null : response.json();
    if (token && [401, 403].includes(response.status)) setSession("");
    const error = await response.json().catch(() => ({}));
    throw new Error(typeof error.detail === "string" ? error.detail : "No se pudo completar la operación.");
}

function append(parent, tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
}

function renderLead(lead) {
    const card = document.createElement("article");
    append(card, "h2", lead.name);
    const date = new Date(lead.created_at).toLocaleString("es-CR", {timeZone: "America/Costa_Rica"});
    append(card, "p", [lead.source === "web" ? "Solicitud web" : "Apify", date, lead.province].filter(Boolean).join(" · "), "meta");
    for (const value of [lead.service, lead.contact, lead.address, lead.website, lead.detail]) {
        if (value) append(card, "p", value);
    }
    const promote = append(card, "button", "Preparar oportunidad");
    promote.onclick = () => {
        editor.closest("details").open = true;
        startEdit();
        for (const [key,value] of Object.entries({empresa:lead.name, contacto:lead.contact, servicio:lead.service,
            ubicacion:lead.province || lead.address, sitio_web:lead.website, evidencia:lead.detail, fuente:lead.source+"/"+lead.id}))
            editor.elements[key].value=value || "";
        editor.scrollIntoView();
    };
    const form = append(card, "form", "");
    const stage = append(append(form, "label", "Estado "), "select", "");
    options(stage);
    stage.value = lead.status;
    const notes = append(append(form, "label", "Notas internas"), "textarea", "");
    notes.value = lead.notes;
    notes.maxLength = 3000;
    const save = append(form, "button", "Guardar cambios");
    const feedback = append(form, "p", "", "meta");
    feedback.setAttribute("role", "status");
    form.onsubmit = async event => {
        event.preventDefault();
        save.disabled = true;
        try {
            await api("leads/" + lead.id, "PATCH", {status: stage.value, notes: notes.value});
            feedback.textContent = "Cambios guardados.";
            if (filter.value && filter.value !== stage.value) await load();
        } catch (error) {
            feedback.textContent = error.message;
            if (!token) notice.textContent = error.message;
        } finally {
            save.disabled = false;
        }
    };
    return card;
}

async function load() {
    const current = ++revision;
    notice.textContent = "Cargando registros…";
    find("previous").disabled = true;
    find("next").disabled = true;
    try {
        const query = new URLSearchParams({offset});
        if (filter.value) query.set("status", filter.value);
        const result = await api("leads?" + query);
        if (current !== revision) return;
        find("leads").replaceChildren(...result.leads.map(renderLead));
        find("previous").disabled = offset === 0;
        find("next").disabled = !result.more;
        notice.textContent = result.leads.length ? "" : "No hay registros en esta vista.";
    } catch (error) {
        if (current === revision || !token) notice.textContent = error.message;
    }
}

login.onsubmit = async event => {
    event.preventDefault();
    const button = login.querySelector("button");
    button.disabled = true;
    notice.textContent = "Verificando acceso…";
    try {
        const session = await api("session", "POST", Object.fromEntries(new FormData(login)));
        login.reset();
        setSession(session.access_token);
        await load();
    } catch (error) {
        notice.textContent = error.message;
    } finally {
        button.disabled = false;
    }
};
find("logout").onclick = () => {
    setSession("");
    notice.textContent = "";
};
filter.onchange = () => { offset = 0; load(); };
find("previous").onclick = () => { offset -= 50; load(); };
find("next").onclick = () => { offset += 50; load(); };
