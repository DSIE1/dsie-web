const $ = id => document.getElementById(id);
const dialog = $('cotizacion');
const serviceSelect = $('service');

for (const button of document.querySelectorAll('[data-service]')) {
    const service = button.dataset.service;
    serviceSelect.add(new Option(service, service));
}
serviceSelect.add(new Option('Otro servicio', 'Otro servicio'));

for (const button of document.querySelectorAll('[data-quote]')) {
    button.addEventListener('click', () => {
        if (button.dataset.service) serviceSelect.value = button.dataset.service;
        dialog.showModal();
    });
}
$('close-quote').addEventListener('click', () => dialog.close());

let quoteId;
let previousQuote;
$('form').onsubmit = async event => {
    event.preventDefault();
    const fields = ['service', 'province', 'name', 'contact', 'detail'];
    const quote = Object.fromEntries(fields.map(key => [key, $(key).value.trim()]));
    const fingerprint = JSON.stringify(quote);
    if (previousQuote !== fingerprint) quoteId = crypto.randomUUID();
    previousQuote = fingerprint;
    const message = ['Solicitud DSIE', ...fields.map((key, i) =>
        ['Servicio', 'Provincia', 'Nombre', 'Contacto', 'Detalle'][i] + ': ' + quote[key]
    )].join('\n');
    const status = $('quote-status');
    const whatsapp = $('quote-whatsapp');
    const button = $('quote-submit');
    whatsapp.href = 'https://wa.me/50687659296?text=' + encodeURIComponent(message);
    whatsapp.hidden = true;
    button.disabled = true;
    status.textContent = 'Enviando solicitud…';
    try {
        const response = await fetch('https://dsie-backend.onrender.com/api/quotes', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({...quote, consent: $('consent').checked,
                request_id: quoteId, company_website: $('company_website').value}),
            signal: AbortSignal.timeout(25000)
        });
        if (!response.ok || (await response.json()).received !== true) throw new Error('quote_failed');
        status.textContent = 'Recibimos su solicitud.';
        $('form').reset();
        previousQuote = undefined;
    } catch {
        status.textContent = 'No pudimos confirmar el registro. Puede reintentar o continuar por WhatsApp.';
    } finally {
        whatsapp.hidden = false;
        button.disabled = false;
    }
};

// The guided intake hands off to the same consent and submission flow as the quote form.
const assistant = $('assistant');
let answers, stepIndex;
function detailQuestion(service) {
    if (/bombeo|incendios/i.test(service)) return '¿Qué sistema necesita y qué equipo tiene instalado?';
    if (/eléctric|energía|fotovoltaic/i.test(service)) return '¿Qué instalación tiene y qué cambio necesita?';
    return '¿Qué necesita para su proyecto?';
}
function steps() {
    return [
        ['service','¿Qué servicio necesita?',Array.from(serviceSelect.options).slice(1).map(o=>o.value)],
        ['province','¿En qué provincia se ubica?',Array.from($('province').options).slice(1).map(o=>o.value)],
        ['phase','¿En qué etapa está el proyecto?',['Planificación','Diseño','Construcción','Operación']],
        ['detail',detailQuestion(answers.service)],
        ['name','¿Cuál es su nombre?'],['company','¿Qué empresa representa? (opcional)'],
        ['contact','¿En qué correo o teléfono podemos contactarle?']
    ];
}
function showStep() {
    const [key,question,choices] = steps()[stepIndex];
    $('assistant-question').textContent=question;
    const input=document.createElement(choices?'select':'input');
    input.setAttribute('aria-labelledby','assistant-question');input.required=key!=='company';
    if(choices) choices.forEach(v=>input.add(new Option(v,v)));
    else input.maxLength=key==='detail'?1400:160;
    $('assistant-answer').replaceChildren(input);input.focus();
}
$('assistant-launch').onclick=()=>{answers={};stepIndex=0;assistant.showModal();showStep();};
$('assistant-close').onclick=()=>assistant.close();
$('assistant-step').onsubmit=event=>{
    event.preventDefault();
    const key=steps()[stepIndex][0];answers[key]=$('assistant-answer').firstChild.value.trim();
    if(!answers[key] && key!=='company')return;
    stepIndex++;
    if(stepIndex<steps().length){showStep();return;}
    assistant.close();
    for(const id of ['service','province','name','contact']) $(id).value=answers[id];
    $('detail').value=[answers.detail,'Etapa: '+answers.phase,answers.company && 'Empresa: '+answers.company].filter(Boolean).join('\n');
    $('consent').checked=false;$('quote-whatsapp').hidden=true;
    $('quote-status').textContent='Revise sus datos y confirme el envío.';dialog.showModal();
};
