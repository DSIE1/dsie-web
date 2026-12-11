const chat = $('chat');
const chatForm = $('chat-form');
const chatStep = $('chat-step');
const chatStatus = $('chat-status');
const chatNext = $('chat-next');
const chatBack = $('chat-back');
const answers = {};
let step = 0;
let chatId;
let chatFingerprint;

function projectQuestion(service) {
    if (/eléctric|medidor|iluminaci|solar/i.test(service)) return '¿Conoce la potencia o el tipo de suministro?';
    if (/bombeo|gas|incendio/i.test(service)) return '¿Qué instalación existe y qué necesita ampliar o proteger?';
    if (/inspecci|certifica|avalú|consulta/i.test(service)) return '¿Qué trámite o informe necesita y para cuándo?';
    return '¿Qué tipo de inmueble o instalación necesita intervenir?';
}

function question(label, name, options, settings = {}) {
    const wrapper = document.createElement('label');
    wrapper.textContent = label;
    const field = document.createElement(options ? 'select' : settings.multiline ? 'textarea' : 'input');
    field.name = name;
    field.required = true;
    if (options) {
        field.add(new Option('Seleccione', ''));
        for (const value of options) field.add(new Option(value, value));
    } else if (settings.checkbox) {
        field.type = 'checkbox';
    } else {
        field.maxLength = settings.maxLength ?? 160;
    }
    if (settings.checkbox) field.checked = answers[name] === 'on';
    else field.value = answers[name] ?? '';
    wrapper.append(field);
    chatStep.append(wrapper);
}

const steps = [
    () => question('¿Qué servicio necesita?', 'service', [...serviceSelect.options].map(option => option.value).filter(Boolean)),
    () => {
        question('¿En qué provincia se realizará el proyecto?', 'province',
            [...$('province').options].map(option => option.value).filter(Boolean));
        question('¿En qué etapa está?', 'stage', ['Idea', 'Diseño', 'Construcción', 'Operación']);
    },
    () => {
        question(projectQuestion(answers.service), 'answer', null, {maxLength: 500});
        question('Describa su proyecto', 'detail', null, {multiline: true, maxLength: 2000});
    },
    () => {
        question('Nombre', 'name');
        question('Empresa (indique “Particular” si corresponde)', 'company');
        question('Correo o teléfono', 'contact');
        question('Autorizo el tratamiento de mis datos para atender la solicitud.', 'consent', null, {checkbox: true});
        const trap = document.createElement('div');
        trap.className = 'honeypot';
        trap.setAttribute('aria-hidden', 'true');
        const field = document.createElement('input');
        field.name = 'company_website';
        field.tabIndex = -1;
        field.autocomplete = 'off';
        trap.append(field);
        chatStep.append(trap);
    }
];

function renderChat() {
    chatStep.replaceChildren();
    steps[step]();
    chatBack.hidden = step === 0;
    chatNext.textContent = step === steps.length - 1 ? 'Enviar solicitud' : 'Continuar';
}

$('open-chat').onclick = () => {
    renderChat();
    chat.showModal();
    dsieTrack('chat_start');
};
$('close-chat').onclick = () => chat.close();
chatBack.onclick = () => {
    Object.assign(answers, Object.fromEntries(new FormData(chatForm)));
    if (step === steps.length - 1 && !chatForm.elements.consent.checked) delete answers.consent;
    step--;
    chatStatus.textContent = '';
    renderChat();
    chatStep.querySelector('input, select, textarea')?.focus();
};
chatForm.onsubmit = async event => {
    event.preventDefault();
    const entries = Object.fromEntries(new FormData(chatForm));
    for (const input of chatStep.querySelectorAll('input[required], textarea[required]')) {
        if (input.type !== 'checkbox' && !input.value.trim()) {
            chatStatus.textContent = 'Complete los campos requeridos.';
            input.focus();
            return;
        }
    }
    Object.assign(answers, entries);
    if (step < steps.length - 1) {
        step++;
        chatStatus.textContent = '';
        renderChat();
        chatStep.querySelector('input, select, textarea')?.focus();
        return;
    }
    const payload = {
        service: answers.service, province: answers.province, name: answers.name,
        contact: answers.contact, detail: answers.detail, consent: entries.consent === 'on',
        company_website: entries.company_website,
        project_context: {company: answers.company, stage: answers.stage,
            question: projectQuestion(answers.service), answer: answers.answer},
    };
    const fingerprint = JSON.stringify(payload);
    if (chatFingerprint !== fingerprint) chatId = crypto.randomUUID();
    chatFingerprint = fingerprint;
    chatNext.disabled = chatBack.disabled = true;
    chatStatus.textContent = 'Enviando solicitud…';
    try {
        await sendQuote({...payload, request_id: chatId});
        dsieTrack('generate_lead', {lead_source: 'assistant', service_name: dsieService(payload.service)});
        chatStatus.textContent = 'Recibimos su solicitud.';
        for (const key of Object.keys(answers)) delete answers[key];
        step = 0;
        chatFingerprint = undefined;
        renderChat();
    } catch {
        chatStatus.textContent = 'No pudimos confirmar el registro. Puede reintentar o continuar por WhatsApp o correo.';
    } finally {
        chatNext.disabled = chatBack.disabled = false;
    }
};
