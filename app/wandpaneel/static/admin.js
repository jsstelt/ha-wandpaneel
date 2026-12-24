// Wandpaneel – instellingenpagina.
const $ = s => document.querySelector(s);
const NAMEN = {scene: 'Nu (huis, zon, accu, net)', energie: 'Energie', accu: 'Zon en accu', apparaten: 'Apparaten (losse meters)', klok: 'Klok', agenda: 'Agenda (Google)', weer: 'Weer', meldingen: 'Meldingen', sonos: 'Muziek (Sonos en WiiM)', camera: 'Camera'};
const WAARDEN = {net: 'Net', gas: 'Gasmeter', zon: 'Zon', accu: 'Accustroom', accu_soc: 'Accu %'};
const BRONNEN = {homewizard: 'HomeWizard', anker: 'Anker Solix', solaredge: 'SolarEdge'};
const ACHTERGRONDEN = {kleur: 'Kleur', zonsondergang: 'Avond', oceaan: 'Oceaan', bos: 'Bos', lavendel: 'Lavendel', grafiet: 'Grafiet'};
// plugins: aan/uit in het tabblad Plugins (= bronnen.<id>.aan in de config)
const PLUGINS = [
  ['homewizard', 'HomeWizard P1-meter', 'Stroom en gas van de slimme meter · lokaal'],
  ['meters', 'Losse meters (HomeWizard)', 'kWh-meters en Energy Sockets · lokaal'],
  ['tapo', 'TP-Link Tapo', 'Slimme stekkers (P100, P110, P115) · lokaal, met Tapo-account'],
  ['solaredge', 'SolarEdge-omvormer', 'Zonnestroom via Modbus TCP · lokaal'],
  ['anker', 'Anker Solix', 'Thuisaccu en Anker-meter · cloud of lokaal (Modbus)'],
  ['hue', 'Philips Hue', 'Lampen per kamer · lokaal'],
  ['tv', 'Philips TV', 'Staat de tv aan, welke app of zender · lokaal'],
  ['nas', 'Synology NAS', 'Opslag, schijven, systeem en back-ups · lokaal'],
  ['sonos', 'Sonos', 'Muziek en volume · lokaal'],
  ['wiim', 'WiiM', 'Muziek en volume (ook andere LinkPlay-spelers) · lokaal'],
  ['tado', 'tado°', 'Thermostaten per kamer · cloud'],
  ['adax', 'Adax WiFi', 'Elektrische radiatoren · cloud'],
  ['cameras', 'ONVIF', "IP-camera's (Safire, Dahua, Reolink e.a.) · lokaal"],
  ['hikvision', 'Hikvision', "Camera's en recorders via ISAPI · lokaal"],
  ['ezviz', 'EZVIZ', 'Deurbel en camera\'s: aanbelmelding met foto · cloud'],
  ['zeromouse', 'ZeroMOUSE', 'Prooidetectie op het kattenluik: foto als de kat binnenkomt · cloud'],
  ['bambu', 'Bambu Lab', '3D-printer: voortgang, temperaturen en camera · lokaal'],
  ['deco', 'TP-Link Deco', 'Wifi: wie is er thuis, internet en verbonden apparaten · lokaal'],
  ['appletv', 'Apple TV', 'Wat er speelt, aan/uit en bediening · lokaal'],
  ['agenda', 'Google Agenda', 'Afspraken van vandaag op het dashboard · iCal-adres'],
  ['xsense', 'X-Sense', 'Rook- en CO-melders: alarm, batterij en of ze bereikbaar zijn · cloud'],
  ['surepet', 'Sure Petcare', 'Kattenluik (SureFlap): wie is binnen of buiten · cloud'],
  ['picnic', 'Picnic', 'Boodschappen: volgende bezorging en wanneer de bezorger er bijna is · cloud'],
  ['dhl', 'DHL', 'Pakketten die onderweg zijn (Mijn DHL) · cloud'],
  ['nieuws', 'NU.nl', 'Het laatste nieuws, met foto en korte samenvatting · zonder account'],
  ['roborock', 'Roborock', 'Robotstofzuigers · lokaal of cloud'],
  ['auto', 'Skoda en Volkswagen', 'Accu en bereik van de auto · cloud'],
  ['jablotron', 'Jablotron', 'Schakelaars (PG-uitgangen) van de alarmcentrale · cloud'],
  ['weer', 'Weer', 'Open-Meteo en Buienradar · zonder account'],
];
// op alfabet, in beide tabbladen (Plugin-instellingen in dezelfde volgorde; "Welke bron levert wat" blijft onderaan)
PLUGINS.sort((a, b) => a[1].localeCompare(b[1], 'nl', {sensitivity: 'base'}));
{ const anker = document.querySelector('#tab-koppelingen section[data-plugin]:last-of-type').nextElementSibling;
  for (const [id] of PLUGINS) { const sec = document.querySelector(`#tab-koppelingen section[data-plugin="${id}"]`); if (sec) anker.before(sec); } }
const BINNENKORT = [];
let cfg = null, PLUGIN_AAN = {};

async function api(pad, opties = {}) {
  const r = await fetch(pad, {headers: {'Content-Type': 'application/json'}, ...opties});
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.fout || r.statusText);
  return d;
}
function melding(id, tekst, ok) {
  const m = $(id); m.textContent = tekst; m.className = 'melding ' + (ok ? 'ok' : 'bad');
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

// ── netwerk van deze server (IP-adres: DHCP of vast; de netwerkhulp op de computer voert het uit) ──
let NET = null, NET_KEUZE = null, NET_TIMER = null;
async function netwerkLaden() {
  try { NET = await api('/api/admin/netwerk'); } catch (e) { return; }
  netwerkTekenen();
  clearTimeout(NET_TIMER);
  const st = NET.status;
  if (NET.bezig || (st && !st.klaar)) NET_TIMER = setTimeout(netwerkLaden, 2000);   // voortgang volgen
}
function netwerkTekenen() {
  const d = NET || {}, i = d.info, st = d.status, kaart = $('#netwerk'), poort = location.port ? ':' + location.port : '';
  if (!d.hulp || !i) {
    kaart.innerHTML = `<div class="rij"><span>Huidig adres</span><b>${esc(location.hostname)}</b></div>
      <div class="sub">Om het IP-adres hier te kunnen aanpassen, moet de netwerkhulp één keer op deze computer staan. Een nieuwe installatie heeft hem al, en anders komt hij mee bij de volgende keer <b>Bijwerken</b>. Met de hand, op de server zelf:<br><code>sudo bash /opt/wandpaneel/src/pi/netwerk-installeren.sh</code></div>`;
    return;
  }
  // bezig of wachten op bevestiging
  if (st && !st.klaar && st.stap === 'Bevestigen') {
    const hier = location.hostname === st.ip, rest = Math.max(0, Math.round(st.tot - Date.now() / 1000));
    kaart.innerHTML = `<div class="rij"><span>Nieuw adres</span><b>${esc(st.ip)}</b></div>
      <div class="sub">${hier ? 'Het paneel werkt op het nieuwe adres. Druk op Bevestigen om het te houden.' : `Open <a href="http://${esc(st.ip)}${poort}/admin">http://${esc(st.ip)}${poort}/admin</a> en druk daar op Bevestigen.`}
      Nog ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}, daarna komt het oude adres terug.</div>
      <div class="rij" style="justify-content:flex-end"><button type="button" class="knop" id="net-bevestig" style="margin-left:auto">Bevestigen</button></div>`;
    $('#net-bevestig').onclick = async e => {
      e.target.disabled = true;
      try { await api('/api/admin/netwerk/bevestig', {method: 'POST', body: '{}'}); melding('#netwerk-melding', 'Bevestigd. Het nieuwe adres blijft.', true); }
      catch (err) { melding('#netwerk-melding', err.message, false); e.target.disabled = false; }
    };
    return;
  }
  if (d.bezig) { kaart.innerHTML = `<div class="rij"><span>Netwerk</span><span class="sub">${esc((st && st.melding) || 'Bezig…')}</span></div>`; return; }
  if (st && st.klaar && Date.now() / 1000 - st.tijd < 3600) melding('#netwerk-melding', st.melding, st.ok);
  const k = NET_KEUZE || {modus: i.modus, ip: i.ip, prefix: i.prefix, gateway: i.gateway, dns: i.dns};
  NET_KEUZE = k;
  const vast = k.modus === 'statisch';
  kaart.innerHTML = `<div class="rij"><span>Huidig adres</span><b>${esc(i.ip)}/${esc(i.prefix)}</b></div>
    <div class="sub">${i.modus === 'dhcp' ? 'Via DHCP (van de router)' : 'Vast adres'} · ${esc(i.interface)}${i.wifi ? ' (wifi)' : ''} · gateway ${esc(i.gateway || '–')} · DNS ${esc(i.dns || '–')}</div>
    <div class="rij"><span>Adres</span><div class="segment" id="net-modus"><button type="button" data-v="dhcp" class="${vast ? '' : 'actief'}">DHCP</button><button type="button" data-v="statisch" class="${vast ? 'actief' : ''}">Vast</button></div></div>
    ${vast ? `<div class="rij"><label for="net-ip">IP-adres</label><input type="text" id="net-ip" inputmode="decimal" value="${esc(k.ip || '')}"></div>
    <div class="rij"><label for="net-prefix">Subnet (24 = 255.255.255.0)</label><input type="number" id="net-prefix" min="8" max="30" value="${esc(k.prefix || 24)}"></div>
    <div class="rij"><label for="net-gw">Gateway (router)</label><input type="text" id="net-gw" inputmode="decimal" value="${esc(k.gateway || '')}"></div>
    <div class="rij"><label for="net-dns">DNS-server(s)</label><input type="text" id="net-dns" value="${esc(k.dns || k.gateway || '')}" placeholder="bv. 192.168.2.1"></div>` : ''}
    <div class="rij" style="justify-content:flex-end"><button type="button" class="knop" id="net-toepassen" style="margin-left:auto">Toepassen</button></div>`;
  kaart.querySelectorAll('#net-modus button').forEach(b => b.onclick = () => { netwerkVelden(); k.modus = b.dataset.v; netwerkTekenen(); });
  $('#net-toepassen').onclick = netwerkToepassen;
}
function netwerkVelden() {
  const k = NET_KEUZE; if (!k || !$('#net-ip')) return;
  k.ip = $('#net-ip').value.trim(); k.prefix = +$('#net-prefix').value; k.gateway = $('#net-gw').value.trim(); k.dns = $('#net-dns').value.trim();
}
async function netwerkToepassen() {
  netwerkVelden();
  const k = NET_KEUZE, i = NET.info, poort = location.port ? ':' + location.port : '';
  if (k.modus === 'dhcp' && i.modus === 'dhcp') return melding('#netwerk-melding', 'Deze server gebruikt al DHCP.', true);
  if (k.modus === 'statisch' && i.modus === 'statisch' && k.ip === i.ip && +k.prefix === +i.prefix && k.gateway === i.gateway && k.dns === i.dns) return melding('#netwerk-melding', 'Er is niets veranderd.', true);
  const tekst = k.modus === 'dhcp'
    ? 'De server vraagt zijn adres voortaan aan de router. Het kan een ander adres worden; dat zie je dan in je router. Je hebt 3 minuten om het paneel op het nieuwe adres te openen en te bevestigen, anders komt het oude adres terug. Doorgaan?'
    : `De server krijgt het adres ${k.ip}. Open daarna http://${k.ip}${poort}/admin en druk op Bevestigen binnen 3 minuten, anders komt het oude adres terug. Doorgaan?`;
  if (!confirm(tekst)) return;
  $('#net-toepassen').disabled = true;
  try {
    await api('/api/admin/netwerk', {method: 'POST', body: JSON.stringify(k)});
    melding('#netwerk-melding', k.modus === 'dhcp' ? 'Bezig. Zoek het nieuwe adres in je router en open daar /admin om te bevestigen.'
      : `Bezig. Open zo meteen http://${k.ip}${poort}/admin en druk op Bevestigen.`, true);
    NET_KEUZE = null; setTimeout(netwerkLaden, 1500);
  } catch (e) { melding('#netwerk-melding', e.message, false); $('#net-toepassen').disabled = false; }
}

// ── tabbladen Instellingen / Plugins / Plugin-instellingen ──
$('#admintabs').onclick = e => {
  const t = (e.target.closest('[data-tab]') || {}).dataset?.tab; if (!t) return;
  $('#admintabs').querySelectorAll('button').forEach(b => b.classList.toggle('actief', b.dataset.tab === t));
  $('#tab-instellingen').hidden = t !== 'instellingen';
  $('#tab-plugins').hidden = t !== 'plugins';
  $('#tab-koppelingen').hidden = t !== 'koppelingen';
  $('#tab-automatisering').hidden = t !== 'automatisering';
  $('#tab-meldingen').hidden = t !== 'meldingen';
  $('#tab-homekit').hidden = t !== 'homekit';
  $('#tab-gezichten').hidden = t !== 'gezichten';
  $('#tab-netwerk').hidden = t !== 'netwerk';
  if (t === 'netwerk') netwerkLaden();
  if (t === 'gezichten') gzLaden();
  if (t === 'homekit') hkitLaden();
  if (t === 'meldingen') meldingLogLaden();
  document.querySelector('.opslaanbalk').hidden = t === 'automatisering' || t === 'homekit' || t === 'gezichten' || t === 'netwerk';       // automatisering bewaart zichzelf
  if (t === 'koppelingen') onderdelenTonen();
  if (t === 'automatisering') auLaden();
};
// Plugin-instellingen: elke plugin in- en uitklapbaar (standaard dicht); welke open staan onthoudt deze browser
const PL_OPEN = new Set(JSON.parse(localStorage.getItem('pluginOpen') || '[]'));
document.querySelectorAll('#tab-koppelingen section[data-plugin]').forEach(sec => {
  const h = sec.querySelector('h2'), id = sec.dataset.plugin;
  h.classList.add('klapkop'); h.tabIndex = 0; h.setAttribute('role', 'button');
  const zet = open => { sec.classList.toggle('dicht', !open); h.setAttribute('aria-expanded', open); };
  zet(PL_OPEN.has(id));
  const wissel = () => { const open = sec.classList.contains('dicht'); zet(open); open ? PL_OPEN.add(id) : PL_OPEN.delete(id); localStorage.setItem('pluginOpen', JSON.stringify([...PL_OPEN])); };
  h.onclick = wissel; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wissel(); } };
});
function pluginsTekenen(bronnen) {
  $('#plugins').innerHTML = PLUGINS.map(([id, naam, uitleg]) => {
    const st = bronnen[id], stip = !PLUGIN_AAN[id] ? '' : !st ? '' : st.ok ? '<span class="stip ok"></span>' : '<span class="stip bad"></span>';
    return `<div class="rij"><span>${stip}${naam}<br><small class="sub">${uitleg}</small></span>
      <input type="checkbox" class="schakel" data-plugin-aan="${id}" ${PLUGIN_AAN[id] ? 'checked' : ''} aria-label="${naam} gebruiken"></div>`;
  }).join('') + BINNENKORT.map(n => `<div class="rij later"><span>${n}<br><small class="sub">Binnenkort</small></span></div>`).join('');
  $('#plugins').querySelectorAll('[data-plugin-aan]').forEach(c => c.onchange = () => { PLUGIN_AAN[c.dataset.pluginAan] = c.checked; onderdelenTonen(); tegelsTekenen(); });
}
// alleen de instellingen tonen van plugins die aan staan
function onderdelenTonen() {
  let zichtbaar = 0;
  document.querySelectorAll('section[data-plugin]').forEach(sec => { sec.hidden = !PLUGIN_AAN[sec.dataset.plugin]; if (!sec.hidden) zichtbaar++; });
  $('#geen-plugins').hidden = zichtbaar > 0;
}

// ── HomeKit-brug: aan/uit, koppelcode en per apparaat of het in Apple Woning komt ──
let HKIT = null, HKIT_TIMER = null;
async function hkitLaden() {
  try { HKIT = await api('/api/admin/homekit'); } catch (e) { return melding('#hkit-melding', e.message, false); }
  hkitTekenen();
  clearTimeout(HKIT_TIMER);
  if (HKIT.aan && !HKIT.gekoppeld && !$('#tab-homekit').hidden) HKIT_TIMER = setTimeout(hkitLaden, 5000);   // zien wanneer het koppelen gelukt is
}
function hkitTekenen() {
  const d = HKIT; $('#hkit-aan').checked = d.aan;
  let st = '';
  if (d.fout) st = `<div class="status"><span class="stip bad"></span>${esc(d.fout)}</div>`;
  else if (d.aan && !d.draait) st = '<div class="status">Starten…</div>';
  else if (d.aan && d.gekoppeld) st = `<div class="status"><span class="stip ok"></span>Gekoppeld met Apple Woning</div>
    <div class="rij"><span class="sub">Brug weg uit Apple Woning en opnieuw koppelen</span><button type="button" class="knop rood" id="hkit-ontkoppel">Ontkoppelen</button></div>`;
  else if (d.aan) st = `<div class="hkit-koppel">${d.qr || ''}<div><b>Nog niet gekoppeld</b>
    <ol class="sub"><li>Open Woning op je iPhone of iPad</li><li>Tik op <b>+</b> en dan <b>Voeg accessoire toe</b></li><li>Scan deze code, of kies <b>Meer opties</b> en typ de code</li></ol>
    <div class="hkit-code">${esc(d.code || '')}</div></div></div>`;
  $('#hkit-status').innerHTML = st;
  const o = $('#hkit-ontkoppel');
  if (o) o.onclick = async () => {
    if (!confirm('De brug en alle apparaten verdwijnen uit Apple Woning, met de automatiseringen die ze gebruiken. Daarna kun je opnieuw koppelen met een nieuwe code. Doorgaan?')) return;
    try { HKIT = await api('/api/admin/homekit/ontkoppelen', {method: 'POST', body: '{}'}); hkitTekenen(); melding('#hkit-melding', 'Ontkoppeld. Verwijder de brug ook in Apple Woning als hij daar nog staat.', true); }
    catch (e) { melding('#hkit-melding', e.message, false); }
  };
  const gekozen = new Set(d.apparaten), groepen = {};
  $('#hkit-extra').hidden = !d.aan; $('#hkit-huetado').checked = !!d.hue_tado;
  const eigen = id => /^(lamp|groep|knop|tado):/.test(id);           // Hue en tado: zelf al in Apple Woning
  (d.lijst || []).filter(a => d.hue_tado || !eigen(a.id)).forEach(a => (groepen[a.groep] = groepen[a.groep] || []).push(a));
  $('#hkit-lijst').innerHTML = !d.aan ? '' : Object.entries(groepen).map(([g, lijst]) => `<h2>${esc(g)}</h2><div class="card">${lijst.map(a =>
    `<div class="rij"><span>${esc(a.naam)}<br><small class="sub">${esc(a.soort)}</small></span><input type="checkbox" class="schakel" data-hkit="${esc(a.id)}" ${gekozen.has(a.id) ? 'checked' : ''} aria-label="${esc(a.naam)} in Apple Woning"></div>`).join('')}</div>`).join('')
    || '<div class="card"><div class="status">Nog geen apparaten gevonden.</div></div>';
}
let HKIT_BEWAAR = null;
$('#hkit-lijst').onchange = e => {
  if (!e.target.dataset.hkit) return;
  clearTimeout(HKIT_BEWAAR);
  HKIT_BEWAAR = setTimeout(async () => {                // een paar knoppen achter elkaar: één keer herstarten
    const zicht = new Set([...document.querySelectorAll('#hkit-lijst [data-hkit]')].map(c => c.dataset.hkit));   // verborgen keuzes (Hue/tado) bewaren
    const ids = [...(HKIT.apparaten || []).filter(i => !zicht.has(i)), ...document.querySelectorAll('#hkit-lijst [data-hkit]:checked')].map(c => typeof c === 'string' ? c : c.dataset.hkit);
    melding('#hkit-melding', 'Bewaren…', true);
    try { HKIT = {...HKIT, ...await api('/api/admin/homekit', {method: 'POST', body: JSON.stringify({apparaten: ids})})}; melding('#hkit-melding', `Bewaard: ${ids.length} apparaten in Apple Woning.`, true); }
    catch (err) { melding('#hkit-melding', err.message, false); }
  }, 900);
};
$('#hkit-huetado').onchange = async e => {
  try { HKIT = {...HKIT, ...await api('/api/admin/homekit', {method: 'POST', body: JSON.stringify({hue_tado: e.target.checked})})}; hkitTekenen(); melding('#hkit-melding', e.target.checked ? 'Hue en tado staan in de lijst.' : 'Hue en tado zijn uit de lijst en uit Apple Woning (via het paneel).', true); }
  catch (err) { melding('#hkit-melding', err.message, false); }
};
$('#hkit-aan').onchange = async e => {
  melding('#hkit-melding', e.target.checked ? 'Brug starten…' : 'Brug stoppen…', true);
  try { await api('/api/admin/homekit', {method: 'POST', body: JSON.stringify({aan: e.target.checked})}); melding('#hkit-melding', e.target.checked ? 'De brug draait.' : 'De brug staat uit.', true); hkitLaden(); }
  catch (err) { melding('#hkit-melding', err.message, false); }
};

async function start() {
  const st = await api('/api/admin/status');
  if (st.ingelogd) return laden();
  $('#login').style.display = '';
  if (!st.wachtwoord_gezet) {                       // eerste keer: pincode kiezen en herhalen
    PIN_NIEUW = true;
    $('#login-titel').textContent = 'Pincode instellen';
    $('#login-uitleg').textContent = 'Kies een pincode van 4 cijfers';
  } else if (!st.pin_gezet) {                       // nog een oud wachtwoord: daarmee inloggen, daarna een pincode kiezen
    $('#pin-stippen').hidden = $('#pin-toetsen').hidden = true; $('#oud-ww').hidden = false;
    $('#login-uitleg').textContent = 'Log in met je wachtwoord en kies daarna bij Instellingen een pincode';
    $('#ww').focus();
  }
}
function ontgrendeld() { $('#login').style.display = 'none'; document.removeEventListener('keydown', pinToetsenbord); laden(); }

// ── pincode-toetsen ──
let PIN = '', PIN_EERSTE = null, PIN_NIEUW = false, PIN_BEZIG = false;
function pinTekenen() { $('#pin-stippen').querySelectorAll('i').forEach((s, i) => s.classList.toggle('vol', i < PIN.length)); }
function pinToets(c) {
  if (PIN_BEZIG) return;
  if (c === 'wis') PIN = PIN.slice(0, -1);
  else if (PIN.length < 4) PIN += c;
  pinTekenen();
  if (PIN.length === 4) { PIN_BEZIG = true; setTimeout(pinKlaar, 150); }
}
function pinFout(tekst) {
  melding('#login-melding', tekst, false);
  const s = $('#pin-stippen'); s.classList.add('fout');
  setTimeout(() => { s.classList.remove('fout'); PIN = ''; pinTekenen(); PIN_BEZIG = false; }, 450);
}
async function pinKlaar() {
  if (PIN_NIEUW && PIN_EERSTE === null) {
    PIN_EERSTE = PIN; PIN = ''; pinTekenen(); PIN_BEZIG = false;
    $('#login-uitleg').textContent = 'Herhaal de pincode'; $('#login-melding').textContent = ''; $('#login-melding').className = 'melding';
    return;
  }
  if (PIN_NIEUW && PIN !== PIN_EERSTE) {
    PIN_EERSTE = null; $('#login-uitleg').textContent = 'Kies een pincode van 4 cijfers';
    return pinFout('De twee pincodes waren niet gelijk. Probeer het opnieuw.');
  }
  try {
    await api('/api/admin/login', {method: 'POST', body: JSON.stringify({wachtwoord: PIN})});
    ontgrendeld();
  } catch (e) { pinFout(e.message); }
}
$('#pin-toetsen').onclick = e => { const b = e.target.closest('button[data-c]'); if (b) pinToets(b.dataset.c); };
function pinToetsenbord(e) {
  if ($('#login').style.display === 'none' || !$('#oud-ww').hidden) return;
  if (/^[0-9]$/.test(e.key)) pinToets(e.key);
  else if (e.key === 'Backspace') pinToets('wis');
}
document.addEventListener('keydown', pinToetsenbord);

$('#login-knop').onclick = async () => {
  try {
    await api('/api/admin/login', {method: 'POST', body: JSON.stringify({wachtwoord: $('#ww').value})});
    ontgrendeld();
  } catch (e) { melding('#login-melding', e.message, false); }
};
$('#ww').onkeydown = e => { if (e.key === 'Enter') $('#login-knop').click(); };

// geavanceerd: technische gegevens (ruwe waarden van de koppelingen) tonen of verbergen; onthouden per apparaat
const geavZetten = aan => { document.body.classList.toggle('geavanceerd', aan); $('#geavanceerd').checked = aan; };
geavZetten(localStorage.getItem('geavanceerd') === '1');
$('#geavanceerd').onchange = e => { localStorage.setItem('geavanceerd', e.target.checked ? '1' : '0'); geavZetten(e.target.checked); };

function statusHtml(b) {
  if (!b) return '<div class="status">Niet actief</div>';
  const kop = b.ok ? `<span class="stip ok"></span>Verbonden · ${b.leeftijd ?? '?'} s geleden`
                   : `<span class="stip bad"></span>${esc(b.fout || 'Nog geen gegevens')}`;
  const w = b.waarden && Object.keys(b.waarden).length ? `<pre class="ruw">${esc(JSON.stringify(b.waarden, null, 1))}</pre>` : '';
  return `<div class="status">${kop}</div>${w}`;
}

// ── uiterlijk ──
// taal: meteen op deze pagina; met Bewaar ook op het dashboard
function taalTekenen() {
  $('#taal').querySelectorAll('button').forEach(b => b.classList.toggle('actief', b.dataset.v === (cfg.uiterlijk.taal || 'nl')));
}
$('#taal').onclick = e => {
  const v = e.target.dataset.v; if (!v || v === (cfg.uiterlijk.taal || 'nl')) return;
  cfg.uiterlijk.taal = v; taalTekenen(); I18N.zet(v);
  melding('#opslaan-melding', I18N.t('Druk op Bewaar om het dashboard ook in deze taal te zetten.'), true);
};
// verbruiksmeter: balk, cirkels of uit; maximum en welke cirkels
// energieleverancier: velden voor dynamisch (opslag) of vast contract (eigen tarief)
function prSoort() { const o = $('#pr-lev').selectedOptions[0], vast = o && o.dataset.soort === 'vast';
  document.querySelectorAll('.pr-dyn').forEach(r => r.style.display = vast ? 'none' : ''); document.querySelectorAll('.pr-vast').forEach(r => r.style.display = vast ? '' : 'none'); }
$('#pr-lev').onchange = prSoort;
const MKLEUR_STD = {net: '#bf5af2', terug: '#30d158', accu: '#0a84ff', zelf: '#30d158', gas: '#ff5eb8', water: '#64d2ff'};
const METER_STD = {stijl: 'balk', max_w: 8000, net: true, accu: true, gas: true, water: true, zelf: false, zelf_periode: 'nu', kleuren: {}, gas_max: 5, water_max: 500};
function meterInstTekenen() {
  const m = {...METER_STD, ...(cfg.uiterlijk.meter || {})};
  cfg.uiterlijk.meter = m;
  $('#meterstijl').querySelectorAll('button').forEach(b => b.classList.toggle('actief', b.dataset.v === m.stijl));
  $('#meter-max').value = m.max_w; $('#meter-gas').value = m.gas_max; $('#meter-water').value = m.water_max;
  for (const k of ['net', 'accu', 'zelf', 'gas', 'water']) $('#mc-' + k).checked = !!m[k];
  $('#zelf-periode').value = m.zelf_periode || 'nu';
  document.querySelectorAll('.mkleur').forEach(i => { i.value = (m.kleuren || {})[i.dataset.mk] || MKLEUR_STD[i.dataset.mk]; });
  document.querySelectorAll('.rij.mc').forEach(r => r.style.display = m.stijl === 'uit' ? 'none' : '');
  $('#meter-max').closest('.rij').style.display = m.stijl === 'uit' ? 'none' : '';
}
$('#meterstijl').onclick = e => { const v = e.target.dataset.v; if (v) { cfg.uiterlijk.meter = {...meterKeuze(), stijl: v}; meterInstTekenen(); } };
const meterKeuze = () => ({...METER_STD, ...(cfg.uiterlijk.meter || {}), max_w: +$('#meter-max').value || 8000,
  gas_max: +$('#meter-gas').value || 5, water_max: +$('#meter-water').value || 500,
  ...Object.fromEntries(['net', 'accu', 'zelf', 'gas', 'water'].map(k => [k, $('#mc-' + k).checked])),
  zelf_periode: $('#zelf-periode').value,
  // alleen afwijkende kleuren bewaren, zodat nieuwe standaardkleuren later gewoon doorkomen
  kleuren: Object.fromEntries([...document.querySelectorAll('.mkleur')].map(i => [i.dataset.mk, i.value]).filter(([k, v]) => v.toLowerCase() !== MKLEUR_STD[k]))});
$('#mkleur-std').onclick = () => document.querySelectorAll('.mkleur').forEach(i => { i.value = MKLEUR_STD[i.dataset.mk]; });
function themaTekenen() {
  $('#thema').querySelectorAll('button').forEach(b => b.classList.toggle('actief', b.dataset.v === cfg.uiterlijk.thema));
}
function sceneTekenen() {
  $('#scenekeuze').querySelectorAll('button').forEach(b => b.classList.toggle('actief', b.dataset.v === 'klassiek'));
}
$('#scenekeuze').onclick = e => { const v = e.target.dataset.v; if (v) { cfg.uiterlijk.scene = v; sceneTekenen(); } };
$('#thema').onclick = e => { const v = e.target.dataset.v; if (v) { cfg.uiterlijk.thema = v; themaTekenen(); } };

function stalenTekenen() {
  const u = cfg.uiterlijk;
  let html = Object.entries(ACHTERGRONDEN).map(([k, n]) =>
    `<div class="staal bg-${k} ${u.achtergrond === k ? 'actief' : ''}" data-bg="${k}"><span>${n}</span></div>`).join('');
  if (u.versie) html += `<div class="staal ${u.achtergrond === 'eigen' ? 'actief' : ''}" data-bg="eigen"
      style="background-image:url('/achtergrond?v=${u.versie}')"><span>Eigen foto</span></div>`;
  html += `<div class="staal foto" data-bg="+">+<span>Foto kiezen</span></div>`;
  $('#stalen').innerHTML = html;
  $('#vaag-rij').style.display = u.achtergrond === 'eigen' ? '' : 'none';
}
$('#stalen').onclick = e => {
  const s = e.target.closest('.staal'); if (!s) return;
  if (s.dataset.bg === '+') return $('#foto').click();
  cfg.uiterlijk.achtergrond = s.dataset.bg; stalenTekenen();
};
$('#foto').onchange = async () => {
  const f = $('#foto').files[0]; if (!f) return;
  try {
    const r = await fetch('/api/admin/achtergrond', {method: 'POST', body: f, headers: {'Content-Type': f.type}});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.fout || r.statusText);
    cfg.uiterlijk.achtergrond = 'eigen'; cfg.uiterlijk.versie = d.versie; stalenTekenen();
    melding('#opslaan-melding', 'Foto staat erop. Hij is meteen actief op het dashboard.', true);
  } catch (e) { melding('#opslaan-melding', e.message, false); }
  $('#foto').value = '';
};

async function laden() {
  const d = await api('/api/admin/config');
  cfg = d.config;
  const nw = cfg.netwerk || {}, nm = Object.keys(nw.macs || {}).length, l = nw.laatst;
  $('#netwerk-info').textContent = `Apparaten worden op MAC-adres herkend (${nm} bekend): krijgt er een een nieuw IP-adres, bijvoorbeeld na een stroomstoring, dan zoekt het paneel het binnen een paar minuten vanzelf op.`
    + (l ? ` Laatst bijgewerkt ${new Date(l.tijd * 1000).toLocaleString()}: ${l.wijzigingen.map(w => w[0].split('.').pop().replace(/#\d/, '') + ' ' + w[1] + ' → ' + w[2]).join(', ')}.` : '');
  netwerkLaden();
  $('#instellingen').style.display = '';
  $('#admintabs').hidden = false;
  const st = await api('/api/admin/status');
  wachtwoordTekenen(st.wachtwoord_aan, st.pin_gezet);
  if (!UPD) updateLaden(false);
  PLUGIN_AAN = Object.fromEntries(PLUGINS.map(([id]) => [id, id === 'weer' ? !cfg.bronnen.weer || cfg.bronnen.weer.aan !== false : !!(cfg.bronnen[id] && cfg.bronnen[id].aan)]));
  pluginsTekenen(d.bronnen);
  onderdelenTonen();
  $('#naam').value = cfg.naam;
  $('#lat').value = cfg.locatie.lat; $('#lon').value = cfg.locatie.lon; $('#plaats').value = cfg.locatie.plaats || '';
  I18N.zet(cfg.uiterlijk.taal); taalTekenen(); meterInstTekenen();
  themaTekenen(); stalenTekenen();
  $('#vaag').checked = !!cfg.uiterlijk.vaag;
  $('#tablet').checked = !!cfg.uiterlijk.tablet; $('#hw-energie').checked = !!cfg.uiterlijk.hw_energie;
  $('#neerslag').checked = cfg.uiterlijk.neerslag !== false; $('#hue-schak').checked = cfg.uiterlijk.hue_schakelaars !== false; $('#terug-na').value = String(cfg.uiterlijk.terug_na || 0);
  meldingKeuzeTekenen(); $('#melding-popup').checked = cfg.uiterlijk.melding_popup === true;
  $('#grafiek').value = cfg.uiterlijk.grafiek === 'vandaag' ? 'vandaag' : '24u';
  $('#jaarstart').value = String(cfg.uiterlijk.jaarstart || 1); $('#startdag').value = cfg.uiterlijk.startdag || 1;
  $('#stroomstijl').value = cfg.uiterlijk.stroomstijl === 'lijntjes' ? 'lijntjes' : 'bolletjes';
  $('#agendavolgorde').value = cfg.uiterlijk.agendavolgorde === 'eerst' ? 'eerst' : 'laatst';
  $('#klokplek').value = ['tekening', 'links'].includes(cfg.uiterlijk.klokplek) ? cfg.uiterlijk.klokplek : 'vak';
  $('#weerplek').value = ['vak', 'klok', 'tekening', 'links'].includes(cfg.uiterlijk.weerplek) ? cfg.uiterlijk.weerplek : 'auto';
  const tk = cfg.uiterlijk.tekening || {};
  for (const k of ['auto', 'accu', 'buiten']) $('#tk-' + k).value = tk[k] || 'auto';
  hueKamersVullen();
  sceneTekenen();
  autoTekenen();
  const pr = {aan: true, leverancier: 'anders', opslag_stroom: 0.02, opslag_gas: 0.06, vast_stroom: 0, vast_gas: 0, btw: 21, ...(cfg.bronnen.prijzen || {})};
  api('/api/admin/leveranciers').then(lijst => {
    $('#pr-lev').innerHTML = lijst.map(l => `<option value="${l.id}" data-soort="${l.soort}">${esc(l.naam)}</option>`).join('');
    $('#pr-lev').value = pr.leverancier; prSoort();
  }).catch(() => {});
  $('#pr-os').value = pr.opslag_stroom; $('#pr-og').value = pr.opslag_gas; $('#pr-vs').value = pr.vast_stroom || ''; $('#pr-vg').value = pr.vast_gas || '';
  $('#pr-btw').value = pr.btw; $('#pr-aan').checked = pr.aan !== false;
  { const sp = d.bronnen.prijzen, w = sp && sp.waarden; $('#st-prijzen').innerHTML = statusHtml(sp && {...sp, waarden: w && w.stroom ? {stroom_nu: w.nu, gas_vandaag: w.gas, kwartieren: w.stroom.length} : w}); }
  const hw = cfg.bronnen.homewizard, an = cfg.bronnen.anker;
  $('#hw-host').value = hw.host; $('#hw-water').value = hw.water || '';
  const se = cfg.bronnen.solaredge || {};
  $('#se-host').value = se.host || ''; $('#se-poort').value = se.poort || 1502; $('#se-eenheid').value = se.eenheid || 1;
  $('#an-email').value = an.email; $('#an-land').value = an.land;
  $('#an-int').value = an.interval; $('#an-modbus').value = an.modbus || ''; $('#an-cap').value = an.capaciteit || '';
  $('#an-account').checked = an.account !== false; ankerAccount();
  $('#an-pw').value = ''; $('#an-pw').placeholder = an.password ? 'ingevuld' : 'vereist';
  $('#st-homewizard').innerHTML = statusHtml(d.bronnen.homewizard);
  $('#st-anker').innerHTML = statusHtml(d.bronnen.anker);
  const ax = cfg.bronnen.adax || {};
  $('#ax-account').value = ax.account || ''; $('#ax-int').value = String(ax.interval || 60);
  $('#ax-pw').value = ''; $('#ax-pw').placeholder = ax.password ? 'ingevuld – leeg laten = niet wijzigen' : 'vereist';
  const axs = d.bronnen.adax;
  $('#st-adax').innerHTML = axs ? statusHtml({...axs, waarden: axs.ok ? {kamers: (axs.waarden.kamers || []).map(k => k.naam)} : {}}) : '';
  $('#st-solaredge').innerHTML = statusHtml(d.bronnen.solaredge);
  hueTekenen(d.bronnen.hue);
  tvTekenen(d.bronnen.tv);
  { const n = cfg.bronnen.nas || {}, st = d.bronnen.nas;
    $('#nas-host').value = n.host || ''; $('#nas-poort').value = n.poort || 5000; $('#nas-account').value = n.account || '';
    $('#nas-bmap').value = n.backup_map || ''; $('#nas-bnacht').checked = !!n.backup_nacht; $('#nas-btijd').value = n.backup_tijd || '03:30';
  $('#nas-bvia').value = n.backup_via === 'smb' ? 'smb' : 'filestation';
  $('#nas-bacc').value = n.backup_account || ''; $('#nas-bpw').value = ''; $('#nas-bpw').placeholder = n.backup_password ? 'ingevuld – leeg laten = niet wijzigen' : 'wachtwoord van dit account'; backupStatus(d.backup); backupMappen(false);
    $('#nas-pw').value = ''; $('#nas-pw').placeholder = n.password ? 'ingevuld – leeg laten = niet wijzigen' : 'vereist';
    $('#st-nas').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {model: st.waarden.model, volumes: (st.waarden.volumes || []).length, schijven: (st.waarden.schijven || []).length} : {}}) : ''; }
  tadoTekenen(d.bronnen.tado);
  roborockTekenen(d.bronnen.roborock);
  autoKoppelingTekenen(d.bronnen.auto);
  ezvizTekenen(d.bronnen.ezviz);
  spTekenen(d.bronnen.surepet); pcTekenen(d.bronnen.picnic); dhlTekenen(d.bronnen.dhl); nuTekenen(d.bronnen.nieuws); decoTekenen(d.bronnen.deco); atvTekenen(d.bronnen.appletv); xsTekenen(d.bronnen.xsense); agTekenen(d.bronnen.agenda); zmTekenen(d.bronnen.zeromouse); bbTekenen(d.bronnen.bambu);
  camTekenen(d.bronnen.cameras);
  meterStatus = (d.bronnen.meters && d.bronnen.meters.waarden) || {};
  meters = (cfg.bronnen.meters && cfg.bronnen.meters.lijst || []).map(m => ({...m}));
  metersTekenen();
  { const tp = cfg.bronnen.tapo || {}; $('#tp-account').value = tp.account || ''; $('#tp-pw').value = ''; $('#tp-pw').placeholder = tp.password ? 'ingevuld – leeg laten = niet wijzigen' : 'vereist'; }
  spelers = (cfg.bronnen.sonos && cfg.bronnen.sonos.spelers || []).map(m => ({...m}));
  spelerStatus = (d.bronnen.sonos && d.bronnen.sonos.waarden) || {};
  spelersTekenen();
  wiimLaden(d.bronnen.wiim);
  hkLaden(d.bronnen.hikvision);
  jbLaden(d.bronnen.jablotron);

  $('#koppeling').innerHTML = Object.entries(WAARDEN).map(([k, naam]) =>
    `<div class="rij"><label for="k-${k}">${naam}</label><select id="k-${k}">` +
    `<option value="">Geen</option>` +
    Object.entries(BRONNEN).map(([b, bn]) =>
      `<option value="${b}" ${cfg.koppeling[k] === b ? 'selected' : ''}>${bn}</option>`).join('') +
    `</select></div>`).join('');
  tegelsTekenen();
}

// waar een onderdeel staat als dat niet een eigen vak in de lijst is: [uitleg, plek in de lijst telt mee]
function tegelUitleg(id) {
  const klok = $('#klokplek').value, weer = $('#weerplek').value, aan = x => (cfg.tegels.find(t => t.id === x) || {}).aan;
  if (id === 'klok' && klok !== 'vak' && aan('scene')) return ['Staat in de tekening. Aanpassen: Uiterlijk → Klok op het dashboard', false];
  if (id === 'agenda' && !PLUGIN_AAN.agenda) return ['Zet eerst de plugin Google Agenda aan', false];
  if (id === 'weer' && PLUGIN_AAN.agenda && aan('agenda') && weer !== 'vak')
    return [(['tekening', 'links'].includes(weer) ? 'Staat in de tekening' : 'Staat bij de klok') + '. Aanpassen: Uiterlijk → Weer op het dashboard', false];
  if (id === 'meldingen' && klok === 'vak') return ['Wisselt af met de agenda of het weer zolang de klok in een vak staat', false];
  if (['energie', 'accu', 'apparaten'].includes(id) && $('#tablet').checked) return ['Niet te zien in de tabletweergave', false];
  return ['', true];
}
function tegelsTekenen() {
  if (!cfg) return;
  $('#tegels').innerHTML = cfg.tegels.map((t, i) => { const [uitleg, plek] = tegelUitleg(t.id);
    return `<div class="tegel-rij"><span>${NAMEN[t.id] || t.id}${uitleg ? `<br><small class="sub">${uitleg}</small>` : ''}</span>
       <button type="button" class="knop grijs klein" data-op="${i}" aria-label="omhoog" ${plek ? '' : 'style="visibility:hidden"'}>↑</button>
       <button type="button" class="knop grijs klein" data-neer="${i}" aria-label="omlaag" ${plek ? '' : 'style="visibility:hidden"'}>↓</button>
       <input type="checkbox" class="schakel" data-i="${i}" ${t.aan ? 'checked' : ''}></div>`; }).join('');
  $('#tegels').querySelectorAll('input').forEach(c => c.onchange = () => { cfg.tegels[c.dataset.i].aan = c.checked; tegelsTekenen(); });
  $('#tegels').querySelectorAll('[data-op]').forEach(b => b.onclick = () => schuif(+b.dataset.op, -1));
  $('#tegels').querySelectorAll('[data-neer]').forEach(b => b.onclick = () => schuif(+b.dataset.neer, 1));
}
for (const k of ['#klokplek', '#weerplek', '#tablet']) $(k).addEventListener('change', tegelsTekenen);
function schuif(i, r) {
  const j = i + r; if (j < 0 || j >= cfg.tegels.length) return;
  [cfg.tegels[i], cfg.tegels[j]] = [cfg.tegels[j], cfg.tegels[i]];
  tegelsTekenen();
}

$('#opslaan').onclick = async () => {
  const nieuw = {
    naam: $('#naam').value.trim() || 'Thuis',
    locatie: {plaats: $('#plaats').value.trim(), lat: parseFloat($('#lat').value), lon: parseFloat($('#lon').value)},
    uiterlijk: {meter: meterKeuze(), taal: cfg.uiterlijk.taal || 'nl', thema: cfg.uiterlijk.thema, achtergrond: cfg.uiterlijk.achtergrond, vaag: $('#vaag').checked, tablet: $('#tablet').checked, hw_energie: $('#hw-energie').checked, neerslag: $('#neerslag').checked, terug_na: +$('#terug-na').value || 0, hue_schakelaars: $('#hue-schak').checked, meldingen: meldingKeuze(), melding_popup: $('#melding-popup').checked, grafiek: $('#grafiek').value, stroomstijl: $('#stroomstijl').value, weerplek: $('#weerplek').value, klokplek: $('#klokplek').value, agendavolgorde: $('#agendavolgorde').value, jaarstart: +$('#jaarstart').value || 1, startdag: Math.min(28, Math.max(1, Math.round(+$('#startdag').value || 1))), tekening: {auto: $('#tk-auto').value, accu: $('#tk-accu').value, buiten: $('#tk-buiten').value}, hue_kamers: {woon: $('#hk-woon').value, slaap: $('#hk-slaap').value, was: $('#hk-was').value, buiten: $('#hk-buiten').value}, camera_hoofd: $('#hoofdcam').value, camera_hoofd_aan: cfg.tegels.some(t => t.id === 'camera' && t.aan), scene: 'klassiek', auto: autoKeuze()},
    bronnen: {
      zeromouse: {aan: PLUGIN_AAN.zeromouse, email: $('#zm-email').value.trim(), password: $('#zm-pw').value || '__ingevuld__'},
      bambu: {aan: PLUGIN_AAN.bambu, host: $('#bb-host').value.trim(), serie: $('#bb-serie').value.trim(), toegangscode: $('#bb-code').value.trim() || '__ingevuld__'},
      agenda: {aan: PLUGIN_AAN.agenda, ical: $('#ag-ical').value.trim() || '__ingevuld__'},
      xsense: {aan: PLUGIN_AAN.xsense, email: $('#xs-email').value.trim(), password: $('#xs-pw').value || '__ingevuld__'},
      surepet: {aan: PLUGIN_AAN.surepet, email: $('#sp-email').value.trim(), password: $('#sp-pw').value || '__ingevuld__'},
      dhl: {aan: PLUGIN_AAN.dhl, email: $('#dhl-email').value.trim(), password: $('#dhl-pw').value || '__ingevuld__'},
      nieuws: {aan: PLUGIN_AAN.nieuws, rubriek: $('#nu-rubriek').value},
      deco: {aan: PLUGIN_AAN.deco, host: $('#deco-host').value.trim() || '192.168.2.1', password: $('#deco-pw').value || '__ingevuld__'},
      appletv: {aan: PLUGIN_AAN.appletv},
      picnic: {aan: PLUGIN_AAN.picnic, email: $('#pc-email').value.trim(), password: $('#pc-pw').value || '__ingevuld__'},
      ezviz: {aan: PLUGIN_AAN.ezviz, email: $('#ez-email').value.trim(), verificatiecode: $('#ez-vcode').value || '__ingevuld__', camera: $('#ez-camera').value},
      auto: {aan: PLUGIN_AAN.auto, api_key: $('#au-key').value || '__ingevuld__', vins: $('#au-vin').value.trim().toUpperCase(),
        email: $('#au-email').value.trim(), password: $('#au-pw').value || '__ingevuld__', merk: $('#au-merk').value},
      roborock: {aan: PLUGIN_AAN.roborock, email: $('#rr-email').value.trim(), interval: +$('#rr-int').value || 30,
        // alleen de stofzuigers die nu in de lijst staan bijwerken; de rest (nog niet geladen) houdt zijn keuze
        verborgen: (() => { const vak = [...document.querySelectorAll('#rr-lijst input[data-rr]')], inLijst = new Set(vak.map(i => i.dataset.rr));
          return [...((cfg.bronnen.roborock || {}).verborgen || []).filter(id => !inLijst.has(id)), ...vak.filter(i => !i.checked).map(i => i.dataset.rr)]; })()},
      homewizard: {aan: PLUGIN_AAN.homewizard, host: $('#hw-host').value.trim(), water: $('#hw-water').value.trim()},
      prijzen: {aan: $('#pr-aan').checked, leverancier: $('#pr-lev').value || 'anders', opslag_stroom: +$('#pr-os').value || 0, opslag_gas: +$('#pr-og').value || 0,
        vast_stroom: +$('#pr-vs').value || 0, vast_gas: +$('#pr-vg').value || 0, btw: $('#pr-btw').value === '' ? 21 : +$('#pr-btw').value},
      solaredge: {aan: PLUGIN_AAN.solaredge, host: $('#se-host').value.trim(), poort: +$('#se-poort').value || 1502, eenheid: +$('#se-eenheid').value || 1},
      meters: {aan: PLUGIN_AAN.meters, lijst: meters.filter(m => m.host.trim())},
      tapo: {aan: PLUGIN_AAN.tapo, account: $('#tp-account').value.trim(), password: $('#tp-pw').value || '__ingevuld__'},
      sonos: {aan: PLUGIN_AAN.sonos, spelers: spelers.filter(m => m.host.trim())},
      wiim: {aan: PLUGIN_AAN.wiim, spelers: WIIM.filter(m => m.host.trim())},
      jablotron: {aan: PLUGIN_AAN.jablotron, email: $('#jb-email').value.trim(), password: $('#jb-pw').value || '__ingevuld__',
                  pin: $('#jb-pin').value || '__ingevuld__', interval: +$('#jb-int').value || 60,
                  // zones die nu in de lijst staan bijwerken; de rest (lijst nog niet geladen) houdt zijn keuze
                  verborgen: (() => { const vak = [...document.querySelectorAll('#jb-lijst input[data-jb]')], inLijst = new Set(vak.map(i => i.dataset.jb));
                    return [...((cfg.bronnen.jablotron || {}).verborgen || []).filter(id => !inLijst.has(id)), ...vak.filter(i => !i.checked).map(i => i.dataset.jb)]; })()},
      hikvision: {aan: PLUGIN_AAN.hikvision, gebruiker: $('#hk-gebruiker').value.trim(), password: $('#hk-pw').value || '__ingevuld__',
                  lijst: HKLIJST.filter(a => a.host.trim()).map(a => ({...a, host: a.host.trim(), kanaal: String(a.kanaal || '').trim()}))},
      weer: {aan: PLUGIN_AAN.weer},
      hue: {aan: PLUGIN_AAN.hue, host: $('#hue-host').value.trim()},
      tv: {aan: PLUGIN_AAN.tv, host: $('#tv-host').value.trim(), naam: $('#tv-naam').value.trim()},
      nas: {aan: PLUGIN_AAN.nas, host: $('#nas-host').value.trim(), poort: +$('#nas-poort').value || 5000,
        account: $('#nas-account').value.trim(), password: $('#nas-pw').value || '__ingevuld__',
        backup_map: $('#nas-bmap').value.trim(), backup_nacht: $('#nas-bnacht').checked, backup_tijd: $('#nas-btijd').value || '03:30',
      backup_via: $('#nas-bvia').value, backup_account: $('#nas-bacc').value.trim(), backup_password: $('#nas-bpw').value || '__ingevuld__'},
      tado: {aan: PLUGIN_AAN.tado, interval: +$('#tado-int').value || 900},
      adax: {aan: PLUGIN_AAN.adax, account: $('#ax-account').value.trim(), interval: +$('#ax-int').value || 60,
             password: $('#ax-pw').value || '__ingevuld__'},
      cameras: {aan: PLUGIN_AAN.cameras, gebruiker: $('#cam-gebruiker').value.trim(), password: $('#cam-pw').value || '__ingevuld__', lijst: CAMLIJST},
      anker: {aan: PLUGIN_AAN.anker, account: $('#an-account').checked, email: $('#an-email').value.trim(), modbus: $('#an-modbus').value.trim(), capaciteit: +$('#an-cap').value || null,
              land: $('#an-land').value.trim().toUpperCase() || 'NL',
              interval: parseInt($('#an-int').value) || 60,
              password: $('#an-pw').value || '__ingevuld__'},
    },
    koppeling: Object.fromEntries(Object.keys(WAARDEN).map(k => [k, $('#k-' + k).value])),
    tegels: cfg.tegels,
  };
  try {
    await api('/api/admin/config', {method: 'PUT', body: JSON.stringify(nieuw)});
    melding('#opslaan-melding', 'Bewaard. Bronnen worden opnieuw gestart…', true);
    setTimeout(laden, 4000);
  } catch (e) { melding('#opslaan-melding', e.message, false); }
};
$('#uitloggen').onclick = async () => { await api('/api/admin/logout', {method: 'POST'}); location.reload(); };
// ── pincode voor de instellingen: aan/uit (standaard uit) ──
async function wachtwoordBewaren(body, tekst) {
  try {
    const d = await api('/api/admin/wachtwoord', {method: 'POST', body: JSON.stringify(body)});
    melding('#ww-melding', tekst(d), true); $('#nieuw-ww').value = '';
    wachtwoordTekenen(d.aan, true);
  } catch (e) { melding('#ww-melding', e.message, false); $('#ww-aan').checked = !$('#ww-aan').checked; }
}
function wachtwoordTekenen(aan, gezet) {
  $('#ww-aan').checked = aan;
  $('#uitlog-kaart').hidden = !aan;
  $('#nieuw-ww').placeholder = gezet ? 'leeg = niet wijzigen' : '4 cijfers';
}
$('#ww-aan').onchange = () => wachtwoordBewaren({aan: $('#ww-aan').checked, wachtwoord: $('#nieuw-ww').value},
  d => d.aan ? 'Pincode staat aan. Deze browser blijft ontgrendeld.' : 'Pincode staat uit.');
$('#ww-knop').onclick = () => wachtwoordBewaren({wachtwoord: $('#nieuw-ww').value}, () => 'Pincode bewaard.');

// ── software: nieuwe versie uit de repo ──
let UPD = null, updTimer = null;
async function updateLaden(opnieuw) {
  try { UPD = await api('/api/admin/update' + (opnieuw ? '?opnieuw=1' : '')); } catch (e) { return; }
  updateTekenen();
}
function updateTekenen() {
  const u = UPD, v = u.voortgang, bezig = v && !v.klaar && Date.now() / 1000 - (v.tijd || 0) < 3600;
  let h = `<div class="rij"><span>Versie</span><span class="sub">${esc(u.huidig)}${u.nieuwer ? '' : u.nieuwste ? ' · up-to-date' : ''}</span></div>`;
  if (bezig) {
    h += `<div class="rij"><span><span class="stip ok"></span>Bijwerken naar ${esc(v.versie || u.nieuwste || '')}</span><span class="sub">${esc(v.melding || v.stap)}</span></div>`;
  } else if (u.nieuwer) {
    h += `<div class="rij nieuw"><span><b>Nieuwe versie ${esc(u.nieuwste.replace(/^v/, ''))}</b></span>` +
      (u.updater ? `<button type="button" class="knop klein" id="update-knop">Bijwerken</button>` : '<span class="sub">uitrollen met deploy.sh</span>') + '</div>';
    if (u.notities.length) h += `<div class="notities">${u.notities.map(n => `<p><b>${esc(n.versie)}</b> ${esc(n.tekst)}</p>`).join('')}</div>`;
  }
  // uitslag van de laatste update: gelukt alleen tonen als die over de versie gaat die nu draait (anders is hij oud)
  const oud = v && v.ok && !String(v.versie || v.melding || '').replace(/^.*?v?(\d+\.\d+\.\d+).*$/, '$1').includes(String(u.huidig).replace(/^v/, ''));
  if (v && v.klaar && !bezig && !oud) h += `<div class="rij"><span class="sub">${v.ok ? '<span class="stip ok"></span>' : '<span class="stip bad"></span>'}${esc(v.melding)}</span></div>`;
  if (v && !v.ok && v.klaar && u.log.length) h += `<pre>${esc(u.log.join('\n'))}</pre>`;
  h += `<div class="rij"><span class="sub">${u.fout ? esc(u.fout) : u.gecontroleerd ? 'Gecontroleerd om ' + new Date(u.gecontroleerd * 1000).toLocaleTimeString(I18N.locale(), {hour: '2-digit', minute: '2-digit'}) : ''}</span>
    <button type="button" class="knop grijs klein" id="update-controle">Controleer</button></div>`;
  $('#software').innerHTML = h;
  $('#update-teller').hidden = !(u.nieuwer && !bezig);
  $('#update-controle').onclick = e => { e.target.disabled = true; e.target.textContent = 'Bezig…'; updateLaden(true); };
  const k = $('#update-knop');
  if (k) k.onclick = async () => {
    k.disabled = true;
    try {
      await api('/api/admin/update', {method: 'POST', body: JSON.stringify({versie: u.nieuwste})});
      melding('#update-melding', 'Bijwerken gestart. Het paneel bouwt de nieuwe versie (enkele minuten) en start daarna opnieuw.', true);
      volgUpdate();
    } catch (e) { melding('#update-melding', e.message, false); k.disabled = false; }
  };
  if (bezig) volgUpdate();
}
// tijdens een update elke 5 s kijken; na de herstart is de versie anders → pagina verversen
function volgUpdate() {
  if (updTimer) return;
  const van = UPD.huidig;
  updTimer = setInterval(async () => {
    try {
      const d = await api('/api/admin/update');
      if (d.huidig !== van) { clearInterval(updTimer); location.reload(); return; }
      UPD = d; updateTekenen();
      if (d.voortgang && d.voortgang.klaar) { clearInterval(updTimer); updTimer = null; }
    } catch (e) { /* app herstart: even geduld */ }
  }, 5000);
}
// laden mislukt (bv. server start net opnieuw na bijwerken): melding tonen en vanzelf opnieuw proberen
async function opstarten() {
  let el = document.getElementById('laadfout');
  try {
    await start();
    if (el) el.remove();
  } catch (e) {
    if (!el) { el = document.createElement('div'); el.id = 'laadfout'; el.className = 'voet';
      el.style.cssText = 'margin:12px auto;max-width:640px;padding:10px 14px;border-radius:12px;background:rgba(255,69,58,.12);color:#c9302c';
      document.body.insertBefore(el, document.body.firstChild); }
    el.textContent = 'Gegevens laden lukt niet (' + (e && e.message || e) + '). Opnieuw proberen…';
    setTimeout(opstarten, 3000);
  }
}
opstarten();

// ── losse meters ──
const METERSOORT = {auto: 'Laadpaal / auto', airco: 'Airco', warmtepomp: 'Warmtepomp', stekker: 'Stekker / overig'};
let meters = [], meterStatus = {};
function metersTekenen() {
  $('#meters').innerHTML = meters.map((m, i) => {
    if (m.merk === 'tapo') return '';
    const st = meterStatus[m.id];
    const regel = !m.host ? '' : !st ? 'Nog niet opgehaald – druk op Bewaar' :
      st.ok ? `<span class="stip ok"></span>${st.w ?? '–'} W · ${st.kwh ?? '–'} kWh` : `<span class="stip bad"></span>${esc(st.fout || 'niet bereikbaar')}`;
    return `<div class="meter">
      <input type="text" data-i="${i}" data-k="naam" value="${esc(m.naam || '')}" placeholder="Naam" aria-label="Naam">
      <input type="text" data-i="${i}" data-k="host" value="${esc(m.host || '')}" placeholder="IP-adres" aria-label="IP-adres">
      <select data-i="${i}" data-k="soort" aria-label="Soort">${Object.entries(METERSOORT).map(([k, n]) =>
        `<option value="${k}" ${m.soort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <label class="drempel">Aan vanaf <input type="number" min="0" max="10000" step="5" data-i="${i}" data-k="drempel" value="${m.drempel ?? (m.soort === 'auto' ? 50 : 5)}" aria-label="Aan vanaf (W)"> W</label>
      <button type="button" class="knop grijs klein" data-weg="${i}" aria-label="Verwijder">✕</button>
      ${regel ? `<div class="sub">${regel}</div>` : ''}</div>`;
  }).join('') + `<div class="rij"><button type="button" class="knop grijs klein" id="hw-zoek">Zoek apparaten</button>
    <button type="button" class="knop grijs klein" id="meter-erbij">+ Handmatig</button></div>`;
  $('#hw-zoek').onclick = async e => {
    e.target.textContent = 'Zoeken…'; e.target.disabled = true;
    const p1 = $('#hw-host').value.trim();
    try {
      const d = await api('/api/admin/hw/zoeken');
      const uit = [], nieuw = [];
      let water = '';
      for (const a of d.apparaten || []) {
        if (!a.api) { uit.push(a.host); continue; }
        if (a.type === 'HWE-WTR' && !$('#hw-water').value.trim()) { $('#hw-water').value = water = a.host; continue; }
        if (a.host === p1 || a.type === 'HWE-P1' || a.type === 'HWE-WTR') continue;
        if (meters.some(m => m.host.trim() === a.host)) continue;
        const stekker = a.type === 'HWE-SKT';
        meters.push({id: Math.random().toString(36).slice(2, 8), naam: stekker ? 'Stekker ' + a.host.split('.').pop() : (a.product || 'kWh-meter'),
                     host: a.host, soort: 'stekker'});
        nieuw.push(a.host);
      }
      $('#hw-zoek-melding').innerHTML = (nieuw.length ? `${nieuw.length} nieuw toegevoegd – geef ze een naam en druk op Bewaar. ` : 'Geen nieuwe apparaten met Lokale API. ')
        + (water ? `<br>Watermeter gevonden op ${water}; die staat nu bij HomeWizard P1-meter.` : '')
        + (uit.length ? `<br>Lokale API staat nog <b>uit</b> op ${uit.join(', ')}. Zet hem aan in de HomeWizard-app en zoek opnieuw.` : '');
    } catch (err) { $('#hw-zoek-melding').textContent = 'Zoeken lukt nu niet.'; }
    metersTekenen();
  };
  $('#meters').querySelectorAll('[data-k]').forEach(el => el.oninput = () => { meters[el.dataset.i][el.dataset.k] = el.value; if (el.tagName === 'SELECT') metersTekenen(); });
  $('#meters').querySelectorAll('[data-weg]').forEach(b => b.onclick = () => { meters.splice(+b.dataset.weg, 1); metersTekenen(); });
  tapoTekenen();
  $('#meter-erbij').onclick = () => {
    meters.push({id: Math.random().toString(36).slice(2, 8), naam: '', host: '', soort: 'stekker'}); metersTekenen();
  };
}

// ── Sonos-spelers ──
let spelers = [], spelerStatus = {};
function spelersTekenen() {
  $('#sonos-lijst').innerHTML = spelers.map((m, i) => {
    const st = spelerStatus[m.id];
    const regel = !st ? '' : st.ok ? `<span class="stip ok"></span>${st.speelt ? 'Speelt' : 'Gereed'} · volume ${st.volume}`
      : `<span class="stip bad"></span>${esc(st.fout || 'niet bereikbaar')}`;
    return `<div class="meter" style="grid-template-columns:1.2fr 1fr auto">
      <input type="text" data-i="${i}" data-k="naam" value="${esc(m.naam || '')}" placeholder="Kamer" aria-label="Kamer">
      <input type="text" data-i="${i}" data-k="host" value="${esc(m.host || '')}" placeholder="IP-adres" aria-label="IP-adres">
      <button type="button" class="knop grijs klein" data-weg="${i}" aria-label="Verwijder">✕</button>
      ${regel ? `<div class="sub">${regel}</div>` : ''}</div>`;
  }).join('') + `<div class="rij"><button type="button" class="knop grijs klein" id="sonos-zoek">Zoek spelers</button>
    <button type="button" class="knop grijs klein" id="sonos-erbij">+ Handmatig</button></div>`;
  const l = $('#sonos-lijst');
  l.querySelectorAll('[data-k]').forEach(el => el.oninput = () => { spelers[el.dataset.i][el.dataset.k] = el.value; });
  l.querySelectorAll('[data-weg]').forEach(b => b.onclick = () => { spelers.splice(+b.dataset.weg, 1); spelersTekenen(); });
  $('#sonos-erbij').onclick = () => { spelers.push({id: Math.random().toString(36).slice(2, 8), naam: '', host: ''}); spelersTekenen(); };
  $('#sonos-zoek').onclick = async e => {
    e.target.textContent = 'Zoeken…'; e.target.disabled = true;
    try {
      const r = await fetch('/api/admin/sonos/zoeken'); const d = await r.json();
      for (const s of d.spelers || []) {
        if (!spelers.some(m => m.host.trim() === s.host)) spelers.push({id: Math.random().toString(36).slice(2, 8), naam: s.naam, host: s.host});
      }
    } catch (err) { /* niets gevonden */ }
    spelersTekenen();
  wiimLaden(d.bronnen.wiim);
  hkLaden(d.bronnen.hikvision);
  jbLaden(d.bronnen.jablotron);
  };
}

// ── WiiM-spelers ──
let WIIM = [], wiimStatus = {};
function wiimLaden(st) {
  WIIM = ((cfg.bronnen.wiim || {}).spelers || []).map(m => ({...m}));
  wiimStatus = (st && st.waarden) || {};
  wiimTekenen();
}
function wiimTekenen() {
  $('#wiim-lijst').innerHTML = WIIM.map((m, i) => {
    const st = wiimStatus[m.id];
    const regel = !st ? '' : st.ok ? `<span class="stip ok"></span>${st.speelt ? 'Speelt' : 'Gereed'} · volume ${st.volume}`
      : `<span class="stip bad"></span>${esc(st.fout || 'niet bereikbaar')}`;
    return `<div class="meter" style="grid-template-columns:1.2fr 1fr auto">
      <input type="text" data-i="${i}" data-k="naam" value="${esc(m.naam || '')}" placeholder="Kamer" aria-label="Kamer">
      <input type="text" data-i="${i}" data-k="host" value="${esc(m.host || '')}" placeholder="IP-adres" aria-label="IP-adres">
      <button type="button" class="knop grijs klein" data-weg="${i}" aria-label="Verwijder">✕</button>
      ${regel ? `<div class="sub">${regel}</div>` : ''}</div>`;
  }).join('') + `<div class="rij"><button type="button" class="knop grijs klein" id="wiim-zoek">Zoek spelers</button>
    <button type="button" class="knop grijs klein" id="wiim-erbij">+ Handmatig</button></div>`;
  const l = $('#wiim-lijst');
  l.querySelectorAll('[data-k]').forEach(el => el.oninput = () => { WIIM[el.dataset.i][el.dataset.k] = el.value; });
  l.querySelectorAll('[data-weg]').forEach(b => b.onclick = () => { WIIM.splice(+b.dataset.weg, 1); wiimTekenen(); });
  $('#wiim-erbij').onclick = () => { WIIM.push({id: 'w' + Math.random().toString(36).slice(2, 7), naam: '', host: ''}); wiimTekenen(); };
  $('#wiim-zoek').onclick = async e => {
    e.target.textContent = 'Zoeken…'; e.target.disabled = true;
    try {
      const d = await api('/api/admin/wiim/zoeken');
      for (const s of d.spelers || []) {
        if (!WIIM.some(m => m.host.trim() === s.host)) WIIM.push({id: 'w' + Math.random().toString(36).slice(2, 7), naam: s.naam, host: s.host});
      }
    } catch (err) { /* niets gevonden */ }
    wiimTekenen();
  };
}

// ── Jablotron (MyJABLOTRON-cloud) ──
function jbLaden(st) {
  const j = cfg.bronnen.jablotron || {};
  $('#jb-email').value = j.email || ''; $('#jb-int').value = String(j.interval || 60);
  $('#jb-pw').value = ''; $('#jb-pw').placeholder = j.password ? 'ingevuld – leeg laten = niet wijzigen' : 'vereist';
  $('#jb-pin').value = ''; $('#jb-pin').placeholder = j.pin ? 'ingevuld – leeg laten = niet wijzigen' : 'nodig om te schakelen';
  $('#st-jb').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {schakelaars: (st.waarden.schakelaars || []).map(p => p.naam)} : {}}) : '';
  // per zone (sectie): tonen op het dashboard of niet
  const verborgen = new Set(j.verborgen || []), zones = (st && st.waarden && st.waarden.secties) || [];
  $('#jb-lijst').innerHTML = zones.length ? '<div class="rij"><span class="sub">Zones op het dashboard</span></div>' + zones.map(z => `<div class="rij"><span>${esc(z.naam)}${z.systeem ? `<span class="sub"> · ${esc(z.systeem)}</span>` : ''}</span><input type="checkbox" class="schakel" data-jb="${esc(z.id)}" ${verborgen.has(z.id) ? '' : 'checked'} aria-label="${esc(z.naam)} op het dashboard"></div>`).join('') : '';
}

// ── Hikvision (ISAPI) ──
let HKLIJST = [], hkStatus = {};
function hkLaden(st) {
  const h = cfg.bronnen.hikvision || {};
  $('#hk-gebruiker').value = h.gebruiker || '';
  $('#hk-pw').value = ''; $('#hk-pw').placeholder = h.password ? 'ingevuld – leeg laten = niet wijzigen' : 'vereist';
  HKLIJST = (h.lijst || []).map(a => ({...a}));
  hkStatus = (st && st.waarden && st.waarden.cams) || {};
  $('#st-hk').innerHTML = st ? statusHtml({...st, waarden: {}}) : '';
  hkTekenen();
}
function hkTekenen() {
  $('#hk-lijst').innerHTML = HKLIJST.map((a, i) => {
    const eigen = Object.entries(hkStatus).filter(([cid]) => cid === 'hk-' + a.id || cid.startsWith('hk-' + a.id + '-'));
    const regel = eigen.map(([, s]) => `<div class="sub"><span class="stip ${s.ok ? 'ok' : 'bad'}"></span>${esc(s.naam)}${s.ok ? '' : ': ' + esc(s.fout || 'geen beeld')}</div>`).join('');
    return `<div class="meter" style="grid-template-columns:1.2fr 1fr .6fr auto">
      <input type="text" data-i="${i}" data-k="naam" value="${esc(a.naam || '')}" placeholder="Naam" aria-label="Naam">
      <input type="text" data-i="${i}" data-k="host" value="${esc(a.host || '')}" placeholder="IP-adres" aria-label="IP-adres">
      <input type="text" data-i="${i}" data-k="kanaal" value="${esc(a.kanaal || '')}" placeholder="alle" inputmode="numeric" aria-label="Kanaal">
      <button type="button" class="knop grijs klein" data-weg="${i}" aria-label="Verwijder">✕</button>${regel}</div>`;
  }).join('') + `<div class="rij"><span class="sub">Naam · IP-adres · kanaal (leeg = alle kanalen van een recorder)</span>
    <button type="button" class="knop grijs klein" id="hk-erbij">+ Toevoegen</button></div>`;
  const l = $('#hk-lijst');
  l.querySelectorAll('[data-k]').forEach(el => el.oninput = () => { HKLIJST[el.dataset.i][el.dataset.k] = el.value; });
  l.querySelectorAll('[data-weg]').forEach(b => b.onclick = () => { HKLIJST.splice(+b.dataset.weg, 1); hkTekenen(); });
  $('#hk-erbij').onclick = () => { HKLIJST.push({id: Math.random().toString(36).slice(2, 8), naam: '', host: '', kanaal: '', aan: true}); hkTekenen(); };
}

// ── Philips Hue ──
function hueTekenen(st) {
  const h = cfg.bronnen.hue || {};
  $('#hue-host').value = h.host || '';
  $('#hue-gekoppeld').innerHTML = h.sleutel ? '<span class="stip ok"></span>Gekoppeld' : 'Nog niet gekoppeld';
  $('#st-hue').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {lampen: st.waarden.aantal, aan: st.waarden.aan} : {}}) : '';
}
$('#hue-zoek').onclick = async e => {
  e.target.textContent = 'Zoeken…'; e.target.disabled = true;
  try {
    const d = await api('/api/admin/hue/zoeken'), b = d.bridges || [];
    if (b.length) $('#hue-host').value = b[0].host;
    $('#hue-melding').textContent = b.length ? `Gevonden: ${b.map(x => `${x.naam} (${x.host})`).join(', ')}` : 'Geen bridge gevonden.';
  } catch (err) { $('#hue-melding').textContent = 'Zoeken lukt nu niet.'; }
  e.target.textContent = 'Zoek bridge'; e.target.disabled = false;
};
$('#hue-koppel').onclick = async e => {
  e.target.disabled = true;
  $('#hue-melding').textContent = 'Druk nu op de knop op de bridge… (30 s)';
  try {
    await api('/api/admin/hue/koppelen', {method: 'POST', body: JSON.stringify({host: $('#hue-host').value.trim()})});
    $('#hue-melding').textContent = 'Gekoppeld! De lampen staan op de pagina Hue.';
    setTimeout(laden, 3000);
  } catch (err) { $('#hue-melding').textContent = err.message; }
  e.target.disabled = false;
};


// ── Philips TV: koppelen met de pincode die de tv laat zien ──
function tvTekenen(st) {
  const t = cfg.bronnen.tv || {};
  $('#tv-host').value = t.host || ''; $('#tv-naam').value = t.naam || '';
  $('#tv-gekoppeld').innerHTML = t.sleutel ? '<span class="stip ok"></span>Gekoppeld' : 'Nog niet gekoppeld';
  $('#tv-pinrij').hidden = true;
  $('#st-tv').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {stand: st.waarden.stand, app: st.waarden.app || '–'} : {}}) : '';
}
// back-up van het paneel
function backupStatus(b) {
  const el = $('#nas-bstatus'); if (!el) return;
  if (!b) { el.textContent = 'Nog geen back-up naar de NAS gemaakt.'; return; }
  const t = new Date(b.t * 1000).toLocaleString('nl-NL', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  el.textContent = b.ok ? `Laatste back-up ${t}` : `Back-up ${t} mislukt: ${b.fout || 'onbekend'}`;
  el.title = b.ok ? `Laatste back-up ${t}: ${b.bestand} (${Math.round((b.grootte || 0) / 1000)} kB)` : '';
}
// NAS-gegevens tonen en de gedeelde mappen in de keuzelijst zetten
async function backupMappen(open) {
  try {
    const d = await api('/api/admin/backup/mappen');
    $('#bk-nas').textContent = d.host ? (d.eigen ? `${d.account} op ${d.host} · eigen back-upaccount${d.melding ? ' · ' + d.melding : (d.mappen || []).length ? ' · verbonden' : ''}`
      : `${d.account || '?'} op ${d.host} · ${d.ok ? 'verbonden' : d.aan ? 'niet verbonden' + (d.fout ? ': ' + d.fout : '') : 'plugin staat uit'} · account van Plugin-instellingen → Synology NAS`)
      : 'Nog geen NAS ingesteld: zet de plugin Synology NAS aan en vul daar IP-adres, account en wachtwoord in';
    const l = d.mappen || [];
    $('#bk-mappen').innerHTML = l.map(m => `<option value="${esc(m.pad)}/wandpaneel">${m.schrijven === false ? 'alleen lezen' : ''}</option>`).join('');
    if (open) $('#nas-bstatus').textContent = d.melding ? d.melding
      : l.length ? 'Gedeelde mappen: ' + l.map(m => m.pad + (m.schrijven === false ? ' (alleen lezen)' : '')).join(', ') + '. Tik in het veld om er een te kiezen.' : 'Geen gedeelde mappen gevonden voor dit account.';
    if (open && l.length) $('#nas-bmap').focus();
  } catch (e) { if (open) $('#nas-bstatus').textContent = 'Mappen ophalen lukt niet: ' + e.message; }
}
$('#bk-zoek').onclick = () => backupMappen(true);
$('#nas-bnu').onclick = async e => {
  if (!$('#nas-bmap').value.trim()) { $('#nas-bstatus').textContent = 'Kies eerst een map op de NAS (knop Mappen).'; return; }
  e.target.disabled = true; $('#nas-bstatus').textContent = 'Back-up maken…';
  try { backupStatus(await api('/api/admin/backup/nas', {method: 'POST', body: JSON.stringify({map: $('#nas-bmap').value, nacht: $('#nas-bnacht').checked, tijd: $('#nas-btijd').value, via: $('#nas-bvia').value, account: $('#nas-bacc').value, password: $('#nas-bpw').value})})); }
  catch (err) { $('#nas-bstatus').textContent = 'Mislukt: ' + err.message; }
  e.target.disabled = false;
};
$('#nas-bdown').onclick = () => { location.href = '/api/admin/backup'; };
// verbruik dit (contract)jaar per kWh-meter en stekker zelf invullen (bv. uit de HomeWizard-app)
$('#jv-open').onclick = async () => {
  const box = $('#jv-lijst'); if (!box.hidden) { box.hidden = true; return; }
  const st = await (await fetch('/api/state')).json();
  const ms = (st.meters || []).filter(m => m.ok && m.kwh != null);
  box.innerHTML = ms.map(m => `<div class="rij"><label for="jv-${esc(m.id)}">${esc(m.naam)}<br><small class="sub">nu ${m.jaar ? String(m.jaar.kwh).replace('.', ',') + ' kWh' + (m.jaar.volledig ? '' : ' (sinds ' + m.jaar.vanaf.slice(8) + '-' + m.jaar.vanaf.slice(5, 7) + ')') : 'onbekend'}</small></label><input type="number" min="0" step="0.1" id="jv-${esc(m.id)}" data-jv="${esc(m.id)}" placeholder="kWh"></div>`).join('')
    + `<div class="rij"><span class="sub" id="jv-melding">Vul alleen in wat je weet; leeg laten = niets veranderen.</span><button type="button" class="knop klein" id="jv-zet">Zet verbruik</button></div>`;
  box.hidden = false;
  $('#jv-zet').onclick = async () => {
    const body = {}; box.querySelectorAll('[data-jv]').forEach(i => { if (i.value !== '') body[i.dataset.jv] = +i.value; });
    if (!Object.keys(body).length) return;
    try { await api('/api/admin/jaarverbruik', {method: 'PUT', body: JSON.stringify(body)}); box.hidden = true; $('#jv-open').click(); }
    catch (e) { $('#jv-melding').textContent = 'Opslaan lukt niet: ' + e.message; }
  };
};
// Anker: account aan/uit (velden verbergen) en accu's zoeken via Modbus
function ankerAccount() { document.querySelectorAll('.an-acc').forEach(el => el.style.display = $('#an-account').checked ? '' : 'none'); }
$('#an-account').onchange = ankerAccount;
$('#an-zoek').onclick = async e => {
  e.target.textContent = 'Zoeken…'; e.target.disabled = true; $('#an-melding').textContent = 'Netwerk doorzoeken (± 10 s)…';
  try {
    const l = (await api('/api/admin/anker/zoeken')).accus || [];
    if (l.length) $('#an-modbus').value = l.map(x => x.host).join(', ');
    $('#an-melding').textContent = l.length
      ? `Gevonden: ${l.map(x => `${x.host} (${x.soc} %, ${x.modus})`).join(', ')}. Tik op Bewaar.`
      : 'Geen accu gevonden. Staat Modbus TCP aan in de Anker-app (apparaat → instellingen → Three-Party Control)?';
  } catch (err) { $('#an-melding').textContent = 'Zoeken lukt nu niet.'; }
  e.target.textContent = 'Zoek accu'; e.target.disabled = false;
};
$('#tv-zoek').onclick = async e => {
  e.target.textContent = 'Zoeken…'; e.target.disabled = true;
  try {
    const d = await api('/api/admin/tv/zoeken'), l = d.tvs || [];
    if (l.length) $('#tv-host').value = l[0].host;
    $('#tv-melding').textContent = l.length ? `Gevonden: ${l.map(x => `${x.naam} (${x.host})`).join(', ')}` : 'Geen Philips-tv gevonden. Staat hij aan?';
  } catch (err) { $('#tv-melding').textContent = 'Zoeken lukt nu niet.'; }
  e.target.textContent = 'Zoek tv'; e.target.disabled = false;
};
$('#tv-koppel').onclick = async e => {
  e.target.disabled = true;
  try {
    await api('/api/admin/tv/start', {method: 'POST', body: JSON.stringify({host: $('#tv-host').value.trim()})});
    $('#tv-pinrij').hidden = false; $('#tv-pin').value = ''; $('#tv-pin').focus();
    $('#tv-melding').textContent = 'Er staat nu een pincode op de tv. Typ die hieronder in (binnen een minuut).';
  } catch (err) { $('#tv-melding').textContent = err.message; }
  e.target.disabled = false;
};
$('#tv-pinok').onclick = async e => {
  e.target.disabled = true;
  try {
    await api('/api/admin/tv/pin', {method: 'POST', body: JSON.stringify({pin: $('#tv-pin').value.trim()})});
    $('#tv-pinrij').hidden = true; $('#tv-pin').value = '';
    $('#tv-melding').textContent = 'Gekoppeld! De tv staat bij Overig en verschijnt in het huis als hij aan staat.';
    setTimeout(laden, 3000);
  } catch (err) { $('#tv-melding').textContent = err.message; }
  e.target.disabled = false;
};

// ── welke Hue-kamer de lampen in de tekening volgen ──
async function hueKamersVullen() {
  let kamers = [];
  let camlijst = [];
  try { const st = await fetch('/api/state').then(r => r.json()); kamers = (st.hue && st.hue.kamers) || []; camlijst = (st.cameras && st.cameras.lijst) || []; } catch (e) {}
  const keuze = cfg.uiterlijk.hue_kamers || {};
  for (const plek of ['woon', 'slaap', 'was', 'buiten']) {
    const sel = $('#hk-' + plek), w = keuze[plek] || '';
    sel.innerHTML = `<option value="">Automatisch (op naam)</option><option value="geen">${plek === 'buiten' ? "Niet volgen ('s avonds aan)" : 'Niet volgen (altijd aan)'}</option>` +
      kamers.filter(k => k.id !== '0').map(k => `<option value="${esc(k.id)}">${esc(k.naam)}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === w) ? w : '';
  }
  const hc = $('#hoofdcam'), cams = camlijst;
  hc.innerHTML = cams.map(c => `<option value="${esc(c.id)}">${esc(c.naam || c.host)}</option>`).join('');
  if (cams.some(c => c.id === cfg.uiterlijk.camera_hoofd)) hc.value = cfg.uiterlijk.camera_hoofd;
  hc.disabled = !cams.length;
  if (!cams.length) hc.innerHTML = '<option value="">Geen camera\'s gekoppeld</option>';
}

// ── camera's (ONVIF) ──
let CAMLIJST = [];
function camTekenen(st) {
  const c = cfg.bronnen.cameras || {};
  $('#cam-gebruiker').value = c.gebruiker || '';
  $('#cam-pw').placeholder = c.password ? 'ingevuld – leeg laten = niet wijzigen' : 'vereist';
  CAMLIJST = JSON.parse(JSON.stringify(c.lijst || []));
  camLijstTekenen();
  const cams = (st && st.waarden && st.waarden.cams) || {};
  $('#st-cam').innerHTML = st ? statusHtml({...st, waarden: {}}) + Object.values(cams).filter(x => !x.ok).map(x => `<div class="sub">${esc(x.naam)}: ${esc(x.fout || '')}</div>`).join('') : '';
}
function camLijstTekenen() {
  $('#cam-lijst').innerHTML = CAMLIJST.map((c, i) => `<div class="rij"><input type="checkbox" class="schakel" data-ci="${i}" ${c.aan !== false ? 'checked' : ''} aria-label="Gebruiken">
    <input type="text" data-cn="${i}" value="${esc(c.naam || '')}" style="flex:1;margin:0 10px" aria-label="Naam"><span class="sub">${esc(c.host)}${c.model ? ' · ' + esc(c.model) : ''}</span></div>`).join('');
}
$('#cam-lijst').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.ci) CAMLIJST[+t.dataset.ci].aan = t.checked;
  if (t.dataset.cn) CAMLIJST[+t.dataset.cn].naam = t.value;
});
$('#cam-zoek').onclick = async e => {
  e.target.textContent = 'Zoeken…'; e.target.disabled = true;
  try {
    const d = await api('/api/admin/camera/zoeken'), nieuw = (d.cameras || []).filter(g => !CAMLIJST.some(c => c.host === g.host));
    nieuw.forEach(g => CAMLIJST.push({id: g.host.replace(/\./g, '-'), host: g.host, naam: g.naam, model: g.model, aan: true}));
    camLijstTekenen();
    $('#cam-melding').textContent = d.cameras.length ? `${d.cameras.length} camera's gevonden${nieuw.length ? `, ${nieuw.length} nieuw` : ''}. Vergeet niet op Opslaan te drukken.` : 'Geen camera\'s gevonden.';
  } catch (err) { $('#cam-melding').textContent = 'Zoeken lukt nu niet.'; }
  e.target.textContent = 'Zoek camera\'s'; e.target.disabled = false;
};
// ── ZeroMOUSE en Bambu Lab ──
function zmTekenen(st) {
  const e = cfg.bronnen.zeromouse || {};
  $('#zm-email').value = e.email || ''; $('#zm-pw').value = ''; $('#zm-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  $('#st-zm').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {luik: (st.waarden.luiken || []).join(', '), passages: (st.waarden.passages || []).length} : {}}) : '';
}
function bbTekenen(st) {
  const e = cfg.bronnen.bambu || {};
  $('#bb-host').value = e.host || ''; $('#bb-serie').value = e.serie || ''; $('#bb-code').value = ''; $('#bb-code').placeholder = e.toegangscode ? 'ingevuld' : 'vereist';
  $('#st-bb').innerHTML = st ? statusHtml({...st, waarden: st.ok && st.waarden.code ? {printer: st.waarden.naam, status: st.waarden.toestand} : {}}) : '';
}
// ── Google Agenda: geheim iCal-adres (wordt niet teruggestuurd naar de browser) ──
function agTekenen(st) {
  const e = cfg.bronnen.agenda || {};
  $('#ag-ical').value = ''; $('#ag-ical').placeholder = e.ical ? 'ingevuld (leeg laten = houden)' : 'https://calendar.google.com/calendar/ical/…/basic.ics';
  $('#st-ag').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {afspraken: (st.waarden.items || []).length + ' in de komende 60 dagen'} : {}}) : '';
}
// ── Sure Petcare: account; inloggen gebeurt op de server bij het bewaren ──
function spTekenen(st) {
  const e = cfg.bronnen.surepet || {};
  $('#sp-email').value = e.email || ''; $('#sp-pw').value = ''; $('#sp-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  $('#st-sp').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {huisdieren: (st.waarden.dieren || []).map(p => p.naam + (p.binnen === true ? ' (binnen)' : p.binnen === false ? ' (buiten)' : '')), apparaten: (st.waarden.luiken || []).map(l => l.naam + (l.accu != null ? ' · accu ' + l.accu + ' %' : ''))} : {}}) : '';
}
function nuTekenen(st) {
  const e = cfg.bronnen.nieuws || {};
  $('#nu-rubriek').value = e.rubriek || 'Algemeen';
  $('#st-nu').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {rubriek: st.waarden.rubriek, berichten: (st.waarden.berichten || []).length + ', laatste: ' + ((st.waarden.berichten || [])[0] || {}).titel} : {}}) : '';
}
// ── TP-Link Deco: beheerwachtwoord (alleen lezen: Deco's, topologie, extern IP) ──
function decoTekenen(st) {
  const e = cfg.bronnen.deco || {};
  $('#deco-host').value = e.host || '192.168.2.1'; $('#deco-pw').value = ''; $('#deco-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  const w = st && st.ok ? st.waarden : {};
  $('#st-deco').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {internet: w.internet === false ? 'geen verbinding' : 'werkt', deco: (w.decos || []).map(m => m.naam + (m.online ? '' : ' (offline)')), 'extern IP': w.extern_ip || '–'} : {}}) : '';
}// ── Apple TV: zoeken en koppelen (twee codes op het tv-scherm: AirPlay en Companion) ──
function atvTekenen(st) {
  const e = cfg.bronnen.appletv || {};
  $('#atv-gekoppeld').textContent = e.sleutels ? 'Gekoppeld' + (e.naam ? ' met ' + e.naam : '') + (e.host ? ' (' + e.host + ')' : '') : 'Nog niet gekoppeld';
  $('#st-atv').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {stand: st.waarden.aan === false ? 'uit' : [st.waarden.app, st.waarden.titel].filter(Boolean).join(' · ') || 'aan'} : {}}) : '';
}
$('#atv-zoek').onclick = async e => {
  e.target.disabled = true; melding('#atv-melding', 'Zoeken…', true);
  try {
    const d = await api('/api/admin/appletv/zoeken', {method: 'POST', body: '{}'});
    $('#atv-keuze').innerHTML = (d.tvs || []).map(t => `<option value="${esc(t.host)}" data-naam="${esc(t.naam)}">${esc(t.naam)} · ${esc(t.model)} · ${esc(t.host)}</option>`).join('');
    $('#atv-keuzerij').hidden = !(d.tvs || []).length;
    melding('#atv-melding', (d.tvs || []).length ? 'Kies de Apple TV en tik op Koppelen. Zet de tv aan, de code verschijnt op het scherm.' : 'Geen Apple TV gevonden.', true);
  } catch (err) { melding('#atv-melding', err.message, false); }
  e.target.disabled = false;
};
async function atvStap(body, knop) {
  knop.disabled = true; melding('#atv-melding', 'Bezig…', true);
  try {
    const d = await api('/api/admin/appletv/koppel', {method: 'POST', body: JSON.stringify(body)});
    if (d.stap === 'pin') { $('#atv-pinrij').hidden = false; $('#atv-pin').value = ''; $('#atv-pin').focus();
      melding('#atv-melding', d.ronde === 1 ? 'Stap 1 van 2: vul de code in die nu op de tv staat.' : 'Stap 2 van 2: er staat een nieuwe code op de tv; vul die in.', true); }
    else if (d.stap === 'ok') { $('#atv-pinrij').hidden = true; melding('#atv-melding', 'Gekoppeld. Hij staat bij Overig.', true);
      cfg.bronnen.appletv = {...(cfg.bronnen.appletv || {}), sleutels: '__ingevuld__'}; atvTekenen(null); }
  } catch (err) { melding('#atv-melding', err.message, false); $('#atv-pinrij').hidden = true; }
  knop.disabled = false;
}
$('#atv-koppel').onclick = e => { const o = $('#atv-keuze').selectedOptions[0]; if (o) { cfg.bronnen.appletv = {...(cfg.bronnen.appletv || {}), host: o.value, naam: o.dataset.naam}; atvStap({host: o.value, naam: o.dataset.naam}, e.target); } };
$('#atv-pinknop').onclick = e => atvStap({pin: $('#atv-pin').value.trim()}, e.target);
function dhlTekenen(st) {
  const e = cfg.bronnen.dhl || {};
  $('#dhl-email').value = e.email || ''; $('#dhl-pw').value = ''; $('#dhl-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  $('#st-dhl').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {pakketten: (st.waarden.pakketten || []).map(x => (x.afzender || x.id) + ' · ' + x.stand)} : {}}) : '';
}
function pcTekenen(st) {
  const e = cfg.bronnen.picnic || {};
  $('#pc-email').value = e.email || ''; $('#pc-pw').value = ''; $('#pc-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  $('#pc-ingelogd').textContent = e.token ? 'Ingelogd' : 'Nog niet ingelogd';
  $('#pc-uit').hidden = !e.token;
  const tijd = t => t ? new Date(t * 1000).toLocaleString('nl-NL', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '';
  $('#st-pc').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {bezorgingen: (st.waarden.bezorgingen || []).map(b => tijd(b.van) + (b.tot ? '–' + new Date(b.tot * 1000).toLocaleTimeString('nl-NL', {hour: '2-digit', minute: '2-digit'}) : '') + (b.eta_van ? ' · verwacht ' + new Date(b.eta_van * 1000).toLocaleTimeString('nl-NL', {hour: '2-digit', minute: '2-digit'}) : ''))} : {}}) : '';
}
async function pcStap(body, knop) {
  knop.disabled = true; melding('#pc-melding', 'Bezig…', true);
  try {
    const d = await api('/api/admin/picnic', {method: 'POST', body: JSON.stringify(body)});
    if (d.stap === 'code') { $('#pc-coderij').hidden = false; $('#pc-code').value = ''; $('#pc-code').focus(); melding('#pc-melding', 'Picnic heeft een sms-code gestuurd. Vul hem hieronder in.', true); }
    else if (d.stap === 'ok') { $('#pc-coderij').hidden = true; melding('#pc-melding', 'Ingelogd. De bezorgingen verschijnen zo.', true); cfg.bronnen.picnic = {...(cfg.bronnen.picnic || {}), token: '__ingevuld__'}; $('#pc-ingelogd').textContent = 'Ingelogd'; $('#pc-uit').hidden = false; $('#pc-pw').value = ''; }
    else if (d.stap === 'uit') { melding('#pc-melding', 'Uitgelogd.', true); cfg.bronnen.picnic = {...(cfg.bronnen.picnic || {}), token: ''}; $('#pc-ingelogd').textContent = 'Nog niet ingelogd'; $('#pc-uit').hidden = true; }
  } catch (err) { melding('#pc-melding', err.message, false); }
  knop.disabled = false;
}
$('#pc-in').onclick = e => pcStap({email: $('#pc-email').value.trim(), password: $('#pc-pw').value || '__ingevuld__'}, e.target);
$('#pc-codeknop').onclick = e => pcStap({code: $('#pc-code').value.trim()}, e.target);
$('#pc-uit').onclick = e => { if (confirm('Uitloggen bij Picnic?')) pcStap({uit: true}, e.target); };
function xsTekenen(st) {
  const e = cfg.bronnen.xsense || {};
  $('#xs-email').value = e.email || ''; $('#xs-pw').value = ''; $('#xs-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  $('#st-xs').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {basisstations: (st.waarden.stations || []).map(x => x.naam + (x.online ? '' : ' (offline)')),
    melders: (st.waarden.melders || []).map(m => m.naam + ' · ' + m.soortnaam + (m.batterij != null ? ' · batterij ' + m.batterij + ' %' : '') + (m.online ? '' : ' · offline'))} : {}}) : '';
}
// ── EZVIZ: inloggen in stappen (wachtwoord → eventueel plaatje → eventueel code) ──
function ezvizTekenen(st) {
  const e = cfg.bronnen.ezviz || {};
  $('#ez-email').value = e.email || ''; $('#ez-pw').value = ''; $('#ez-pw').placeholder = e.password ? 'ingevuld' : 'vereist';
  $('#ez-vcode').value = ''; $('#ez-vcode').placeholder = e.verificatiecode ? 'ingevuld' : "alleen bij versleutelde foto's";
  const cams = (cfg.bronnen.cameras && cfg.bronnen.cameras.lijst) || [];
  $('#ez-camera').innerHTML = `<option value="">Automatisch (camera met "voordeur" in de naam)</option><option value="geen">Deurbel zelf (foto van de deurbel)</option>`
    + cams.map(c => `<option value="${esc(c.id)}">${esc(c.naam || c.id)}</option>`).join('');
  $('#ez-camera').value = e.camera || '';
  $('#ez-gekoppeld').innerHTML = e.token ? '<span class="stip ok"></span>Ingelogd' : 'Nog niet ingelogd';
  $('#st-ez').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {apparaten: (st.waarden.apparaten || []).map(a => a.naam + (a.online ? '' : ' (offline)')), push: st.waarden.push ? 'aan' : 'uit ' + (st.waarden.push_fout || ''), soorten: st.waarden.soorten} : {}}) : '';
}
async function ezStap(body) {
  try {
    $('#ez-melding').textContent = 'Bezig…';
    const d = await api('/api/admin/ezviz/login', {method: 'POST', body: JSON.stringify(body)});
    $('#ez-captcharij').style.display = d.stap === 'captcha' ? '' : 'none';
    $('#ez-coderij').style.display = d.stap === 'code' ? '' : 'none';
    if (d.stap === 'captcha') { $('#ez-captcha').src = d.afbeelding; $('#ez-captchatekst').value = ''; $('#ez-captchatekst').focus(); $('#ez-melding').textContent = 'EZVIZ vraagt om de tekens uit het plaatje.'; }
    else if (d.stap === 'code') { $('#ez-code').value = ''; $('#ez-code').focus(); $('#ez-melding').textContent = 'EZVIZ heeft een code gestuurd (sms of e-mail). Vul die in.'; }
    else { $('#ez-melding').textContent = 'Ingelogd! De deurbel staat op de pagina Beveiliging.'; setTimeout(laden, 4000); }
  } catch (err) { $('#ez-melding').textContent = err.message; }
}
$('#ez-login').onclick = () => ezStap({email: $('#ez-email').value.trim(), password: $('#ez-pw').value});
$('#ez-captchaknop').onclick = () => ezStap({captcha: $('#ez-captchatekst').value.trim()});
$('#ez-codeknop').onclick = () => ezStap({code: $('#ez-code').value.trim()});
$('#ez-test').onclick = async () => {
  try { await api('/api/admin/ezviz/test', {method: 'POST', body: '{}'}); $('#ez-melding').textContent = 'Testmelding verstuurd: kijk op het dashboard.'; }
  catch (err) { $('#ez-melding').textContent = err.message; }
};

// ── Skoda / Volkswagen: accu van de auto ──
function autoKoppelingTekenen(st) {
  const a = cfg.bronnen.auto || {};
  $('#au-vin').value = a.vins || ''; $('#au-email').value = a.email || ''; $('#au-merk').value = a.merk || 'VOLKSWAGEN_PASSENGER_CARS';
  $('#au-key').value = ''; $('#au-key').placeholder = a.api_key ? 'ingevuld – leeg laten = niet wijzigen' : 'uit de MyŠkoda-app';
  $('#au-pw').value = ''; $('#au-pw').placeholder = a.password ? 'ingevuld – leeg laten = niet wijzigen' : 'Volkswagen ID';
  $('#st-auto').innerHTML = (st && st.ok && st.waarden.meldingen ? `<div class="voet">${esc(st.waarden.meldingen)}</div>` : '') + (st ? statusHtml({...st, waarden: st.ok ? {autos: (st.waarden.autos || []).map(v => v.naam + (v.soc != null ? ' · ' + v.soc + ' %' : ''))} : {}}) : '');
}

// ── Roborock: inloggen met een code per e-mail ──
function roborockTekenen(st) {
  const r = cfg.bronnen.roborock || {};
  $('#rr-email').value = r.email || ''; $('#rr-int').value = String(r.interval || 30);
  $('#rr-gekoppeld').innerHTML = r.sessie ? '<span class="stip ok"></span>Ingelogd' : 'Nog niet ingelogd';
  // per stofzuiger: tonen op het dashboard of niet
  const verborgen = new Set(r.verborgen || []), lijst = (st && st.waarden && st.waarden.stofzuigers) || [];
  $('#rr-lijst').innerHTML = lijst.map(v => `<div class="rij"><span>${esc(v.naam)}<span class="sub"> · ${esc(v.toestand || (v.online ? 'online' : 'offline'))}</span></span><input type="checkbox" class="schakel" data-rr="${esc(v.id)}" ${verborgen.has(v.id) ? '' : 'checked'} aria-label="${esc(v.naam)} op het dashboard"></div>`).join('');
  $('#st-rr').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {stofzuigers: (st.waarden.stofzuigers || []).map(v => v.naam + ' · ' + (v.toestand || '–'))} : {}}) : '';
}
$('#rr-codeknop').onclick = async () => {
  try {
    await api('/api/admin/roborock/code', {method: 'POST', body: JSON.stringify({email: $('#rr-email').value.trim()})});
    $('#rr-coderij').style.display = ''; $('#rr-code').focus();
    $('#rr-melding').textContent = 'Code verstuurd. Kijk in je e-mail (ook bij spam).';
  } catch (err) { $('#rr-melding').textContent = err.message; }
};
$('#rr-login').onclick = async () => {
  try {
    $('#rr-melding').textContent = 'Bezig met inloggen…';
    await api('/api/admin/roborock/login', {method: 'POST', body: JSON.stringify({code: $('#rr-code').value.trim()})});
    $('#rr-melding').textContent = 'Ingelogd! De stofzuigers staan op de pagina Stofzuiger.';
    $('#rr-coderij').style.display = 'none'; setTimeout(laden, 4000);
  } catch (err) { $('#rr-melding').textContent = err.message; }
};

// ── tado° ──
function tadoTekenen(st) {
  const t = cfg.bronnen.tado || {};
  $('#tado-int').value = String(t.interval || 900);
  $('#tado-gekoppeld').innerHTML = t.sleutel ? '<span class="stip ok"></span>Gekoppeld' : 'Nog niet gekoppeld';
  $('#st-tado').innerHTML = st ? statusHtml({...st, waarden: st.ok ? {zones: (st.waarden.zones || []).map(z => z.naam)} : {}}) : '';
}
$('#tado-koppel').onclick = async e => {
  const knop = e.target; knop.disabled = true;
  try {
    const d = await api('/api/admin/tado/start', {method: 'POST', body: '{}'});
    $('#tado-melding').innerHTML = `Log in bij tado: <a href="${esc(d.link)}" target="_blank" rel="noopener"><b>open de inlogpagina</b></a>` +
      (d.code ? ` (code <b>${esc(d.code)}</b>)` : '') + '. Dit venster wacht tot je klaar bent…';
    window.open(d.link, '_blank', 'noopener');
    const tot = Date.now() + (d.geldig || 300) * 1000;
    while (Date.now() < tot) {
      await new Promise(r => setTimeout(r, 5000));
      const c = await api('/api/admin/tado/controle');
      if (c.klaar) { $('#tado-melding').textContent = 'Gekoppeld! De kamers staan op de pagina Klimaat.'; setTimeout(laden, 3000); knop.disabled = false; return; }
    }
    $('#tado-melding').textContent = 'De tijd is verstreken. Klik opnieuw op Koppelen.';
  } catch (err) { $('#tado-melding').textContent = err.message; }
  knop.disabled = false;
};

// ── plaats zoeken voor het weer ──
async function plaatsZoeken() {
  const q = $('#plaats').value.trim(), l = $('#plaatsen');
  if (q.length < 2) return;
  l.innerHTML = '<div class="rij sub">Zoeken…</div>';
  try {
    const d = await (await fetch('/api/admin/plaats?q=' + encodeURIComponent(q))).json();
    const p = d.plaatsen || [];
    l.innerHTML = !p.length ? '<div class="rij sub">Niets gevonden</div>' : p.map((x, i) =>
      `<button type="button" class="rij plaats-keuze" data-i="${i}"><span>${esc(x.adres ? x.adres + ', ' + x.naam : x.naam)}</span><span class="sub">${esc([x.regio, x.land].filter(Boolean).join(', '))}</span></button>`).join('');
    l.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      const x = p[+b.dataset.i];
      $('#plaats').value = x.naam; $('#lat').value = x.lat; $('#lon').value = x.lon; l.innerHTML = '';
    });
  } catch (e) { l.innerHTML = '<div class="rij sub">Zoeken lukt nu niet</div>'; }
}
$('#plaats-zoek').onclick = plaatsZoeken;
$('#plaats').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); plaatsZoeken(); } };

// ── auto bij de laadpaal: soort en kleur ──
const AUTOKLEUREN = [['#6e7378', 'Grijs metallic'], ['#e9ecef', 'Wit'], ['#1f2125', 'Zwart'], ['#2f5fa8', 'Blauw'],
                     ['#b3262e', 'Rood'], ['#3f6b4a', 'Groen'], ['#c0c4c8', 'Zilver']];
const autoKeuze = () => ({type: ['enyaq', 'tiguan', 'transporter', 'idbuzz', 'crafter'].includes(cfg.uiterlijk.auto && cfg.uiterlijk.auto.type) ? cfg.uiterlijk.auto.type : 'enyaq',
                          kleur: (cfg.uiterlijk.auto && cfg.uiterlijk.auto.kleur) || '#6e7378'});
function autoTekenen() {
  const a = autoKeuze();
  $('#autotype').querySelectorAll('button').forEach(b => b.classList.toggle('actief', b.dataset.v === a.type));
  $('#autokleurrij').hidden = ['enyaq', 'tiguan', 'transporter', 'idbuzz', 'crafter'].includes(a.type);   // foto's hebben een vaste kleur
  const eigen = !AUTOKLEUREN.some(([k]) => k === a.kleur);
  $('#autokleuren').innerHTML = AUTOKLEUREN.map(([k, n]) =>
    `<button type="button" class="kleurstip${k === a.kleur ? ' actief' : ''}" data-k="${k}" title="${n}" aria-label="${n}" style="background:${k}"></button>`).join('')
    + `<label class="kleurstip eigen${eigen ? ' actief' : ''}" title="Eigen kleur" style="background:${eigen ? a.kleur : ''}"><input type="color" id="autokleur" value="${a.kleur}" aria-label="Eigen kleur"></label>`;
  $('#autokleuren').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { cfg.uiterlijk.auto = {...autoKeuze(), kleur: b.dataset.k}; autoTekenen(); });
  $('#autokleur').oninput = e => { cfg.uiterlijk.auto = {...autoKeuze(), kleur: e.target.value}; autoTekenen(); };
}
$('#autotype').onclick = e => { const v = e.target.dataset.v; if (v) { cfg.uiterlijk.auto = {...autoKeuze(), type: v}; autoTekenen(); } };

// thuisplek van de auto (voor 'auto thuis' op het dashboard): huidige plek vastleggen of opnieuw laten leren
for (const [id, wissen] of [['au-thuis', false], ['au-thuis-weg', true]]) {
  const k = document.getElementById(id); if (!k) continue;
  k.addEventListener('click', async () => {
    const r = await fetch('/api/admin/auto/thuis', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({wissen})});
    const d = await r.json().catch(() => ({}));
    k.textContent = r.ok ? (wissen ? 'Wordt opnieuw geleerd' : 'Vastgelegd ✓') : (d.detail || 'Mislukt');
  });
}

// ── meldingen op het dashboard: per soort aan/uit (uiterlijk.meldingen; ontbreekt = aan) ──
const MELDINGSOORTEN = [
  ['deurbel', 'Aangebeld', 'EZVIZ: tik op de melding voor de foto van de camera bij de voordeur'],
  ['lijn', 'Iemand bij de voordeur', 'Camera Voordeur: iemand loopt over de lijn (lijndetectie op de camera); tik voor de foto'],
  ['gezicht', 'Bekende persoon bij de voordeur', 'Gezichtsherkenning: iemand die je hebt ingeleerd, met naam (bijv. Joost bij de voordeur)'],
  ['nas', 'NAS', 'Synology: volume bijna vol, schijf of opslag niet in orde, back-up mislukt, te warm'],
  ['kat', 'Kat binnen', 'Sure Petcare: een huisdier komt binnen'],
  ['roborock', 'Stofzuiger klaar', 'Roborock is klaar met zuigen'],
  ['roborock_fout', 'Stofzuiger zit vast', 'Roborock is vastgelopen of heeft een fout'],
  ['auto', 'Auto opgeladen', 'De auto is vol of klaar met laden'],
  ['was', 'Wasmachine klaar', ''],
  ['droog', 'Droger klaar', ''],
  ['vaat', 'Vaatwasser klaar', ''],
  ['zeromouse', 'Kattenfoto (ZeroMOUSE)', 'Foto op de plek van klok en weer als de kat binnenkomt'],
  ['bambu', '3D-print klaar of mislukt', 'Bambu Lab-printer'],
  ['picnic', 'Picnic', 'De bezorger is er bijna, en de boodschappen zijn bezorgd'],
  ['dhl', 'DHL', 'Een pakket is bij de bezorger, of is bezorgd'],
  ['automatisering', 'Meldingen uit Automatisering', 'De actie "Melding op het dashboard"'],
];
function meldingKeuzeTekenen() {
  const m = cfg.uiterlijk.meldingen || {};
  $('#meldingen-keuze').innerHTML = MELDINGSOORTEN.map(([id, naam, uitleg]) =>
    `<div class="rij"><span>${esc(naam)}${uitleg ? `<br><small class="sub">${esc(uitleg)}</small>` : ''}</span><input type="checkbox" class="schakel" data-melding="${id}"${m[id] === false ? '' : ' checked'}></div>`).join('');
}
function meldingKeuze() {
  const uit = {};
  document.querySelectorAll('[data-melding]').forEach(c => { uit[c.dataset.melding] = c.checked; });
  return uit;
}
// ── Instellingen → Meldingen: logboek van alle meldingen (30 dagen) ──
const LOGKLEUR = {roborock: '#ff453a', roborock_fout: '#ff453a', bambu: '#30d158', kat: '#ff9f0a', auto: '#0a84ff', was: '#64d2ff', droog: '#64d2ff', vaat: '#ffd60a', deurbel: '#ff375f', lijn: '#bf5af2', gezicht: '#bf5af2', nas: '#ff9f0a', automatisering: '#5e5ce6'};
async function meldingLogLaden() {
  let d;
  try { d = await api('/api/admin/meldingen'); } catch (e) { $('#meldingen-log').innerHTML = `<div class="sub">Laden mislukt: ${esc(e.message)}</div>`; return; }
  const lijst = d.meldingen || [];
  if (!lijst.length) { $('#meldingen-log').innerHTML = '<div class="sub">Nog geen meldingen.</div>'; return; }
  const dag = t => new Date(t).toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {weekday: 'short', day: 'numeric', month: 'short'});
  let vorige = '';
  $('#meldingen-log').innerHTML = lijst.map(m => {
    const dg = dag(m.t), kop = dg !== vorige ? `<div class="logdag">${esc(dg)}</div>` : ''; vorige = dg;
    const bel = m.id.startsWith('bel:') ? '/api/bel/' + encodeURIComponent(m.id.slice(4)) + '/foto.jpg' : m.id.startsWith('lijn:') ? '/api/lijn/' + encodeURIComponent(m.id.slice(5)) + '/foto.jpg' : '';
    return kop + `<div class="rij logrij"><span class="stip" style="background:${LOGKLEUR[m.soort] || '#8e8e93'}"></span><span class="logtekst"><b>${esc(m.tekst)}</b><br><small class="sub">${esc(m.sub || '')}</small></span>`
      + (bel ? `<a href="${bel}" target="_blank"><img class="logfoto" src="${bel}" alt="" loading="lazy" onerror="this.parentNode.remove()"></a>` : '') + '</div>';
  }).join('');
}
// ── TP-Link Tapo: stekkers staan in dezelfde lijst als de HomeWizard-meters (merk "tapo") ──
function tapoTekenen() {
  const el = $('#tapolijst'); if (!el) return;
  const lijst = meters.map((m, i) => [m, i]).filter(([m]) => m.merk === 'tapo');
  el.innerHTML = lijst.map(([m, i]) => {
    const st = meterStatus[m.id];
    const regel = !st ? 'Nog niet opgehaald – druk op Bewaar' : st.ok
      ? `<span class="stip ok"></span>${st.aan ? 'aan' : 'uit'}${st.w != null ? ' · ' + st.w + ' W' : ''} · ${esc(st.product || '')}`
      : `<span class="stip bad"></span>${esc(st.fout || 'niet bereikbaar')}`;
    return `<div class="meter">
      <input type="text" data-tp="${i}" data-k="naam" value="${esc(m.naam || '')}" placeholder="Naam" aria-label="Naam">
      <input type="text" data-tp="${i}" data-k="host" value="${esc(m.host || '')}" placeholder="IP-adres" aria-label="IP-adres">
      <select data-tp="${i}" data-k="soort" aria-label="Soort">${Object.entries(METERSOORT).map(([k, n]) => `<option value="${k}" ${m.soort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <button type="button" class="knop grijs klein" data-tpweg="${i}" aria-label="Verwijder">✕</button>
      <div class="sub">${regel}</div></div>`;
  }).join('') + `<div class="rij"><button type="button" class="knop grijs klein" id="tp-zoek">Zoek Tapo-stekkers</button></div>`;
  el.querySelectorAll('[data-tp]').forEach(x => x.oninput = () => { meters[x.dataset.tp][x.dataset.k] = x.value; });
  el.querySelectorAll('[data-tpweg]').forEach(b => b.onclick = () => { meters.splice(+b.dataset.tpweg, 1); metersTekenen(); });
  $('#tp-zoek').onclick = async e => {
    e.target.textContent = 'Zoeken…'; e.target.disabled = true;
    try {
      const d = await api('/api/admin/tapo/zoeken'), nieuw = [];
      for (const a of d.stekkers || []) {
        const er = meters.find(m => m.merk === 'tapo' && (m.host.trim() === a.host || (a.mac && m.mac === a.mac)));
        if (er) { if (er.host !== a.host) er.host = a.host; continue; }
        meters.push({id: Math.random().toString(36).slice(2, 8), merk: 'tapo', naam: a.naam || ('Tapo ' + a.host.split('.').pop()), host: a.host, mac: a.mac || '', soort: 'stekker'});
        nieuw.push(a.host);
      }
      $('#tp-melding').innerHTML = (d.stekkers || []).length
        ? (nieuw.length ? `${nieuw.length} nieuw toegevoegd – geef ze een naam en druk op <b>Bewaar</b>.` : 'Geen nieuwe stekkers gevonden.')
          + (d.account ? '' : ' <br>Vul ook je Tapo-account in en druk op Bewaar, anders kan het paneel ze niet bedienen.')
        : 'Geen Tapo-stekkers gevonden. Staan ze aan en in hetzelfde netwerk?';
    } catch (err) { $('#tp-melding').textContent = 'Zoeken lukt nu niet: ' + err.message; }
    metersTekenen();
  };
}
// ── Gezichten: herkenning bij de voordeur (alleen op x86), personen en laatst geziene gezichten ──
let GZ = null;
const GZ_BRON = {lijn: 'over de lijn', beweging: 'beweging', aanbellen: 'aanbellen', deurbel: 'foto deurbel', handmatig: 'Nu kijken'};
async function gzLaden() {
  try { GZ = await api('/api/admin/gezicht'); } catch (e) { return melding('#gz-meldingtekst', e.message, false); }
  gzTekenen();
}
async function gzPost(body, ok) {
  try { GZ = await api('/api/admin/gezicht', {method: 'POST', body: JSON.stringify(body)}); gzTekenen(); if (ok) melding('#gz-meldingtekst', ok, true); }
  catch (e) { melding('#gz-meldingtekst', e.message, false); }
}
function gzTekenen() {
  const d = GZ, kan = d.beschikbaar;
  $('#gz-aan').checked = d.aan; $('#gz-aan').disabled = !kan; $('#gz-melding').checked = d.melding; $('#gz-kijk').disabled = !kan || d.bezig;
  const ls = d.laatste_scan;
  $('#gz-scan').innerHTML = !kan ? 'Niet beschikbaar op dit apparaat (alleen op een x86-server, niet op een Raspberry Pi).'
    : ls ? `Laatst gekeken om ${new Date(ls.tijd * 1000).toLocaleTimeString('nl-NL', {hour: '2-digit', minute: '2-digit'})} (${GZ_BRON[ls.bron] || ls.bron}): ${ls.beelden} beelden, ${ls.gezichten} gezicht${ls.gezichten === 1 ? '' : 'en'}${ls.herkend.length ? ', herkend: ' + esc(ls.herkend.join(', ')) : ''}${d.fout ? ' · ' + esc(d.fout) : ''}`
    : 'Nog niet gekeken.' + (d.fout ? ' ' + esc(d.fout) : '');
  const opties = d.personen.map(p => `<option value="${p.id}">${esc(p.naam)}</option>`).join('');
  $('#gz-personen').innerHTML = d.personen.map(p => `<div class="card gz-persoon">
      <div class="rij"><input type="text" value="${esc(p.naam)}" data-gz-naam="${p.id}" maxlength="40" aria-label="Naam">
        <span><label class="knop klein">Foto uploaden<input type="file" accept="image/*" data-gz-upload="${p.id}" hidden></label>
        <button type="button" class="knop klein rood" data-gz-weg="${p.id}">Verwijderen</button></span></div>
      <div class="gz-fotos">${p.fotos.map(f => `<span class="gz-foto"><img src="/api/admin/gezicht/beeld/p-${p.id}-${f}.jpg" alt=""><button type="button" data-gz-fotoweg="${p.id}|${f}" aria-label="Gezicht weg">✕</button></span>`).join('')
        || '<small class="sub">Nog geen gezichten. Kies ze hieronder bij Laatst gezien of upload een foto.</small>'}</div></div>`).join('')
    || '<div class="card"><div class="rij"><small class="sub">Nog geen personen.</small></div></div>';
  $('#gz-allesweg').hidden = !d.recent.length;
  $('#gz-recent').innerHTML = d.recent.length ? `<div class="gz-recent">${d.recent.map(r => `<div class="gz-kaart"><button type="button" class="gz-weg" data-gz-recentweg="${r.id}" aria-label="Dit gezicht wissen" title="Wissen">✕</button>
      <img src="/api/admin/gezicht/beeld/r-${r.id}.jpg" alt="">
      <small>${new Date(r.tijd * 1000).toLocaleString('nl-NL', {weekday: 'short', hour: '2-digit', minute: '2-digit'})} · ${GZ_BRON[r.bron] || r.bron}</small>
      <b>${r.naam ? esc(r.naam) + ` <small class="sub">${Math.round(r.score * 100)}%</small>` : 'Onbekend'}</b>
      ${d.personen.length ? `<select data-gz-koppel="${r.id}"><option value="">Toevoegen aan…</option>${opties}</select>` : ''}</div>`).join('')}</div>`
    : '<div class="card"><div class="rij"><small class="sub">Nog geen gezichten gezien in de laatste 7 dagen. Ga voor de deur staan en tik op Nu kijken.</small></div></div>';
  $('#gz-log').innerHTML = (d.scans || []).length ? '<div class="card">' + d.scans.map(s => `<div class="rij"><span>${new Date(s.tijd * 1000).toLocaleString('nl-NL', {weekday: 'short', hour: '2-digit', minute: '2-digit'})} · ${GZ_BRON[s.bron] || s.bron}</span><small class="sub">${s.beelden} beeld${s.beelden === 1 ? '' : 'en'}, ${s.gezichten} gezicht${s.gezichten === 1 ? '' : 'en'}${s.herkend && s.herkend.length ? ' · ' + esc(s.herkend.join(', ')) : ''}</small></div>`).join('') + '</div>' : '<div class="card"><div class="rij"><small class="sub">Nog niet gekeken.</small></div></div>';
}
$('#gz-aan').onchange = e => gzPost({aan: e.target.checked}, e.target.checked ? 'Gezichtsherkenning staat aan.' : 'Gezichtsherkenning staat uit.');
$('#gz-melding').onchange = e => gzPost({melding: e.target.checked});
$('#gz-kijk').onclick = () => { $('#gz-kijk').disabled = true; $('#gz-scan').textContent = 'Kijken… (een paar seconden)'; gzPost({kijk: true}); };
$('#gz-nieuw').onclick = () => { const n = $('#gz-naam').value.trim(); if (!n) return; $('#gz-naam').value = ''; gzPost({nieuw: n}); };
$('#tab-gezichten').addEventListener('click', e => {
  const w = e.target.closest('[data-gz-weg]'), f = e.target.closest('[data-gz-fotoweg]');
  if (w && confirm('Deze persoon en de bewaarde gezichten verwijderen?')) gzPost({weg: w.dataset.gzWeg});
  if (f) gzPost({foto_weg: f.dataset.gzFotoweg.split('|')});
  const rw = e.target.closest('[data-gz-recentweg]');
  if (rw) gzPost({recent_weg: rw.dataset.gzRecentweg}, 'Gezicht gewist.');
  if (e.target.id === 'gz-allesweg' && confirm('Alle laatst geziene gezichten nu wissen? Dit kan niet ongedaan worden gemaakt. Gezichten die al bij een persoon staan blijven bewaard.')) gzPost({recent_weg: 'alle'}, 'Laatst geziene gezichten gewist.');
});
$('#tab-gezichten').addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.gzNaam) gzPost({hernoem: t.dataset.gzNaam, naam: t.value});
  if (t.dataset.gzKoppel && t.value) gzPost({koppel: [t.value, t.dataset.gzKoppel]}, 'Gezicht toegevoegd.');
  if (t.dataset.gzUpload && t.files[0]) {
    try { const r = await fetch(`/api/admin/gezicht/${t.dataset.gzUpload}/foto`, {method: 'POST', body: t.files[0], headers: {'Content-Type': 'application/octet-stream'}});
      const d = await r.json(); if (!r.ok) throw new Error(d.fout || r.statusText); GZ = d; gzTekenen(); melding('#gz-meldingtekst', 'Gezicht van de foto toegevoegd.', true); }
    catch (err) { melding('#gz-meldingtekst', err.message, false); }
  }
});
// SolarEdge: omvormers zoeken (Modbus TCP met SunSpec) en toevoegen aan de lijst met IP-adressen
$('#se-zoek').onclick = async e => {
  e.target.textContent = 'Zoeken…'; e.target.disabled = true; $('#se-melding').textContent = 'Netwerk doorzoeken (± 10 s)…';
  try {
    const d = await api('/api/admin/solaredge/zoeken'), l = d.omvormers || [];
    const nu = $('#se-host').value.split(/[\s,;]+/).filter(Boolean), nieuw = l.map(x => x.host).filter(h => !nu.includes(h));
    if (nieuw.length) $('#se-host').value = [...nu, ...nieuw].join(', ');
    $('#se-melding').textContent = l.length
      ? `Gevonden: ${l.map(x => `${x.host} (${x.model || x.fabrikant || 'omvormer'}, ${x.status}${x.w ? ', ' + Math.round(x.w) + ' W' : ''})`).join(', ')}.` + (nieuw.length ? ' Toegevoegd: tik op Bewaar.' : ' Staat al in de lijst.')
      : `Geen nieuwe omvormer gevonden op poort ${d.poort}` + (d.bekend.length ? ` (al ingesteld: ${d.bekend.join(', ')})` : '') + '. Staat Modbus TCP aan op de omvormer (SetApp → Site Communication)?';
  } catch (err) { $('#se-melding').textContent = 'Zoeken lukt nu niet.'; }
  e.target.textContent = 'Zoek omvormers'; e.target.disabled = false;
};