// Wandpaneel – beheerpagina.
const $ = s => document.querySelector(s);
const NAMEN = {scene: 'Scène (huis, zon, accu, net)', energie: 'Energie (P1-meter)', accu: 'Accu', klok: 'Tijd in de kop'};
const WAARDEN = {net: 'Net (W)', gas: 'Gasmeter (m³)', zon: 'Zon (W)', accu: 'Accu laden/ontladen (W)', accu_soc: 'Accu laadtoestand (%)'};
const BRONNEN = {homewizard: 'HomeWizard', anker: 'Anker Solix'};
let cfg = null;

async function api(pad, opties = {}) {
  const r = await fetch(pad, {headers: {'Content-Type': 'application/json'}, ...opties});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.fout || r.statusText);
  return d;
}
function melding(id, tekst, ok) {
  const m = $(id); m.textContent = tekst; m.className = 'melding ' + (ok ? 'ok' : 'bad');
}

async function start() {
  const st = await api('/api/admin/status');
  if (st.ingelogd) return laden();
  $('#login').style.display = '';
  if (!st.wachtwoord_gezet) {
    $('#login-titel').textContent = 'Beheerwachtwoord instellen';
    $('#login-uitleg').textContent = 'Eerste keer: kies een wachtwoord (min. 8 tekens) voor deze beheerpagina.';
    $('#login-knop').textContent = 'Instellen';
    $('#ww').autocomplete = 'new-password';
  }
}

$('#login-knop').onclick = async () => {
  try {
    await api('/api/admin/login', {method: 'POST', body: JSON.stringify({wachtwoord: $('#ww').value})});
    $('#login').style.display = 'none';
    laden();
  } catch (e) { melding('#login-melding', e.message, false); }
};
$('#ww').onkeydown = e => { if (e.key === 'Enter') $('#login-knop').click(); };

function statusHtml(b) {
  if (!b) return '<p class="sub" style="margin-top:8px">Niet actief.</p>';
  const kop = b.ok ? `<span class="stip ok"></span>Verbonden (${b.leeftijd ?? '?'} s geleden)`
                   : `<span class="stip bad"></span>${b.fout || 'Nog geen gegevens'}`;
  return `<p class="sub" style="margin-top:8px">${kop}</p><pre>${JSON.stringify(b.waarden, null, 1)}</pre>`;
}

async function laden() {
  const d = await api('/api/admin/config');
  cfg = d.config;
  $('#instellingen').style.display = '';
  $('#naam').value = cfg.naam;
  $('#lat').value = cfg.locatie.lat; $('#lon').value = cfg.locatie.lon;
  const hw = cfg.bronnen.homewizard, an = cfg.bronnen.anker;
  $('#hw-aan').checked = hw.aan; $('#hw-host').value = hw.host;
  $('#an-aan').checked = an.aan; $('#an-email').value = an.email; $('#an-land').value = an.land;
  $('#an-int').value = an.interval;
  $('#an-pw').value = ''; $('#an-pw').placeholder = an.password ? '(ingevuld – leeg laten = ongewijzigd)' : '';
  $('#st-homewizard').innerHTML = statusHtml(d.bronnen.homewizard);
  $('#st-anker').innerHTML = statusHtml(d.bronnen.anker);

  $('#koppeling').innerHTML = Object.entries(WAARDEN).map(([k, naam]) =>
    `<label for="k-${k}">${naam}</label><select id="k-${k}">` +
    `<option value="">(geen)</option>` +
    Object.entries(BRONNEN).map(([b, bn]) =>
      `<option value="${b}" ${cfg.koppeling[k] === b ? 'selected' : ''}>${bn}</option>`).join('') +
    `</select>`).join('');
  tegelsTekenen();
}

function tegelsTekenen() {
  $('#tegels').innerHTML = cfg.tegels.map((t, i) =>
    `<div class="tegel-rij"><input type="checkbox" data-i="${i}" ${t.aan ? 'checked' : ''}>
       <span>${NAMEN[t.id] || t.id}</span>
       <button type="button" class="knop grijs klein" data-op="${i}">↑</button>
       <button type="button" class="knop grijs klein" data-neer="${i}">↓</button></div>`).join('');
  $('#tegels').querySelectorAll('input').forEach(c => c.onchange = () => cfg.tegels[c.dataset.i].aan = c.checked);
  $('#tegels').querySelectorAll('[data-op]').forEach(b => b.onclick = () => schuif(+b.dataset.op, -1));
  $('#tegels').querySelectorAll('[data-neer]').forEach(b => b.onclick = () => schuif(+b.dataset.neer, 1));
}
function schuif(i, r) {
  const j = i + r; if (j < 0 || j >= cfg.tegels.length) return;
  [cfg.tegels[i], cfg.tegels[j]] = [cfg.tegels[j], cfg.tegels[i]];
  tegelsTekenen();
}

$('#opslaan').onclick = async () => {
  const nieuw = {
    naam: $('#naam').value.trim() || 'Thuis',
    locatie: {lat: parseFloat($('#lat').value), lon: parseFloat($('#lon').value)},
    bronnen: {
      homewizard: {aan: $('#hw-aan').checked, host: $('#hw-host').value.trim()},
      anker: {aan: $('#an-aan').checked, email: $('#an-email').value.trim(),
              land: $('#an-land').value.trim().toUpperCase() || 'NL',
              interval: parseInt($('#an-int').value) || 60,
              password: $('#an-pw').value || '__ingevuld__'},
    },
    koppeling: Object.fromEntries(Object.keys(WAARDEN).map(k => [k, $('#k-' + k).value])),
    tegels: cfg.tegels,
  };
  try {
    await api('/api/admin/config', {method: 'PUT', body: JSON.stringify(nieuw)});
    melding('#opslaan-melding', 'Opgeslagen. Bronnen worden opnieuw gestart…', true);
    setTimeout(laden, 4000);
  } catch (e) { melding('#opslaan-melding', e.message, false); }
};
$('#uitloggen').onclick = async () => { await api('/api/admin/logout', {method: 'POST'}); location.reload(); };
$('#ww-knop').onclick = async () => {
  try {
    await api('/api/admin/wachtwoord', {method: 'POST', body: JSON.stringify({wachtwoord: $('#nieuw-ww').value})});
    melding('#ww-melding', 'Wachtwoord gewijzigd.', true); $('#nieuw-ww').value = '';
  } catch (e) { melding('#ww-melding', e.message, false); }
};
start();
