// Wandpaneel – dashboard in Apple Woning-stijl. Haalt elke 3 s /api/state op.
const $ = s => document.querySelector(s);
const BRONNAAM = {homewizard: 'HomeWizard', anker: 'Anker', homebridge: 'Homebridge', homeassistant: 'Home Assistant'};
const DAGEN = ['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'];
const MAANDEN = ['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];

// eigen lijn-iconen (24×24)
const ICO = {
  zon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  huis: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  accu: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 11v2"/><path d="M7 10v4M10 10v4"/>',
  net: '<path d="M12 2v20M7.5 22L12 2l4.5 20M5 8h14M7 14h10"/>',
  gas: '<path d="M12 3c3 4 6 6.5 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 .8 1.6 1.8 2.6 3 3 0-3-.6-5 0-7z"/>',
  af: '<path d="M12 4v14M6 12l6 6 6-6"/>',
  op: '<path d="M12 20V6M6 12l6-6 6 6"/>',
  bliksem: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  auto: '<path d="M5 16l1.6-5.2A2 2 0 0 1 8.5 9.4h7a2 2 0 0 1 1.9 1.4L19 16"/><rect x="3.5" y="15" width="17" height="4.5" rx="1.5"/><path d="M6 19.5v1.5M18 19.5v1.5"/><circle cx="7.5" cy="17.3" r=".6"/><circle cx="16.5" cy="17.3" r=".6"/><path d="M12 2.5l-1.5 3h3L12 8.5"/>',
  airco: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 5l2.5-1.5M9.5 20.5L12 19l2.5 1.5M3.7 10.2l2.6-.7-.7-2.6M20.3 13.8l-2.6.7.7 2.6M3.7 13.8l2.6.7-.7 2.6M20.3 10.2l-2.6-.7.7-2.6"/>',
  stekker: '<path d="M9 2v5M15 2v5"/><path d="M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v5"/>',
  warmtepomp: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="10" cy="12" r="4.5"/><path d="M10 7.5v9M5.5 12h9"/><path d="M17 8v8"/>',
};
const SOORT = {auto: ['auto', '#34c759', 'Laden'], airco: ['airco', '#5ac8fa', 'Aan'],
               stekker: ['stekker', '#ff9f0a', 'Aan'], warmtepomp: ['warmtepomp', '#ff6b35', 'Aan']};
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
let METERS = [];
const icoon = (k, kleur) => `<div class="ic" style="--kleur:${kleur || '#ffcc00'}"><svg viewBox="0 0 24 24">${ICO[k]}</svg></div>`;

function watt(v) {
  if (v === null || v === undefined || isNaN(v)) return '–';
  return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('nl-NL', {maximumFractionDigits: 1}) + ' kW'
                             : Math.round(v).toLocaleString('nl-NL') + ' W';
}
const getal = (v, d = 1) => v === null || v === undefined ? '–' : Number(v).toLocaleString('nl-NL', {maximumFractionDigits: d});
const pct = v => v == null ? '–' : Math.round(v) + '%';

function tegel(id, ico, kleur, naam) {
  return `<div class="tegel" data-t="${id}">${icoon(ico, kleur)}<div><div class="naam">${naam}</div><div class="status">–</div></div></div>`;
}
function zet(id, status, aan) {
  const el = document.querySelector(`[data-t="${id}"]`); if (!el) return;
  el.querySelector('.status').textContent = status;
  el.classList.toggle('aan', !!aan);
}

// bewegende stroomlijnen over de tekening (klassiek = zelfde paden als config/www/paneel/flow-*.svg)
const STROMEN = {
  klassiek: {
    'zon':      ['M200 102L428 197M440 246V265', '#ffd54f'],
    'accu-uit': ['M543 274V270H456', '#35a7ff'],
    'accu-in':  ['M456 270H543V274', '#35a7ff'],
    'net-in':   ['M690 340V355H452Q440 355 440 343V296', '#3ddc4a'],
    'net-uit':  ['M440 296V343Q440 355 452 355H690V340', '#c158ff'],
  },
  woning: {
    'zon':      ['M200 105L380 205M400 240V279', '#ffd54f'],
    'accu-uit': ['M569 274V262H414Q408 262 408 268V281', '#35a7ff'],
    'accu-in':  ['M408 281V268Q408 262 414 262H569V274', '#35a7ff'],
    'net-in':   ['M690 340V356H412Q400 356 400 344V305', '#3ddc4a'],
    'net-uit':  ['M400 305V344Q400 356 412 356H690V340', '#c158ff'],
    'auto':     ['M387 292H273', '#2ee6c8'],
  },
};

// ── opbouw per ingeschakelde tegelgroep ──
let SCENEKEUZE = 'woning';
const SCENE = () => {
  const lijnen = STROMEN[SCENEKEUZE] || STROMEN.woning;
  const tek = SCENEKEUZE === 'klassiek'
    ? `<img class="dag" src="/static/scene/nu-basis.svg?v=${V}" alt="">
  <img class="nacht" src="/static/scene/nu-nacht.svg?v=${V}" alt="" style="display:none">`
    : `<div class="tek"></div>`;
  return `<div class="scene sc-${SCENEKEUZE}">${tek}
  <svg class="stromen" viewBox="0 0 800 450" aria-hidden="true">${Object.entries(lijnen).map(([k, [d, c]]) =>
    `<g class="flow" data-f="${k}" style="--c:${c}"><path class="gloed" d="${d}"/><path class="stip" d="${d}"/></g>`).join('')}</svg>
  <div class="l" data-v="soc" style="left:62.5%;top:88%">Accu –</div>
  <div class="w" data-v="zon" style="left:12.5%;top:94.7%">–</div>
  <div class="w" data-v="huis" style="left:37.5%;top:94.7%">–</div>
  <div class="w" data-v="accu" style="left:62.5%;top:94.7%">–</div>
  <div class="w" data-v="net" style="left:87.5%;top:94.7%">–</div></div>`;
};
// de woning-tekening staat inline in de pagina: dag/nacht via de klasse "nacht"
async function woningLaden() {
  const el = document.querySelector('.scene .tek'); if (!el) return;
  try { el.innerHTML = await (await fetch(`/static/scene/woning.svg?v=${V}`)).text(); } catch (e) { /* volgende opbouw */ }
}

const GROEPEN = {
  scene: () => `<h2>Nu</h2><div class="boven">${SCENE()}
      <div class="zij">
        <div class="tegel groot" data-t="g-accu">${icoon('accu', '#34c759')}
          <div style="width:100%"><div class="naam">Accu</div><div class="waarde">–</div><div class="balk"><i></i></div><div class="status">–</div></div></div>
        <div class="tegel groot" data-t="g-huis">${icoon('huis', '#0a84ff')}
          <div><div class="naam">Verbruik</div><div class="waarde">–</div><div class="status">nu in huis</div></div></div>
      </div></div>`,
  energie: () => `<h2>Energie</h2><div class="tegels">
      ${tegel('net', 'net', '#34c759', 'Net')}
      ${tegel('huis', 'huis', '#0a84ff', 'Verbruik')}
      ${tegel('gas', 'gas', '#ff9500', 'Gasmeter')}
      ${tegel('import', 'af', '#8e8e93', 'Afgenomen')}
      ${tegel('export', 'op', '#bf5af2', 'Teruggeleverd')}</div>`,
  accu: () => `<h2>Zon en accu</h2><div class="tegels">
      ${tegel('zon', 'zon', '#ffcc00', 'Zonnepanelen')}
      ${tegel('soc', 'accu', '#34c759', 'Accu')}
      ${tegel('laden', 'bliksem', '#34c759', 'Accustroom')}
      ${tegel('uit', 'huis', '#0a84ff', 'Accu naar huis')}</div>`,
  apparaten: () => !METERS.length ? '' : `<h2>Apparaten</h2><div class="tegels">
      ${METERS.map(m => { const [ic, kl] = SOORT[m.soort] || SOORT.stekker; return tegel('m-' + m.id, ic, kl, esc(m.naam)); }).join('')}</div>`,
};

let V = '0';   // versie: nieuwe tekeningen na een update niet uit de cache
let opbouw = '';
function opbouwen(tegels) {
  const groepen = tegels.filter(t => GROEPEN[t]);
  $('#inhoud').innerHTML = groepen.length ? groepen.map(t => GROEPEN[t]()).join('')
    : '<div class="leeg">Nog niets ingesteld. Open de <a href="/admin">instellingen</a>.</div>';
  woningLaden();
}

function bijwerken(s) {
  const w = s.waarden;
  V = s.versie || V;
  METERS = s.meters || [];
  SCENEKEUZE = (s.uiterlijk && s.uiterlijk.scene) || 'woning';
  const sleutel = s.tegels.join(',') + V + SCENEKEUZE + METERS.map(m => m.id + m.naam + m.soort).join(',');
  if (sleutel !== opbouw) { opbouw = sleutel; opbouwen(s.tegels); }

  // achtergrond en kop
  // thema (licht overdag, donker na zonsondergang) en achtergrond uit de instellingen
  const u = s.uiterlijk || {};
  const licht = u.thema === 'licht' || (u.thema !== 'donker' && s.dag);
  document.body.className = licht ? 'licht' : 'donker';
  const bg = u.achtergrond || 'kleur', b = $('#behang');
  b.className = 'behang bg-' + bg + (bg === 'eigen' && u.vaag ? ' vaag' : '');
  const foto = bg === 'eigen' ? `url("/achtergrond?v=${u.versie || 0}")` : '';
  if (b.style.backgroundImage !== foto) b.style.backgroundImage = foto;
  $('#naam').textContent = s.naam;
  const d = new Date();
  const tijd = s.tegels.includes('klok') ? ' · ' + d.toTimeString().slice(0, 5) : '';
  $('#datum').textContent = `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]}${tijd}`;
  $('#bronnen').innerHTML = Object.entries(s.bronnen)
    .map(([n, b]) => `<span class="stip ${b.ok ? 'ok' : 'bad'}"></span><i>${BRONNAAM[n] || n}</i>`).join('');

  // samenvatting bovenaan
  const chips = [];
  if (w.huis != null) chips.push([icoon('huis', '#0a84ff'), 'Verbruik', watt(w.huis)]);
  if (w.zon != null) chips.push([icoon('zon'), 'Zon', watt(w.zon)]);
  if (w.accu_soc != null) chips.push([icoon('accu', '#34c759'), 'Accu', pct(w.accu_soc)]);
  if (w.net != null) chips.push([icoon('net', '#34c759'), w.net < 0 ? 'Teruglevering' : 'Net', watt(Math.abs(w.net))]);
  $('#chips').innerHTML = chips.map(([i, a, b]) => `<div class="chip">${i}<div><b>${a}</b><span>${b}</span></div></div>`).join('');

  // scène
  const sc = document.querySelector('.scene');
  if (sc) {
    if (sc.querySelector('img.dag')) {
      sc.querySelector('.dag').style.display = s.dag ? '' : 'none';
      sc.querySelector('.nacht').style.display = s.dag ? 'none' : '';
    }
    sc.classList.toggle('nacht', !s.dag);
    const laadt = METERS.some(m => m.soort === 'auto' && m.ok && (m.w || 0) > 5);
    const aan = {'auto': laadt, 'zon': (w.zon || 0) > 5, 'accu-uit': (w.accu || 0) > 5, 'accu-in': (w.accu || 0) < -5,
                 'net-in': (w.net || 0) > 5, 'net-uit': (w.net || 0) < -5};
    sc.querySelectorAll('.flow').forEach(f => f.classList.toggle('aan', !!aan[f.dataset.f]));
    sc.querySelector('[data-v=soc]').textContent = 'Accu ' + (w.accu_soc == null ? '–' : Math.round(w.accu_soc) + ' %');
    for (const k of ['zon', 'huis', 'accu', 'net']) sc.querySelector(`[data-v=${k}]`).textContent = watt(w[k]);
  }
  const ga = document.querySelector('[data-t="g-accu"]');
  if (ga) {
    ga.querySelector('.waarde').textContent = pct(w.accu_soc);
    ga.querySelector('.balk i').style.width = (w.accu_soc || 0) + '%';
    ga.querySelector('.status').textContent =
      w.accu == null ? '–' : w.accu > 5 ? 'Ontladen · ' + watt(w.accu) : w.accu < -5 ? 'Laden · ' + watt(-w.accu) : 'In rust';
  }
  const gh = document.querySelector('[data-t="g-huis"]');
  if (gh) gh.querySelector('.waarde').textContent = watt(w.huis);

  // tegels
  zet('net', w.net == null ? '–' : w.net < 0 ? 'Teruglevering · ' + watt(-w.net) : 'Afname · ' + watt(w.net), (w.net || 0) < -5);
  zet('huis', watt(w.huis), false);
  zet('gas', w.gas == null ? '–' : getal(w.gas, 2) + ' m³', false);
  zet('import', w.import_kwh == null ? '–' : getal(w.import_kwh) + ' kWh', false);
  zet('export', w.export_kwh == null ? '–' : getal(w.export_kwh) + ' kWh', false);
  zet('zon', (w.zon || 0) > 5 ? watt(w.zon) : 'Geen opwek', (w.zon || 0) > 5);
  zet('soc', pct(w.accu_soc), false);
  zet('laden', w.accu == null ? '–' : w.accu > 5 ? 'Ontladen · ' + watt(w.accu) : w.accu < -5 ? 'Laden · ' + watt(-w.accu) : 'In rust',
      Math.abs(w.accu || 0) > 5);
  zet('uit', watt(w.accu_uit), (w.accu_uit || 0) > 5);
  // losse meters: aan boven 5 W
  for (const m of METERS) {
    const aanw = m.ok && (m.w || 0) > 5, woord = (SOORT[m.soort] || SOORT.stekker)[2];
    zet('m-' + m.id, !m.ok ? 'Niet bereikbaar' : aanw ? `${woord} · ${watt(m.w)}` : `Uit · ${getal(m.kwh, 0)} kWh`, aanw);
  }
}

// ?demo=1 (of ?demo=nacht): voorbeeldwaarden, handig om de opmaak te bekijken zonder bronnen
const DEMO = new URLSearchParams(location.search).get("demo");
function demo() {
  const t = Date.now() / 4000, zon = 420 + 60 * Math.sin(t);
  return {naam: "Thuis", dag: DEMO !== "nacht", versie: "demo", uiterlijk: {thema: "auto", achtergrond: new URLSearchParams(location.search).get("bg") || "kleur", scene: new URLSearchParams(location.search).get("scene") || "woning"}, tegels: ["scene", "energie", "accu", "apparaten", "klok"],
    meters: [{id: "a", naam: "Laadpaal", soort: "auto", ok: true, w: DEMO === "nacht" ? 7400 : 0, kwh: 4229}, {id: "b", naam: "Airco", soort: "airco", ok: true, w: 820, kwh: 1520}],
    bronnen: {homewizard: {ok: true}, anker: {ok: true}}, waarden: DEMO === "nacht"
      ? {net: 180, zon: 0, accu: 390, accu_uit: 390, accu_soc: 64, huis: 570, gas: 2104.31, import_kwh: 8123.4, export_kwh: 2310.9}
      : {net: -120, zon, accu: -150, accu_uit: zon - 150, accu_soc: 72, huis: zon - 270, gas: 2104.31, import_kwh: 8123.4, export_kwh: 2310.9}};
}

async function verversen() {
  if (DEMO) return bijwerken(demo());
  try {
    const r = await fetch('/api/state', {cache: 'no-store'});
    bijwerken(await r.json());
  } catch (e) { $('#bronnen').textContent = 'geen verbinding'; }
}
verversen();
setInterval(verversen, 3000);
