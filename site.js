const $ = id => document.getElementById(id);
const dialog = $('cotizacion');
const serviceSelect = $('service');

for (const button of document.querySelectorAll('[data-service]')) {
    const service = button.dataset.service;
    if (![...serviceSelect.options].some(o => o.value === service)) serviceSelect.add(new Option(service, service));
}
serviceSelect.add(new Option('Otro servicio', 'Otro servicio'));

for (const button of document.querySelectorAll('[data-quote]')) {
    button.addEventListener('click', () => {
        if (button.dataset.service) serviceSelect.value = button.dataset.service;
        dialog.showModal();
        dsieTrack('quote_start', {service_name: dsieService(button.dataset.service)});
        if (button.dataset.service) dsieTrack('service_view', {service_name: dsieService(button.dataset.service)});
    });
}
$('close-quote').addEventListener('click', () => dialog.close());


// Only fixed event names and catalog labels are sent; never form values or URLs.
function dsieTrack(name, params = {}) {
    try {
        if (localStorage.getItem('dsie-analytics-consent') === 'yes' && typeof gtag === 'function') gtag('event', name, params);
    } catch (_) {}
}
function dsieService(value) {
    return [...serviceSelect.options].some(o => o.value === value) && value ? value : 'Sin especificar';
}
document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href');
    if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href)) dsieTrack('whatsapp_click');
    else if (href.startsWith('tel:')) dsieTrack('phone_click');
    else if (href.startsWith('mailto:')) dsieTrack('email_click');
});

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
        await sendQuote({...quote, consent: $('consent').checked,
            request_id: quoteId, company_website: $('company_website').value});
        dsieTrack('generate_lead', {lead_source: 'quote_form', service_name: dsieService(quote.service)});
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

async function sendQuote(quote) {
    const endpoint = document.querySelector('meta[name="dsie-api"]').content;
    const response = await fetch(new URL('/api/quotes', endpoint), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(quote),
        signal: AbortSignal.timeout(25000)
    });
    if (!response.ok || (await response.json()).received !== true) throw new Error('quote_failed');
}
