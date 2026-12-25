// Wandpaneel – dashboard in Apple Woning-stijl. Haalt elke 3 s /api/state op.
const $ = s => document.querySelector(s);
const BRONNAAM = {homewizard: 'HomeWizard', anker: 'Anker', solaredge: 'SolarEdge', meters: 'kWh-meters', weer: 'Weer', sonos: 'Sonos', wiim: 'WiiM', cameras: 'ONVIF', hikvision: 'Hikvision'};
const DAGEN = ['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'];
const MAANDEN = ['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];

// eigen lijn-iconen (24×24)
const ICO = {
  wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  poort: '<path d="M3 21V5M21 21V5"/><path d="M3 9h18M3 17h18"/><path d="M7 9v8M11 9v8M15 9v8M19 9v8"/>',
  zon:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  huis: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  accu: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 11v2"/><path d="M7 10v4M10 10v4"/>',
  net: '<path d="M12 2v20M7.5 22L12 2l4.5 20M5 8h14M7 14h10"/>',
  gas: '<path d="M12 3c3 4 6 6.5 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 .8 1.6 1.8 2.6 3 3 0-3-.6-5 0-7z"/>',
  af: '<path d="M12 4v14M6 12l6 6 6-6"/>',
  op: '<path d="M12 20V6M6 12l6-6 6 6"/>',
  bliksem: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  auto: '<path d="M5 16l1.6-5.2A2 2 0 0 1 8.5 9.4h7a2 2 0 0 1 1.9 1.4L19 16"/><rect x="3.5" y="15" width="17" height="4.5" rx="1.5"/><path d="M6 19.5v1.5M18 19.5v1.5"/><circle cx="7.5" cy="17.3" r=".6"/><circle cx="16.5" cy="17.3" r=".6"/><path d="M12 2.5l-1.5 3h3L12 8.5"/>',
  airco: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 3.5L12 5l2.5-1.5M9.5 20.5L12 19l2.5 1.5M3.7 10.2l2.6-.7-.7-2.6M20.3 13.8l-2.6.7.7 2.6M3.7 13.8l2.6.7-.7 2.6M20.3 10.2l-2.6-.7.7-2.6"/>',
  schakel: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M10 7h4M10 17h4M10 12h4"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M8 21h8M12 17v4"/>',
  nas: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h3"/><path d="M15.5 17.5h.01" stroke-width="2.6"/>',
  stekker: '<path d="M9 2v5M15 2v5"/><path d="M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v5"/>',
  noot: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  rook: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2"/>',
  schild: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  thermo: '<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v7"/>',
  lampen: '<path d="M5 20h4M15 20h4"/><path d="M7 4a4 4 0 0 0-2.3 7.3c.4.3.6.8.6 1.3V16h4v-3.4c0-.5.2-1 .6-1.3A4 4 0 0 0 7 4zM17 4a4 4 0 0 0-2.3 7.3c.4.3.6.8.6 1.3V16h4v-3.4c0-.5.2-1 .6-1.3A4 4 0 0 0 17 4z"/>',
  robot: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.5" r="2.5"/><path d="M6.5 16.5h11"/>',
  bel: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  maan: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
  weg: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  wasm: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><circle cx="12" cy="13.5" r="5"/><path d="M7 6h2M14.5 6h2.5"/>',
  boodschappen: '<path d="M3 4h2.2l2.2 10.5h10.4L20 7H6.3"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/><path d="M10 10.5h6"/>',
  pakket: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/><path d="M8 5.3l8 4.5"/>',
  kat: '<path d="M7 9.6V3.6l3.2 2.7h3.6L17 3.6v6c0 2.5-2.2 4.1-5 4.1s-5-1.6-5-4.1z"/><path d="M8.4 13c-1.9 1.2-2.9 3.1-2.9 5.2 0 1.6 1 2.8 2.5 2.8h8c1.5 0 2.5-1.2 2.5-2.8 0-2.1-1-4-2.9-5.2"/><path d="M18.4 19.8c1.8.2 3.1-.8 3.1-2.3"/><path d="M10.6 21v-2.6M13.4 21v-2.6"/><path d="M10 9.3h.01M14 9.3h.01"/><path d="M11.3 11.2l.7.5.7-.5"/><path d="M3.2 10.6l3 .4M3.4 12.6l2.9-.4M20.8 10.6l-3 .4M20.6 12.6l-2.9-.4"/>',
  printer: '<path d="M4 3h16v4H4zM6 7v8M18 7v8"/><path d="M10 7l2 6 2-6"/><rect x="3" y="15" width="18" height="6" rx="1"/><path d="M9 18h6"/>',
  vaat: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><path d="M4 7h16M8 6v0M8 11v7M12 11v7M16 11v7"/>',
  camera: '<path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>',
  lamp: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  warmtepomp: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="10" cy="12" r="4.5"/><path d="M10 7.5v9M5.5 12h9"/><path d="M17 8v8"/>',
};
const SOORT = {auto: ['auto', '#34c759', 'Laden'], airco: ['airco', '#5ac8fa', 'Aan'],
               stekker: ['stekker', '#ff9f0a', 'Aan'], warmtepomp: ['warmtepomp', '#ff6b35', 'Aan']};
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
let METERS = [];
const icoon = (k, kleur) => `<div class="ic" style="--kleur:${kleur || '#ffcc00'}"><svg viewBox="0 0 24 24">${ICO[k]}</svg></div>`;

function watt(v) {
  if (v === null || v === undefined || isNaN(v)) return '–';
  return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString(I18N.locale(), {maximumFractionDigits: 1}) + ' kW'
                             : (Math.round(v) + 0).toLocaleString(I18N.locale()) + ' W';   // + 0: nooit "-0 W"
}
// eerst afronden, + 0 maakt van -0 gewoon 0 (bijv. -0,04 met 1 decimaal)
const getal = (v, d = 1) => v === null || v === undefined ? '–' : (Math.round(Number(v) * 10 ** d) / 10 ** d + 0).toLocaleString(I18N.locale(), {maximumFractionDigits: d});
const pct = v => v == null ? '–' : Math.round(v) + '%';

function tegel(id, ico, kleur, naam) {
  return `<div class="tegel" data-t="${id}">${icoon(ico, kleur)}<div><div class="naam">${naam}</div><div class="status">–</div></div></div>`;
}
function zet(id, status, aan) {
  const el = document.querySelector(`[data-t="${id}"]`); if (!el) return;
  el.querySelector('.status').textContent = status;
  el.classList.toggle('aan', !!aan);
}

// stroomlijnen van accu en net pas omzetten als de nieuwe stand 20 s aanhoudt (eerste keer meteen)
const FLOW_STAND = {}, FLOW_WENS = {};
function flowDemping(wens) {
  const nu = Date.now(), uit = {};
  for (const [k, v] of Object.entries(wens)) {
    if (!/^(accu|net)-/.test(k) || !(k in FLOW_STAND)) { FLOW_STAND[k] = v; uit[k] = v; continue; }
    if (v === FLOW_STAND[k]) delete FLOW_WENS[k];
    else if (!FLOW_WENS[k] || FLOW_WENS[k].v !== v) FLOW_WENS[k] = {v, sinds: nu};
    else if (nu - FLOW_WENS[k].sinds >= 20000) { FLOW_STAND[k] = v; delete FLOW_WENS[k]; }
    uit[k] = FLOW_STAND[k];
  }
  return uit;
}
// bewegende stroomlijnen over de tekening (klassiek = zelfde paden als config/www/paneel/flow-*.svg)
const STROMEN = {
  klassiek: {
    'zon':      ['M200 102L428 197M440 246V249', '#ffd54f'],
    // accu: door de verdiepingsvloer (y 264) rechts het knooppunt in
    'accu-uit': ['M597 294V264H456', '#1677ff'],
    'accu-in':  ['M456 264H597V294', '#1677ff'],
    'net-in':   ['M690 340V355H452Q440 355 440 343V280', '#3ddc4a'],
    'net-uit':  ['M440 280V343Q440 355 452 355H690V340', '#c158ff'],
    'auto':     ['M440 280V343Q440 355 428 355H252V337', '#35a7ff'],
    // airco: links uit het knooppunt, dan omlaag naar de buitenunit (alleen zichtbaar als hij draait)
    'airco':    ['M424 264H403V306', '#5ac8fa'],
  },
  woning: {
    'zon':      ['M175 80L330 150M390 168V237', '#ffd54f'],
    'accu-uit': ['M580 282V250H403', '#1677ff'],
    'accu-in':  ['M403 250H580V282', '#1677ff'],
    'net-in':   ['M800 340H400Q390 340 390 330V263', '#3ddc4a'],
    'net-uit':  ['M390 263V330Q390 340 400 340H800', '#c158ff'],
    'auto':     ['M390 263V330Q390 340 380 340H322', '#2ee6c8'],
    'airco':    ['M377 250H310', '#5ac8fa'],
  },
};

// huis, mast en lijnen in de klassieke tekening vergroot (vanuit de grond onder het knooppunt); de achtergrond blijft gelijk.
// de auto met oprit en laadpaal heeft een eigen (kleinere) vergroting; de laadlijn ertussen wordt apart uitgerekend
const VOOR = 1.21, VOOR_T = `translate(440 332) scale(${VOOR}) translate(-440 -332)`;
const voorXY = (x, y) => [+(440 + (x - 440) * VOOR).toFixed(1), +(332 + (y - 332) * VOOR).toFixed(1)];
const AUTOV = 1.1, AUTO_T = `translate(440 332) scale(${AUTOV}) translate(-440 -332)`;
const autoXY = (x, y) => [+(440 + (x - 440) * AUTOV).toFixed(1), +(332 + (y - 332) * AUTOV).toFixed(1)];
// laadlijn: van het knooppunt (huis) omlaag naar de grond (auto) en dan naar de laadpaal
// (de horizontale lijn ligt op dezelfde hoogte als de netlijn van het vergrote huis, dan omhoog de laadpaal in)
const laadPad = () => { const [kx, ky] = voorXY(440, 280), [, gy] = voorXY(440, 355), [lx, ly] = autoXY(252, 337), r = 12 * VOOR;
  return `M${kx} ${ky}V${(gy - r).toFixed(1)}Q${kx} ${gy} ${(kx - r).toFixed(1)} ${gy}H${lx}V${ly}`; };
// auto op een oprit met laadpaal: alleen in beeld als er een meter van de soort "auto" (laadpaal) is.
// foto's (eigen afbeeldingen van de gebruiker, uitgeknipt): [lengte in px op dezelfde schaal, breedte/hoogte van de png]
const AUTOFOTO = {enyaq: [145, 520 / 214], tiguan: [141, 520 / 233], transporter: [150, 520 / 194], idbuzz: [148, 520 / 239], crafter: [160, 520 / 230]};
function autoFoto(s) {
  const [b, v] = AUTOFOTO[s], h = b / v;
  return `<ellipse cx="${(245 - b / 2).toFixed(1)}" cy="343.5" rx="${(b * .53).toFixed(1)}" ry="3" fill="#000" opacity=".32"/>
  <image href="/static/autos/${s}.png?v=${V}" x="${245 - b}" y="${(344 - h).toFixed(1)}" width="${b}" height="${h.toFixed(1)}"/>`;
}
function autolaag(auto) {
  const soort = AUTOFOTO[auto && auto.type] ? auto.type : 'enyaq';
  return `<svg class="autolaag" viewBox="0 0 800 450" aria-hidden="true">
  <!-- vaste (gedimde) laadlijn van het knooppunt naar de laadpaal -->
  <path d="${laadPad()}" fill="none" stroke="#3a4049" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/><g transform="${AUTO_T}">
  <!-- oprit van klinkers -->
  <path d="M86 351L110 333H270L280 351Z" fill="#8e9196"/>
  <path d="M95 345H278M103 339H275M149 333L139 351M190 333L187 351M229 333L232 351" stroke="#a8abb0" stroke-width="1"/>
  <path d="M86 351L110 333M270 333L280 351" stroke="#6b6e73" stroke-width="2"/>${SNEEUW() ? sneeuwOprit() : ''}
  <!-- laadpaal -->
  <rect x="248" y="296" width="12" height="41" rx="3" fill="#eef1f4"/>
  <rect x="248" y="331" width="12" height="6" rx="1.5" fill="#c9ced6"/>
  <rect x="250.5" y="301" width="7" height="8" rx="1.5" fill="#1d2a3a"/>
  <circle cx="254" cy="313" r="1.6" fill="#3ddc4a"/>
  <g class="autowagen">${autoFoto(soort)}${SNEEUW() ? sneeuwAuto(soort) : ''}</g>
  <!-- laadkabel naar de laadklep -->
  <path class="laadkabel" d="M251 318Q246 332 240 322" fill="none" stroke="#22252c" stroke-width="2.2" stroke-linecap="round"/>
</g></svg>`;
}
// tekening: auto, thuisaccu en buitenunit; 'auto' = automatisch (alleen als er een meter of gegevens voor zijn)
let TEK = {};
// vanaf dit vermogen telt een meter als aan (instelbaar per meter; laadpaal standaard 50 W, dus niet bij een lampje)
const drempel = m => m.drempel ?? (m.soort === 'auto' ? 50 : 5);
const heeftLader = () => TEK.auto === 'aan' || (TEK.auto !== 'uit' && METERS.some(m => m.soort === 'auto'));
// automatisch: eenmaal een accu gezien, dan blijft hij in de tekening (ook als Anker even niet antwoordt)
let ACCU_GEZIEN = localStorage.getItem('accuGezien') === '1';
const heeftAccu = () => {
  if (TEK.accu === 'aan') return true;
  if (TEK.accu === 'uit') return false;
  if (LAATST && LAATST.waarden && LAATST.waarden.accu_soc != null && !ACCU_GEZIEN) { ACCU_GEZIEN = true; localStorage.setItem('accuGezien', '1'); }
  return ACCU_GEZIEN;
};
const buitenUnit = () => TEK.buiten === 'airco' || TEK.buiten === 'warmtepomp' ? TEK.buiten : TEK.buiten === 'uit' ? ''
  : METERS.some(m => m.soort === 'warmtepomp') ? 'warmtepomp' : METERS.some(m => m.soort === 'airco') ? 'airco' : '';
// buitenunit van airco of warmtepomp op de grond tegen de lange gevel, met een vaste (gedimde) lijn naar het knooppunt
function buitenLaag(soort) {
  const wp = soort === 'warmtepomp';
  const [x, y, b, h, r] = wp ? [380, 298, 42, 31, 11] : [386, 306, 34, 23, 8];
  const cx = x + b * .38, cy = y + h / 2;
  return `<svg class="buitenlaag" viewBox="0 0 800 450" aria-hidden="true"><g transform="${VOOR_T}">
  <ellipse cx="${x + b / 2}" cy="${y + h + 2}" rx="${b * .55}" ry="2.2" fill="#000" opacity=".3"/>
  <rect x="${x + 3}" y="${y + h - 1}" width="4" height="3" fill="#3a3f47"/><rect x="${x + b - 7}" y="${y + h - 1}" width="4" height="3" fill="#3a3f47"/>
  <rect x="${x}" y="${y}" width="${b}" height="${h}" rx="2.5" fill="${wp ? '#c9ced5' : '#eef1f4'}" stroke="#8a9199" stroke-width=".8"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#2b3038"/><circle cx="${cx}" cy="${cy}" r="${r - 1.6}" fill="none" stroke="#5b626c" stroke-width=".7"/>
  <g class="bu-fan"><path d="M${cx} ${cy - r + 2.5}V${cy + r - 2.5}M${cx - r + 2.5} ${cy}H${cx + r - 2.5}" stroke="#9aa2ac" stroke-width="1.6" stroke-linecap="round"/></g>
  <circle cx="${cx}" cy="${cy}" r="1.6" fill="#c9ced5"/>
  <path d="M${x + b * .72} ${y + 5}H${x + b - 4}M${x + b * .72} ${y + 8.5}H${x + b - 4}M${x + b * .72} ${y + 12}H${x + b - 4}" stroke="#9aa2ac" stroke-width="1"/>
  ${wp ? `<rect x="${x + b * .72}" y="${y + h - 9}" width="${b * .2}" height="4" rx="1" fill="#2b3038"/>` : ''}
  ${SNEEUW() ? `<path d="M${x - 1} ${y + 1.5}Q${x - 1} ${y - 3.6} ${x + 4} ${y - 3.4}H${x + b - 4}Q${x + b + 1} ${y - 3.6} ${x + b + 1} ${y + 1.5}Q${x + b / 2} ${y + .4} ${x - 1} ${y + 1.5}Z" style="${SN_KLEUR}"/>` : ''}
</g></svg>`;
}

// ── easter eggs: autolichten bij een tik op de auto, maan, deur met kat ──
// koplamp en achterlicht als fractie van de afbeelding (x, y)
const AUTOLICHT = {enyaq: [[.93, .43], [.05, .365]], tiguan: [[.925, .49], [.045, .405]], transporter: [[.875, .495], [.032, .495]], idbuzz: [[.95, .43], [.03, .40]], crafter: [[.935, .6], [.03, .565]]};
function autoLichten(soort) {
  const [b, v] = AUTOFOTO[soort], h = b / v, x0 = 245 - b, y0 = 344 - h, [kop, ach] = AUTOLICHT[soort];
  const p = ([fx, fy]) => [(x0 + fx * b).toFixed(1), (y0 + fy * h).toFixed(1)];
  const [kx, ky] = p(kop), [ax, ay] = p(ach);
  return `<g class="autolicht">
    <circle class="kop" cx="${kx}" cy="${ky}" r="11" fill="url(#gl-wit)"/>
    <circle class="pink" cx="${kx}" cy="${ky}" r="8" fill="url(#gl-oranje)"/><circle class="pink" cx="${ax}" cy="${ay}" r="8" fill="url(#gl-oranje)"/>
    <circle class="rem" cx="${ax}" cy="${ay}" r="7" fill="url(#gl-rood)"/></g>
  <rect class="autoklik" x="${x0}" y="${y0.toFixed(1)}" width="${b}" height="${h.toFixed(1)}" fill="transparent"/>`;
}
// percentage van de auto-accu op de portieren (Skoda / Volkswagen); plek als fractie van de afbeelding per model
const AUTODEUR = {enyaq: [.47, .56], tiguan: [.47, .6], transporter: [.52, .56], idbuzz: [.5, .62], crafter: [.46, .64]};
function autoAccuBadge(soort) {
  const [b, v] = AUTOFOTO[soort], h = b / v, [fx, fy] = AUTODEUR[soort] || [.48, .58];
  const cx = 245 - b + fx * b, cy = 344 - h + fy * h;
  return `<g class="ei-autoaccu" style="display:none" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(1.75)">
    <rect class="plaat" x="-17" y="-6" width="34" height="12" rx="6" fill="#0b1220" opacity=".72"/>
    <rect x="-13" y="-2.6" width="8.4" height="5.2" rx="1" fill="none" stroke="#fff" stroke-width=".8"/><rect x="-4.4" y="-1.1" width="1" height="2.2" rx=".3" fill="#fff"/>
    <rect class="vul" x="-12.2" y="-1.8" width="6.8" height="3.6" rx=".5" fill="#fff"/>
    <path class="flits" d="M-8.2 -2.2L-9.9 .3H-8.6L-9.3 2.3L-7.4 -.5H-8.7Z" fill="#0b1220"/>
    <text class="tekst" x="-1.6" y="2.6" font-size="7.4" font-weight="600" fill="#fff"></text></g>`;
}// knooppunt (bliksem) nog eens boven de bewegende bolletjes, zodat die er niet overheen lopen
const KNOOP = '<circle cx="440" cy="264" r="16" style="fill:#141618;stroke:#3ddc4a;stroke-width:2.5;animation:none"/><path d="M443.5 253l-10 12.5h6.5l-3.5 10 10-12.5h-6.5z" style="fill:#3ddc4a;stroke:none;animation:none"/>';
const INFOVLAK = () => [['zon', 'M332 229L378 177H490L444 229Z'], ['was', 'M514 235h20v26h-20Z'], ['droog', 'M535.5 235h20v26h-20Z'],
  ...(heeftAccu() ? [['accu', 'M579 294h36v33h-36Z']] : []), ...(buitenUnit() ? [['airco', 'M380 296h44v36h-44Z']] : [])];
// tv in de tekening: met de plugin Philips TV zoals de tv echt staat, anders van 18 tot 23 uur
const tvAan = () => {
  const t = new URLSearchParams(location.search).get('tv'); if (t) return t === 'aan';
  const tv = LAATST && LAATST.tv; if (tv && tv.status !== 'uit') return !!tv.aan;
  const u = new Date().getHours(); return u >= 18 && u < 23;
};
setInterval(() => { const e = document.querySelector('.eieren'); if (e) e.classList.toggle('tv', tvAan()); }, 60000);
// van 6 december tot en met 1 januari staat er een kerstboom in de woonkamer in plaats van de staande lamp
const KERST = () => { const d = new Date(), m = d.getMonth(), g = d.getDate(); return (m === 11 && g >= 6) || (m === 0 && g === 1) || new URLSearchParams(location.search).get('kerst') === 'aan'; };
// wintertekening: als er echt sneeuw ligt (Open-Meteo, minstens 1 cm) en op 1e en 2e kerstdag; ?sneeuw=aan/uit om te testen
const SNEEUW = () => {
  const q = new URLSearchParams(location.search).get('sneeuw'); if (q) return q === 'aan';
  const d = new Date(); if (d.getMonth() === 11 && (d.getDate() === 25 || d.getDate() === 26)) return true;
  const w = LAATST && LAATST.weer; return !!(w && (w.sneeuwdek || 0) >= 1);
};
// sneeuw op de oprit, laadpaal en het autodak (autolaag), op de buitenunit en vallende vlokken
const SN_KLEUR = 'fill:var(--sn,#f7fafd)', SN_SCHADUW = 'stroke:var(--snsh,#d3deeb)', SN_GLANS = 'stroke:var(--snhi,#fff)';
const sneeuwOprit = () => `<path d="M86 351L110 333H270L280 351Z" style="${SN_KLEUR}" opacity=".88"/>
  <path d="M98 349L116 335M118 349L134 335M228 349L240 335M246 349L256 335" style="${SN_SCHADUW}" stroke-width="3.2" stroke-linecap="round" opacity=".75"/>
  <path d="M86 351Q95 347 104 350T130 349T180 351T240 349T280 351" fill="none" style="${SN_GLANS}" stroke-width="1.2"/>`;
// daklijn (en motorkap) per autofoto, in pixels van de png van 520 breed: de sneeuw ligt daar precies op
const AUTODAK = {
  enyaq: [[[60, 14], [100, 8], [160, 3], [220, 1], [280, 5], [318, 16], [340, 26]], [[398, 60], [440, 65], [478, 74]]],
  tiguan: [[[64, 18], [100, 7], [160, 3], [220, 2], [260, 5], [298, 18], [322, 28]], [[402, 73], [440, 76], [478, 89]]],
  transporter: [[[42, 5], [100, 2], [180, 1], [260, 2], [320, 5], [345, 11]]],
  idbuzz: [[[45, 14], [100, 7], [180, 3], [260, 2], [320, 4], [360, 7], [380, 13]]],
  crafter: [[[25, 17], [80, 4], [160, 1], [240, 1], [300, 2], [340, 8], [362, 18]]]};
const sneeuwAuto = s => {
  const [b, v] = AUTOFOTO[s], k = b / 520, x0 = 245 - b, y0 = 344 - b / v;
  const vloei = p => p.slice(1, -1).map((q, i) => { const n = p[i + 2], e = i === p.length - 3;
    return `Q${q.join(' ')} ${(e ? n : [(q[0] + n[0]) / 2, (q[1] + n[1]) / 2]).map(z => +z.toFixed(1)).join(' ')}`; }).join('');
  const laag = lijn => {
    const p = lijn.map(([x, y]) => [+(x0 + x * k).toFixed(1), y0 + y * k]), n = p.length - 1;
    const boven = p.map(([x, y], i) => [x, +(y - (i === 0 || i === n ? 0 : 1.7)).toFixed(1)]);
    const onder = p.map(([x, y], i) => [x, +(y + (i === 0 || i === n ? .6 : i % 2 ? 1.9 : 1)).toFixed(1)]).reverse();
    return `<path d="M${boven[0].join(' ')}${vloei(boven)}L${onder[0].join(' ')}${vloei(onder)}Z" style="${SN_KLEUR}"/>`;
  };
  return `<path d="M247 297.4Q247 292.4 252 292.8H256Q261 292.4 261 297.4Z" style="${SN_KLEUR}"/>` + AUTODAK[s].map(laag).join('');
};
function sneeuwVal() {
  let seed = 12345; const R = (a, b) => a + (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296 * (b - a);
  let h = '<defs><filter id="sn-blur"><feGaussianBlur stdDeviation="1.1"/></filter></defs>';
  for (const [n, r1, r2, d1, d2, op, wazig] of [[90, .45, .9, 15, 22, .55, 0], [55, 1, 1.6, 9, 13, .8, 0], [14, 2.2, 3.2, 5.5, 7.5, .55, 1]]) {
    h += `<g${wazig ? ' filter="url(#sn-blur)"' : ''}>`;
    for (let i = 0; i < n; i++) {
      const x = R(0, 800), r = R(r1, r2), d = R(d1, d2), dl = -R(0, d), z = R(2.5, 5.5), zd = -R(0, z);
      h += `<g class="v" style="animation-duration:${d.toFixed(2)}s;animation-delay:${dl.toFixed(2)}s"><g class="z" style="animation-duration:${z.toFixed(2)}s;animation-delay:${zd.toFixed(2)}s"><circle cx="${x.toFixed(1)}" r="${r.toFixed(2)}" fill="#fff" opacity="${op}"/></g></g>`;
    }
    h += '</g>';
  }
  return `<svg class="sneeuwval" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${h}</svg>`;
}
// rook uit de schoorsteen: wolkjes van een paar bollen die opstijgen, uitwaaien en oplossen
const ROOK = (() => {
  let p = '';
  for (let i = 0; i < 18; i++) {
    const s = .85 + ((i * 37) % 5) * .08, rot = (i * 47) % 360;
    p += `<g class="pf" style="animation-delay:-${(11 / 18 * i).toFixed(2)}s"><g transform="translate(500.5 138) rotate(${rot}) scale(${s.toFixed(2)})">`
      + [[0, 0, 3.2], [2.6, -1.2, 2.6], [-2.3, -.7, 2.4], [.6, -2.7, 2.4], [-.9, 1.4, 2], [1.8, 1.6, 1.7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') + '</g></g>';
  }
  return `<defs><radialGradient id="rk-gr" cx=".42" cy=".38" r=".62"><stop offset="0" style="stop-color:var(--rk,#f1f3f6)" stop-opacity=".95"/><stop offset=".65" style="stop-color:var(--rk,#f1f3f6)" stop-opacity=".7"/><stop offset="1" style="stop-color:var(--rkd,#b9c0ca)" stop-opacity="0"/></radialGradient>
    <filter id="rk-zacht" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation=".45"/></filter></defs><g filter="url(#rk-zacht)">${p}</g>`;
})();
// kerstboom: vier lagen met takpunten (links licht, rechts schaduw), slingers met lichtjes, ballen, mand en cadeautjes
const KERSTBOOM = (() => {
  const X = 470, LAGEN = [[283.5, 296, 7], [289.5, 305, 10], [296.5, 314, 12.2], [304, 323.5, 14.2]];
  const laag = ([top, yb, hw], kant) => {          // kant: 'heel' of 'rechts' (schaduwhelft)
    const n = Math.round(hw / 2.4) * 2, pts = [];
    for (let i = 0; i <= n; i++) pts.push(`${(X - hw + (2 * hw * i) / n).toFixed(1)} ${(yb - (i % 2 ? 2.2 : 0)).toFixed(1)}`);
    if (kant === 'rechts') return `M${X} ${top}L${X} ${yb - 1.1}L${pts.slice(n / 2).join('L')}Z`;
    return `M${X} ${top}L${pts.join('L')}Z`;
  };
  const SLINGERS = [[465.3, 293, 470, 295.8, 474.7, 291.6], [462.2, 302.2, 470, 306, 477.8, 300.4], [459.6, 311.2, 470, 315.2, 480.4, 309.2], [458, 320.2, 470, 323.4, 482, 318]];
  const q = ([x0, y0, cx, cy, x1, y1], s) => [(1 - s) ** 2 * x0 + 2 * (1 - s) * s * cx + s * s * x1, (1 - s) ** 2 * y0 + 2 * (1 - s) * s * cy + s * s * y1];
  const KL = ['#ff4d4d', '#ffd54a', '#5ab4ff', '#7dff8a', '#ff9de2', '#ffb347'];
  let i = 0;
  const lichtjes = SLINGERS.flatMap((sl, si) => Array.from({length: 3 + si}, (_, k) => q(sl, (k + .5) / (3 + si))))
    .map(([x, y]) => { const k = KL[i % KL.length], d = ((i++) * .41) % 2.2; return `<circle cx="${x.toFixed(1)}" cy="${(y + .5).toFixed(1)}" r=".8" fill="${k}" style="--k:${k};animation-delay:-${d.toFixed(2)}s"/>`; }).join('');
  const BALLEN = [[467.2, 299.6, '#d4283a'], [473.6, 298.6, '#e9b949'], [464.6, 308.8, '#e9b949'], [471.2, 309.6, '#c9ced6'], [476.6, 307.4, '#d4283a'],
    [462.4, 318.4, '#c9ced6'], [468, 319.4, '#d4283a'], [474.4, 318, '#e9b949'], [479.4, 315.6, '#d4283a'], [469.6, 289.8, '#c9ced6']];
  const ballen = BALLEN.map(([x, y, k]) => `<circle cx="${x}" cy="${y}" r="1.25" fill="${k}"/><circle cx="${x - .4}" cy="${y - .4}" r=".38" fill="#fff" opacity=".7"/>`).join('');
  return `<g class="kerst">
      <rect x="468.6" y="322" width="2.8" height="3" fill="#5a3a22"/>
      <path d="M464.2 324.2H475.8L474.6 328H465.4Z" fill="#a06a3a"/><path d="M464.4 325.4H475.6M464.8 326.7H475.2" stroke="#7a4e28" stroke-width=".5"/><rect x="463.8" y="323.6" width="12.4" height="1.2" rx=".5" fill="#b77d45"/>
      <rect x="476.6" y="324" width="6" height="4" rx=".4" fill="#c8323e"/><path d="M479.6 324V328M476.6 326H482.6" stroke="#f2d06b" stroke-width=".7"/><path d="M479.6 324q-1.3-1.4-1.9-.2q.8.6 1.9.2q1.3-1.4 1.9-.2q-.8.6-1.9.2" fill="none" stroke="#f2d06b" stroke-width=".5"/>
      <rect x="457.6" y="325" width="5.6" height="3" rx=".4" fill="#2f6fd0"/><path d="M460.4 325V328M457.6 326.5H463.2" stroke="#e9eef6" stroke-width=".6"/>
      ${LAGEN.slice().reverse().map(l => `<path d="${laag(l, 'heel')}" fill="#23793f"/><path d="${laag(l, 'rechts')}" fill="#165c2f"/>`).join('')}
      <path d="${LAGEN.map(([top, yb, hw]) => `M${X - 1} ${top + 4}L${X - hw * .55} ${yb - 2.5}`).join('')}" stroke="#3aa35a" stroke-width=".6" stroke-linecap="round" opacity=".55"/>
      <path d="${SLINGERS.map(([x0, y0, cx, cy, x1, y1]) => `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`).join('')}" fill="none" stroke="#e8c66a" stroke-width=".55" opacity=".75"/>
      ${ballen}
      <path class="ster" d="M470 278.6l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="#ffd54a" stroke="#fff3b0" stroke-width=".3"/>
      <g class="lichtjes">${lichtjes}</g></g>`;
})();
const EIEREN = () => `<svg class="eieren${tvAan() ? ' tv' : ''}" viewBox="0 0 800 450" aria-hidden="true">
  <defs>
    <radialGradient id="gl-wit"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".3" stop-color="#fff4c8" stop-opacity=".7"/><stop offset="1" stop-color="#fff4c8" stop-opacity="0"/></radialGradient>
    <radialGradient id="gl-oranje"><stop offset="0" stop-color="#fff2c0"/><stop offset=".3" stop-color="#ffa21a" stop-opacity=".9"/><stop offset="1" stop-color="#ff8a00" stop-opacity="0"/></radialGradient>
    <radialGradient id="gl-rood"><stop offset="0" stop-color="#ffd0c8"/><stop offset=".3" stop-color="#ff2a1a" stop-opacity=".85"/><stop offset="1" stop-color="#ff1a00" stop-opacity="0"/></radialGradient>
  </defs>
  <!-- lampen in huis volgen Hue: gloed en kap in de kleur van de lamp, 's avonds donker als alles uit is -->
  <defs>
    <radialGradient id="ei-gw"><stop offset="0" style="stop-color:var(--lk-woon,#ffd27a)" stop-opacity=".8"/><stop offset=".45" style="stop-color:var(--lk-woon,#ffd27a)" stop-opacity=".3"/><stop offset="1" style="stop-color:var(--lk-woon,#ffd27a)" stop-opacity="0"/></radialGradient>
    <radialGradient id="ei-gs"><stop offset="0" style="stop-color:var(--lk-slaap,#ffd27a)" stop-opacity=".85"/><stop offset=".45" style="stop-color:var(--lk-slaap,#ffd27a)" stop-opacity=".3"/><stop offset="1" style="stop-color:var(--lk-slaap,#ffd27a)" stop-opacity="0"/></radialGradient>
    <radialGradient id="ei-gz"><stop offset="0" style="stop-color:var(--lk-was,#ffd27a)" stop-opacity=".7"/><stop offset=".45" style="stop-color:var(--lk-was,#ffd27a)" stop-opacity=".25"/><stop offset="1" style="stop-color:var(--lk-was,#ffd27a)" stop-opacity="0"/></radialGradient>
    <linearGradient id="ei-bo" x1="0" y1="1" x2="0" y2="0"><stop offset="0" style="stop-color:var(--lk-buiten,#ffd9a0)" stop-opacity=".85"/><stop offset="1" style="stop-color:var(--lk-buiten,#ffd9a0)" stop-opacity="0"/></linearGradient>
    <linearGradient id="ei-bn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--lk-buiten,#ffd9a0)" stop-opacity=".85"/><stop offset="1" style="stop-color:var(--lk-buiten,#ffd9a0)" stop-opacity="0"/></linearGradient>
  </defs>
  <g transform="${VOOR_T}">
  <!-- rook uit de schoorsteen zolang er gas wordt verbruikt -->
  <g class="ei-rook">${ROOK}</g>
  <g class="ei-accu">${[586, 592, 598, 604].map((x, i) => `<rect class="led l${i}" x="${x}" y="298.8" width="4.6" height="1.6" rx=".8" fill="#3ddc4a"/>`).join('')}</g>
  <!-- wasmachine en droger: de trommel draait zolang de stekker stroom meet -->
  <clipPath id="ei-trommel-w"><circle cx="524" cy="249.5" r="4.9"/></clipPath><clipPath id="ei-trommel-d"><circle cx="545.5" cy="249" r="5.9"/></clipPath>
  ${[['was', 524, 249.5, 4.9, '#5aa9e6', ['#ff6b6b', '#ffd166', '#f4f4f6', '#4a8fe0']], ['droog', 545.5, 249, 5.9, '#ffb066', ['#9b8cff', '#6fd3a8', '#f4f4f6', '#ff8fb1']]].map(([k, cx, cy, R, tint, kl]) => `<g class="ei-${k}">
    <g clip-path="url(#ei-trommel-${k[0]})"><circle cx="${cx}" cy="${cy}" r="${R + .1}" fill="${tint}" opacity=".3"/>
      <g class="trommel" style="transform-origin:${cx}px ${cy}px"><g transform="translate(${cx} ${cy}) scale(${(R / 5).toFixed(3)})" stroke="rgba(0,0,0,.28)" stroke-width=".22" stroke-linejoin="round">
        <circle r="4.9" fill="none" stroke="#c9d6e2" stroke-width=".3" stroke-dasharray=".3 1.2" opacity=".7"/>
        <path transform="translate(-1.5 1.9) rotate(-18)" d="M-1.8-1.2l.75-.5h.6q.45.55.9 0h.6l.75.5-.5.85-.42-.22V1.4h-2.1V-.07l-.42.22z" fill="${kl[0]}"/>
        <path transform="translate(2.1 1.3) rotate(28)" d="M-.55-1.9h1.1v1.9l1.05.8a.8.8 0 0 1-.6 1.35l-1.55-1.2z" fill="${kl[1]}"/>
        <g transform="translate(.5 -2.3) rotate(14)"><rect x="-1.7" y="-1" width="3.4" height="2" rx=".45" fill="${kl[2]}"/><path d="M-1.7-.35h3.4M-1.7.35h3.4" stroke="${kl[3]}" stroke-width=".3"/></g>
        <path transform="translate(-2.6 -1) rotate(60)" d="M-1.2-.5q1.2-.6 2.4 0v1q-1.2.6-2.4 0z" fill="${kl[3]}"/></g></g>
      <path d="M${cx - R * .62} ${cy - R * .3}Q${cx - R * .3} ${cy - R * .72} ${cx + R * .15} ${cy - R * .72}" fill="none" stroke="#fff" stroke-width=".55" stroke-linecap="round" opacity=".55"/></g>
    <circle cx="${cx + 6.6}" cy="238" r=".8" fill="#3ddc4a" class="lampje"/></g>`).join('')}
  <g class="ei-licht">
    <path class="donker woon" d="M456 267H566V329H456Z" fill="#070b16"/>
    <path class="donker slaap" d="M453.5 262V241L509 174.5V262Z" fill="#070b16"/>
    <path class="donker was" d="M509 262V174.5L512 171L568.5 241V262Z" fill="#070b16"/>
    <circle class="gloed was" cx="538" cy="226" r="16" fill="url(#ei-gz)"/>
    <!-- hanglamp in de wasruimte: het lampje kleurt mee met de Hue-lamp -->
    <path d="M538 203.5V219" stroke="#2a2d33" stroke-width=".55"/><path d="M533.6 223.6h8.8l-1.7-4.4h-5.4z" fill="#3a3f48" stroke="#22252b" stroke-width=".3"/>
    <path class="kap was" d="M534.6 223.6h6.8q-.4 1.9-3.4 1.9t-3.4-1.9z" style="fill:var(--lk-was,#ffd27a)"/>
    <circle class="gloed woon" cx="470" cy="302" r="22" fill="url(#ei-gw)"/>
    ${KERST() ? KERSTBOOM : '<path class="kap woon" d="M462 291h16l-3 11h-10z" style="fill:var(--lk-woon,#ffd27a)"/>'}
    <circle class="gloed slaap" cx="469.2" cy="244" r="13" fill="url(#ei-gs)"/>
    <path class="kap slaap" d="M465.9 240.3h6.6l1.3 4.6h-9.2z" style="fill:var(--lk-slaap,#ffd27a)"/>
    <rect x="362.5" y="288.1" width="7" height="7" rx="1.1" fill="#2b2f36"/><rect x="363.3" y="288.9" width="5.4" height="5.4" rx=".7" fill="#3a3f48"/>
    <g class="bundel"><path d="M363.4 288.3H368.6L375.5 258H356.5Z" fill="url(#ei-bo)"/><path d="M363.4 294.9H368.6L374.5 326H357.5Z" fill="url(#ei-bn)"/>
      <rect x="363.2" y="287.7" width="5.6" height=".9" rx=".4" style="fill:var(--lk-buiten,#ffd9a0)"/><rect x="363.2" y="294.6" width="5.6" height=".9" rx=".4" style="fill:var(--lk-buiten,#ffd9a0)"/></g>
  </g>
  <!-- tv in de woonkamer: beeld en ambilight van 18 tot 23 uur -->
  <defs>
    <radialGradient id="ei-ambi" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#5aa9ff" stop-opacity=".9"><animate attributeName="stop-color" values="#5aa9ff;#b45cff;#ff6fa8;#ffb347;#5aa9ff" dur="14s" repeatCount="indefinite"/></stop>
      <stop offset=".55" stop-color="#7d6bff" stop-opacity=".38"><animate attributeName="stop-color" values="#7d6bff;#ff6fa8;#ffb347;#5aa9ff;#7d6bff" dur="14s" repeatCount="indefinite"/></stop>
      <stop offset="1" stop-color="#7d6bff" stop-opacity="0"/></radialGradient>
    <linearGradient id="ei-tvbeeld" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2f5d8f"><animate attributeName="stop-color" values="#2f5d8f;#6a3d8f;#8f3d5b;#8f6a2f;#2f5d8f" dur="14s" repeatCount="indefinite"/></stop>
      <stop offset=".6" stop-color="#5b3d86"><animate attributeName="stop-color" values="#5b3d86;#8f3d5b;#8f6a2f;#2f5d8f;#5b3d86" dur="14s" repeatCount="indefinite"/></stop>
      <stop offset="1" stop-color="#1d2a44"/></linearGradient>
    <clipPath id="ei-tvclip"><path d="M456 268H566V303.6L540 304L493 305.3Q489 305.8 488.6 309L456 309Z"/></clipPath>
  </defs>
  <g class="ei-tv"><ellipse cx="520" cy="291" rx="27" ry="17" fill="url(#ei-ambi)" clip-path="url(#ei-tvclip)"/>
    <rect x="504" y="281.5" width="32" height="19" rx="1.2" fill="#121418"/>
    <rect class="scherm" x="505.3" y="282.8" width="29.4" height="16.4" fill="url(#ei-tvbeeld)"/>
    <path d="M505.3 282.8h29.4l-13 16.4h-16.4z" fill="#ffffff" opacity=".07"/></g>
  ${heeftLader() ? '<g class="autowagen">' + autoLichten(AUTOFOTO[AUTO && AUTO.type] ? AUTO.type : 'enyaq') + autoAccuBadge(AUTOFOTO[AUTO && AUTO.type] ? AUTO.type : 'enyaq') + '</g>' : ''}
  </g>
  <clipPath id="buitenmaan"><path clip-rule="evenodd" d="M0 0H800V450H0ZM148 90a27 27 0 1 0 54 0a27 27 0 1 0-54 0Z"/></clipPath>
  <g clip-path="url(#buitenmaan)">
    <g class="ei-shuttle"><path d="M-8.6 2.9Q-8.4 1.3 -5.5 1.2H6.8Q7.8 1.2 7.8 2.9Q7.8 4.6 6.8 4.6H-5.5Q-8.4 4.5 -8.6 2.9Z" fill="#e8772e"/><path d="M-5.5 4.6H6.8Q7.8 4.6 7.8 2.9" fill="none" stroke="#a8501a" stroke-width=".5"/><path d="M5 1.5L9 4.2H6Z" fill="#e8e8ea"/><path class="vlam" d="M7.2 -.5Q11.5 0 7.2 .5Z" fill="#ffb347"/>
      <path d="M-7 0Q-6.5 -1.6 -4 -1.7H6.5V1.6H-4Q-6.5 1.6 -7 0Z" fill="#f4f4f6"/><path d="M-7 0Q-6.5 -1.6 -4.8 -1.7V1.6Q-6.5 1.6 -7 0Z" fill="#2a2d33"/>
      <path d="M-1 1.6L5.5 1.6L6.5 3.6L2 3.4Z" fill="#c9ccd2"/><path d="M3.5 -1.7L6.5 -5L6.8 -1.7Z" fill="#e8e8ea"/><circle cx="-3.4" cy="-.6" r=".5" fill="#5aa9e6"/></g>
    <g transform="rotate(-16 175 90)"><g class="ei-vlag"><path d="M175 63.4V55.6" stroke="#d9dbe0" stroke-width=".45"/><rect x="175.2" y="55.6" width="4" height=".9" fill="#ae1c28"/><rect x="175.2" y="56.5" width="4" height=".9" fill="#fff"/><rect x="175.2" y="57.4" width="4" height=".9" fill="#21468b"/></g></g>
    <g class="ei-astro"><g transform="translate(175 63) scale(1.25)"><g class="loopje">
      <path d="M-.7 -1.7L-1 0M.7 -1.7L1 0" stroke="#eceef2" stroke-width=".9" stroke-linecap="round"/>
      <rect x="1.1" y="-4.7" width="1.3" height="2.7" rx=".3" fill="#b9bdc6"/><rect x="-1.4" y="-4.9" width="2.8" height="3.4" rx=".8" fill="#eceef2"/>
      <circle cx="0" cy="-6.3" r="1.75" fill="#eceef2"/><ellipse cx="-.7" cy="-6.3" rx=".9" ry=".75" fill="#2b3a55"/>
      <path d="M-1.3 -4.2L-2.3 -2.9" stroke="#eceef2" stroke-width=".8" stroke-linecap="round"/></g></g></g>
  </g>
  <g transform="${VOOR_T}">
  <g class="ei-deur"><rect class="gang" x="334" y="270" width="22" height="62"/><rect class="gangvloer" x="334" y="318" width="22" height="14"/></g>
  <!-- 5x op de deur getikt: kat kijkt even om het hoekje van de deur -->
  <g class="ei-kijk"><g class="kijk-kop"><g transform="scale(1.9)">
    <path d="M-2.5 1.3Q-3.3 3.6 -2.3 3.55H2.3Q3.3 3.6 2.5 1.3Z" fill="#141416"/>
    <ellipse cx="-1.15" cy="3.45" rx=".85" ry=".38" fill="#141416"/><ellipse cx="1.15" cy="3.45" rx=".85" ry=".38" fill="#141416"/>
    <ellipse rx="3" ry="2.6" fill="#141416"/>
    <path class="oor" d="M-2.9 -.9L-2.5 -4.4L-.7 -2.3Z" fill="#141416"/><path d="M.7 -2.3L2.5 -4.4L2.9 -.9Z" fill="#141416"/>
    <path class="oor" d="M-2.45 -1.5L-2.25 -3.5L-1.25 -2.3Z" fill="#7a3c4a"/><path d="M1.25 -2.3L2.25 -3.5L2.45 -1.5Z" fill="#7a3c4a"/>
    <ellipse class="oog" cx="-1.15" cy="-.35" rx=".68" ry=".62" fill="#cde84f"/><ellipse class="oog" cx="1.15" cy="-.35" rx=".68" ry=".62" fill="#cde84f"/>
    <ellipse class="oog" cx="-1.15" cy="-.35" rx=".17" ry=".5" fill="#050506"/><ellipse class="oog" cx="1.15" cy="-.35" rx=".17" ry=".5" fill="#050506"/>
    <circle class="oog" cx="-1" cy="-.6" r=".13" fill="#fff"/><circle class="oog" cx="1.3" cy="-.6" r=".13" fill="#fff"/>
    <path d="M-.38 .75h.76L0 1.2z" fill="#e48fa0"/>
    <path d="M-.6 1.05L-3.4 .6M-.6 1.25L-3.5 1.4M.6 1.05L3.4 .6M.6 1.25L3.5 1.4" stroke="#d6d6dc" stroke-width=".12" stroke-linecap="round" opacity=".9"/></g></g></g>
  <g class="ei-kat"><g class="kat-lijf"><g transform="scale(1.15)">
    <path class="staart" d="M-5.9 -4.4C-8 -4.9 -9.2 -6.9 -10.5 -6.4C-11.3 -6.1 -11.1 -5 -10.5 -5.1" fill="none" stroke="#141416" stroke-width="1.25" stroke-linecap="round"/>
    <g class="achter"><path d="M-4.2 -2.8L-4.9 -.45M-3 -2.7L-3.4 -.45" stroke="#141416" stroke-width="1.1" stroke-linecap="round"/><ellipse cx="-5" cy="-.3" rx=".6" ry=".3" fill="#141416"/><ellipse cx="-3.5" cy="-.3" rx=".6" ry=".3" fill="#141416"/></g>
    <g class="voor"><path d="M2.6 -2.6L3.3 -.45M3.7 -2.7L4.6 -.45" stroke="#141416" stroke-width="1" stroke-linecap="round"/><ellipse cx="3.5" cy="-.3" rx=".55" ry=".28" fill="#141416"/><ellipse cx="4.8" cy="-.3" rx=".55" ry=".28" fill="#141416"/></g>
    <path d="M-6.2 -4.3C-6.4 -6.4 -4.2 -6.9 -2 -6.7C.5 -6.5 2.6 -6.3 3.9 -5.6C5.2 -4.9 5.3 -3.3 4.2 -2.5C3.3 -1.9 2 -2.1 .6 -2.3L-3.2 -2.2C-5 -2.1 -6.1 -2.8 -6.2 -4.3Z" fill="#141416"/>
    <ellipse cx="-4.1" cy="-4.4" rx="1.8" ry="1.6" fill="#1e1e23"/>
    <path d="M-2.9 -6.65l-.3 1.1M-1.5 -6.6l-.2 1.1M-.1 -6.5l-.1 1M1.3 -6.35l0 .9" stroke="#25252b" stroke-width=".35" stroke-linecap="round"/>
    <path d="M-4.6 -6.3Q-1 -6.85 2.6 -6.1" fill="none" stroke="#3b3b45" stroke-width=".3" stroke-linecap="round"/>
    <circle cx="5.7" cy="-6.4" r="2.2" fill="#141416"/><ellipse cx="6.5" cy="-5.6" rx="1.6" ry="1.25" fill="#141416"/><ellipse cx="7.4" cy="-5.45" rx=".95" ry=".7" fill="#141416"/>
    <path d="M4.3 -7.7L4.4 -10.1L5.9 -8.3ZM6.2 -8.4L7.3 -10.2L7.6 -7.8Z" fill="#141416"/>
    <path d="M4.65 -8.15L4.7 -9.35L5.4 -8.45ZM6.65 -8.45L7.2 -9.45L7.35 -8.15Z" fill="#7a3c4a"/>
    <ellipse cx="6.75" cy="-6.7" rx=".58" ry=".52" fill="#cde84f"/><ellipse cx="6.85" cy="-6.7" rx=".15" ry=".43" fill="#050506"/><circle cx="6.97" cy="-6.92" r=".11" fill="#fff"/>
    <path d="M7.95 -6.05l.4.05-.22.32z" fill="#e48fa0"/>
    <path d="M7.8 -5.65L9.7 -6.15M7.8 -5.4L9.8 -5.25M7.7 -5.2L9.4 -4.5" stroke="#d6d6dc" stroke-width=".12" stroke-linecap="round" opacity=".9"/></g></g></g>
  <!-- deurpaneel boven de kat: die zit eerst echt achter de dichte deur -->
  <g class="ei-deur"><g class="paneel"><rect class="vlak" x="334" y="270" width="22" height="62"/><path class="lijst" d="M338 276h14v18h-14zM338 300h14v26h-14z" fill="none" stroke-width="1.5"/><rect class="ruitje" x="340" y="278" width="10" height="14"/><rect class="klink" x="352" y="300" width="2" height="9" rx="1"/></g></g>
  <!-- vinkje boven wasmachine/droger als het programma net klaar is -->
  ${[['was', 524], ['droog', 545.5]].map(([k, cx]) => `<g class="ei-klaar ei-klaar-${k}"><circle cx="${cx}" cy="229" r="4.8" fill="#30d158" stroke="#fff" stroke-width=".8"/><path d="M${cx - 2.3} 229.1l1.6 1.8 3.1-3.5" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></g>
    <g class="ei-bezig ei-bezig-${k}"><circle cx="${cx}" cy="229" r="4.8" fill="#ff9f0a" stroke="#fff" stroke-width=".8"/><g class="draai" style="transform-origin:${cx}px 229px"><path d="M${cx} 226.3a2.7 2.7 0 1 1 -2.7 2.7" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/></g></g>`).join('')}
  <!-- tikvlakken: popup met de actuele stand -->
  ${INFOVLAK().map(([k, p]) => `<path class="infoklik" data-info="${k}" d="${p}" fill="transparent"/>`).join('')}
  <rect class="deurklik" x="331" y="268" width="28" height="64" fill="transparent"/></g>
  <circle class="maanklik" cx="175" cy="90" r="32" fill="transparent"/>
  ${KERST() ? '<rect class="kerstklik" x="456" y="281" width="28" height="48" fill="transparent"/>' : ''}
</svg>`;
// tik op de auto (lichten), de maan (shuttle + astronaut) of het huis (deur + kat)
const EIKLIK = [['.autoklik', 'lichten', 4200], ['.maanklik', 'maan', 15500], ['.deurklik', 'kat', 6200]];
let DEURTIK = 0;
document.addEventListener('click', e => {
  for (const [sel, kl, duur] of EIKLIK) {
    const k = e.target.closest && e.target.closest(sel); if (!k) continue;
    const svg = k.closest('svg');
    if (kl === 'kat') {                                                   // 5e tik op de deur: kat kijkt alleen even om de hoek
      if (svg.classList.contains('kijk')) return;
      DEURTIK++;
      if (DEURTIK >= 5) {
        DEURTIK = 0;
        const kijk = () => { svg.classList.remove('kat'); svg.classList.add('kijk'); clearTimeout(svg._kijk); svg._kijk = setTimeout(() => svg.classList.remove('kijk'), 5800); };
        if (!svg.classList.contains('kat')) kijk();
        else { clearTimeout(svg._kat); svg._kat = setTimeout(kijk, Math.max(0, 6400 - (Date.now() - (svg._katStart || 0)))); }
        return;
      }
      if (!svg.classList.contains('kat')) svg._katStart = Date.now();
    }
    if (kl !== 'lichten' && svg.classList.contains(kl)) return;          // laat een lopende animatie uitspelen
    svg.classList.remove(kl); void svg.getBBox(); svg.classList.add(kl);
    clearTimeout(svg['_' + kl]); svg['_' + kl] = setTimeout(() => svg.classList.remove(kl), duur);
    return;
  }
});

// ── opbouw per ingeschakelde tegelgroep ──
let SCENEKEUZE = 'klassiek';
const TEKENING = () => I18N.taal === 'en' ? '-en' : '';   // tekeningen met Engelse labels (gemaakt in de Dockerfile)
const SCENE = () => {
  const lijnen = STROMEN[SCENEKEUZE] || STROMEN.woning;
  const tek = SCENEKEUZE === 'klassiek'
    ? `<img class="dag" src="/scene/nu-basis${TEKENING()}.svg?v=${V}&s=${VOOR}${heeftAccu() ? '' : '&accu=0'}${KERST() ? '&kerst=1' : ''}${SNEEUW() ? '&sneeuw=1' : ''}" alt="">
  <img class="nacht" src="/scene/nu-nacht${TEKENING()}.svg?v=${V}&s=${VOOR}${heeftAccu() ? '' : '&accu=0'}${KERST() ? '&kerst=1' : ''}${SNEEUW() ? '&sneeuw=1' : ''}" alt="" style="display:none">${heeftLader() ? autolaag(AUTO) : ''}${buitenUnit() ? buitenLaag(buitenUnit()) : ''}${EIEREN()}`
    : `<div class="tek"></div>`;
  const weg = k => (!heeftAccu() && k.startsWith('accu')) || (k === 'auto' && !heeftLader()) || (k === 'airco' && !buitenUnit());
  return `<div class="scene sc-${SCENEKEUZE}${heeftAccu() ? '' : ' zonderaccu'}${SNEEUW() && SCENEKEUZE === 'klassiek' ? ' winter' : ''}">${tek}${SNEEUW() && SCENEKEUZE === 'klassiek' ? sneeuwVal() : ''}
  <svg class="stromen" viewBox="0 0 800 450" aria-hidden="true">${(() => {
    const kl = SCENEKEUZE === 'klassiek', flow = (k, d, c) => `<g class="flow" data-f="${k}" style="--c:${c}"><path class="gloed" d="${d}"/><path class="stip" d="${d}"/></g>`;
    const wp = buitenUnit() === 'warmtepomp';     // warmtepomp is groter: midden en bovenkant anders
    const rest = Object.entries(lijnen).filter(([k]) => !weg(k) && !(kl && (k === 'zon' || k === 'auto')))
      .map(([k, [d, c]]) => flow(k, kl && k === 'airco' && wp ? 'M424 264H401V298' : d, c)).join('');
    if (!kl) return rest;
    // zonlijn: begint bij de (niet vergrote) zon en eindigt op de vergrote panelen
    // daarna van de onderrand van de panelen recht omlaag en met een hoek van links het logo (de knoop) in
    const [px, py] = voorXY(428, 197), [ox, oy] = voorXY(408, 229), [kx, ky] = voorXY(424, 264), [hx] = voorXY(414, 264);
    // straal eindigt recht boven de lijn naar het energielogo (zelfde x), op de lijn zon → panelen
    const ey = +(102 + (py - 102) * (ox - 200) / (px - 200)).toFixed(1);
    const oy2 = +(oy - (oy - ey) * .4).toFixed(1);   // lijn naar het logo begint iets hoger (over de onderrand van de panelen): langer
    return flow('zon', `M200 102L${ox} ${ey}M${ox} ${oy2}V${+(ky - (hx - ox)).toFixed(1)}Q${ox} ${ky} ${hx} ${ky}H${kx}`, lijnen.zon[1]) + (weg('auto') ? '' : flow('auto', laadPad(), lijnen.auto[1])) + `<g transform="${VOOR_T}">${rest}${KNOOP}</g>`;
  })()}</svg>
  <div class="l" data-v="soc" style="left:62.5%;top:88%">Accu –</div>
  <div class="w" data-v="huis" style="left:12.5%;top:94.7%">–</div>
  <div class="w" data-v="zon" style="left:37.5%;top:94.7%">–</div>
  <div class="w" data-v="accu" style="left:62.5%;top:94.7%">–</div>
  <div class="w" data-v="net" style="left:87.5%;top:94.7%">–</div></div>`;
};
// de woning-tekening staat inline in de pagina: dag/nacht via de klasse "nacht"
async function woningLaden() {
  const el = document.querySelector('.scene .tek'); if (!el) return;
  try { el.innerHTML = await (await fetch(`/static/scene/woning${TEKENING()}.svg?v=${V}`)).text(); } catch (e) { /* volgende opbouw */ }
}

// ── overzicht: links de tekening met twee tegels eronder, rechts klok, weer en Sonos ──
const KNOP = {
  vorige: '<path d="M6 5v14"/><path d="M19 5L9 12l10 7z"/>',
  volgende: '<path d="M18 5v14"/><path d="M5 5l10 7-10 7z"/>',
  speel: '<path d="M7 4.5l13 7.5-13 7.5z"/>',
  pauze: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
  noot: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  stil: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l4 6M21 9l-4 6"/>',
  luid: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  // bronnen van een WiiM
  wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  bluetooth: '<path d="M7 7l10 10-5 4V3l5 4L7 17"/>',
  'line-in': '<path d="M12 2v6M9 8h6v5a3 3 0 0 1-6 0zM12 16v6"/>',
  optical: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/>',
  hdmi: '<path d="M3 8h18v5l-3 3H6l-3-3z"/><path d="M7 11h10"/>',
  usb: '<path d="M12 2v16M8 6l4-4 4 4M7 12l5 3M17 10l-5 3"/><circle cx="12" cy="20" r="2"/>',
};
const knop = (k, extra = '') => `<svg viewBox="0 0 24 24" ${extra}>${KNOP[k]}</svg>`;

// weericonen (eigen lijntekeningen) en omschrijving per WMO-code
const WEERICO = {
  zon: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  maan: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  half: '<path d="M8.5 5.2V3.5M3.6 7.3l-1.2-1.2M13.4 7.3l1.2-1.2M2.5 11H1"/><path d="M5.2 13a4 4 0 1 1 7.4-3"/><path d="M8 20h10a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 8 20z"/>',
  wolk: '<path d="M6.5 19h11a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 6.5 19z"/>',
  mist: '<path d="M3 9h18M5 13h14M3 17h18"/>',
  regen: '<path d="M6.5 15h11a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 6.5 15z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  sneeuw: '<path d="M6.5 15h11a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 6.5 15z"/><path d="M8 19h.01M12 21h.01M16 19h.01M10 22h.01M14 22h.01" stroke-width="2.6"/>',
  onweer: '<path d="M6.5 14h11a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 6.5 14z"/><path d="M13 14l-2.5 4h3L11 22"/>',
};
function weerSoort(code, dag = true) {
  if (code === 0) return [dag ? 'zon' : 'maan', 'Helder', dag ? '#ffcc00' : '#c9c3ff'];
  if (code <= 2) return ['half', code === 1 ? 'Licht bewolkt' : 'Half bewolkt', '#ffcc00'];
  if (code === 3) return ['wolk', 'Bewolkt', '#aeb4c0'];
  if (code <= 48) return ['mist', 'Mist', '#aeb4c0'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['regen', code <= 55 ? 'Motregen' : code >= 80 ? 'Buien' : 'Regen', '#5ac8fa'];
  if (code <= 77 || code === 85 || code === 86) return ['sneeuw', 'Sneeuw', '#e5f2ff'];
  return ['onweer', 'Onweer', '#ffcc00'];
}
const weerIcoon = (code, dag, maat) => { const [k, , kl] = weerSoort(code, dag);
  return `<svg class="wi" viewBox="0 0 24 24" style="width:${maat}px;height:${maat}px;stroke:${kl}">${WEERICO[k]}</svg>`; };
const KORTEDAG = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'], KORTEDAG_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// datum als 'vrijdag 11 december' of 'Friday 11 December'
const datumTekst = d => I18N.taal === 'en' ? d.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'}) : `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]}`;

const RECHTS = {
  klok: () => `<div class="kaart klok"><div class="klokdeel"><div class="tijd" id="klok">--:--</div><div class="sub" id="klokdatum"></div></div><div class="klokweer" id="klokweer"></div></div>`,
  weerweek: () => `<div class="kaart weerweek"><div class="kaartkop">${esc(PLAATS ? 'Weer · ' + PLAATS : 'Weer')}</div><div id="weerweek"></div></div>`,
  weer: () => `<div class="kaart weer"><div class="kaartkop" id="weerkop">Weer</div><div class="wisselvak"><div id="weer"><div class="sub">Laden…</div></div>${MELD_WISSEL ? '<div id="meldingen"></div>' : ''}</div></div>`,
  // klok in de tekening: de meldingen krijgen een eigen vak dat altijd in beeld is (verborgen zolang er geen zijn)
  meldvak: () => `<div class="kaart meldvak" hidden><div class="kaartkop">Meldingen</div><div id="meldingen"></div></div>`,
  // nieuws (NU.nl): alleen als er plaats is (geen meldingen in beeld, of geen agenda)
  nieuwsvak: () => `<div class="kaart nieuwsvak" hidden><div class="kaartkop">Nieuws · NU.nl</div><div id="nieuwsvak"></div></div>`,
  sonos: () => `<div class="kaart sonos"><div class="kaartkop">Muziek</div><div class="kamers" id="kamers"></div>
      <div class="media"><div class="hoes" id="hoes">${knop('noot')}</div>
        <div class="titels"><b id="s-titel">–</b><span id="s-artiest"></span></div></div>
      <div class="bedien">
        <button type="button" data-a="previous" aria-label="Vorige">${knop('vorige')}</button>
        <button type="button" class="hoofd" data-a="speel" id="s-speel" aria-label="Afspelen of pauzeren">${knop('speel')}</button>
        <button type="button" data-a="next" aria-label="Volgende">${knop('volgende')}</button></div>
      <div class="volume"><button type="button" id="s-stil" aria-label="Geluid uit">${knop('luid')}</button>
        <input type="range" min="0" max="100" id="s-vol" aria-label="Volume"><b id="s-volw">–</b></div></div>`,
};
RECHTS.camera = () => `<button type="button" class="kaart hoofdcam" data-camgroot="${esc(HOOFDCAM.id)}"><img data-cam="${esc(HOOFDCAM.id)}" alt=""><span>${esc(HOOFDCAM.naam)}</span></button>`;
const SCENEBLOK = () => `<div class="ov-links"><div class="scenekader">${SCENE()}<div class="sceneweer" id="sceneweer"></div>
      ${KLOK_TEK ? '<div class="sceneklok' + (KLOKPLEK === 'links' ? ' links' : '') + '" id="sceneklok"><div class="tijd" id="klok">--:--</div><div class="sub" id="klokdatum"></div><div class="klokweer" id="klokweer"></div></div>' : ''}</div>
      <div class="ov-rij">
        <div class="tegel groot" data-t="g-accu">${icoon('accu', '#34c759')}
          <div style="width:100%"><div class="naam">Accu</div><div class="waarde">–</div><div class="balk"><i></i></div><div class="status">–</div></div></div>
        <div class="tegel groot" data-t="g-huis">${icoon('huis', '#0a84ff')}
          <div><div class="naam">Verbruik</div><div class="waarde">–</div><div class="status">nu in huis</div></div></div>
      </div><div class="meterblok" id="meterblok"></div></div>`;

const GROEPEN = {
  energie: () => `<h2>Energie</h2><div class="tegels">
      ${tegel('net', 'net', '#34c759', 'Net')}
      ${tegel('huis', 'huis', '#0a84ff', 'Verbruik')}
      ${tegel('gas', 'gas', meterKleur('gas'), 'Gasmeter')}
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
let NIEUWS_AAN = false, MELD_POPUP = false, MELD_WISSEL = false;   // MELD_WISSEL: meldingen wisselen af met de agenda of het weer (klok in een eigen vak)
let opbouw = '', HOOFDCAM = null, WEER_AAN = true, WEERPLEK = 'auto', KLOKPLEK = 'vak', KLOK_TEK = false;   // HOOFDCAM: camera op het hoofdscherm (Instellingen → Uiterlijk)
function opbouwen(tegels) {
  const groepen = tegels.filter(t => GROEPEN[t]);
  // klok rechts in de tekening (Instellingen → Uiterlijk): op de plek van de klok komt de agenda (of het weer), meldingen in een eigen vak
  KLOK_TEK = ['tekening', 'links'].includes(KLOKPLEK) && tegels.includes('scene') && tegels.includes('klok');
  // rechts naast de tekening, in de volgorde van Instellingen → Onderdelen op het dashboard
  // met de agenda staat het weer bij de klok of in de tekening, en alleen bij "Vak met week" in een eigen vak
  const ag = agendaAan(), hoofd = ag ? 'agenda' : 'weer';
  const rechts = tegels.filter(t => ['klok', 'agenda', 'weer', 'meldingen', 'sonos', 'camera'].includes(t) && (t !== 'sonos' || SPELERS.length) && (t !== 'agenda' || ag)
    && (t !== 'weer' || (WEER_AAN && (!ag || WEERPLEK === 'vak'))) && !(t === 'klok' && KLOK_TEK) && (t !== 'camera' || HOOFDCAM)).map(t => t === 'weer' && ag ? 'weerweek' : t);
  // meldingen: een eigen vak op hun plek in de lijst; staat de klok in een vak, dan is daar geen ruimte voor en wisselen ze af
  const m = rechts.indexOf('meldingen'); MELD_WISSEL = m >= 0 && !KLOK_TEK && rechts.includes(hoofd);
  if (m >= 0) MELD_WISSEL ? rechts.splice(m, 1) : rechts[m] = 'meldvak';
  if (NIEUWS_AAN && rechts.length) rechts.includes('sonos') ? rechts.splice(rechts.indexOf('sonos'), 0, 'nieuwsvak') : rechts.push('nieuwsvak');
  const links = tegels.includes('scene');
  const ov = links || rechts.length ? `<h2 class="nu-kop">Nu</h2><div class="overzicht${links ? '' : ' zonder-scene'}">${links ? SCENEBLOK() : ''}
      ${rechts.length ? `<div class="ov-rechts">${rechts.map(t => RECHTS[t === 'agenda' ? 'weer' : t]()).join('')}</div>` : ''}</div>` : '';
  if (PAGINA !== 'overzicht') { $('#inhoud').innerHTML = '<div id="pg"></div>'; pgHtml = ''; return; }
  SCENEHTML = '';
  $('#inhoud').innerHTML = ov || groepen.length ? ov + '<div id="scenebalk"></div>' + groepen.map(t => GROEPEN[t]()).join('')
    : '<div class="leeg">Nog niets ingesteld. Open de <a href="/admin">instellingen</a>.</div>';
  woningLaden();
  sonosKoppelen();
}

// ── pagina's (knoppen bovenaan) ──
const PAGINAS = [
  {id: 'overzicht', naam: 'Overzicht', ico: 'huis', kleur: '#0a84ff'},
  {id: 'homewizard', naam: 'HomeWizard', ico: 'bliksem', kleur: '#ff9f0a', toon: s => !hwBijEnergie(s) && (s.p1 || (s.meters || []).length)},
  {id: 'energie', naam: 'Energie', ico: 'zon', kleur: '#ffcc00', toon: s => s.anker || s.solaredge || (hwBijEnergie(s) && (s.p1 || (s.meters || []).length))},
  {id: 'sonos', naam: 'Muziek', ico: 'noot', kleur: '#ff2d55', toon: s => (s.sonos || []).length},
  {id: 'hue', naam: 'Verlichting', ico: 'lamp', kleur: '#bf5af2', toon: s => (s.hue && s.hue.status !== 'uit') || jbSchakelaars(s).length || tapoStekkers(s).length},
  {id: 'klimaat', naam: 'Klimaat', ico: 'thermo', kleur: '#ff6b35', toon: s => (s.tado && s.tado.status !== 'uit') || (s.adax && s.adax.status !== 'uit')},
  {id: 'stofzuiger', naam: 'Overig', ico: 'robot', kleur: '#5e5ce6', toon: s => (s.roborock && s.roborock.status !== 'uit') || (s.auto && s.auto.status !== 'uit') || (s.surepet && s.surepet.status !== 'uit') || (s.zeromouse && s.zeromouse.status !== 'uit') || (s.bambu && s.bambu.status !== 'uit') || (s.tv && s.tv.status !== 'uit') || (s.nas && s.nas.status !== 'uit') || (s.picnic && s.picnic.status !== 'uit') || (s.dhl && s.dhl.status !== 'uit')},   // auto en stofzuigers   // ook tijdens het (opnieuw) verbinden blijven tonen
  {id: 'beveiliging', naam: 'Beveiliging', ico: 'schild', kleur: '#30d158', toon: s => (s.cameras && s.cameras.status !== 'uit') || (s.ezviz && s.ezviz.status !== 'uit') || (s.jablotron && s.jablotron.status !== 'uit' && ((s.jablotron.secties || []).length || s.jablotron.fout)) || (s.xsense && s.xsense.status !== 'uit')},
];
let PAGINA = (location.hash.slice(1) || localStorage.getItem('pagina') || 'overzicht');
if (PAGINA === 'cameras' || PAGINA === 'jablotron') PAGINA = 'beveiliging';   // vroeger twee losse pagina's
if (!PAGINAS.some(p => p.id === PAGINA)) PAGINA = 'overzicht';
let pgHtml = '', tabsHtml = '', druk = false, LAATST = null;
function tabsTekenen(s) {
  const zicht = PAGINAS.filter(p => !p.toon || p.toon(s));
  if (!zicht.some(p => p.id === PAGINA)) PAGINA = PAGINA === 'homewizard' && zicht.some(p => p.id === 'energie') ? 'energie' : 'overzicht';
  const html = zicht.map(p => `<button type="button" data-p="${p.id}" class="${p.id === PAGINA ? 'actief' : ''}">${icoon(p.ico, p.kleur)}<b>${p.naam}</b></button>`).join('');
  if (tabsHtml !== html) $('#tabs').innerHTML = tabsHtml = html;
}
function naarPagina(id) {
  if (id === PAGINA) return;
  PAGINA = id; localStorage.setItem('pagina', PAGINA); history.replaceState(null, '', '#' + PAGINA);
  opbouw = ''; if (LAATST) bijwerken(LAATST);
  const balk = $('#tabs'), b = balk.querySelector('.actief');      // gekozen tab in beeld schuiven (smal scherm)
  if (b) balk.scrollLeft = b.offsetLeft - (balk.clientWidth - b.offsetWidth) / 2;
}
$('#tabs').onclick = e => { const b = e.target.closest('[data-p]'); if (b) naarPagina(b.dataset.p); };
const POPUP = "#camgroot,#codeklavier,#favkeuze,#nulaag";
// scherm vast: past de pagina helemaal in beeld (zoals het dashboard op een tablet), dan mag hij niet meeveren (iOS doet dat
// standaard). Schuifjes en vakken die zelf scrollen blijven werken; een langere pagina blijft gewoon te scrollen
addEventListener("touchmove", e => {
  if (e.touches.length !== 1 || !e.cancelable) return;
  if (document.documentElement.scrollHeight > innerHeight + 2 && !document.querySelector(POPUP)) return;
  if (e.target.closest("input,select,textarea")) return;
  for (let n = e.target; n && n !== document.body; n = n.parentElement) {
    const c = getComputedStyle(n);
    if ((n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(c.overflowX)) || (n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(c.overflowY))) return;
  }
  e.preventDefault();
}, {passive: false});
// vanzelf terug naar het overzicht na een tijd niets doen (Instellingen → Uiterlijk; 0 = uit)
let AANGERAAKT = Date.now();
for (const n of ['pointerdown', 'touchmove', 'wheel', 'scroll', 'keydown', 'input'])
  addEventListener(n, () => { AANGERAAKT = Date.now(); }, {passive: true, capture: true});
setInterval(() => {
  const na = +((LAATST && LAATST.uiterlijk) || {}).terug_na || 0;
  if (!na || PAGINA === 'overzicht') return;
  if (ORDENEN || HUE_EDIT || document.querySelector(POPUP)) { AANGERAAKT = Date.now(); return; }   // bv. camera groot in beeld
  if (Date.now() - AANGERAAKT >= na * 1000) { naarPagina('overzicht'); scrollTo(0, 0); }
}, 1000);

const kwh = v => v == null ? '–' : getal(v, 1) + ' kWh';
const stat = (lab, val, sub = '') => `<div class="stat"><span>${lab}</span><b>${val}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
const leeg = t => `<div class="leeg">${t}</div>`;

// ── verbruik van de laatste 24 uur (uit /api/historie, eens per minuut opgehaald op de HomeWizard-pagina) ──
let HIST = null, HIST_T = 0;
function demoHist() {
  const nu = Date.now() / 1000, reeks = {};
  const se = (LAATST && LAATST.solaredge) || {};
  for (const sl of ['p1', ...METERS.map(m => 'm:' + m.id), 'se', ...(se.omvormers || []).map(o => 'se:' + o.host)]) {
    let kwh = 100, r = [], basis = sl === 'p1' ? 400 : 20 + (sl.length * 37) % 120;
    for (let t = Math.floor((nu - 86400) / 600) * 600; t <= nu; t += 600) {
      const u = new Date(t * 1000).getHours() + new Date(t * 1000).getMinutes() / 60;
      let w = basis * (0.4 + 0.6 * Math.max(0, Math.sin((u - 6) / 24 * 2 * Math.PI))) + (u > 17 && u < 22 ? basis * 1.5 : 0) + Math.random() * basis * .2;
      if (sl === 'p1' && u > 10 && u < 15) w -= 900 * Math.sin((u - 10) / 5 * Math.PI);
      if (sl.startsWith('se')) w = u > 8.5 && u < 16.5 ? (sl === 'se' ? 2400 : 1200) * Math.sin((u - 8.5) / 8 * Math.PI) * (.8 + Math.random() * .2) : 0;
      kwh += Math.max(0, w) / 6000; r.push([t, Math.round(w), +kwh.toFixed(3)]);
    }
    reeks[sl] = r;
  }
  return {vak: 600, reeks};
}
function histHalen() {
  if (Date.now() - HIST_T < 60000) return;
  HIST_T = Date.now();
  if (DEMO) { HIST = demoHist(); return; }
  fetch('/api/historie').then(r => r.json()).then(d => { HIST = d; pgHtml = ''; paginaTekenen(LAATST); }).catch(() => {});
}
// verbruik dit (contract)jaar van een kWh-meter of stekker; "sinds" zolang het begin van het jaar nog ontbreekt
function jaarStat(m) {
  const per = (j, naam, gewoon) => { if (!j) return '';
    const datum = new Date(j.vanaf).toLocaleDateString('nl-NL', {day: 'numeric', month: 'short'});
    return stat(naam, kwh(j.kwh), !j.volledig ? 'sinds ' + datum : gewoon(j.vanaf) ? '' : 'vanaf ' + datum); };
  return per(m.maand, 'Deze maand', d => d.endsWith('-01')) + per(m.jaar, 'Dit jaar', d => d.endsWith('-01-01'));
}
function vandaagKwh(sl) {
  const r = HIST && HIST.reeks[sl]; if (!r) return null;
  const mid = new Date().setHours(0, 0, 0, 0) / 1000;
  const eerst = r.find(p => p[0] >= mid - 600 && p[2] != null), laatst = [...r].reverse().find(p => p[2] != null);
  return eerst && laatst && laatst[2] >= eerst[2] ? laatst[2] - eerst[2] : null;
}
const GRAFKLEUR = '#bf5af2';
function grafiek(sl, kleur, fmt = watt, dag = null) {
  const bron = dag ? dag.bron : HIST, zon = sl === 'se' || sl.startsWith('se:'), accu = sl === 'accu', gas = sl === 'gas';   // SolarEdge: opwek
  let r = bron && bron.reeks[sl];
  if (gas && r) r = r.map((p, i) => [p[0], i && p[2] != null && r[i - 1][2] != null ? Math.max(0, p[2] - r[i - 1][2]) : 0, p[2]]);   // m³ per 10 minuten
  const vul = sl === 'water' ? '#64d2ff' : sl === 'gas' ? '#ff453a' : null;      // water lichtblauw, gas rood
  if (!r || r.length < 2) return `<div class="graf"><div class="graf-leeg">De grafiek vult zich vanzelf: elke 10 minuten een streepje</div></div>`;
  // Instellingen → Uiterlijk: laatste 24 uur (standaard) of vandaag (van 0:00 tot 24:00, vult zich gedurende de dag)
  const vandaag = ((LAATST && LAATST.uiterlijk) || {}).grafiek === 'vandaag' || !!(dag && dag.van);
  const W = 288, H = 64, nu = Date.now() / 1000, van = dag && dag.van ? dag.van : vandaag ? new Date().setHours(0, 0, 0, 0) / 1000 : nu - 86400, tot = van + 86400;
  // zonnepanelen: de nacht (23:00–04:00) weglaten, de tijdas loopt alleen door de dag-uren
  const DAG = [4, 23], dagTijd = (a, b) => { let s = 0;              // seconden tussen a en b die tussen 04:00 en 23:00 vallen
    for (let d = new Date(a * 1000).setHours(0, 0, 0, 0) / 1000 - 86400; d < b; d += 86400) {
      const o = new Date(d * 1000); o.setHours(DAG[0]); const v0 = o / 1000; o.setHours(DAG[1]); const v1 = o / 1000;
      s += Math.max(0, Math.min(b, v1) - Math.max(a, v0)); }
    return s; };
  const binnen = t => { const u = new Date(t * 1000).getHours(); return u >= DAG[0] && u < DAG[1]; };
  const zicht = r.filter(p => p[0] + 600 > van && p[0] < tot && (!zon || binnen(p[0])));
  const ws = zicht.length ? zicht.map(p => p[1]) : [0], max = Math.max(gas ? .02 : 10, ...ws), min = Math.min(0, ...ws), span = max - min;
  const totDag = zon ? dagTijd(van, tot) : 86400;
  const x = t => (zon ? dagTijd(van, t) : t - van) / totDag * W, y = v => H - (v - min) / span * H, y0 = y(0);
  const staven = zicht.map(p => {
    const a = Math.max(0, x(p[0])), b = Math.min(W, x(p[0] + 600)), yy = y(p[1]);
    const kl = accu ? (p[1] >= 0 ? '#30d158' : '#0a84ff') : vul || (p[1] < 0 || zon ? '#30d158' : GRAFKLEUR);
    return `<rect x="${a.toFixed(1)}" y="${Math.min(yy, y0).toFixed(1)}" width="${Math.max(.6, b - a - .4).toFixed(1)}" height="${Math.max(.6, Math.abs(y0 - yy)).toFixed(1)}" fill="${kl}"/>`;   // afname paars; teruglevering en zonnepanelen groen; accu: laden groen, ontladen blauw
  }).join('');
  // accu: lading (%) als lijn over de staafjes
  const socLijn = accu ? (() => { const pt = zicht.filter(p => p[2] != null).map(p => `${(x(p[0] + 300)).toFixed(1)},${(H - p[2] / 100 * H).toFixed(1)}`);
    return pt.length > 1 ? `<polyline points="${pt.join(' ')}" fill="none" stroke="#fff" stroke-width="1.4" opacity=".8" vector-effect="non-scaling-stroke"/>` : ''; })() : '';
  const uren = [];                                       // streepjes om 0, 6, 12 en 18 uur
  for (let t = Math.ceil(van / 3600) * 3600; t < (vandaag ? tot : nu); t += 3600) { const u = new Date(t * 1000).getHours();
    if (zon ? u === DAG[0] || u % 6 === 0 && binnen(t) : u % 6 === 0) uren.push([x(t), u]); }
  const piek = Math.max(...ws);
  // aantikken: per staafje [van, tot (in grafiek-eenheden), tijd, regels]
  const tik = zicht.map(p => { const a = Math.max(0, x(p[0])), b = Math.min(W, x(p[0] + 600)), w = p[1];
    const regel = accu ? (w >= 0 ? 'laden ' : 'ontladen ') + fmt(Math.abs(w)) : sl === 'p1' && w < 0 ? 'terug ' + fmt(-w) : fmt(w);
    return [+a.toFixed(1), +b.toFixed(1), uurTekst(p[0]) + '–' + uurTekst(p[0] + 600), [regel, ...(accu && p[2] != null ? ['lading ' + Math.round(p[2]) + ' %'] : [])]]; });
  const kop = accu ? `<span><i class="gl" style="background:#30d158"></i>laden <i class="gl" style="background:#0a84ff"></i>ontladen <i class="gl lijn"></i>lading</span>`
    : `<span>piek ${fmt(piek)}</span>`;
  return `<div class="graf"><div class="graf-kop"><span>${dag ? 'per 10 minuten' : vandaag ? 'Vandaag' : 'Laatste 24 uur'}</span>${kop}</div>
    <div class="tikwrap"><svg class="tikgraf" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-w="${W}" data-tik="${esc(JSON.stringify(tik))}" aria-label="Tik op de grafiek voor de waarde">${uren.map(([ux]) => `<line x1="${ux.toFixed(1)}" x2="${ux.toFixed(1)}" y1="0" y2="${H}" class="uurlijn"/>`).join('')}
      ${min < 0 ? `<line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="uurlijn"/>` : ''}${staven}${socLijn}</svg><div class="prijsbel tikbel" hidden></div></div>
    <div class="graf-uren">${uren.map(([ux, u]) => `<span style="left:${(ux / W * 100).toFixed(1)}%">${String(u).padStart(2, '0')}:00</span>`).join('')}</div></div>`;
}
// ── Energie: zon, accu en net in één grafiek (lijnen); boven 0 = het huis in, onder 0 = het huis uit ──
const MIX = [['zon', 'se', 'Zon', '#30d158', 1], ['accu', 'accu', 'Accu', '#0a84ff', -1], ['net', 'p1', 'Net', '#bf5af2', 1]];   // [id, reeks, naam, kleur, teken]
const MIX_UIT = new Set(JSON.parse(localStorage.getItem('mixUit') || '[]'));
// periode van de grafiek: dag (10 minuten, tot een week terug), week of maand (dagtotalen uit de dagstanden)
const PER = {soort: 'dag', stap: 0}, PER_DATA = {};
const isoDag = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function perHalen(sleutel, url, vers = 60000) {
  const c = PER_DATA[sleutel];
  if (c && (c.data || c.bezig) && Date.now() - c.t < vers) return c.data;
  PER_DATA[sleutel] = {t: Date.now(), data: c && c.data, bezig: true};
  if (DEMO) return null;
  fetch(url).then(r => r.json()).then(d => { PER_DATA[sleutel] = {t: Date.now(), data: d}; pgHtml = ''; paginaTekenen(LAATST); })
    .catch(() => { PER_DATA[sleutel].bezig = false; });
  return c && c.data;
}
// per kaart (zonnepanelen, P1, gas, water, elke meter) een eigen periode; zonder sleutel: Zon, accu en net
const PERK = {};
const perSt = k => k ? (PERK[k] = PERK[k] || {soort: 'dag', stap: 0}) : PER;
function perPeriode(st = PER) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (st.soort === 'dag') {
    d.setDate(d.getDate() - st.stap); const e = new Date(d); e.setDate(e.getDate() + 1);
    const naam = st.stap === 1 ? 'Gisteren' : d.toLocaleDateString('nl-NL', {weekday: 'long', day: 'numeric', month: 'long'});
    return {van: d, tot: e, naam, max: 7};
  }
  if (st.soort === 'week') {
    d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * st.stap); const e = new Date(d); e.setDate(e.getDate() + 7);
    const z = new Date(e); z.setDate(z.getDate() - 1);
    const kort = x => x.toLocaleDateString('nl-NL', {day: 'numeric', month: 'short'});
    return {van: d, tot: e, naam: st.stap === 0 ? 'Deze week' : st.stap === 1 ? 'Vorige week' : kort(d) + ' – ' + kort(z), max: 60};
  }
  if (st.soort === 'jaar') {                         // (contract)jaar zoals bij Instellingen, bv. vanaf 1 november
    const u = (LAATST && LAATST.uiterlijk) || {}, jm = Math.min(12, Math.max(1, +u.jaarstart || 1)), jd = Math.min(28, Math.max(1, +u.startdag || 1));
    const b = new Date(d.getFullYear(), jm - 1, jd); if (b > d) b.setFullYear(b.getFullYear() - 1);
    b.setFullYear(b.getFullYear() - st.stap); const e = new Date(b); e.setFullYear(e.getFullYear() + 1);
    const z = new Date(e); z.setDate(z.getDate() - 1); const kort = x => x.toLocaleDateString('nl-NL', {month: 'short', year: 'numeric'}).replace('.', '');
    const naam = jm === 1 && jd === 1 ? (st.stap === 0 ? 'Dit jaar' : String(b.getFullYear())) : kort(b) + ' – ' + kort(z);
    return {van: b, tot: e, naam, max: 2, jaar: true};
  }
  d.setDate(1); d.setMonth(d.getMonth() - st.stap); const e = new Date(d); e.setMonth(e.getMonth() + 1);
  return {van: d, tot: e, naam: d.toLocaleDateString('nl-NL', {month: 'long', year: 'numeric'}), max: 14};
}
function perKop(naam, k = '') {
  const st = perSt(k), p = perPeriode(st);
  return `<div class="perbalk${k ? ' klein' : ''}" data-pk="${esc(k)}"><div class="segment perkeuze">${[['dag', 'Dag'], ['week', 'Week'], ['maand', 'Maand'], ['jaar', 'Jaar']].map(([s, t]) =>
      `<button type="button" data-per="${s}" class="${st.soort === s ? 'actief' : ''}">${t}</button>`).join('')}</div>
    <div class="pernav"><button type="button" class="knop rond" data-stap="1" ${st.stap >= p.max ? 'disabled' : ''} aria-label="Eerder">‹</button>
      <b>${naam}</b><button type="button" class="knop rond" data-stap="-1" ${st.stap <= 0 ? 'disabled' : ''} aria-label="Later">›</button></div></div>`;
}
// dagen van een periode op een rij: [datum, dagtotalen]; bij Jaar per maand opgeteld
function somDagen(ds) {
  const u = {m: {}};
  for (const x of ds) for (const [k, v] of Object.entries(x)) {
    if (k === 'm') { for (const [i, w] of Object.entries(v || {})) if (w != null) u.m[i] = (u.m[i] || 0) + w; }
    else if (typeof v === 'number') u[k] = (u[k] || 0) + v; }
  return u;
}
function perLijst(p, dagen) {
  const lijst = [];
  if (p.jaar) {
    for (let i = 0; i < 12; i++) { const a = new Date(p.van); a.setMonth(a.getMonth() + i); const e = new Date(a); e.setMonth(e.getMonth() + 1);
      const va = isoDag(a), te = isoDag(e), ds = dagen.filter(x => x.dag >= va && x.dag < te);
      lijst.push([a, ds.length ? somDagen(ds) : undefined]); }
    return lijst;
  }
  const per = Object.fromEntries(dagen.map(x => [x.dag, x]));
  for (const d = new Date(p.van); d < p.tot; d.setDate(d.getDate() + 1)) lijst.push([new Date(d), per[isoDag(d)]]);
  return lijst;
}
const perLabel = (d, p, st) => p.jaar ? d.toLocaleDateString('nl-NL', {month: 'short'}).replace('.', '') : st.soort === 'week' ? d.toLocaleDateString('nl-NL', {weekday: 'short'}) : (d.getDate() === 1 || d.getDate() % 5 === 0) ? d.getDate() : '';
const perTikNaam = (d, p) => p.jaar ? d.toLocaleDateString('nl-NL', {month: 'long', year: 'numeric'}) : d.toLocaleDateString('nl-NL', {weekday: 'short', day: 'numeric', month: 'short'});
const dagenUrl = p => `/api/historie/dagen?van=${isoDag(p.van)}&tot=${isoDag(new Date(p.tot - 86400000))}`;
// eigen grafiek per kaart: Dag = per 10 minuten (zoals altijd), Week/Maand/Jaar = staven uit de dagstanden
function perGrafiek(sl, kleur, fmt = watt) {
  const st = perSt(sl), p = perPeriode(st);
  if (st.soort === 'dag') {
    if (st.stap === 0) return perKop(((LAATST && LAATST.uiterlijk) || {}).grafiek === 'vandaag' ? 'Vandaag' : 'Laatste 24 uur', sl) + grafiek(sl, kleur, fmt, {bron: HIST});
    const van = p.van / 1000, bron = perHalen('r:' + van, `/api/historie?van=${van}&tot=${p.tot / 1000}`, 600000);
    return perKop(p.naam, sl) + (bron ? grafiek(sl, kleur, fmt, {bron, van}) : '<div class="graf"><div class="graf-leeg">Laden…</div></div>');
  }
  const url = dagenUrl(p), d = perHalen('d:' + url, url, st.stap === 0 ? 60000 : 600000), kop = perKop(p.naam, sl);
  if (!d) return kop + '<div class="graf"><div class="graf-leeg">Laden…</div></div>';
  const waarde = x => !x ? null : sl === 'p1' ? x.imp : sl === 'se' ? x.zon : sl === 'gas' ? x.gas : sl === 'water' ? x.water : (x.m || {})[sl.slice(2)];
  const terug = x => sl === 'p1' && x ? x.exp : null;
  const eenh = sl === 'gas' ? v => getal(v, 2) + ' m³' : sl === 'water' ? v => getal(v * 1000, 0) + ' L' : kwh;
  const kl = sl === 'se' ? '#30d158' : sl === 'water' ? '#64d2ff' : sl === 'gas' ? '#ff453a' : GRAFKLEUR;
  const lijst = perLijst(p, d.dagen || []);
  if (!lijst.some(([, x]) => waarde(x) != null)) return kop + '<div class="graf"><div class="graf-leeg">Nog geen gegevens voor deze periode: het paneel houdt de standen per dag bij sinds december 2026.</div></div>';
  const max = Math.max(...lijst.map(([, x]) => waarde(x) || 0), 1e-6), min = -Math.max(0, ...lijst.map(([, x]) => terug(x) || 0));
  const W = 288, H = 64, n = lijst.length, bw = W / n, y = v => 2 + (H - 4) * (max - v) / (max - min), y0 = y(0);
  let staven = '', som = 0, somT = 0;
  const tik = lijst.map(([dd, x], i) => {
    const a = i * bw + bw * .14, br = bw * .72, v = waarde(x), t = terug(x);
    if (v) { som += v; staven += `<rect x="${a.toFixed(1)}" y="${y(v).toFixed(1)}" width="${br.toFixed(1)}" height="${Math.max(.4, y0 - y(v)).toFixed(1)}" fill="${kl}" rx=".8"/>`; }
    if (t) { somT += t; staven += `<rect x="${a.toFixed(1)}" y="${y0.toFixed(1)}" width="${br.toFixed(1)}" height="${Math.max(.4, y(-t) - y0).toFixed(1)}" fill="#30d158" rx=".8" opacity=".8"/>`; }
    return [+(i * bw).toFixed(1), +((i + 1) * bw).toFixed(1), perTikNaam(dd, p),
      v == null ? ['geen gegevens'] : sl === 'p1' ? ['afgenomen ' + kwh(v), ...(t != null ? ['teruggeleverd ' + kwh(t)] : [])] : [eenh(v)]];
  });
  const totaal = sl === 'p1' ? `afgenomen ${kwh(som)} · terug ${kwh(somT)}` : `totaal ${eenh(som)}`;
  return kop + `<div class="graf"><div class="graf-kop"><span>${p.jaar ? 'per maand' : 'per dag'}</span><span>${totaal}</span></div>
    <div class="tikwrap"><svg class="tikgraf" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-w="${W}" data-tik="${esc(JSON.stringify(tik))}" aria-label="Tik op een staaf voor de waarde">
      ${staven}${min < 0 ? `<line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="nullijn"/>` : ''}</svg><div class="prijsbel tikbel" hidden></div></div>
    <div class="graf-uren dagen">${lijst.map(([dd], i) => `<span style="left:${((i + .5) / n * 100).toFixed(1)}%">${perLabel(dd, p, st)}</span>`).join('')}</div></div>`;
}
// dagtotalen (kWh) onder de grafiek
function perTotalen(dagen) {
  if (!dagen || !dagen.length) return '';
  const som = k => dagen.some(x => x[k] != null) ? dagen.reduce((s, x) => s + (x[k] || 0), 0) : null;
  const t = {zon: som('zon'), imp: som('imp'), exp: som('exp'), ain: som('accu_in'), auit: som('accu_uit'), huis: som('huis')};
  const zelf = t.huis > .05 && t.imp != null ? Math.round(Math.max(0, Math.min(1, 1 - t.imp / t.huis)) * 100) + ' %' : null;
  return `<div class="stats pertot">${t.huis != null ? stat('Verbruik', kwh(t.huis)) : ''}${t.zon != null ? stat('Zon', kwh(t.zon)) : ''}
    ${t.imp != null ? stat('Uit het net', kwh(t.imp)) : ''}${t.exp != null ? stat('Teruggeleverd', kwh(t.exp)) : ''}
    ${t.ain != null ? stat('Accu geladen', kwh(t.ain), t.auit != null ? 'ontladen ' + kwh(t.auit) : '') : ''}${zelf ? stat('Zelfvoorzienend', zelf) : ''}</div>`;
}
function energieMix() {
  const p = perPeriode();
  const dagUrl = dagenUrl(p);
  const dagD = perHalen('d:' + dagUrl, dagUrl, PER.stap === 0 ? 60000 : 600000);
  if (PER.soort !== 'dag') return mixDagen(p, dagD && dagD.dagen);
  let bron = HIST, van, naam;
  const totaal = perTotalen(dagD && dagD.dagen);
  const vandaag = ((LAATST && LAATST.uiterlijk) || {}).grafiek === 'vandaag' || PER.stap > 0;
  const nu = Date.now() / 1000;
  if (PER.stap > 0) {
    van = p.van / 1000;
    const url = `/api/historie?van=${van}&tot=${p.tot / 1000}`;
    bron = perHalen('r:' + van, url, 600000);
    naam = p.naam;
  } else { van = vandaag ? new Date().setHours(0, 0, 0, 0) / 1000 : nu - 86400; naam = vandaag ? 'Vandaag' : 'Laatste 24 uur'; }
  const reeks = MIX.filter(([, sl]) => bron && bron.reeks[sl] && bron.reeks[sl].length > 1);
  const kop = `<h2>Zon, accu en net</h2><div class="kaart">${perKop(naam)}`;
  if (!reeks.length) return kop + `<div class="graf-leeg">${bron ? 'Geen gegevens voor deze dag: het paneel bewaart de grafiek een week.' : 'Laden…'}</div></div>`;
  const W = 288, H = 120, tot = van + 86400;
  const aan = reeks.filter(([id]) => !MIX_UIT.has(id));
  // per vak van 10 minuten: de waarde van elke bron (+ = het huis in, - = eruit)
  const vakken = new Map();
  for (const [id, sl, , , teken] of aan)
    for (const q of bron.reeks[sl]) if (q[0] + 600 > van && q[0] < tot && q[1] != null) {
      if (!vakken.has(q[0])) vakken.set(q[0], {});
      vakken.get(q[0])[id] = q[1] * teken;
    }
  const tijden = [...vakken.keys()].sort((x, y) => x - y);
  let max = 100, min = 0;
  for (const t of tijden) { const v = Object.values(vakken.get(t));
    max = Math.max(max, v.filter(w => w > 0).reduce((s, w) => s + w, 0)); min = Math.min(min, v.filter(w => w < 0).reduce((s, w) => s + w, 0)); }
  const span = max - min, x = t => (t - van) / 86400 * W, y = v => 4 + (H - 8) * (max - v) / span, y0 = y(0);
  const kleur = Object.fromEntries(MIX.map(([id, , , kl]) => [id, kl]));
  let staven = '', saldo = '', vorig = null;
  for (const t of tijden) {
    const v = vakken.get(t), a = Math.max(0, x(t)), b = Math.min(W, x(t + 600)), br = Math.max(.6, b - a - .4);
    let op = 0, neer = 0;                                  // gestapeld: boven 0 de bronnen, onder 0 waar de stroom heen gaat
    for (const [id] of aan) { const w = v[id]; if (!w) continue;
      const v0 = w > 0 ? op : neer, v1 = v0 + w; if (w > 0) op = v1; else neer = v1;
      staven += `<rect x="${a.toFixed(1)}" y="${Math.min(y(v0), y(v1)).toFixed(1)}" width="${br.toFixed(1)}" height="${Math.max(.4, Math.abs(y(v1) - y(v0))).toFixed(1)}" fill="${kleur[id]}"/>`; }
    // + en - van elkaar afgetrokken: met alle drie aan is dat het verbruik van het huis
    saldo += (vorig && t - vorig < 1800 ? 'L' : 'M') + x(t + 300).toFixed(1) + ' ' + y(op + neer).toFixed(1); vorig = t;
  }
  const allesAan = aan.length === reeks.length && reeks.length === MIX.length, saldoNaam = allesAan ? 'verbruik' : 'saldo';
  const naamVan = Object.fromEntries(MIX.map(([id, , nm]) => [id, nm]));
  const tik = tijden.map(t => { const v = vakken.get(t), som = Object.values(v).reduce((s, w) => s + w, 0);
    return [+Math.max(0, x(t)).toFixed(1), +Math.min(W, x(t + 600)).toFixed(1), uurTekst(t) + '–' + uurTekst(t + 600),
      [...aan.filter(([id]) => v[id] != null).map(([id]) => `<span style="color:${kleur[id]}">${naamVan[id]}</span> ${watt(v[id])}`),
       ...(aan.length > 1 ? [`${saldoNaam} ${watt(som)}`] : [])]]; });
  const uren = [];
  for (let t = Math.ceil(van / 3600) * 3600; t < (vandaag ? tot : nu); t += 3600) { const u = new Date(t * 1000).getHours(); if (u % 6 === 0) uren.push([x(t), u]); }
  return kop + `${mixKnoppen(reeks)}
    <div class="graf mix"><div class="graf-kop"><span>per 10 minuten</span><span>boven: het huis in · onder: eruit · <i class="gl lijn"></i>${saldoNaam}</span></div>
    <div class="mixvlak"><div class="mixas"><span>${watt(max)}</span>${min < 0 ? `<span style="top:${(y0 / H * 100).toFixed(1)}%">0</span><span class="onder">${watt(min)}</span>` : ''}</div>
    <svg class="tikgraf" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-w="${W}" data-tik="${esc(JSON.stringify(tik))}" aria-label="Tik op de grafiek voor de waarden">${uren.map(([ux]) => `<line x1="${ux.toFixed(1)}" x2="${ux.toFixed(1)}" y1="0" y2="${H}" class="uurlijn"/>`).join('')}
      ${staven}<line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="nullijn"/>
      ${aan.length > 1 ? `<path d="${saldo}" fill="none" stroke="#fff" stroke-width="1.5" opacity=".9" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>` : ''}</svg><div class="prijsbel tikbel" hidden></div></div>
    <div class="graf-uren">${uren.map(([ux, u]) => `<span style="left:${(ux / W * 100).toFixed(1)}%">${String(u).padStart(2, '0')}:00</span>`).join('')}</div></div>${totaal}</div>`;
}
const mixKnoppen = reeks => `<div class="mixknoppen">${reeks.map(([id, , naam, kl]) => `<button type="button" class="mixknop${MIX_UIT.has(id) ? '' : ' aan'}" data-mix="${id}" style="--kl:${kl}" aria-pressed="${!MIX_UIT.has(id)}"><i></i>${naam}</button>`).join('')}</div>`;
// week en maand: per dag een staaf in kWh; boven 0 zon, accu (ontladen) en net, onder 0 teruglevering en accu (laden)
function mixDagen(p, dagen) {
  const kop = `<h2>Zon, accu en net</h2><div class="kaart">${perKop(p.naam)}`;
  if (!dagen) return kop + '<div class="graf-leeg">Laden…</div></div>';
  const lijst = perLijst(p, dagen);
  if (!dagen.length) return kop + '<div class="graf-leeg">Nog geen gegevens voor deze periode: het paneel houdt de meterstanden per dag bij sinds 12 december 2026.</div></div>';
  const kleur = Object.fromEntries(MIX.map(([id, , , kl]) => [id, kl]));
  const reeks = MIX.filter(([id]) => dagen.some(x => id === 'zon' ? x.zon != null : id === 'accu' ? x.accu_in != null : x.imp != null));
  const aan = new Set(reeks.filter(([id]) => !MIX_UIT.has(id)).map(([id]) => id));
  const delen = x => !x ? [] : [['zon', x.zon, 'Zon'], ['accu', x.accu_uit, 'Accu ontladen'], ['net', x.imp, 'Uit het net'],
    ['net', -(x.exp || 0), 'Teruggeleverd'], ['accu', -(x.accu_in || 0), 'Accu geladen']].filter(([id, v]) => aan.has(id) && v);
  let max = 1, min = 0;
  for (const [, x] of lijst) { const d = delen(x); max = Math.max(max, d.filter(q => q[1] > 0).reduce((s, q) => s + q[1], 0)); min = Math.min(min, d.filter(q => q[1] < 0).reduce((s, q) => s + q[1], 0)); }
  const W = 288, H = 120, n = lijst.length, bw = W / n, y = v => 4 + (H - 8) * (max - v) / (max - min), y0 = y(0);
  let staven = '', lijn = '';
  const tik = [];
  lijst.forEach(([d, x], i) => {
    const a = i * bw + bw * .12, br = bw * .76; let op = 0, neer = 0;
    for (const [id, v] of delen(x)) { const v0 = v > 0 ? op : neer, v1 = v0 + v; if (v > 0) op = v1; else neer = v1;
      staven += `<rect x="${a.toFixed(1)}" y="${Math.min(y(v0), y(v1)).toFixed(1)}" width="${br.toFixed(1)}" height="${Math.max(.4, Math.abs(y(v1) - y(v0))).toFixed(1)}" fill="${kleur[id]}" rx=".8"${v < 0 ? ' opacity=".7"' : ''}/>`; }
    if (x && x.huis != null && aan.size === reeks.length) lijn += `<line x1="${a.toFixed(1)}" x2="${(a + br).toFixed(1)}" y1="${y(x.huis).toFixed(1)}" y2="${y(x.huis).toFixed(1)}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    tik.push([+(i * bw).toFixed(1), +((i + 1) * bw).toFixed(1), perTikNaam(d, p),
      !x ? ['geen gegevens'] : [x.huis != null ? 'verbruik ' + kwh(x.huis) : '', ...delen(x).map(([id, v, t]) => `<span style="color:${kleur[id]}">${t}</span> ${kwh(Math.abs(v))}`)].filter(Boolean)]);
  });
  const label = d => perLabel(d, p, PER);
  return kop + `${mixKnoppen(reeks)}
    <div class="graf mix"><div class="graf-kop"><span>${p.jaar ? 'per maand' : 'per dag'} (kWh)</span><span>boven: het huis in · onder: eruit${aan.size === reeks.length ? ' · <i class="gl lijn"></i>verbruik' : ''}</span></div>
    <div class="mixvlak"><div class="mixas"><span>${kwh(max)}</span>${min < 0 ? `<span style="top:${(y0 / H * 100).toFixed(1)}%">0</span><span class="onder">${kwh(min)}</span>` : ''}</div>
    <svg class="tikgraf" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-w="${W}" data-tik="${esc(JSON.stringify(tik))}" aria-label="Tik op een dag voor de waarden">
      ${staven}<line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" class="nullijn"/>${lijn}</svg><div class="prijsbel tikbel" hidden></div></div>
    <div class="graf-uren dagen">${lijst.map(([d], i) => `<span style="left:${((i + .5) / n * 100).toFixed(1)}%">${label(d, i)}</span>`).join('')}</div></div>${perTotalen(dagen)}</div>`;
}
document.addEventListener('click', e => {
  const k = e.target.closest && e.target.closest('.perbalk [data-per],.perbalk [data-stap]'); if (!k) return;
  const st = perSt(k.closest('.perbalk').dataset.pk);
  if (k.dataset.per) { st.soort = k.dataset.per; st.stap = 0; }
  else st.stap = Math.max(0, Math.min(perPeriode(st).max, st.stap + +k.dataset.stap));
  pgHtml = ''; paginaTekenen(LAATST);
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-mix]'); if (!b) return;
  const id = b.dataset.mix;
  if (MIX_UIT.has(id)) MIX_UIT.delete(id); else MIX_UIT.add(id);
  localStorage.setItem('mixUit', JSON.stringify([...MIX_UIT]));
  pgHtml = ''; paginaTekenen(LAATST);
});
// ── auto (Skoda / Volkswagen): accu, bereik en laden ──
const autoLijst = s => ((s && s.auto && s.auto.autos) || []).filter(v => v.soc != null || v.bereik != null);
const autoHoofd = s => { const l = autoLijst(s); return l.find(v => v.laadt) || l[0] || null; };
function autoKaarten(s) {
  const au = s.auto; if (!au || au.status === 'uit') return '';
  if (au.status === 'fout') return '<h2>Auto</h2>' + leeg('Auto: ' + esc(au.fout));
  const l = autoLijst(s); if (!l.length) return au.wacht ? '<h2>Auto</h2>' + leeg('Gegevens van de auto worden opgehaald…') : '';
  return '<h2>Auto</h2><div class="kaarten">' + l.map(v => { const kl = v.laadt ? '#30d158' : v.soc != null && v.soc < 20 ? '#ff453a' : '#0a84ff';
    const klaar = v.laadt && v.klaar ? new Date(v.klaar).toLocaleTimeString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {hour: '2-digit', minute: '2-digit'}) : '';
    return `<div class="kaart"><div class="kaartrij">${icoon('auto', kl)}<div><b>${esc(v.naam || 'Auto')}</b><div class="sub">${esc([v.laden_tekst, ({skoda: 'Škoda', volkswagen: 'Volkswagen'})[String(v.merk || '').toLowerCase()] || v.merk].filter(Boolean).join(' · '))}</div></div></div>
      <div class="grootgetal">${v.soc != null ? Math.round(v.soc) : '–'}<small> %</small></div>
      ${v.soc != null ? `<div class="balk"><i style="width:${Math.max(0, Math.min(100, v.soc))}%;background:${kl}"></i></div>` : ''}
      <div class="stats">${v.bereik != null ? stat('Bereik', Math.round(v.bereik) + ' km') : ''}${v.doel != null ? stat('Laaddoel', Math.round(v.doel) + ' %') : ''}${v.laadt && v.vermogen ? stat('Laadvermogen', getal(v.vermogen, 1) + ' kW') : ''}${klaar ? stat('Vol om', klaar) : ''}${v.km != null ? stat('Kilometerstand', getal(v.km, 0) + ' km') : ''}</div>${autoLocatie(v)}</div>`; }).join('') + '</div>';
}
// parkeerplek: thuis (binnen 150 m) of een kaartje van OpenStreetMap met de afstand
function autoLocatie(v) {
  if (v.lat == null || v.lon == null) return '';
  if (v.afstand != null && v.afstand < .15) return `<div class="stats">${stat('Locatie', 'Thuis')}</div>`;
  const d = .006, bbox = [v.lon - d * 1.6, v.lat - d, v.lon + d * 1.6, v.lat + d].map(x => x.toFixed(5)).join(',');
  const af = v.afstand != null ? (v.afstand < 10 ? getal(v.afstand, 1) : getal(v.afstand, 0)) + ' km van huis' : '';
  return `<div class="stats">${stat('Locatie', af || 'Onderweg')}</div>
    <iframe class="autokaart" loading="lazy" title="Locatie van de auto" src="https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${v.lat.toFixed(5)},${v.lon.toFixed(5)}"></iframe>`;
}
// scèneknoppen (Instellingen → Automatisering) onder Nu op het overzicht
let SCENEHTML = '';
const SCHAKEL_LOKAAL = {};     // net geschakeld: die stand tonen tot de bron hem ook meldt (max. 30 s)
function scenesTekenen(s) {
  const el = document.getElementById('scenebalk'); if (!el) return;
  const l = (s.scenes || []).map(x => {
    const o = SCHAKEL_LOKAAL[x.id];
    if (!o) return x;
    if (Date.now() > o.tot || x.aan === o.aan) { delete SCHAKEL_LOKAAL[x.id]; return x; }
    return {...x, aan: o.aan};
  });
  const html = l.length ? '<div class="scenes">' + l.map(x => x.type === 'schakelaar'
    ? `<button type="button" class="sceneknop schakel ${x.aan ? 'aan' : x.aan === false ? 'uit' : ''}${isPoort(x.naam) ? ' poort' : ''}" data-scene="${esc(x.id)}" aria-pressed="${!!x.aan}">${icoon(ICO[x.ico] ? x.ico : 'lamp', isPoort(x.naam) && x.aan != null ? (x.aan ? '#ff3b30' : '#30d158') : '#ff9f0a')}<span class="sk-t">${esc(x.naam)}<small>${x.aan != null ? standTekst(x.naam, x.aan) : '–'}</small></span></button>`
    : `<button type="button" class="sceneknop" data-scene="${esc(x.id)}">${icoon(ICO[x.ico] ? x.ico : 'lamp', '#ff9f0a')}<span>${esc(x.naam)}</span></button>`).join('') + '</div>' : '';
  if (html !== SCENEHTML) { SCENEHTML = html; el.innerHTML = html; scenebalkPlaatsen(); }
}
addEventListener('resize', () => { clearTimeout(scenebalkPlaatsen.t); scenebalkPlaatsen.t = setTimeout(scenebalkPlaatsen, 200); });
// knoppen in de linkerkolom (naast muziek, die dan tot onderaan doorloopt), altijd op één regel (server: hooguit 6 knoppen)
// iPad-webapp: de strook onderin (buiten de pagina) krijgt de kleur van de achtergrond; staat er een venster over het scherm
// (camera, codeklavier, favorieten), dan wordt de strook net zo donker als de rest
// Daarnaast krijgt html dezelfde achtergrond als het behang, op precies dezelfde plek (zie home.css): een schuine kleurverloop
// loopt zo naadloos door in de strook, in plaats van één kleur die links of rechts afwijkt.
// kleur van het (schuine) kleurverloop van het behang net onder de pagina, in het midden: sommige iPads (iPadOS 17) tekenen
// in de strook alleen de effen achtergrondkleur, en die moet dan aansluiten op wat erboven staat
function verloopOnder(b) {
  const bi = getComputedStyle(b).backgroundImage, i = bi.lastIndexOf('linear-gradient('); if (i < 0) return null;
  let d = 0, j = i + 16; for (; j < bi.length; j++) { if (bi[j] === '(') d++; else if (bi[j] === ')') { if (!d) break; d--; } }
  const binnen = bi.slice(i + 16, j), hoek = binnen.match(/^\s*(-?[\d.]+)deg/), a = (hoek ? +hoek[1] : 180) * Math.PI / 180;
  const stops = [...binnen.matchAll(/rgba?\(([^)]*)\)\s*(-?[\d.]+%)?/g)].map(m => [m[1].split(',').slice(0, 3).map(Number), m[2] == null ? null : parseFloat(m[2]) / 100]);
  if (stops.length < 2) return null;
  stops.forEach((s, n) => { if (s[1] == null) s[1] = n / (stops.length - 1); });
  const r = b.getBoundingClientRect(), W = r.width, H = r.height, y = innerHeight + 10 - r.top;
  const L = Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a)), t = Math.max(0, Math.min(1, .5 - (y - H / 2) * Math.cos(a) / L));
  let n = 1; while (n < stops.length - 1 && stops[n][1] < t) n++;
  const [c0, p0] = stops[n - 1], [c1, p1] = stops[n], f = p1 > p0 ? Math.max(0, Math.min(1, (t - p0) / (p1 - p0))) : 1;
  return c0.map((v, q) => Math.round(v + (c1[q] - v) * f));
}
let RANDKLEUR = null, RANDBEELD = '', RANDLAAG = '', RANDVORIG = null;
function randZetten() {
  if (!RANDKLEUR) return; let k = RANDKLEUR; const lagen = [];
  for (const id of ['camgroot', 'codeklavier', 'favkeuze']) { const el = document.getElementById(id); if (!el) continue;
    const c = getComputedStyle(el).backgroundColor, a = (c.match(/[\d.]+/g) || []).map(Number);
    if (a.length === 4 && a[3] > 0) { k = k.map((v, i) => Math.round(v * (1 - a[3]) + a[i] * a[3])); lagen.push(`linear-gradient(${c},${c})`); } }
  if (RANDLAAG) lagen.push(`linear-gradient(${RANDLAAG},${RANDLAAG})`);
  if (RANDBEELD && RANDBEELD !== 'none') lagen.push(RANDBEELD);
  const kleur = `rgb(${k.join(',')})`, beeld = lagen.join(',') || 'none', h = document.documentElement.style;
  if (RANDVORIG === kleur + beeld) return; RANDVORIG = kleur + beeld;
  h.backgroundColor = kleur; h.backgroundImage = beeld;
}
new MutationObserver(randZetten).observe(document.body, {childList: true});
// tablet (iPad): het overzicht vult de hoogte van het scherm, geen lege ruimte onderin
function ovVullen() {
  const ov = document.querySelector('body.tablet .overzicht'); if (!ov) return;
  const pg = ov.closest('.pagina'), onder = pg ? parseFloat(getComputedStyle(pg).paddingBottom) || 0 : 0;
  const h = Math.floor(innerHeight - (ov.getBoundingClientRect().top + scrollY) - onder) + 'px';
  if (ov.style.minHeight !== h) ov.style.minHeight = h;
  ringMaat(); nieuwsPassen();
}
// tablet: maat van de verbruiksringen uit de ruimte in de kaart (hoogte per rij min twee regels onderschrift, en de kolombreedte)
function ringMaat() {
  const k = document.querySelector('body.tablet .vmeter.ringen'); if (!k) return;
  const n = k.querySelectorAll('.ring').length; if (!n) return;
  const cs = getComputedStyle(k), kol = cs.gridTemplateColumns.split(' ').map(parseFloat).filter(x => x > 0), rijen = Math.ceil(n / Math.max(1, kol.length));
  const h = k.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (rijen - 1) * (parseFloat(cs.rowGap) || 0);
  // liggend (tekening links): het ringenvak is zo hoog als de ringen, dus de maat alleen uit de kolombreedte
  const m = Math.round(matchMedia('(min-width:900px)').matches && k.closest('.ov-links') ? Math.max(56, Math.min(130, kol[0] || 120))
    : Math.max(56, Math.min(170, h / rijen - 40, kol[0] || 120))) + 'px';
  if (k.style.getPropertyValue('--ring') !== m) k.style.setProperty('--ring', m);
}
addEventListener('resize', ovVullen); setInterval(ovVullen, 2000);
// schermmaten naar de server (na 4 s, als alles staat, en opnieuw als de schermhoogte verandert): om de indeling op een iPad te kunnen nakijken
function schermMelden() {
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:env(safe-area-inset-top);bottom:env(safe-area-inset-bottom);left:0;width:1px;visibility:hidden'; document.body.appendChild(p);
  const pr = p.getBoundingClientRect(), ov = document.querySelector('.overzicht'), bh = document.querySelector('.behang'), pg = document.querySelector('.pagina');
  const d = {w: innerWidth, h: innerHeight, sw: screen.width, sh: screen.height, dpr: devicePixelRatio, vvh: visualViewport ? Math.round(visualViewport.height) : 0,
    ch: document.documentElement.clientHeight, doc: document.documentElement.scrollHeight, app: !!navigator.standalone || matchMedia('(display-mode: standalone)').matches,
    safe_top: Math.round(pr.top), safe_onder: Math.round(innerHeight - pr.bottom), tablet: document.body.classList.contains('tablet'), pagina: PAGINA,
    ov_onder: ov ? Math.round(ov.getBoundingClientRect().bottom) : -1, ov_min: ov ? ov.style.minHeight : '', behang_onder: bh ? Math.round(bh.getBoundingClientRect().bottom) : -1,
    pg_pad: pg ? getComputedStyle(pg).paddingBottom : '', body_h: Math.round(document.body.getBoundingClientRect().height)};
  p.remove(); fetch('/api/scherm', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(d)}).catch(() => {});
}
setTimeout(schermMelden, 4000);
addEventListener('resize', () => { clearTimeout(schermMelden.t); schermMelden.t = setTimeout(schermMelden, 3000); });
function scenebalkPlaatsen() {
  const el = document.getElementById('scenebalk'), links = document.querySelector('.ov-links'), ov = document.querySelector('.overzicht');
  if (!el || !links || !ov) return;
  if (el.parentElement !== links) links.appendChild(el);
  const rij = el.querySelector('.scenes'); if (!rij) return;
  const naast = getComputedStyle(ov).gridTemplateColumns.split(' ').length > 1;
  rij.classList.remove('krap'); rij.classList.toggle('een', naast);
  if (!naast) ov.after(el);                                        // smal scherm: onder het overzicht, over meer regels
  else rij.classList.toggle('krap', rij.scrollWidth > rij.clientWidth + 1);   // één regel; past het niet, dan kleinere knoppen
}
document.addEventListener('click', async e => {
  const b = e.target.closest && e.target.closest('[data-scene]'); if (!b || b.classList.contains('bezig')) return;
  b.classList.add('bezig');
  try {
    const r = await fetch('/api/scene/' + encodeURIComponent(b.dataset.scene), {method: 'POST'});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) toon(d.detail || 'Dat lukte niet'); else if ((d.fouten || []).length) toon('Niet alles lukte: ' + d.fouten.join('; '));
    b.classList.add(r.ok ? 'gelukt' : 'mislukt');
    if (r.ok && b.classList.contains('schakel')) {               // meteen de nieuwe stand tonen; de volgende ververs bevestigt
      const aan = !b.classList.contains('aan');
      b.classList.toggle('aan', aan); b.classList.toggle('uit', !aan);
      const sm = b.querySelector('small'); if (sm) sm.textContent = aan ? 'Aan' : 'Uit';
      SCHAKEL_LOKAAL[b.dataset.scene] = {aan, tot: Date.now() + 30000};
    }
  } catch (err) { toon('Geen verbinding'); }
  setTimeout(() => b.classList.remove('bezig', 'gelukt', 'mislukt'), 1500);
  setTimeout(verversen, 600);
});
// auto alleen in de tekening als hij thuis is (binnen 100 m, volgens de locatie uit de auto); rijdt van links aan en naar links weg
let AUTO_THUIS = null;
function autoThuis(s) {
  const sc = document.querySelector('.scene'); if (!sc) return;
  const v = autoHoofd(s);
  // even geen gegevens van de auto (bv. na een herstart van de koppeling): laatst bekende plek houden, niet heen en weer rijden
  if ((!v || v.afstand == null) && AUTO_THUIS !== null) return;
  const thuis = !v || v.afstand == null ? localStorage.getItem('autoThuis') !== '0' : v.afstand <= .1;
  if (v && v.afstand != null) localStorage.setItem('autoThuis', thuis ? '1' : '0');
  if (thuis === AUTO_THUIS && sc.classList.contains('auto-weg') === !thuis) return;
  if (AUTO_THUIS === null || !sc.dataset.autoKlaar) { sc.classList.add('auto-direct'); requestAnimationFrame(() => requestAnimationFrame(() => sc.classList.remove('auto-direct'))); }
  sc.dataset.autoKlaar = '1';
  AUTO_THUIS = thuis; sc.classList.toggle('auto-weg', !thuis);
}
function autoBadge(s) {
  const e = document.querySelector('.eieren .ei-autoaccu'); if (!e) return;
  const v = autoHoofd(s); e.style.display = v && v.soc != null ? '' : 'none'; if (!v || v.soc == null) return;
  const tk = e.querySelector('.tekst'); tk.textContent = Math.round(v.soc) + (v.soc >= 99.5 ? '%' : ' %');
  try { const w = tk.getComputedTextLength(); if (w > 0) e.querySelector('.plaat').setAttribute('width', (w + 19.6).toFixed(1)); } catch (_) {}   // label groeit mee met de tekst (100 %)
  const vul = e.querySelector('.vul'); vul.setAttribute('width', (6.8 * Math.max(0, Math.min(100, v.soc)) / 100).toFixed(1));
  vul.setAttribute('fill', v.laadt ? '#30d158' : v.soc < 20 ? '#ff453a' : '#fff');
  e.classList.toggle('laadt', !!v.laadt);
}
function hwPagina(s) {
  histHalen();
  const p = s.p1, isSok = m => m.type === 'HWE-SKT' || m.merk === 'tapo', socks = volgordeToepassen('stekkers', METERS.filter(m => isSok(m) && m.merk !== 'tapo')), kwhm = volgordeToepassen('kwh', METERS.filter(m => !isSok(m)));   // Tapo staat bij Verlichting
  let h = '';   // de auto staat bij Overig
  if (p) {
    const fasen = [1, 2, 3].filter(i => p[`active_power_l${i}_w`] != null);
    const water = (p.extern || []).find(x => x.type === 'water_meter');
    const dalnorm = (t1, t2) => t1 != null && t2 != null ? `dal ${kwh(t1)} · normaal ${kwh(t2)}` : '';
    h += `<h2>P1-meter</h2><div class="kaart"><div class="stats">
      ${stat(p.active_power_w < 0 ? 'Teruglevering nu' : 'Afname nu', watt(Math.abs(p.active_power_w)))}
      ${p.active_tariff ? stat('Tarief', p.active_tariff === 1 ? 'Dal' : 'Normaal') : ''}
      ${p.montly_power_peak_w != null ? stat('Hoogste piek deze maand', watt(p.montly_power_peak_w)) : ''}
      ${stat('Afgenomen', kwh(p.total_power_import_kwh), dalnorm(p.total_power_import_t1_kwh, p.total_power_import_t2_kwh))}
      ${stat('Teruggeleverd', kwh(p.total_power_export_kwh), dalnorm(p.total_power_export_t1_kwh, p.total_power_export_t2_kwh))}
      ${p.total_gas_m3 != null ? stat('Gas', getal(p.total_gas_m3, 3) + ' m³') : ''}
      ${water && !water.bron ? stat('Water', getal(water.value, 3) + ' m³') : ''}
      ${p.wifi_strength != null ? stat('Wifi', pct(p.wifi_strength)) : ''}</div>
      ${fasen.length ? `<div class="fasen">${fasen.map(i => `<div><span>Fase L${i}</span><b>${watt(p[`active_power_l${i}_w`])}</b>
        <i>${getal(p[`active_voltage_l${i}_v`], 0)} V · ${getal(p[`active_current_l${i}_a`], 1)} A</i></div>`).join('')}</div>` : ''}
      ${perGrafiek('p1', '#ff9f0a')}</div>`;
    if (p.total_gas_m3 != null) {                      // gas uit de P1-meter: verbruik per 10 minuten uit de meterstand
      const gv = vandaagKwh('gas');
      h += `<h2>Gas</h2><div class="kaart"><div class="stats">
        ${gv != null ? stat('Vandaag', getal(gv, 2) + ' m³') : ''}${stat('Stand', getal(p.total_gas_m3, 3) + ' m³')}</div>
        ${perGrafiek('gas', '#ff453a', v => getal(v, 3) + ' m³')}</div>`;
    }
    if (water) {                                       // losse HomeWizard-watermeter of water via de P1-meter
      const wv = vandaagKwh('water');
      h += `<h2>Watermeter</h2><div class="kaart"><div class="stats">
        ${water.lpm != null ? stat('Nu', getal(water.lpm || 0, 1) + ' L/min') : ''}${wv != null ? stat('Vandaag', getal(wv * 1000, 0) + ' L') : ''}${stat('Stand', getal(water.value, 3) + ' m³')}</div>
        ${perGrafiek('water', '#64d2ff', v => getal(v, 1) + ' L/min')}</div>`;
    }
  }
  if (kwhm.length) {
    h += `<h2>kWh-meters</h2><div class="kaarten" data-vl="kwh">${kwhm.map(m => { const [ic, kl] = SOORT[m.soort] || SOORT.stekker, d = m.data || {};
      return `<div class="kaart" data-vk="${esc(m.id)}"><div class="kaartrij">${icoon(ic, kl)}<div><b>${esc(m.naam)}</b><div class="sub">${esc(m.product || '')}</div></div></div>
        ${!m.ok ? '<div class="sub">Niet bereikbaar</div>' : `<div class="stats">${stat('Nu', watt(m.w))}
        ${jaarStat(m)}
        ${d.total_power_export_kwh && !['auto', 'airco', 'warmtepomp'].includes(m.soort) ? stat('Terug', kwh(d.total_power_export_kwh)) : ''}
        ${d.active_voltage_v != null ? stat('Spanning', getal(d.active_voltage_v, 0) + ' V') : ''}
        ${d.active_current_a != null ? stat('Stroom', getal(d.active_current_a, 1) + ' A') : ''}
        ${vandaagKwh('m:' + m.id) != null ? stat('Vandaag', kwh(vandaagKwh('m:' + m.id))) : ''}</div>${perGrafiek('m:' + m.id, kl)}`}</div>`; }).join('')}</div>`;
  }
  h += `<h2>Stekkers</h2>` + (socks.length ? `<div class="kaarten" data-vl="stekkers">${socks.map(m => {
    const aan = m.ok && m.aan, vd = vandaagKwh('m:' + m.id);
    return `<div class="kaart" data-vk="${esc(m.id)}"><div class="kaartrij">${icoon('stekker', aan ? '#ff9f0a' : '#8e8e93')}<div><b>${esc(m.naam)}</b>
        <div class="sub">${!m.ok ? 'Niet bereikbaar' + (m.merk === 'tapo' && m.fout ? ': ' + esc(m.fout) : '') : (aan ? 'Aan' : m.afgeschakeld ? `Uitgezet om ${klokTijd(m.afgeschakeld.tijd * 1000)}: net boven ${getal(m.afgeschakeld.grens, 0)} W` : 'Uit') + (m.slot ? ' · op slot' : '') + (m.merk === 'tapo' ? ' · ' + esc(m.product || 'Tapo') : '')}</div></div>
        <button type="button" class="schakelaar${aan ? ' aan' : ''}" data-hw="${esc(m.id)}" ${m.slot || !m.ok ? 'disabled' : ''} aria-label="${esc(m.naam)} aan of uit"><i></i></button></div>
      ${m.ok && (m.w != null || m.kwh != null) ? `<div class="stats">${stat('Nu', watt(m.w))}${vd != null ? stat('Vandaag', kwh(vd)) : ''}${jaarStat(m)}</div>${perGrafiek('m:' + m.id, '#ff9f0a')}` : ''}
      <div class="grensblok"><span class="sub">Uitzetten bij meer dan</span>${grensHtml(`data-hwgrens="${esc(m.id)}"`, m.max_net_aan, +m.max_net || 8000)}<span class="sub">uit het net</span></div></div>`; }).join('')}</div>`
    : leeg('Nog geen stekkers. Zet in de HomeWizard-app per stekker de <b>Lokale API</b> aan en kies dan in de <a href="/admin">instellingen</a> bij Losse meters <b>Zoek apparaten</b>.'));
  return h;
}

// Instellingen → HomeWizard op de pagina Energie: alles van HomeWizard onder Energie, de knop HomeWizard verdwijnt
const hwBijEnergie = s => !!((s && s.uiterlijk) || {}).hw_energie;
function energiePagina(s) {
  histHalen();
  const a = s.anker, se = s.solaredge, w = s.waarden || {};
  let h = energieMix();
  if (a && a.geen_accu) {
    h += `<h2>Anker Solix</h2><div class="kaart"><div class="kaartrij">${icoon('accu', '#8e8e93')}<div><b>${esc(a.meter || 'Anker-account')}</b>
      <div class="sub">${a.geen_apparaten ? 'Gekoppeld · nog geen Anker-apparaten op dit account' : 'Gekoppeld · nog geen thuisaccu'}</div></div></div>
      ${a.net != null ? `<div class="stats">${stat('Net nu', watt(Math.abs(a.net)), a.net < -5 ? 'teruglevering' : 'afname')}</div>` : ''}</div>`;
  } else if (a) {
    const st = a.accu == null ? '–' : a.accu > 5 ? 'Ontladen · ' + watt(a.accu) : a.accu < -5 ? 'Laden · ' + watt(-a.accu) : 'In rust';
    h += `<h2>Thuisaccu</h2><div class="kaart"><div class="kaartrij">${icoon('accu', '#34c759')}<div><b>${esc(a.apparaat || 'Accu')}</b><div class="sub">${st}</div></div></div>
      <div class="grootgetal">${pct(a.accu_soc)}</div><div class="balk"><i style="width:${a.accu_soc || 0}%"></i></div>
      <div class="stats">${a.via === 'modbus'
        ? `${stat('Accustroom', watt(a.accu == null ? null : Math.abs(a.accu)), a.accu > 5 ? 'ontladen' : a.accu < -5 ? 'laden' : 'in rust')}${stat('Werkmodus', esc(a.werkmodus_naam || '–'))}${stat('Gezondheid', pct(a.soh))}${stat('Totaal geladen', getal(a.geladen_kwh, 1) + ' kWh', 'ontladen ' + getal(a.ontladen_kwh, 1) + ' kWh')}`
        : `${stat('Naar huis', watt(a.accu_uit))}${stat('Zon op de accu', watt(a.zon))}${stat('Accustroom', watt(a.accu == null ? null : Math.abs(a.accu)), a.accu > 5 ? 'ontladen' : a.accu < -5 ? 'laden' : '')}`}</div>
      ${grafiek('accu', '#34c759')}${accuSturing(s.accusturing)}</div>`;
  }
  if (se) {
    h += `<h2>Zonnepanelen</h2><div class="kaart"><div class="stats">${stat('Nu', watt(w.zon != null ? w.zon : se.zon))}${stat('Omvormers', watt(se.zon))}
      ${stat('Van de panelen (DC)', watt(se.zon_dc))}${stat('Totale opbrengst', getal(se.zon_kwh, 0) + ' kWh')}
      ${vandaagKwh('se') != null ? stat('Vandaag', kwh(vandaagKwh('se'))) : ''}</div>${perGrafiek('se', '#ffcc00')}</div>
      <h2>Omvormers</h2><div class="kaarten" data-vl="omvormers">${volgordeToepassen('omvormers', (se.omvormers || []).map((o, i) => ({...o, id: o.host, nr: i + 1}))).map(o => `<div class="kaart" data-vk="${esc(o.id)}"><div class="kaartrij">${icoon('zon', '#ffcc00')}
        <div><b>Omvormer ${o.nr}</b><div class="sub">${esc(o.host)} · ${esc(o.status)}</div></div></div>
        <div class="stats">${stat('Nu', watt(o.w))}${stat('Opbrengst', getal(o.kwh, 0) + ' kWh')}${stat('Temperatuur', getal(o.temp, 0) + ' °C')}
        ${vandaagKwh('se:' + o.host) != null ? stat('Vandaag', kwh(vandaagKwh('se:' + o.host))) : ''}</div></div>`).join('')}
      ${(se.fouten || []).map(f => `<div class="kaart"><div class="sub">${esc(f)}</div></div>`).join('')}</div>`;
  }
  if (hwBijEnergie(s) && (s.p1 || (s.meters || []).length)) h += hwPagina(s);
  h += prijsKaart(s.prijzen);
  return h || leeg('Geen accu of omvormers ingesteld.');
}

// thuisaccu sturen: aan/uit en de keuzes voor laden en ontladen (alleen met Modbus)
function accuSturing(st) {
  if (!st || !st.kan) return '';
  const seg = (soort, opties, keuze) => `<div class="segment accuseg">${opties.map(([v, t]) => `<button type="button" class="${v === keuze ? 'actief' : ''}" data-accu="${soort}" data-w="${v}">${t}</button>`).join('')}</div>`;
  // kop met de schakelaar direct achter de tekst; daaronder twee blokken naast elkaar: links wanneer, rechts hoeveel
  return `<div class="accusturing"><div class="accukoprij"><b class="accukop">Paneel stuurt de accu${st.pin ? ' <span class="slotje" title="Aanpassen vraagt de pincode">🔒</span>' : ''}</b>
      <button type="button" class="schakelaar${st.aan ? ' aan' : ''}" data-accu="aan" data-w="${st.aan ? 0 : 1}" aria-label="Accusturing aan of uit"><i></i></button></div>
    <div class="sub status">${esc(st.aan ? st.tekst || '' : 'Uit · de accu volgt de Anker-app')}${st.aan && st.actief && st.setpunt ? ' · ' + (st.setpunt < 0 ? 'laden ' : 'ontladen ') + watt(Math.abs(st.setpunt)) : ''}</div>
    <div class="accukolommen${st.aan ? '' : ' uit'}"><div class="accukeus"><span class="sub">Laden</span>${seg('laden', [['zon', 'Zon'], ['goedkoop', 'Goedkope stroom'], ['beide', 'Beide']], st.laden || 'zon')}
    <span class="sub">Ontladen</span>${seg('ontladen', [['altijd', 'Altijd'], ['duur', 'Bij dure stroom'], ['nooit', 'Nooit']], st.ontladen || 'altijd')}</div>
    <div class="accukeus"><span class="sub">Max. laden</span>${stapHtml('max_laden', +st.max_laden || 2400)}
    <span class="sub">Max. ontladen</span>${stapHtml('max_ontladen', +st.max_ontladen || 2400)}
    <span class="sub">Maximale netbelasting</span>${grensHtml('data-agrens="1"', st.max_net_aan, +st.max_net || 8000)}</div></div></div>`;
}
// laad- en ontlaadvermogen van de accu: − / + in stappen van 100 W
function stapHtml(k, w) {
  return `<div class="grens"><button type="button" class="stap" data-astap="${k}" data-w="${Math.max(100, w - 100)}" aria-label="100 W lager">−</button><b>${getal(w, 0)} W</b><button type="button" class="stap" data-astap="${k}" data-w="${Math.min(10000, w + 100)}" aria-label="100 W hoger">+</button></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-astap]'); if (!b || ORDENEN || DEMO) return;
  const rij = b.closest('.grens'), w = +b.dataset.w, [min, plus] = rij.querySelectorAll('.stap');
  rij.querySelector('b').textContent = getal(w, 0) + ' W'; min.dataset.w = Math.max(100, w - 100); plus.dataset.w = Math.min(10000, w + 100);
  accuPost({[b.dataset.astap]: w});
});
// grens voor het net: aan/uit en − / + in stappen van 500 W (zonder typen, makkelijk op een tablet)
function grensHtml(attr, aan, w) {
  return `<div class="grens${aan ? '' : ' uit'}"><button type="button" class="schakelaar klein${aan ? ' aan' : ''}" ${attr} data-g="aan" data-w="${aan ? 0 : 1}" aria-label="Grens aan of uit"><i></i></button>
    <button type="button" class="stap" ${attr} data-g="w" data-w="${Math.max(500, w - 500)}" aria-label="500 W lager">−</button><b>${getal(w, 0)} W</b><button type="button" class="stap" ${attr} data-g="w" data-w="${Math.min(50000, w + 500)}" aria-label="500 W hoger">+</button></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-hwterug]'); if (!b || ORDENEN || DEMO) return;
  b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('actief', x === b));
  post(`/api/hw/${encodeURIComponent(b.dataset.hwterug)}/grens`, {terug: b.dataset.v});
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-agrens],[data-hwgrens]'); if (!b || ORDENEN || DEMO) return;
  const rij = b.closest('.grens'), w = +b.dataset.w;
  if (b.dataset.g === 'aan') { b.classList.toggle('aan', !!w); rij.classList.toggle('uit', !w); b.dataset.w = w ? 0 : 1; }
  else {
    rij.querySelector('b').textContent = getal(w, 0) + ' W';
    const [min, plus] = rij.querySelectorAll('.stap'); min.dataset.w = Math.max(500, w - 500); plus.dataset.w = Math.min(50000, w + 500);
  }
  if (b.dataset.agrens) accuPost(b.dataset.g === 'aan' ? {max_net_aan: w ? 1 : 0} : {max_net: w});
  else post(`/api/hw/${encodeURIComponent(b.dataset.hwgrens)}/grens`, b.dataset.g === 'aan' ? {aan: !!w} : {w});
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-accu]'); if (!b || ORDENEN || DEMO) return;
  const soort = b.dataset.accu, body = soort === 'aan' ? {aan: b.dataset.w === '1'} : {[soort]: b.dataset.w};
  if (soort === 'aan') b.classList.toggle('aan'); else b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('actief', x === b));
  accuPost(body);
});
// accusturing: met de pincode aan eerst ontgrendelen met de pincode van Instellingen (blijft daarna 12 uur open)
async function accuPost(body) {
  bezig = Date.now();
  try {
    const r = await fetch('/api/accu/sturing', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    if (r.status === 401) { bezig = 0; pgHtml = ''; paginaTekenen(LAATST); pinKlavier('Pincode om de accu aan te passen', () => accuPost(body)); return; }
    if (!r.ok) { const d = await r.json().catch(() => ({})); toon(d.detail || d.fout || 'Dat lukte niet'); }
  } catch (e) { toon('Geen verbinding'); }
  bezig = 0; setTimeout(verversen, 300);
}
function pinKlavier(titel, gelukt) {
  if (document.getElementById('codeklavier')) return;
  let code = '';
  const el = document.createElement('div'); el.id = 'codeklavier';
  el.innerHTML = `<div class="kp-doos"><b>${esc(titel)}</b><div class="kp-code">&nbsp;</div><div class="sub kp-fout"></div>
    <div class="kp-toetsen">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'wis', 0, 'weg'].map(k => `<button type="button" data-kp="${k}">${k === 'wis' ? '⌫' : k === 'weg' ? '✕' : k}</button>`).join('')}</div>
    <button type="button" class="kp-annuleer" data-kp="weg">Annuleren</button></div>`;
  document.body.appendChild(el);
  const toonCode = () => { el.querySelector('.kp-code').textContent = code ? '•'.repeat(code.length) : '\u00a0'; };
  el.addEventListener('click', async e => {
    e.stopPropagation();
    const k = (e.target.closest('[data-kp]') || {}).dataset; if (!k && e.target !== el) return;
    const v = k ? k.kp : 'weg';
    if (v === 'weg') { el.remove(); return; }
    if (v === 'wis') code = code.slice(0, -1); else if (code.length < 4) code += v;
    toonCode();
    if (code.length < 4) return;
    try {
      const r = await fetch('/api/admin/login', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({wachtwoord: code})});
      if (r.ok) { el.remove(); gelukt(); return; }
      const d = await r.json().catch(() => ({})); el.querySelector('.kp-fout').textContent = d.detail || 'Onjuiste pincode';
    } catch { el.querySelector('.kp-fout').textContent = 'Geen verbinding'; }
    code = ''; toonCode();
  });
}
// ── energieprijzen: staafjes per kwartier (vandaag en, vanaf de middag, morgen), kleur van goedkoop naar duur ──
const euro = (v, d = 3) => v == null ? '–' : '€ ' + getal(v, d);
const uurTekst = t => new Date(t * 1000).toLocaleTimeString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {hour: '2-digit', minute: '2-digit'});
function prijsKaart(p) {
  if (!p || !(p.stroom || []).length) return '';
  const r = p.stroom, nu = Date.now() / 1000, waarden = r.map(x => x[1]);
  const min = Math.min(...waarden), max = Math.max(...waarden), sorted = [...waarden].sort((a, b) => a - b);
  const kw = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const [q1, q2, q3] = [kw(.25), kw(.5), kw(.75)];
  const kleur = v => v <= q1 ? '#30d158' : v <= q2 ? '#a3d93f' : v <= q3 ? '#ff9f0a' : '#ff453a';
  // goedkoopste aaneengesloten uur vanaf nu (4 kwartieren): handig om de auto of de vaatwasser te laten lopen
  let best = null;
  for (let i = 0; i + 3 < r.length; i++) {
    if (r[i][0] + 900 < nu) continue;
    const gem = (r[i][1] + r[i + 1][1] + r[i + 2][1] + r[i + 3][1]) / 4;
    if (!best || gem < best[1]) best = [r[i][0], gem];
  }
  // accuplanning (sturing aan): per kwartier L = laden uit het net, O = ontladen mag, - = vasthouden
  const pl = ((LAATST || {}).accusturing || {}).planning, PLAN = {};
  if (pl && pl.a) [...pl.a].forEach((c, i) => { PLAN[pl.van + i * 900] = c; });
  const heeftPlan = Object.keys(PLAN).length > 0;
  const W = 960, H = heeftPlan ? 198 : 186, top = 26, onder = heeftPlan ? 34 : 22, bw = W / r.length, bodem = min < 0 ? min : Math.max(0, min - (max - min) * .5), schaal = v => (v - bodem) / ((max - bodem) || 1);
  const morgen = new Date(); morgen.setHours(24, 0, 0, 0);
  const tMorgen = morgen.getTime() / 1000;
  const staven = r.map(([t, v], i) => {
    const h = Math.max(1.5, schaal(v) * (H - top - onder)), x = i * bw, nuIs = t <= nu && nu < t + 900;
    return `<rect x="${(x + .4).toFixed(1)}" y="${(H - onder - h).toFixed(1)}" width="${Math.max(.8, bw - .8).toFixed(1)}" height="${h.toFixed(1)}" rx="1"
      fill="${kleur(v)}" opacity="${t + 900 < nu ? .35 : 1}"${nuIs ? ' stroke="#fff" stroke-width="1.5"' : ''}><title>${uurTekst(t)} · ${euro(v)}</title></rect>`;
  }).join('') + (!heeftPlan ? '' : r.map(([t], i) => { const c = PLAN[t]; if (!c || c === '-') return '';
    return `<rect class="planstrook" x="${(i * bw).toFixed(1)}" y="${H - onder + 3}" width="${(bw + .2).toFixed(1)}" height="7" fill="${c === 'L' ? '#0a84ff' : '#34c759'}" opacity="${c === 'L' ? 1 : .55}"/>`; }).join(''));
  const labels = r.map(([t], i) => { const u = new Date(t * 1000); return u.getMinutes() === 0 && u.getHours() % 3 === 0
    ? `<text x="${(i * bw).toFixed(1)}" y="${H - 6}" font-size="11" fill="currentColor" opacity=".6">${String(u.getHours()).padStart(2, '0') + ':00'}</text>` : ''; }).join('');
  // scheiding tussen vandaag en morgen: lijn om middernacht en boven elk deel de dag
  const iM = r.findIndex(([t]) => t >= tMorgen), xM = iM * bw;
  const scheiding = iM <= 0 ? '' : `<line x1="${xM.toFixed(1)}" x2="${xM.toFixed(1)}" y1="2" y2="${H - onder + 4}" stroke="currentColor" stroke-width="2" opacity=".7"/>
    <text x="4" y="15" font-size="13" font-weight="600" fill="currentColor" opacity=".85">Vandaag</text>
    <text x="${(xM + 8).toFixed(1)}" y="15" font-size="13" font-weight="600" fill="currentColor" opacity=".85">Morgen</text>`;
  const vlak = iM <= 0 ? '' : `<path d="M${xM.toFixed(1)} 0H${W}V${H - onder + 4}H${xM.toFixed(1)}Z" fill="currentColor" opacity=".07"/>`;   // path, geen rect: de rects zijn de kwartieren
  const iNu = r.findIndex(([t]) => t <= nu && nu < t + 900);
  const nuLijn = iNu < 0 ? '' : `<line x1="${((iNu + .5) * bw).toFixed(1)}" x2="${((iNu + .5) * bw).toFixed(1)}" y1="${top}" y2="${H - onder}" stroke="currentColor" stroke-dasharray="3 3" opacity=".5"/>`;
  const vandaag = r.filter(([t]) => t < tMorgen).map(x => x[1]), heeftMorgen = r.some(([t]) => t >= tMorgen);
  const gem = vandaag.length ? vandaag.reduce((a, b) => a + b, 0) / vandaag.length : null;
  const laag = r.filter(([t]) => t < tMorgen).reduce((a, b) => b[1] < a[1] ? b : a, r[0]);
  const hoog = r.filter(([t]) => t < tMorgen).reduce((a, b) => b[1] > a[1] ? b : a, r[0]);
  return `<h2>Energieprijzen</h2><div class="kaart prijskaart"><div class="kaartrij">${icoon('stekker', p.nu != null ? kleur(p.nu) : '#8e8e93')}
      <div><b>${esc(p.leverancier || '')}</b><div class="sub">${p.soort === 'vast' ? 'Vast tarief · staafjes: beursprijs' : 'Dynamisch · per kwartier'} · incl. ${p.btw} % btw${heeftMorgen ? ' · morgen bekend' : ''}</div></div></div>
    <div class="grootgetal">${euro(p.nu)}<small> per kWh</small></div>
    <div class="stats">${stat('Laagste vandaag', euro(laag[1]), uurTekst(laag[0]))}${stat('Hoogste vandaag', euro(hoog[1]), uurTekst(hoog[0]))}${stat('Gemiddeld vandaag', euro(gem))}
      ${best ? stat('Goedkoopste uur', uurTekst(best[0]) + '–' + uurTekst(best[0] + 3600), euro(best[1])) : ''}
      ${p.gas != null ? stat('Gas vandaag', euro(p.gas, 2) + ' /m³', p.gas_morgen != null ? 'morgen ' + euro(p.gas_morgen, 2) : '') : ''}</div>
    <div class="prijswrap"><svg class="prijsgrafiek" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Stroomprijs per kwartier, tik op een balkje voor de prijs"
      data-prijzen="${r.map(([t, v]) => t + ':' + v + ':' + (PLAN[t] || '')).join(',')}">${vlak}${staven}${scheiding}${nuLijn}${labels}</svg><div class="prijsbel" hidden></div></div>
    ${heeftPlan ? accuPlanTekst(pl, r) : ''}</div>`;
}
// onder de prijsgrafiek: wanneer de accu uit het net laadt en wanneer hij mag ontladen
function accuPlanTekst(pl, r) {
  const blokken = []; let b = null;
  [...pl.a].forEach((c, i) => { const t = pl.van + i * 900;
    if (c === 'L') { if (b && b.tot === t) { b.tot = t + 900; b.p.push(i); } else blokken.push(b = {van: t, tot: t + 900, p: [i]}); } });
  const prijs = Object.fromEntries(r.map(([t, v]) => [t, v]));
  const dag = t => new Date(t * 1000).toDateString() === new Date().toDateString() ? '' : 'morgen ';
  const laden = blokken.map(x => { const v = x.p.map(i => prijs[pl.van + i * 900]).filter(v => v != null), g = v.reduce((a, c) => a + c, 0) / (v.length || 1);
    return `${dag(x.van)}${uurTekst(x.van)}–${uurTekst(x.tot)} <small>(gem. ${euro(g)})</small>`; });
  const ontl = {altijd: 'als het huis stroom vraagt', duur: 'bij dure stroom (boven het midden van de dag)', nooit: 'niet (accu vasthouden)'}[pl.ontladen] || '';
  return `<div class="accuplan"><div><i style="background:#0a84ff"></i><b>Laden uit het net:</b> ${laden.length ? laden.join(', ') : (pl.laden === 'zon' ? 'niet gepland, alleen met zon' : 'niet nodig (accu vol genoeg)')}</div>
    <div><i style="background:#34c759;opacity:.55"></i><b>Ontladen:</b> ${ontl}${pl.zon ? ' · laden met zonne-overschot kan altijd' : ''}</div>
    <div class="sub">Planning van de accusturing, elke 5 seconden opnieuw berekend met de lading van nu en de bekende prijzen.</div></div>`;
}
// prijsgrafiek: tik op een balkje (of veeg erover) → tijd en prijs van dat kwartier
function prijsTonen(e) {
  const svg = e.target.closest && e.target.closest('.prijsgrafiek'); if (!svg) return;
  const r = svg.dataset.prijzen.split(',').map(x => x.split(':')), b = svg.getBoundingClientRect();
  const i = Math.max(0, Math.min(r.length - 1, Math.floor((e.clientX - b.left) / b.width * r.length))), t = +r[i][0], v = +r[i][1], pc = r[i][2];
  const bel = svg.parentElement.querySelector('.prijsbel'), dag = new Date(t * 1000).toDateString() === new Date().toDateString() ? '' : 'morgen ';
  bel.innerHTML = `<small>${dag}${uurTekst(t)}–${uurTekst(t + 900)}</small><b>${euro(v)}</b>${pc ? `<small>${{L: 'Accu laadt uit het net', O: 'Accu mag ontladen', '-': 'Accu wacht'}[pc] || ''}</small>` : ''}`;
  bel.hidden = false;
  bel.style.left = Math.max(0, Math.min(b.width - bel.offsetWidth, (i + .5) / r.length * b.width - bel.offsetWidth / 2)) + 'px';
  svg.querySelectorAll('rect.gekozen').forEach(x => x.classList.remove('gekozen'));
  svg.querySelectorAll('rect')[i]?.classList.add('gekozen');
  clearTimeout(bel._t); bel._t = setTimeout(() => { bel.hidden = true; svg.querySelectorAll('rect.gekozen').forEach(x => x.classList.remove('gekozen')); }, 6000);
  bezig = Date.now();                                    // niet meteen opnieuw tekenen terwijl je kijkt
}
document.addEventListener('pointerdown', prijsTonen);
document.addEventListener('pointermove', e => { if (e.buttons) prijsTonen(e); });
// andere grafieken (24 uur, zon/accu/net): tik op een staafje (of veeg erover) → tijd en waarde(n) van dat vak
function tikTonen(e) {
  const svg = e.target.closest && e.target.closest('svg.tikgraf'); if (!svg) return;
  let d = svg._tik; if (!d) { try { d = svg._tik = JSON.parse(svg.dataset.tik || '[]'); } catch { return; } }
  if (!d.length) return;
  const b = svg.getBoundingClientRect(), W = +svg.dataset.w, px = (e.clientX - b.left) / b.width * W;
  const p = d.find(q => px >= q[0] && px < q[1]) || d.reduce((m, q) => Math.abs((q[0] + q[1]) / 2 - px) < Math.abs((m[0] + m[1]) / 2 - px) ? q : m);
  const bel = svg.parentElement.querySelector('.tikbel'); if (!bel) return;
  bel.innerHTML = `<small>${p[2]}</small>${p[3].map((r, i) => i ? `<small class="tikregel">${r}</small>` : `<b>${r}</b>`).join('')}`;
  bel.hidden = false;
  const mid = (p[0] + p[1]) / 2, H = svg.viewBox.baseVal.height;
  bel.style.left = Math.max(0, Math.min(b.width - bel.offsetWidth, mid / W * b.width - bel.offsetWidth / 2)) + 'px';
  let lijn = svg.querySelector('line.tiklijn');
  if (!lijn) { lijn = document.createElementNS('http://www.w3.org/2000/svg', 'line'); lijn.setAttribute('class', 'tiklijn'); svg.appendChild(lijn); }
  lijn.setAttribute('x1', mid); lijn.setAttribute('x2', mid); lijn.setAttribute('y1', 0); lijn.setAttribute('y2', H);
  clearTimeout(bel._t); bel._t = setTimeout(() => { bel.hidden = true; lijn.remove(); }, 6000);
  bezig = Date.now();                                    // niet meteen opnieuw tekenen terwijl je kijkt
}
document.addEventListener('pointerdown', tikTonen);
document.addEventListener('pointermove', e => { if (e.buttons) tikTonen(e); });
// Sonos geeft na stoppen soms een interne bron-URI als titel (x-rincon…, x-sonos…, lange tekst zonder spaties): niet tonen
const sonosRommel = x => x && (/^(x-|aac:|hls|http)|:\/\/|[?&]sid=|^RINCON_/i.test(x) || (x.length > 40 && !/\s/.test(x)));
const sonosNet = p => p ? {...p, titel: sonosRommel(p.titel) ? '' : p.titel, zender: sonosRommel(p.zender) ? '' : p.zender, artiest: sonosRommel(p.artiest) ? '' : p.artiest} : p;
// Sonos-favorieten (radio, Spotify-lijsten …): kies een speler en tik op een favoriet
let FAV = null, FAV_TIJD = 0, FAV_SPELER = localStorage.getItem('fav-speler') || '';
function favHalen() {
  if (DEMO || Date.now() - FAV_TIJD < 600000) return;
  FAV_TIJD = Date.now();
  fetch('/api/sonos-favorieten').then(r => r.json()).then(d => { FAV = d.favorieten || []; pgHtml = ''; paginaTekenen(LAATST); }).catch(() => { FAV_TIJD = 0; });
}
const FAVSOORT = {radio: 'Radio', lijst: 'Afspeellijst', nummer: 'Nummer'};
const favTegel = (f, sp) => `<button type="button" class="favtegel" data-fav="${esc(f.id)}"${sp ? ` data-sp="${esc(sp)}"` : ''} data-favnaam="${esc(f.naam)}" aria-label="${esc(f.naam)} afspelen">
      <span class="favplaat${f.plaat ? '' : ' leeg'}">${f.plaat ? `<img src="/api/sonos-favorieten/plaat?id=${encodeURIComponent(f.id)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('leeg');this.remove()" onload="if(this.naturalWidth<300)this.classList.add('logo')">` : ''}${knop(f.soort === 'radio' ? 'noot' : 'speel')}</span>
      <b>${esc(f.naam)}</b><small>${esc(f.dienst || FAVSOORT[f.soort] || '')}</small></button>`;
// Sonos-favorieten gelden voor elke Sonos: na aantikken kies je de speler. Een WiiM heeft eigen voorkeuzes en bronnen.
function favorietenBlok() {
  favHalen();
  const sonos = (FAV || []).filter(f => f.merk === 'sonos');
  // één blok "Favorieten": Sonos en elke WiiM als kaart naast elkaar (alleen Sonos: over de hele breedte)
  let html = sonos.length && SPELERS.some(p => p.ok && p.merk === 'sonos')
    ? `<div class="kaart favkaart"><div class="kaartkop">Sonos Favorieten</div><div class="favlijst">${sonos.map(f => favTegel(f)).join('')}</div></div>` : '';
  for (const p of SPELERS.filter(p => p.ok && p.merk === 'wiim')) {
    const fav = (FAV || []).filter(f => f.merk === 'wiim' && f.speler === p.id), br = p.bronnen || [];
    if (!fav.length && br.length < 2) continue;
    // favorieten en bronnen als tegels naast elkaar; de gekozen bron licht op
    const bronTegel = x => { const k = String(x.code).toLowerCase(), ic = KNOP[k] ? k : k.startsWith('hdmi') ? 'hdmi' : 'noot';
      return `<button type="button" class="favtegel brontegel${x.code === p.bron ? ' actief' : ''}" data-sid="${esc(p.id)}" data-sa="bron" data-bron="${esc(x.code)}" aria-label="Bron ${esc(x.naam)}">
        <span class="favplaat">${knop(ic)}</span><b>${esc(x.naam)}</b><small>${x.code === p.bron ? 'Actieve bron' : 'Bron'}</small></button>`; };
    html += `<div class="kaart favkaart"><div class="kaartkop">${esc(p.naam)} · WiiM</div><div class="favlijst">${fav.map(f => favTegel(f, p.id)).join('')}${br.length > 1 ? br.map(bronTegel).join('') : ''}</div></div>`;
  }
  return html ? `<h2>Favorieten</h2><div class="favnaast">${html}</div>` : '';
}
function favSpelen(f, sp) {
  f.classList.add('laadt');
  post(`/api/sonos/${encodeURIComponent(sp)}/favoriet`, {id: f.dataset.fav}).finally(() => setTimeout(() => f.classList.remove('laadt'), 1500));
}
// keuzevenster: op welke Sonos afspelen?
function favKiezen(f) {
  const sp = SPELERS.filter(p => p.ok && p.merk === 'sonos'); if (!sp.length) return;
  if (sp.length === 1) return favSpelen(f, sp[0].id);
  const d = document.createElement('div'); d.id = 'favkeuze';
  d.innerHTML = `<div class="fk-doos" role="dialog" aria-label="Kies een speler"><div class="fk-kop">Afspelen op</div><b class="fk-naam">${esc(f.dataset.favnaam || '')}</b>
    ${sp.map(p => `<button type="button" class="fk-speler${p.id === FAV_SPELER ? ' vorige' : ''}" data-fksp="${esc(p.id)}">${knop('noot')}<span>${esc(p.naam)}<small>${esc(p.speelt ? 'speelt nu' + (sonosNet(p).titel ? ': ' + sonosNet(p).titel : '') : /PAUSE/.test(p.stand || '') ? 'gepauzeerd' : 'stil')}</small></span></button>`).join('')}
    <button type="button" class="kp-annuleer" data-fkuit>Annuleren</button></div>`;
  d.onclick = e => {
    const b = e.target.closest('[data-fksp]');
    if (b) { FAV_SPELER = b.dataset.fksp; localStorage.setItem('fav-speler', FAV_SPELER); favSpelen(f, b.dataset.fksp); }
    if (b || e.target === d || e.target.closest('[data-fkuit]')) d.remove();
  };
  document.body.appendChild(d);
}
document.addEventListener('click', e => {
  const f = e.target.closest && e.target.closest('[data-fav]'); if (!f || ORDENEN || DEMO) return;
  if (f.dataset.sp) favSpelen(f, f.dataset.sp); else favKiezen(f);
});
function sonosPagina() {
  return favorietenBlok() + `<h2>Muziek</h2><div class="kaarten" data-vl="muziek">${SPELERS.map(sonosNet).map(p => `<div class="kaart sonos-p" data-vk="${esc(p.id)}">
    <div class="kaartkop">${EQ(p.speelt)} ${esc(p.naam)}</div>
    <div class="media"><div class="hoes">${p.hoes ? `<img src="${esc(p.hoes)}" alt="" onerror="this.remove()">` : knop('noot')}</div>
      <div class="titels"><b>${esc(!p.ok ? 'Niet bereikbaar' : p.titel || p.zender || (p.speelt ? 'Speelt' : 'Niets aan het afspelen'))}</b>
      <span>${esc([p.artiest, p.titel && p.zender ? p.zender : ''].filter(Boolean).join(' · '))}</span></div></div>
    <div class="bedien"><button type="button" data-sid="${esc(p.id)}" data-sa="previous" aria-label="Vorige">${knop('vorige')}</button>
      <button type="button" class="hoofd" data-sid="${esc(p.id)}" data-sa="${p.speelt ? 'pause' : 'play'}" aria-label="Afspelen of pauzeren">${knop(p.speelt ? 'pauze' : 'speel')}</button>
      <button type="button" data-sid="${esc(p.id)}" data-sa="next" aria-label="Volgende">${knop('volgende')}</button></div>
    <div class="volume"><button type="button" data-sid="${esc(p.id)}" data-sa="mute" data-w="${p.stil ? 0 : 1}" aria-label="Geluid aan of uit">${knop(p.stil ? 'stil' : 'luid')}</button>
      <input type="range" min="0" max="100" value="${p.volume || 0}" data-svol="${esc(p.id)}" style="--v:${p.volume || 0}%" aria-label="Volume"><b>${p.volume ?? '–'}</b></div>
    ${p.merk !== 'wiim' && (p.bronnen || []).length > 1 ? `<div class="bronnen" role="group" aria-label="Bron">${p.bronnen.map(x => `<button type="button" class="${x.code === p.bron ? 'actief' : ''}" data-sid="${esc(p.id)}" data-sa="bron" data-bron="${esc(x.code)}">${esc(x.naam)}</button>`).join('')}</div>` : ''}
  </div>`).join('')}</div>`;
}

// Hue: kleur van een lamp uit xy (CIE) of kleurtemperatuur
function lampKleur(l) {
  if (l.modus === 'ct' && l.ct) { const t = Math.min(1, Math.max(0, (l.ct - 153) / 347));
    return mengKleur('#dfe9ff', '#ffb04a', t); }
  if (l.xy) {
    const [x, y] = l.xy, X = x / y, Z = (1 - x - y) / y;
    let rgb = [X * 1.656492 - 0.354851 - Z * 0.255038, -X * 0.707196 + 1.655397 + Z * 0.036152, X * 0.051713 - 0.121364 + Z * 1.011530]
      .map(v => Math.max(0, v));
    const m = Math.max(...rgb) || 1;
    rgb = rgb.map(v => v / m).map(v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
    return '#' + rgb.map(v => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('');
  }
  return '#ffcc00';
}
function mengKleur(hex, doel, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(doel);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const briPct = b => Math.max(1, Math.round((b || 0) / 254 * 100));
// ── Hue: eigen volgorde en samengevoegde lampen (bewaard op de server, toegepast hier) ──
let HUE_IND = null, HUE_EDIT = false;
const HUE_KEUS = new Set();
const hueInd = s => HUE_IND || (s.hue && s.hue.indeling) || {kamers: [], lampen: {}, samen: []};
function opVolgorde(items, lijst) {
  const plek = new Map((lijst || []).map((id, n) => [id, n]));
  return items.map((x, n) => [x, n]).sort((a, b) => ((plek.has(a[0].id) ? plek.get(a[0].id) : 1e6) - (plek.has(b[0].id) ? plek.get(b[0].id) : 1e6)) || a[1] - b[1]).map(a => a[0]);
}
function hueIndelen(h, ind) {
  const kamers = (h.kamers || []).map(k => ({...k, lampen: [...k.lampen]}));
  const alle = new Map(kamers.flatMap(k => k.lampen.map(l => [l.id, l])));
  const lidVan = new Map();
  for (const s of ind.samen || []) {
    const leden = s.lampen.map(i => alle.get(i)).filter(Boolean); if (!leden.length) continue;
    const aan = leden.filter(l => l.aan && l.bereikbaar), vb = (aan[0] || leden[0]);
    const v = {id: 's:' + s.id, naam: s.naam, samen: leden.map(l => l.id), aan: aan.length > 0,
      bereikbaar: leden.some(l => l.bereikbaar), dimbaar: leden.some(l => l.dimbaar),
      bri: aan.length ? Math.round(aan.reduce((t, l) => t + (l.bri || 0), 0) / aan.length) : vb.bri, modus: vb.modus, xy: vb.xy, ct: vb.ct};
    leden.forEach(l => lidVan.set(l.id, v));
  }
  const geplaatst = new Set();
  for (const k of kamers) {
    const nieuw = [];
    for (const l of k.lampen) {
      const v = lidVan.get(l.id);
      if (!v) nieuw.push(l);
      else if (!geplaatst.has(v.id)) { geplaatst.add(v.id); nieuw.push(v); }   // in de kamer van de eerste lamp
    }
    k.lampen = opVolgorde(nieuw, (ind.lampen || {})[k.id]);
  }
  return opVolgorde(kamers.filter(k => k.lampen.length), ind.kamers);   // lege kamers niet tonen
}
async function hueIndOpslaan(ind) {
  HUE_IND = ind; pgHtml = ''; paginaTekenen(LAATST);
  if (DEMO) return;
  try {
    const r = await fetch('/api/hue/indeling', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(ind)});
    if (!r.ok) throw 0;
    if (LAATST && LAATST.hue) LAATST.hue.indeling = (await r.json()).indeling;
  } catch (e) { toon('Indeling niet bewaard'); }
}
function hueBewerk(b) {
  const ind = JSON.parse(JSON.stringify(hueInd(LAATST))), kamers = hueIndelen(LAATST.hue, ind);
  ind.lampen = ind.lampen || {}; ind.samen = ind.samen || [];
  const schuif = (lijst, id, d) => { const i = lijst.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= lijst.length) return false; [lijst[i], lijst[j]] = [lijst[j], lijst[i]]; return true; };
  const a = b.dataset.he;
  if (a === 'aan' || a === 'klaar') { HUE_EDIT = ORDENEN = a === 'aan'; /* ook de schakelaars eronder */ HUE_KEUS.clear(); pgHtml = ''; paginaTekenen(LAATST); return; }
  if (a === 'kamer') {
    const ids = kamers.map(k => k.id);
    if (schuif(ids, b.dataset.id, +b.dataset.d)) { ind.kamers = ids; hueIndOpslaan(ind); }
  } else if (a === 'lamp') {
    const k = kamers.find(k => k.lampen.some(l => l.id === b.dataset.id)), ids = k.lampen.map(l => l.id);
    if (schuif(ids, b.dataset.id, +b.dataset.d)) { ind.lampen[k.id] = ids; hueIndOpslaan(ind); }
  } else if (a === 'kies') {
    HUE_KEUS.has(b.dataset.id) ? HUE_KEUS.delete(b.dataset.id) : HUE_KEUS.add(b.dataset.id); pgHtml = ''; paginaTekenen(LAATST);
  } else if (a === 'samen') {
    const leden = [];
    for (const id of HUE_KEUS) {
      if (id.startsWith('s:')) { const s = ind.samen.find(s => 's:' + s.id === id); if (s) { leden.push(...s.lampen); ind.samen = ind.samen.filter(x => x !== s); } }
      else leden.push(id);
    }
    if (leden.length < 2) return toon('Kies minstens 2 lampen');
    const naam = (prompt(I18N.t('Naam voor deze lamp:'), I18N.t('Lampen')) || '').trim(); if (!naam) return;
    ind.samen.push({id: Date.now().toString(36), naam, lampen: [...new Set(leden)]});
    HUE_KEUS.clear(); hueIndOpslaan(ind);
  } else if (a === 'los') {
    ind.samen = ind.samen.filter(s => 's:' + s.id !== b.dataset.id); HUE_KEUS.delete(b.dataset.id); hueIndOpslaan(ind);
  } else if (a === 'naam') {
    const s = ind.samen.find(s => 's:' + s.id === b.dataset.id); if (!s) return;
    const naam = (prompt(I18N.t('Nieuwe naam:'), s.naam) || '').trim(); if (naam) { s.naam = naam; hueIndOpslaan(ind); }
  } else if (a === 'herstel') {
    if (confirm(I18N.t('Standaardvolgorde terugzetten en samengevoegde lampen losmaken?'))) { HUE_KEUS.clear(); hueIndOpslaan({kamers: [], lampen: {}, samen: []}); }
  }
}
function huePagina(s) {
  const h = s.hue || {status: 'uit'};
  if (h.status === 'uit') return leeg('Hue is nog niet gekoppeld. Open de <a href="/admin">instellingen</a> → <b>Philips Hue</b> → Koppelen.');
  if (h.status === 'fout') return leeg('Hue-bridge: ' + esc(h.fout || 'niet bereikbaar'));
  const kamers = hueIndelen(h, hueInd(s)), E = HUE_EDIT;
  const pijl = (soort, id, d, tekst, uit) => `<button type="button" class="hpijl" data-he="${soort}" data-id="${esc(id)}" data-d="${d}" ${uit ? 'disabled' : ''} aria-label="${tekst}">${d < 0 ? '↑' : '↓'}</button>`;
  const balk = E
    ? `<div class="huebalk bewerk"><span>Pijlen = volgorde · tik op lampen om ze samen te voegen</span>
        <button type="button" data-he="samen" ${HUE_KEUS.size < 2 ? 'disabled' : ''}>Samenvoegen${HUE_KEUS.size ? ' (' + HUE_KEUS.size + ')' : ''}</button>
        <button type="button" data-he="herstel">Standaard</button><button type="button" class="klaar" data-he="klaar">Klaar</button></div>`
    : `<div class="huebalk"><button type="button" class="volgknop" data-he="aan">Lampen ordenen</button></div>`;
  return balk + `<div class="kaarten huekaarten">${kamers.map((k, ki) => {
    const aanL = k.lampen.filter(l => l.aan && l.bereikbaar);
    const kopIn = `${icoon('lamp', aanL.length ? lampKleur(aanL[0]) : '#8e8e93')}
      <div><b>${esc(k.naam)}</b><div class="sub">${aanL.length ? aanL.length + ' van ' + k.lampen.length + ' aan' : 'Alles uit'}</div></div>`;
    const kop = `<div class="kaartrij">${!E && k.id !== '0' ? `<span class="lamppop kamerpop" data-hue-popg="${esc(k.id)}">${kopIn}</span>` : kopIn}
      ${E ? `<div class="huebed hpijlen">${pijl('kamer', k.id, -1, 'Kamer eerder', ki === 0)}${pijl('kamer', k.id, 1, 'Kamer later', ki === kamers.length - 1)}</div>`
        : k.id !== '0' ? `<button type="button" class="schakelaar${k.aan ? ' aan' : ''}" data-hue-g="${esc(k.id)}" data-w="${k.aan ? 0 : 1}" aria-label="${esc(k.naam)} aan of uit"><i></i></button>` : ''}</div>`;
    const schuif = !E && k.id !== '0' && k.bri != null
      ? `<div class="huebed hueschuif"><input type="range" min="1" max="254" value="${k.bri}" data-hue-bri="${esc(k.id)}" style="--v:${briPct(k.bri)}%" aria-label="Helderheid ${esc(k.naam)}"></div>` : '';
    const lampen = k.lampen.map((l, li) => {
      const aan = l.aan && l.bereikbaar, stip = l.stekker && !l.samen
        ? `<i class="lampstip stekker${aan ? ' aan' : ''}">${icoon('stekker', aan ? '#ff9f0a' : '#8e8e93')}</i>`
        : `<i class="lampstip${l.samen ? ' dubbel' : ''}" style="--lk:${aan ? lampKleur(l) : 'transparent'}"></i>`;
      const naam = `<span>${esc(l.naam)}${l.samen ? ` <small>· ${l.samen.length} lampen</small>` : ''}</span>`;
      if (!E) return `<button type="button" class="lamprij${aan ? ' aan' : ''}" data-hue-l="${esc(l.id)}" data-w="${l.aan ? 0 : 1}" ${l.bereikbaar ? '' : 'disabled'}>${l.stekker && !l.samen ? stip + naam : `<span class="lamppop" data-hue-pop="${esc(l.id)}">${stip}${naam}</span>`}
        <em>${!l.bereikbaar ? 'Niet bereikbaar' : l.aan ? (l.dimbaar ? briPct(l.bri) + '%' : 'Aan') : 'Uit'}</em></button>`;
      return `<div class="lamprij bewerk${HUE_KEUS.has(l.id) ? ' gekozen' : ''}"><button type="button" class="kies" data-he="kies" data-id="${esc(l.id)}">${stip}${naam}</button>
        ${l.samen ? `<button type="button" class="hknop" data-he="naam" data-id="${esc(l.id)}">Naam</button><button type="button" class="hknop" data-he="los" data-id="${esc(l.id)}">Los</button>` : ''}
        ${pijl('lamp', l.id, -1, 'Eerder', li === 0)}${pijl('lamp', l.id, 1, 'Later', li === k.lampen.length - 1)}</div>`; }).join('');
    return `<div class="kaart huekaart">${kop}${schuif}<div class="lamplijst">${lampen}</div></div>`; }).join('')}</div>`;   // schakelaars: bij Instellingen → Automatisering → Hue-schakelaars
}
// Hue-schakelaars: wat elke knop doet (uit de Hue-app; "paneel" = Instellingen → Automatisering), laatst gebruikt en batterij
const hueModel = m => { const n = m === "ZGPSWITCH" ? "Tap" : m === "RDM002" ? "Tap dial" : m === "ROM001" ? "Smart button" : /^RWL/.test(m) ? "Dimmer" : /^RDM/.test(m) ? "Wandschakelaar" : ""; return n ? n + " · " : ""; };
function hueKnoppen(x) {
  const f = x.functies || {knoppen: {}}, dim = /^RWL/.test(x.model), namen = {1: 'Aan', 2: 'Feller', 3: 'Zwakker', 4: 'Uit'};
  const rijen = [];
  for (let n = 1; n <= (x.knoppen || 1); n++) {
    const k = f.knoppen[n] || {}, p = (x.paneel || []).some(q => q.knop === '*' || q.knop === String(n));
    if (n > 1 && !k.kort && !k.lang && !p && x.knoppen === 2) continue;       // wandmodule met maar één aangesloten knop
    rijen.push(`<div class="hk-rij"><i>${n}</i><div>${dim ? `<small class="sub">${namen[n]}</small>` : ''}${k.kort ? `<span>${esc(k.kort)}</span>` : ''}${k.lang && k.lang !== k.kort ? `<span><small class="sub">Lang:</small> ${esc(k.lang)}</span>` : ''}${p ? '<span class="hk-paneel">Ingesteld in het paneel</span>' : ''}${!k.kort && !k.lang && !p ? '<span class="sub">Geen functie</span>' : ''}</div></div>`);
  }
  if (f.draaien) rijen.push(`<div class="hk-rij"><i>↻</i><div><span>${esc(f.draaien)}</span></div></div>`);
  return `<div class="hk">${rijen.join('')}</div>`;
}
function hueSchakelaars(h) {
  const sw = h.schakelaars || []; if (!sw.length) return '';
  const wanneer = t => { if (!t) return 'nog niet gebruikt'; const d = new Date(t + 'Z');
    return (Date.now() - d < 86400000 ? klokTijd(d) : d.toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {day: 'numeric', month: 'short'}) + ' ' + klokTijd(d)); };
  return `<h2>Hue-schakelaars</h2><div class="kaarten">${sw.map(x => `<div class="kaart"><div class="kaartrij">${icoon('schakel', x.bereikbaar === false ? '#8e8e93' : '#ff9f0a')}
    <div><b>${esc(x.naam)}</b><div class="sub">${hueModel(x.model)}${x.knop && x.tijd ? `knop ${x.knop}${x.druk === 'lang' ? ' (lang)' : ''} · ` : ''}${wanneer(x.tijd)}${x.accu != null ? ` · batterij ${x.accu}%` : ''}</div></div></div>${hueKnoppen(x)}</div>`).join('')}</div>`;
}


// tado°: kamers met temperatuur, vochtigheid en doeltemperatuur (+/− wordt na 1,5 s rust in één keer verstuurd)
const TADO_WACHT = {};
function klimaatPagina(s) {
  const t = s.tado || {status: 'uit'}, ax = s.adax || {status: 'uit'};
  const beide = t.status !== 'uit' && ax.status !== 'uit';
  let h = '';
  if (t.status !== 'uit') h += (beide ? '<h2>tado°</h2>' : '') + tadoBlok(t);
  if (ax.status !== 'uit') h += (beide ? '<h2>Adax</h2>' : '') + adaxBlok(ax);
  return h || leeg('Nog geen klimaat gekoppeld. Zet in de <a href="/admin">instellingen</a> bij <b>Plugins</b> tado° of Adax aan.');
}
const oudeStand = b => b.status === 'fout' ? `<div class="leeg" style="padding:6px 0 0">Laatste stand${b.leeftijd != null ? ` van ${Math.round(b.leeftijd / 60)} min geleden` : ''} · ${esc(b.fout)}</div>` : '';
function tadoBlok(t) {
  if (!t.zones) return leeg('tado°: ' + esc(t.fout || 'nog geen gegevens') + '. Koppelen kan in de <a href="/admin">instellingen</a> → <b>tado°</b>.');
  return oudeStand(t) + `<div class="kaarten" data-vl="tado">${volgordeToepassen('tado', t.zones).map(z => {
    const w = TADO_WACHT[z.id], doel = w ? w.doel : z.doel, warm = (z.verwarmt || 0) > 0;
    const sub = [!z.online ? 'Offline' : z.open_raam ? 'Raam open' : z.handmatig ? 'Handmatig tot het volgende blok' : 'Volgt het schema',
                 warm ? 'verwarmt ' + Math.round(z.verwarmt) + '%' : ''].filter(Boolean).join(' · ');
    return `<div class="kaart klimaat" data-vk="${esc(z.id)}">
      <div class="kaartrij">${icoon('thermo', warm ? '#ff6b35' : '#8e8e93')}<div><b>${esc(z.naam)}</b><div class="sub">${sub}</div></div></div>
      <div class="kl-nu"><div class="grootgetal">${z.temp == null ? '–' : getal(z.temp, 1) + '°'}</div>
        <div class="sub">${z.vocht == null ? '' : 'Vochtigheid ' + Math.round(z.vocht) + '%'}</div></div>
      <div class="kl-doel"><button type="button" data-tz="${esc(z.id)}" data-d="-0.5" aria-label="Kouder">−</button>
        <div><span>Ingesteld</span><b>${doel == null ? 'Uit' : getal(doel, 1) + '°'}</b></div>
        <button type="button" data-tz="${esc(z.id)}" data-d="0.5" aria-label="Warmer">+</button></div>
      <div class="kl-knoppen"><button type="button" data-tz="${esc(z.id)}" data-schema="1" ${z.handmatig ? '' : 'disabled'}>Volg schema</button>
        <button type="button" data-tz="${esc(z.id)}" data-uit="1" ${z.aan ? '' : 'disabled'}>Uit</button></div>
      ${warm ? `<div class="balk"><i style="width:${z.verwarmt}%;background:#ff6b35"></i></div>` : ''}</div>`; }).join('')}</div>`;
}
// Adax: radiatoren per kamer; +/− wordt na 1,5 s rust verstuurd (Adax zelf: max. 1 aanvraag per 30 s)
const ADAX_WACHT = {};
function adaxBlok(ax) {
  if (!ax.kamers) return leeg('Adax: ' + esc(ax.fout || 'nog geen gegevens'));
  if (!ax.kamers.length) return leeg('Adax: geen kamers gevonden op dit account.');
  return oudeStand(ax) + `<div class="kaarten" data-vl="adax">${volgordeToepassen('adax', ax.kamers).map(k => {
    const w = ADAX_WACHT[k.id], doel = w ? w.doel : k.doel, aan = w ? true : k.aan;
    const warmer = aan && doel != null && k.temp != null && k.temp < doel - 0.2;
    const sub = [!aan ? 'Uit' : warmer ? 'Warmt op' : 'Op temperatuur', k.apparaten > 1 ? k.apparaten + ' radiatoren' : ''].filter(Boolean).join(' · ');
    return `<div class="kaart klimaat" data-vk="${esc(k.id)}">
      <div class="kaartrij">${icoon('thermo', warmer ? '#ff6b35' : '#8e8e93')}<div><b>${esc(k.naam)}</b><div class="sub">${sub}</div></div></div>
      <div class="kl-nu"><div class="grootgetal">${k.temp == null ? '–' : getal(k.temp, 1) + '°'}</div>
        <div class="sub">${k.kwh == null ? '' : 'Verbruik ' + kwh(k.kwh)}</div></div>
      <div class="kl-doel"><button type="button" data-ax="${esc(k.id)}" data-d="-0.5" aria-label="Kouder">−</button>
        <div><span>Ingesteld</span><b>${!aan || doel == null ? 'Uit' : getal(doel, 1) + '°'}</b></div>
        <button type="button" data-ax="${esc(k.id)}" data-d="0.5" aria-label="Warmer">+</button></div>
      <div class="kl-knoppen"><button type="button" data-ax="${esc(k.id)}" data-aan="1" ${aan ? 'disabled' : ''}>Aan</button>
        <button type="button" data-ax="${esc(k.id)}" data-uit="1" ${aan ? '' : 'disabled'}>Uit</button></div></div>`; }).join('')}</div>`;
}
function adaxKlik(b) {
  const kid = b.dataset.ax, k = ((LAATST && LAATST.adax && LAATST.adax.kamers) || []).find(x => x.id === kid); if (!k) return;
  if (b.dataset.aan || b.dataset.uit) {
    delete ADAX_WACHT[kid];
    post(`/api/adax/${encodeURIComponent(kid)}`, b.dataset.aan ? {aan: true} : {uit: true});
    return;
  }
  const w = ADAX_WACHT[kid] || (ADAX_WACHT[kid] = {doel: k.aan && k.doel != null ? k.doel : Math.round((k.temp || 19) * 2) / 2});
  w.doel = Math.max(5, Math.min(30, w.doel + parseFloat(b.dataset.d)));
  bezig = Date.now(); pgHtml = ''; $('#pg').innerHTML = pgHtml = klimaatPagina(LAATST);
  clearTimeout(w.t);
  w.t = setTimeout(async () => { await post(`/api/adax/${encodeURIComponent(kid)}`, {temp: w.doel}); delete ADAX_WACHT[kid]; }, 1500);
}
function tadoKlik(b) {
  const zid = b.dataset.tz, z = ((LAATST && LAATST.tado && LAATST.tado.zones) || []).find(x => x.id === zid); if (!z) return;
  if (b.dataset.schema || b.dataset.uit) {
    delete TADO_WACHT[zid];
    post(`/api/tado/${encodeURIComponent(zid)}`, b.dataset.schema ? {schema: true} : {uit: true});
    return;
  }
  const w = TADO_WACHT[zid] || (TADO_WACHT[zid] = {doel: z.doel != null ? z.doel : Math.round((z.temp || 19) * 2) / 2});
  w.doel = Math.max(5, Math.min(25, w.doel + parseFloat(b.dataset.d)));
  bezig = Date.now(); pgHtml = ''; $('#pg').innerHTML = pgHtml = klimaatPagina(LAATST);
  clearTimeout(w.t);
  w.t = setTimeout(async () => { await post(`/api/tado/${encodeURIComponent(zid)}`, {temp: w.doel}); delete TADO_WACHT[zid]; }, 1500);
}

// ── camera's: momentopnames via de server, elke 3 s ververst (groot: elke seconde) ──
function camerasPagina(s) {
  const c = s.cameras || {status: 'uit'};
  if (!c.lijst || !c.lijst.length) return leeg('Nog geen camera\'s. Open de <a href="/admin">instellingen</a> → <b>Plugins</b> en zet <b>ONVIF</b> of <b>Hikvision</b> aan.');
  return (c.status === 'fout' ? leeg('Camera\'s: ' + esc(c.fout)) : '') + `<div class="camraster" data-vl="cameras">${volgordeToepassen('cameras', c.lijst).map(x => {
    const st = (c.cams || {})[x.id] || {};
    return `<button type="button" class="camtegel" data-camgroot="${esc(x.id)}" data-vk="${esc(x.id)}"><img data-cam="${esc(x.id)}" alt="">
      <span>${esc(x.naam)}${st.ok === false ? ' · ' + esc(st.fout || 'geen beeld') : ''}</span></button>`; }).join('')}</div>`;
}
let CAMGROOT = null;
// verdeel de camera's over de vrije ruimte: kies het aantal kolommen dat de grootste 16:9-tegels geeft
function camIndelen() {
  const g = document.querySelector('.camraster'); if (!g) return;
  const n = g.children.length, gap = 10, w = g.clientWidth, h = Math.max(200, innerHeight - (g.getBoundingClientRect().top + scrollY) - 14);   // t.o.v. de pagina: scrollen verandert niets
  let best = {b: 0, k: 1};
  for (let k = 1; k <= n; k++) {
    const rij = Math.ceil(n / k), b = Math.min((w - gap * (k - 1)) / k, ((h - gap * (rij - 1)) / rij) * 16 / 9);
    if (b > best.b) best = {b, k};
  }
  const sleutel = best.k + ':' + Math.floor(best.b);
  if (g.dataset.ind !== sleutel) { g.dataset.ind = sleutel; g.style.gridTemplateColumns = `repeat(${best.k}, ${Math.floor(best.b)}px)`; }
}
addEventListener('resize', camIndelen);
function camVernieuw(img, id) {
  if (img._bezig) return;
  img._bezig = true;
  const n = new Image();
  n.onload = () => { img.src = n.src; img._bezig = false; img.classList.add('geladen'); };
  n.onerror = () => { img._bezig = false; img.classList.add('fout'); };
  n.src = `/api/camera/${encodeURIComponent(id)}/beeld?t=${Date.now()}`;
}
setInterval(() => {
  if (PAGINA === 'beveiliging') camIndelen();
  if (document.hidden || DEMO) return;
  if (CAMGROOT) { const g = document.querySelector('#camgroot img'); if (g) camVernieuw(g, CAMGROOT); return; }
  if (PAGINA !== 'beveiliging' && !(PAGINA === 'overzicht' && HOOFDCAM)) return;

  const nu = Date.now();
  document.querySelectorAll('img[data-cam]').forEach(i => { if (!i._t || nu - i._t > 2900) { i._t = nu; camVernieuw(i, i.dataset.cam); } });
}, 1000);
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-camgroot]');
  if (t) {
    CAMGROOT = t.dataset.camgroot;
    const d = document.createElement('div'); d.id = 'camgroot';
    d.innerHTML = `<img alt="" src="${t.querySelector('img').src || ''}"><span>${esc(t.querySelector('span').textContent)} · tik om te sluiten</span>`;
    document.body.appendChild(d);
    return;
  }
  if (e.target.closest && e.target.closest('#camgroot')) { CAMGROOT = null; document.getElementById('camgroot').remove(); }
});
// ── Jablotron: PG-uitgangen (schakelaars) van de alarmcentrale ──
function jablotronPagina(s) {
  const j = s.jablotron || {status: 'uit'}, lijst = volgordeToepassen('jablotron', j.schakelaars || []), secties = j.secties || [];
  if (!secties.length) return j.fout ? leeg('Jablotron: ' + esc(j.fout)) : '';
  const STAND = {ARM: ['Ingeschakeld', '#ff453a'], PARTIAL_ARM: ['Deels ingeschakeld', '#ff9f0a'], DISARM: ['Uitgeschakeld', '#30d158']};
  const alarm = !secties.length ? '' : `<h2>Alarm</h2><div class="kaarten">${secties.map(a => {
    const [tekst, kleur] = STAND[a.stand] || ['Onbekend', '#8e8e93'];
    const knop = (st, t) => `<button type="button" class="jbknop${a.stand === st ? ' actief' : ''}" data-ja="${esc(a.id)}" data-st="${st}" ${a.kan ? '' : 'disabled'}>${t}</button>`;
    return `<div class="kaart"><div class="kaartrij">${icoon('schild', kleur)}<div><b>${esc(a.naam)}</b><div class="sub">${tekst}${a.kan ? '' : ' · alleen lezen'}</div></div></div>
      <div class="jbknoppen">${knop('ARM', 'Inschakelen')}${a.deels ? knop('PARTIAL_ARM', 'Deels') : ''}${knop('DISARM', 'Uitschakelen')}</div></div>`;
  }).join('')}</div>`;
  return (j.status === 'fout' ? leeg('Jablotron: ' + esc(j.fout)) : '') + (j.wacht ? '<p class="voet">Jablotron vraagt even te wachten; dit is de laatst bekende stand.</p>' : '') + alarm;
}
// schakelaars (PG-uitgangen) van Jablotron: staan bij Verlichting
// poort of hek: aan = dicht, uit = open
const isPoort = naam => /poort|hek/i.test(naam || '');
const standTekst = (naam, aan) => isPoort(naam) ? (aan ? 'Dicht' : 'Open') : (aan ? 'Aan' : 'Uit');
const jbSchakelaars = s => (s.jablotron && s.jablotron.status !== 'uit' && s.jablotron.schakelaars) || [];
function jbSchakelaarsHtml(s) {
  const lijst = volgordeToepassen('jablotron', jbSchakelaars(s));
  return !lijst.length ? '' : `<h2>Schakelaars</h2><div class="kaarten" data-vl="jablotron">${lijst.map(p => `<div class="kaart" data-vk="${esc(p.id)}"><div class="kaartrij">
    ${icoon(isPoort(p.naam) ? 'poort' : 'lamp', isPoort(p.naam) ? (p.aan ? '#ff3b30' : '#30d158') : p.aan ? '#ffcc00' : '#8e8e93')}<div><b>${esc(p.naam)}</b><div class="sub">${standTekst(p.naam, p.aan)}${p.kan ? '' : ' · alleen lezen'}</div></div>
    <button type="button" class="schakelaar${p.aan ? ' aan' : ''}" data-jb="${esc(p.id)}" ${p.kan ? '' : 'disabled'} aria-label="${esc(p.naam)} aan of uit"><i></i></button></div></div>`).join('')}</div>`;
}
// codeklavier voor het uitschakelen van het alarm: de code gaat alleen mee met deze ene opdracht
function codeKlavier(sid) {
  let code = '';
  const el = document.createElement('div'); el.id = 'codeklavier';
  el.innerHTML = `<div class="kp-doos"><b>Code om uit te schakelen</b><div class="kp-code">&nbsp;</div>
    <div class="kp-toetsen">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'wis', 0, 'ok'].map(k => `<button type="button" data-kp="${k}">${k === 'wis' ? '⌫' : k === 'ok' ? 'OK' : k}</button>`).join('')}</div>
    <button type="button" class="kp-annuleer" data-kp="weg">Annuleren</button></div>`;
  document.body.appendChild(el);
  const toon = () => { el.querySelector('.kp-code').textContent = code ? '•'.repeat(code.length) : '\u00a0'; };
  el.addEventListener('click', e => {
    e.stopPropagation();
    const k = (e.target.closest('[data-kp]') || {}).dataset; if (!k && e.target !== el) return;
    const v = k ? k.kp : 'weg';
    if (v === 'weg') { el.remove(); return; }
    if (v === 'wis') code = code.slice(0, -1);
    else if (v === 'ok') { if (code) { el.remove(); post(`/api/jablotron/${encodeURIComponent(sid)}`, {stand: 'DISARM', code}); } return; }
    else if (code.length < 8) code += v;
    toon();
  });
}
// beveiliging: deurbel, camera's en Jablotron samen op één pagina
function beveiligingPagina(s) {
  const cam = s.cameras && s.cameras.status !== 'uit', jb = s.jablotron && s.jablotron.status !== 'uit', ez = deurbelHtml(s);
  // deurbel links, camera's ernaast (op een smal scherm onder elkaar)
  if (ez && cam) return `<div class="bevrij"><div class="bev-bel">${ez}</div><div class="bev-cam"><h2>Camera's</h2>${camerasPagina(s)}</div></div>` + (jb ? jablotronPagina(s) : '') + xsenseHtml(s);
  return ez + (cam ? (jb || ez ? "<h2>Camera's</h2>" : '') + camerasPagina(s) : '') + (jb ? jablotronPagina(s) : '') + xsenseHtml(s);
}
// X-Sense: rook-, CO- en andere melders; alarm in het rood, batterij bijna leeg of offline in het oranje
function xsenseHtml(s) {
  const x = s.xsense; if (!x || x.status === 'uit') return '';
  const lijst = volgordeToepassen('xsense', x.melders || []);
  if (!lijst.length) return '<h2>Rookmelders</h2>' + leeg('X-Sense: ' + esc(x.status === 'fout' ? x.fout : 'verbinden…'));
  return `<h2>Rookmelders</h2><div class="kaarten" data-vl="xsense">${lijst.map(m => {
    const laag = m.batterij != null && m.batterij <= 34, kl = m.alarm ? '#ff453a' : !m.online || laag || m.einde ? '#ff9f0a' : '#30d158';
    const st = m.alarm ? '<b class="xs-alarm">Alarm</b>' : !m.online ? 'Niet bereikbaar' : m.einde ? 'Einde levensduur' : laag ? 'Batterij bijna leeg' : 'In orde';
    return `<div class="kaart${m.alarm ? ' xs-afgaan' : ''}" data-vk="${esc(m.id)}"><div class="kaartrij">${icoon('rook', kl)}<div><b>${esc(m.naam)}</b>
      <div class="sub">${st} · ${esc(m.soortnaam)}${m.kamer ? ' · ' + esc(m.kamer) : ''}${m.stil ? ' · stil' : ''}</div></div></div>
      <div class="stats">${m.batterij != null ? stat('Batterij', m.batterij + ' %') : ''}${m.co != null ? stat('CO', m.co + ' ppm') : ''}${m.temp != null ? stat('Temperatuur', getal(m.temp, 1) + ' °C') : ''}${m.vocht != null ? stat('Vocht', getal(m.vocht, 0) + ' %') : ''}</div></div>`;
  }).join('')}</div>${x.status === 'fout' ? leeg('X-Sense: ' + esc(x.fout)) : ''}`;
}
function deurbelHtml(s) {
  const e = s.ezviz || {status: 'uit'};
  if (e.status === 'uit') return '';
  const lijst = volgordeToepassen('ezviz', e.apparaten || []);
  if (!lijst.length) return leeg('EZVIZ: ' + esc(e.fout || 'nog geen apparaten'));
  return `<h2>Deurbel</h2><div class="kaarten" data-vl="ezviz">${lijst.map(a => `<div class="kaart" data-vk="${esc(a.id)}"><div class="kaartrij">${icoon(a.deurbel ? 'bel' : 'camera', a.online ? '#ff9f0a' : '#8e8e93')}
      <div><b>${esc(a.naam)}</b><div class="sub">${a.online ? 'Online' : 'Offline'}${a.accu != null ? ' · accu ' + a.accu + ' %' : ''}</div></div></div>
    ${a.foto ? `<img class="belfoto" src="/api/ezviz/${encodeURIComponent(a.id)}/foto.jpg?t=${encodeURIComponent(a.laatste || '')}" alt="Laatste foto" onerror="this.remove()">` : ''}
    <div class="stats">${stat('Laatste melding', esc(a.laatste || '–'), esc(a.bel ? 'aangebeld' : a.soort || ''))}</div>
    ${a.fotofout ? `<div class="sub">${esc(a.fotofout)}</div>` : ''}</div>`).join('')}</div>
    ${e.status === 'fout' ? leeg('EZVIZ: ' + esc(e.fout)) : ''}`;
}
// ── aanbellen: foto schuift over de klok en het weer heen (of midden in beeld op andere pagina's) ──
let BEL_GEZIEN = localStorage.getItem('belGezien') || '', BEL_TIMER = null, BEL_CAM = null;
// camera bij de voordeur: gekozen bij Instellingen → EZVIZ, anders de camera met "voordeur" in de naam
function voordeurCamera(s) {
  const keuze = (s.ezviz || {}).camera || '', c = s.cameras || {}, lijst = (c.status !== 'uit' && c.lijst) || [];
  if (keuze === 'geen') return null;
  if (keuze) return lijst.find(x => x.id === keuze) || null;
  return lijst.find(x => /voordeur|front ?door/i.test(x.naam || '')) || lijst.find(x => /voor|deur|front/i.test(x.naam || '')) || null;
}
function belControle(s) {
  const b = s.ezviz && s.ezviz.bel;
  if (!b) return;
  if (b.id === BEL_GEZIEN) {                                 // de foto komt vaak later binnen: vervangen in de open melding
    const vak = document.querySelector('#belmelding .bm-foto'), img = vak && vak.querySelector('img');
    if (vak && b.foto && !(LAATST && voordeurCamera(LAATST)) && (!img || img.dataset.v !== String(b.v || 0))) {   // met een camera: live beeld blijft staan
      const nieuw = new Image(); nieuw.alt = ''; nieuw.dataset.v = String(b.v || 0);
      nieuw.src = `/api/ezviz/${encodeURIComponent(b.serie)}/foto.jpg?b=${encodeURIComponent(b.id)}&v=${b.v || 0}`;
      nieuw.onload = () => { clearInterval(BEL_CAM); vak.querySelector('img')?.remove(); vak.prepend(nieuw); };
    }
    return;
  }
  BEL_GEZIEN = b.id; localStorage.setItem('belGezien', b.id);
  if (Date.now() / 1000 - b.tijd > 120) return;            // oude melding (bv. na herladen): niet tonen
  belTonen(b);
}
function belFotoTonen(x) { belTonen({terug: x, naam: x.naam, tijd: x.tijd}); }
// aanbellen: altijd op dezelfde vaste plek rechtsboven in beeld, op elke pagina (ook als je gescrold hebt)
function belPlek(el) {
  const kol = document.querySelector('.ov-rechts'), r = kol && PAGINA === 'overzicht' ? kol.getBoundingClientRect() : null;
  const tabs = document.querySelector('#tabs'), boven = Math.max(12, tabs ? tabs.getBoundingClientRect().bottom + 10 : 12);
  const breed = Math.min(r && r.width > 260 ? r.width : 440, innerWidth - 24);
  Object.assign(el.style, {right: Math.max(12, r && r.width > 260 ? innerWidth - r.right : 16) + 'px', top: boven + 'px', left: 'auto',
    width: breed + 'px', height: Math.min(breed * .78 + 70, innerHeight - boven - 12) + 'px'});
}
addEventListener('resize', () => { const el = document.getElementById('belmelding'); if (el) belPlek(el); });
function belTonen(b) {
  document.getElementById('belmelding')?.remove(); clearTimeout(BEL_TIMER);
  const el = document.createElement('div'); el.id = 'belmelding'; el.classList.add('hoek');
  belPlek(el);
  const tijd = new Date(b.tijd * 1000).toLocaleTimeString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {hour: '2-digit', minute: '2-digit'});
  if (b.terug) {                                 // melding 'Er is aangebeld' aangetikt: bewaarde foto van de voordeur
    el.classList.add('katmelding', 'belterug');
    el.innerHTML = `<div class="bm-foto"><img src="${b.terug.foto || '/api/bel/' + encodeURIComponent(b.terug.id) + '/foto.jpg'}" alt=""></div>
      <div class="bm-tekst"><span class="bm-bel">${icoon('bel', '#ff375f')}</span><div><b>${I18N.t ? I18N.t(b.terug.titel || 'Er is aangebeld') : (b.terug.titel || 'Er is aangebeld')}</b><span>${esc(b.naam)} · ${esc(meldingSub({t: b.tijd * 1000}).tijd)}</span></div></div>`;
    el.onclick = () => { el.classList.add('weg'); setTimeout(() => el.remove(), 400); };
    document.body.appendChild(el); clearInterval(BEL_CAM);
    BEL_TIMER = setTimeout(() => el.onclick(), 30000);
    return;
  }
  if (b.kat) {                                   // ZeroMOUSE: foto van de kat bij het kattenluik
    el.classList.add('katmelding');
    el.innerHTML = `<div class="bm-foto">${b.kat.foto ? `<img src="/api/zeromouse/${encodeURIComponent(b.kat.id)}/foto.jpg" alt="">` : ''}</div>
      <div class="bm-tekst"><span class="bm-bel">${icoon('kat', '#ff9f0a')}</span><div><b>${esc(b.kat.kat || 'Kat')} ${b.kat.soort === 'prooi' ? 'met prooi!' : 'bij het kattenluik'}</b><span>${esc(b.naam)} · ${tijd}</span></div></div>`;
    el.onclick = () => { el.classList.add('weg'); setTimeout(() => el.remove(), 400); };
    document.body.appendChild(el); clearInterval(BEL_CAM);
    BEL_TIMER = setTimeout(() => el.onclick(), 120000);
    return;
  }
  const cam = LAATST ? voordeurCamera(LAATST) : null;          // gekozen camera: altijd zijn live beeld, anders de foto van de deurbel
  el.innerHTML = `<div class="bm-foto">${b.foto && !cam ? `<img data-v="${b.v || 0}" src="/api/ezviz/${encodeURIComponent(b.serie)}/foto.jpg?b=${encodeURIComponent(b.id)}&v=${b.v || 0}" alt="">` : ''}<i class="bm-golf"></i><i class="bm-golf twee"></i></div>
    <div class="bm-tekst"><span class="bm-bel">${icoon('bel', '#ff9f0a')}</span><div><b>${I18N.t ? I18N.t('Er wordt aangebeld') : 'Er wordt aangebeld'}</b><span>${esc(b.naam)} · ${tijd}</span></div></div>`;
  el.onclick = () => { clearInterval(BEL_CAM); el.classList.add('weg'); setTimeout(() => el.remove(), 400); };
  document.body.appendChild(el);
  // live beeld van de gekozen camera bij de voordeur (ververst elke 2 s)
  clearInterval(BEL_CAM);
  if (cam) {
    const vak = el.querySelector('.bm-foto');
    const laad = () => {
      const img = new Image(); img.alt = ''; img.className = 'bm-cam';
      img.onload = () => { if (vak.querySelector('img:not(.bm-cam)')) return; vak.querySelector('img.bm-cam')?.remove(); vak.prepend(img); };
      img.src = `/api/camera/${encodeURIComponent(cam.id)}/beeld?t=${Date.now()}`;
    };
    laad(); BEL_CAM = setInterval(laad, 2000);
  }
  BEL_TIMER = setTimeout(() => el.onclick(), 120000);
}

// ── stofzuiger (Roborock) ──
// kaart een kwartslag draaien als hij zo groter in de kaart past (bv. een lange, smalle verdieping)
function rrDraai(img) {
  if (img.dataset.gedraaid) return;
  const w = img.naturalWidth, h = img.naturalHeight, B = img.clientWidth || 300, H = 340;
  if (!w || !h || Math.min(B / h, H / w) <= Math.min(B / w, H / h) * 1.15) return;
  const c = document.createElement('canvas'); c.width = h; c.height = w;
  const g = c.getContext('2d'); g.translate(h, 0); g.rotate(Math.PI / 2); g.drawImage(img, 0, 0);
  img.dataset.gedraaid = '1'; img.src = c.toDataURL('image/png');
}
// één kaart die misgaat mag de rest van de pagina niet leeg maken
function veilig(maak, s) {
  try { return maak(s); } catch (e) { console.error(maak.name, e); return leeg('Dit blok kan nu niet getoond worden.'); }
}
function overigPagina(s) {
  const rr = s.roborock && s.roborock.status !== 'uit';
  // blokken naast elkaar (raster); de stofzuigers (meerdere kaarten) over de volle breedte eronder
  // huisdieren (Sure Petcare) en het kattenluik (ZeroMOUSE) samen in één blok, onder elkaar
  const dieren = veilig(x => dierEnLuik(x) || huisdierKaarten(x) || zeromouseKaarten(x), s);
  // blokken; met de knop Volgorde te verschuiven (lijst "overig", opgeslagen op de server)
  const blokken = volgordeToepassen('overig', [
    {id: 'auto', h: veilig(autoKaarten, s)}, {id: 'dieren', h: dieren}, {id: 'printer', h: veilig(bambuKaarten, s)}, {id: 'tv', h: veilig(tvKaart, s)}, {id: 'appletv', h: veilig(appleTvKaart, s)}, {id: 'deco', h: veilig(decoKaart, s)}, {id: 'nas', h: veilig(nasKaart, s)}, {id: 'picnic', h: veilig(picnicKaart, s)}, {id: 'dhl', h: veilig(dhlKaart, s)}, {id: 'nieuws', h: veilig(nieuwsKaart, s)},
    {id: 'stofzuigers', h: rr ? '<h2>Stofzuigers</h2>' + veilig(stofzuigerPagina, s) : '', breed: true}].filter(b => b.h));
  const h = blokken.map(b => `<section class="ov-blok${b.breed ? ' breed' : ''}" data-vk="${b.id}">${b.h}</section>`).join('');
  if (h) return `<div class="ov-raster" data-vl="overig">${h}</div>`;
  return h || leeg('Nog geen gegevens van de auto.');
}
// Nieuws (NU.nl): de laatste berichten; tik voor de foto en de samenvatting
let NIEUWS = [];
const nuGeleden = t => { if (!t) return ''; const m = Math.round((Date.now() / 1000 - t) / 60);
  return m < 1 ? 'zojuist' : m < 60 ? m + ' min geleden' : m < 24 * 60 ? Math.floor(m / 60) + ' uur geleden' : klokTijd(t * 1000); };
const nuRubriek = r => { r = String(r || '').replace(/-/g, ' '); return r.charAt(0).toUpperCase() + r.slice(1); };
const nuFoto = (u, maat) => String(u || '').replace('_sqr256/', '_' + maat + '/');
function nieuwsKaart(s) {
  const p = s.nieuws; if (!p || p.status === 'uit') return '';
  const l = p.berichten || [];
  if (!l.length) return '<h2>Nieuws</h2>' + leeg(p.status === 'fout' ? 'NU.nl: ' + esc(p.fout) : 'Nieuws laden…');
  NIEUWS = l;
  return `<h2>Nieuws <small class="nu-bron">NU.nl${p.rubriek && p.rubriek !== 'Algemeen' ? ' · ' + esc(p.rubriek) : ''}</small></h2><div class="kaart nu-lijst">${l.slice(0, 6).map((x, i) =>
    `<button type="button" class="nu-rij" data-nieuws="${i}">${x.foto ? `<img src="${esc(x.foto)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      <span><b>${esc(x.titel)}</b><small>${esc([nuRubriek(x.rubriek), nuGeleden(x.tijd)].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div>`;
}
// nieuwsvak op het overzicht: alleen als er plaats is; zoveel berichten als er passen
function nieuwsVakTekenen(s) {
  const vak = document.querySelector('.nieuwsvak'); if (!vak) return;
  const l = ((s.nieuws || {}).berichten) || [];
  const meld = document.querySelector('.meldvak:not([hidden])'), agenda = document.querySelector('.ov-rechts .weer.agenda');
  vak.hidden = !l.length || !!(meld && agenda);
  if (vak.hidden) return;
  NIEUWS = l;
  const h = l.slice(0, 6).map((x, i) => `<button type="button" class="nu-rij" data-nieuws="${i}">${x.foto ? `<img src="${esc(x.foto)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      <span><b>${esc(x.titel)}</b><small>${esc(nuGeleden(x.tijd))}</small></span></button>`).join('');
  const el = $('#nieuwsvak');
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  if (!nieuwsPassen()) vak.hidden = true;               // past er geen enkel bericht in: dan niet tonen
}
function nieuwsPassen() {
  const el = $('#nieuwsvak'); if (!el || el.closest('[hidden]')) return 0;
  const rijen = [...el.children]; rijen.forEach(r => { r.style.display = ''; });
  const onder = el.getBoundingClientRect().bottom;
  let n = 0;
  rijen.forEach(r => { if (r.getBoundingClientRect().bottom > onder + 1) r.style.display = 'none'; else n++; });
  return n;
}
function nieuwsTonen(x) {
  document.getElementById('nulaag')?.remove();
  const el = document.createElement('div'); el.id = 'nulaag';
  el.innerHTML = `<div class="nu-venster">${x.foto ? `<img src="${esc(nuFoto(x.foto, 'sqr512'))}" alt="">` : ''}<div class="nu-inhoud">
    <small>${esc(['NU.nl', nuRubriek(x.rubriek), nuGeleden(x.tijd)].filter(Boolean).join(' · '))}</small><h3>${esc(x.titel)}</h3><p>${esc(x.tekst)}</p>
    <span class="sub">Tik om te sluiten</span></div></div>`;
  el.onclick = () => el.remove();
  document.body.appendChild(el);
  setTimeout(() => el.isConnected && el.remove(), 120000);
}
document.addEventListener('click', e => {
  const k = e.target.closest && e.target.closest('[data-nieuws]'); if (!k) return;
  const x = NIEUWS[+k.dataset.nieuws]; if (x) nieuwsTonen(x);
});
// DHL: pakketten die onderweg zijn (Mijn DHL)
const DHL_STAND = {bezorger: 'Bij de bezorger', onderweg: 'Onderweg', aangemeld: 'Aangemeld', afhalen: 'Ligt klaar om af te halen', bezorgd: 'Bezorgd'};
function dhlKaart(s) {
  const KAARTICO = 'pakket';
  const p = s.dhl; if (!p || p.status === 'uit') return '';
  const l = p.pakketten || [], b = p.bezorgd || [];
  if (p.status === 'fout' && !l.length) return '<h2>DHL</h2>' + leeg('DHL: ' + esc(p.fout));
  const uur = t => klokTijd(t * 1000);
  const dag = t => { const d = new Date(t * 1000), v = new Date(), m = new Date(); m.setDate(v.getDate() + 1);
    return d.toDateString() === v.toDateString() ? 'vandaag' : d.toDateString() === m.toDateString() ? 'morgen' : d.toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {weekday: 'short', day: 'numeric', month: 'short'}); };
  const rij = (x, kl, sub) => `<div class="kaart"><div class="kaartrij">${icoon(KAARTICO, kl)}<div><b>${esc(x.afzender || 'Pakket')}</b><div class="sub">${esc(sub)}</div></div></div></div>`;
  const kaarten = l.slice(0, 4).map(x => rij(x, x.stand === 'afhalen' ? '#ff9f0a' : '#ffcc00',
    (DHL_STAND[x.stand] || 'Onderweg') + (x.stand === 'afhalen' && x.afhaalpunt ? ': ' + x.afhaalpunt : x.van ? ' · ' + dag(x.van) + ' ' + uur(x.van) + (x.tot ? '–' + uur(x.tot) : '') : '')))
    .concat(b.filter(x => Date.now() / 1000 - x.van < 86400).slice(0, 2).map(x => rij(x, '#30d158', 'Bezorgd' + (x.van ? ' om ' + uur(x.van) : ''))));
  if (!kaarten.length) return '<h2>DHL</h2><div class="kaarten">' + `<div class="kaart"><div class="kaartrij">${icoon(KAARTICO, '#8e8e93')}<div><b>Geen pakketten onderweg</b><div class="sub">DHL</div></div></div></div>` + '</div>';
  return '<h2>DHL</h2><div class="kaarten">' + kaarten.join('') + '</div>';
}
// Picnic: volgende bezorging (tijdvak, verwachte aankomst, bijna hier)
function picnicKaart(s) {
  const KAARTICO = 'boodschappen';
  const p = s.picnic; if (!p || p.status === 'uit') return '';
  if (p.status === 'fout' && !(p.bezorgingen || []).length) return '<h2>Picnic</h2>' + leeg('Picnic: ' + esc(p.fout));
  const l = p.bezorgingen || [];
  if (!l.length) return '<h2>Picnic</h2><div class="kaarten"><div class="kaart"><div class="kaartrij">' + icoon(KAARTICO, '#8e8e93') + '<div><b>Geen bezorging gepland</b><div class="sub">Picnic</div></div></div></div></div>';
  const uur = t => klokTijd(t * 1000);
  const dag = t => { const d = new Date(t * 1000), v = new Date(); const m = new Date(v); m.setDate(v.getDate() + 1);
    return d.toDateString() === v.toDateString() ? 'Vandaag' : d.toDateString() === m.toDateString() ? 'Morgen' : d.toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {weekday: 'long', day: 'numeric', month: 'short'}); };
  return '<h2>Picnic</h2><div class="kaarten">' + l.slice(0, 2).map(b => {
    const kl = b.bijna ? '#ff375f' : b.eta_van ? '#30d158' : '#e1251b';
    const regel = b.bijna ? 'De bezorger is er bijna' + (b.eta_van ? ' (± ' + uur(b.eta_van) + ')' : '')
      : b.eta_van ? 'Verwacht ' + uur(b.eta_van) + (b.eta_tot && b.eta_tot !== b.eta_van ? '–' + uur(b.eta_tot) : '') : (b.artikelen ? b.artikelen + ' artikelen' : 'Besteld');
    return `<div class="kaart"><div class="kaartrij">${icoon(KAARTICO, kl)}<div><b>${b.van ? dag(b.van) + ' ' + uur(b.van) + (b.tot ? '–' + uur(b.tot) : '') : 'Bezorging'}</b><div class="sub">${esc(regel)}</div></div></div></div>`;
  }).join('') + '</div>';
}
// huisdieren (Sure Petcare): binnen of buiten en sinds wanneer
function huisdierKaarten(s) {
  const p = s.surepet; if (!p || p.status === 'uit') return '';
  if (p.status === 'fout' && !(p.dieren || []).length) return '<h2>Huisdieren</h2>' + leeg('Sure Petcare: ' + esc(p.fout));
  const dl = p.dieren || []; if (!dl.length) return '<h2>Huisdieren</h2>' + leeg('Sure Petcare: verbinden…');
  return '<h2>Huisdieren</h2><div class="kaarten">' + dl.map(d => {
    const kl = d.binnen ? '#30d158' : d.binnen === false ? '#ff9f0a' : '#8e8e93';
    const sinds = d.sinds ? (Date.now() / 1000 - d.sinds < 86400 ? klokTijd(d.sinds * 1000) : new Date(d.sinds * 1000).toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {day: 'numeric', month: 'short'})) : '';
    return `<div class="kaart"><div class="kaartrij">${d.foto ? `<img class="dierfoto" src="${esc(d.foto)}" alt="" onerror="this.remove()">` : icoon('kat', kl)}<div><b>${esc(d.naam)}</b><div class="sub">${d.binnen ? 'Binnen' : d.binnen === false ? 'Buiten' : 'Onbekend'}${sinds ? ' sinds ' + sinds : ''}</div></div></div></div>`;
  }).join('') + (p.luiken || []).filter(l => l.accu != null && l.accu < 25).map(l => `<div class="kaart"><div class="kaartrij">${icoon('accu', '#ff453a')}<div><b>${esc(l.naam)}</b><div class="sub">Batterij bijna leeg (${l.accu} %)</div></div></div></div>`).join('') + '</div>';
}
// Sure Petcare + ZeroMOUSE samen in één kaart: bovenin het huisdier (foto, binnen/buiten sinds), daaronder de passages
function dierEnLuik(s) {
  const p = s.surepet, z = s.zeromouse;
  if (!p || p.status === 'uit' || !z || z.status === 'uit') return '';
  const dl = p.dieren || [], pl = z.passages || [];
  if (!dl.length || !pl.length) return '';
  const kop = dl.map(d => {
    const kl = d.binnen ? '#30d158' : d.binnen === false ? '#ff9f0a' : '#8e8e93';
    const sinds = d.sinds ? (Date.now() / 1000 - d.sinds < 86400 ? klokTijd(d.sinds * 1000) : new Date(d.sinds * 1000).toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {day: 'numeric', month: 'short'})) : '';
    return `<div class="kaartrij">${d.foto ? `<img class="dierfoto" src="${esc(d.foto)}" alt="" onerror="this.remove()">` : icoon('kat', kl)}<div><b>${esc(d.naam)}</b><div class="sub">${d.binnen ? 'Binnen' : d.binnen === false ? 'Buiten' : 'Onbekend'}${sinds ? ' sinds ' + sinds : ''}</div></div></div>`;
  }).join('');
  const accu = (p.luiken || []).filter(l => l.accu != null && l.accu < 25).map(l => `<div class="kaart"><div class="kaartrij">${icoon('accu', '#ff453a')}<div><b>${esc(l.naam)}</b><div class="sub">Batterij bijna leeg (${l.accu} %)</div></div></div></div>`).join('');
  return `<h2>Huisdieren</h2><div class="kaarten"><div class="kaart zmkaart">${kop}
    <div class="zm-lijst">${pl.slice(0, 5).map(x => `<div class="zm-rij">${x.foto ? `<img src="/api/zeromouse/${encodeURIComponent(x.id)}/foto.jpg" alt="" loading="lazy" onerror="this.replaceWith(document.createElement('i'))">` : '<i></i>'}
      <div><b>${esc(x.kat || x.luik || 'Kat')}</b><div class="sub">${zmTijd(x.tijd)}</div></div><span class="zm-soort" style="--kl:${ZMKLEUR[x.soort] || '#8e8e93'}">${esc(x.soort)}</span></div>`).join('')}</div></div>${accu}</div>`;
}
// ZeroMOUSE: laatste passages door het kattenluik, met foto
const ZMKLEUR = {schoon: '#30d158', prooi: '#ff453a', onduidelijk: '#ff9f0a', 'naar buiten': '#0a84ff'};
function zmTijd(t) {
  if (!t) return '';
  return Date.now() / 1000 - t < 86400 ? klokTijd(t * 1000) : new Date(t * 1000).toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {day: 'numeric', month: 'short'}) + ' ' + klokTijd(t * 1000);
}
function zeromouseKaarten(s) {
  const z = s.zeromouse; if (!z || z.status === 'uit') return '';
  const pl = z.passages || [];
  if (z.status === 'fout' && !pl.length) return '<h2>Kattenluik</h2>' + leeg('ZeroMOUSE: ' + esc(z.fout));
  if (!pl.length) return '<h2>Kattenluik</h2>' + leeg('ZeroMOUSE: verbinden…');
  return '<h2>Kattenluik</h2><div class="kaarten"><div class="kaart zmkaart"><div class="kaartrij">' + icoon('kat', '#ff9f0a') + `<div><b>${esc((z.luiken || [])[0] || 'ZeroMOUSE')}</b><div class="sub">Laatste passages</div></div></div>
    <div class="zm-lijst">${pl.slice(0, 5).map(p => `<div class="zm-rij">${p.foto ? `<img src="/api/zeromouse/${encodeURIComponent(p.id)}/foto.jpg" alt="" loading="lazy" onerror="this.replaceWith(document.createElement('i'))">` : '<i></i>'}
      <div><b>${esc(p.kat || p.luik || 'Kat')}</b><div class="sub">${zmTijd(p.tijd)}</div></div><span class="zm-soort" style="--kl:${ZMKLEUR[p.soort] || '#8e8e93'}">${esc(p.soort)}</span></div>`).join('')}</div></div></div>`;
}
// kattenfoto op de plek van de deurbelmelding als de ZeroMOUSE een kat ziet binnenkomen (niet bij naar buiten of een hand)
let ZM_GEZIEN = localStorage.getItem('zmGezien') || '';
function katControle(s) {
  const z = s.zeromouse, p = z && (z.passages || [])[0]; if (!p) return;
  if (p.id === ZM_GEZIEN) return;
  const eerste = !ZM_GEZIEN; ZM_GEZIEN = p.id; localStorage.setItem('zmGezien', p.id);
  const mag = ((s.uiterlijk || {}).meldingen || {}).zeromouse !== false;
  if (eerste || !mag || !p.tijd || Date.now() / 1000 - p.tijd > 180 || ['naar buiten', 'hand'].includes(p.soort)) return;
  belTonen({kat: {...p, kat: p.kat || p.luik}, tijd: p.tijd, naam: (p.kat || p.luik || 'Kat') + ' · ' + p.soort});
}
// 3D-printer (Bambu Lab, lokaal): status, voortgang, temperaturen, filament en camerabeeld
// Philips TV: aan of stand-by, met app of zender en volume
function tvKaart(s) {
  const t = s.tv; if (!t || t.status === 'uit') return '';
  if (t.status === 'fout' && t.aan == null) return '<h2>Tv</h2>' + leeg('Philips TV: ' + esc(t.fout));
  const kl = t.aan ? '#0a84ff' : '#8e8e93';
  const wat = t.aan ? [t.app, t.zender].filter(Boolean).join(' · ') : '';
  return `<h2>Tv</h2><div class="kaarten"><div class="kaart"><div class="kaartrij">${icoon('tv', kl)}<div><b>${esc(t.naam || 'Tv')}</b><div class="sub">${esc(t.stand || (t.aan ? 'Aan' : 'Uit'))}${wat ? ' · ' + esc(wat) : ''}</div></div></div>
    ${t.aan && t.volume != null ? `<div class="stats">${stat('Volume', t.stil ? 'Stil' : t.volume + (t.volume_max ? ' / ' + t.volume_max : ''))}</div>` : ''}
    ${t.status === 'ok' ? tvKnoppen(t) : ''}</div></div>`;
}
// Synology NAS: volumes (hoe vol), schijven, systeem, back-ups en een DSM-update
function nasKaart(s) {
  const n = s.nas; if (!n || n.status === 'uit') return '';
  if (n.status === 'fout' && !n.model && !(n.volumes || []).length) return '<h2>NAS</h2>' + leeg('Synology: ' + esc(n.fout || 'verbinden…'));
  const tb = b => b >= 1e12 ? getal(b / 1e12, 1) + ' TB' : Math.round(b / 1e9) + ' GB';
  const probleem = (n.problemen || []).length, kl = probleem ? '#ff9f0a' : '#30d158';
  const vols = (n.volumes || []).map(v => { const p = v.totaal ? v.gebruikt / v.totaal * 100 : 0;
    return `<div class="nas-vol"><div class="nas-volkop"><span>${esc(v.naam)}</span><span class="sub">${tb(v.gebruikt)} van ${tb(v.totaal)} · ${Math.round(p)} %</span></div>
      <div class="balk"><i style="width:${p.toFixed(1)}%${p >= 90 ? ';background:#ff453a' : p >= 80 ? ';background:#ff9f0a' : ''}"></i></div></div>`; }).join('');
  const schijven = (n.schijven || []).length ? `<div class="nas-schijven">${n.schijven.map(d => `<span class="${d.ok ? '' : 'mis'}" title="${esc(d.model || '')}"><i></i>${esc(d.naam)}${d.temp != null ? ' · ' + d.temp + '°' : ''}</span>`).join('')}</div>` : '';
  const bk = (n.backups || []).map(b => { const ok = b.resultaat === 'done' || b.resultaat === 'success';
    const wanneer = b.laatst ? (typeof b.laatst === 'number' ? new Date(b.laatst * 1000).toLocaleString('nl-NL', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : String(b.laatst)) : '–';
    return `<div class="nas-bk"><span class="stip ${b.bezig ? '' : ok ? 'ok' : b.resultaat ? 'bad' : ''}"></span><b>${esc(b.naam)}</b><span class="sub">${b.bezig ? 'Bezig…' : esc(wanneer)}${!b.bezig && b.resultaat && !ok ? ' · ' + esc(b.resultaat) : ''}</span></div>`; }).join('');
  return `<h2>NAS</h2><div class="kaarten"><div class="kaart naskaart"><div class="kaartrij">${icoon('nas', kl)}<div><b>${esc(n.model || 'Synology')}</b><div class="sub">${probleem ? esc(n.problemen[0].tekst) + (probleem > 1 ? ` (+${probleem - 1})` : '') : 'Alles in orde'}${n.dsm ? ' · ' + esc(n.dsm) : ''}</div></div></div>
    ${vols}${schijven}
    <div class="stats">${n.cpu != null ? stat('Processor', n.cpu + ' %') : ''}${n.geheugen != null ? stat('Geheugen', n.geheugen + ' %') : ''}${n.temp != null ? stat('Temperatuur', n.temp + '°') : ''}</div>
    ${bk ? `<div class="nas-bks"><div class="sub">Back-ups</div>${bk}</div>` : ''}
    ${n.update ? `<div class="sub nas-upd">DSM-update beschikbaar: ${esc(n.update)}</div>` : ''}</div></div>`;
}
// Apple TV: wat er speelt (met hoes), aan/uit, play/pauze, vorige/volgende, menu en volume
function appleTvKaart(s) {
  const t = s.appletv; if (!t || t.status === 'uit') return '';
  if (t.status === 'fout' && t.aan == null && !t.titel) return '<h2>Apple TV</h2>' + leeg('Apple TV: ' + esc(t.fout));
  const kl = t.aan ? '#0a84ff' : '#8e8e93', speelt = !!(t.titel && t.stand);
  const wat = t.serie ? t.serie + (t.seizoen ? ' · S' + t.seizoen + (t.aflevering ? 'E' + t.aflevering : '') : '') : t.artiest || t.album || '';
  const k = (a, w, inh, label) => `<button type="button" class="jbknop" data-atv="${a}"${w ? ` data-w="${w}"` : ''} aria-label="${label}">${inh}</button>`;
  const sv = n => `<svg viewBox="0 0 24 24" fill="currentColor">${KNOP[n]}</svg>`;
  const voortgang = speelt && t.duur ? `<div class="balk"><i style="width:${Math.min(100, (t.positie || 0) / t.duur * 100).toFixed(1)}%"></i></div>` : '';
  return `<h2>Apple TV</h2><div class="kaarten"><div class="kaart atvkaart"><div class="kaartrij">${icoon('tv', kl)}<div><b>${esc(t.naam || 'Apple TV')}</b><div class="sub">${t.aan === false ? 'Uit' : esc([t.app, t.stand === 'gepauzeerd' ? 'gepauzeerd' : t.stand === 'speelt' && !t.titel ? 'speelt' : ''].filter(Boolean).join(' · ') || 'Aan')}</div></div></div>
    ${speelt ? `<div class="atv-nu">${t.hoes ? `<img src="/api/appletv/hoes/${t.hoes}.jpg" alt="" onerror="this.remove()">` : ''}<div><b>${esc(t.titel)}</b>${wat ? `<span class="sub">${esc(wat)}</span>` : ''}</div></div>${voortgang}` : ''}
    ${t.status === 'ok' ? `<div class="jbknoppen atv-knoppen">${t.aan === false ? k('aan', '', 'Aan', 'Aanzetten')
      : k('toets', 'previous', sv('vorige'), 'Vorige') + k('toets', 'play_pause', sv(t.stand === 'speelt' ? 'pauze' : 'speel'), 'Afspelen of pauzeren') + k('toets', 'next', sv('volgende'), 'Volgende')
        + k('toets', 'menu', 'Terug', 'Terug') + k('toets', 'home', 'Home', 'Home')
        + (t.companion ? k('toets', 'volume_down', 'Vol −', 'Zachter') + k('toets', 'volume_up', 'Vol +', 'Harder') + k('uit', '', 'Uit', 'Uitzetten') : '')}</div>` : ''}</div></div>`;
}
// standaardnamen van de Deco-app (Engels) in het Nederlands; een eigen naam blijft zoals hij is
const DECONAMEN = {'living room': 'Woonkamer', bedroom: 'Slaapkamer', 'master bedroom': 'Grote slaapkamer', 'guest room': 'Logeerkamer', 'kids room': 'Kinderkamer',
  kitchen: 'Keuken', office: 'Kantoor', study: 'Studeerkamer', 'dining room': 'Eetkamer', hallway: 'Gang', hall: 'Hal', entrance: 'Entree', garage: 'Garage',
  basement: 'Kelder', attic: 'Zolder', garden: 'Tuin', backyard: 'Achtertuin', balcony: 'Balkon', patio: 'Terras', bathroom: 'Badkamer', laundry: 'Washok',
  'laundry room': 'Washok', den: 'Hobbykamer', 'family room': 'Huiskamer', upstairs: 'Boven', downstairs: 'Beneden', 'game room': 'Speelkamer', library: 'Bibliotheek', main: 'Hoofd'};
const decoNaam = n => { if (I18N.taal === 'en') return String(n).replace(/^./, c => c.toUpperCase()); const v = DECONAMEN[String(n).trim().toLowerCase()]; return v || n; };
// Deco (wifi): de Deco's als boom (wie hangt aan wie, kabel of draadloos), internet, extern IP en een schatting van het aantal apparaten
function decoKaart(s) {
  const d = s.deco; if (!d || d.status === 'uit') return '';
  if (d.status === 'fout' && !(d.decos || []).length) return '<h2>Wifi</h2>' + leeg('Deco: ' + esc(d.fout));
  const decos = (d.decos || []).map(x => ({...x, naam: x.eigen ? x.naam : decoNaam(x.naam)})), uit = decos.filter(x => !x.online).length;
  const kl = d.internet === false ? '#ff453a' : uit ? '#ff9f0a' : '#30d158';
  const kop = d.internet === false ? 'Geen internet' : uit ? uit + (uit === 1 ? ' Deco offline' : " Deco's offline") : "Internet werkt · alle Deco's online";
  const snel = v => v ? (v >= 1000 ? getal(v / 1000, v % 1000 ? 1 : 0) + ' Gbit' : v + ' Mbit') : '';
  const balkjes = n => `<span class="deco-sig">${[1, 2, 3].map(i => `<i class="${i <= n ? 'aan' : ''}"></i>`).join('')}</span>`;
  const knoop = (x, diepte) => `<div class="deco-n${x.online ? '' : ' mis'}" style="--d:${diepte}"><i class="stip"></i><div><b>${esc(x.naam)}</b>${x.hoofd ? ' <small class="deco-hoofd">hoofd</small>' : ''}
      <small class="sub">${esc([x.model, x.ip].filter(Boolean).join(' · '))}</small></div>
      <span class="deco-via">${x.hoofd ? '' : x.verbinding === 'kabel' ? 'kabel' + (x.snelheid ? ' · ' + snel(x.snelheid) : '') : x.verbinding === 'draadloos' ? 'draadloos ' + (x.signaal != null ? balkjes(x.signaal) : '') : ''}</span></div>`
    + decos.filter(k => k.ouder === x.id && k !== x).map(k => knoop(k, diepte + 1)).join('');
  const wortels = decos.filter(x => !x.ouder || !decos.some(o => o.id === x.ouder));
  return `<h2>Wifi</h2><div class="kaarten"><div class="kaart decokaart"><div class="kaartrij">${icoon('wifi', kl)}<div><b>${kop}</b><div class="sub">${d.aantal != null ? '± ' + d.aantal + ' apparaten in het netwerk' : ''}</div></div></div>
    <div class="stats">${d.extern_ip ? stat('Extern IP', esc(d.extern_ip)).replace('class="stat"', 'class="stat breed"') : ''}${d.wan_ip && d.wan_ip !== d.extern_ip ? stat('WAN-adres Deco', esc(d.wan_ip)).replace('class="stat"', 'class="stat breed"') : ''}${stat("Deco's", decos.length - uit + ' / ' + decos.length, 'online')}</div>
    <div class="deco-boom">${wortels.map(x => knoop(x, 0)).join('')}</div></div></div>`;
}// bediening: aan/uit, volume, zender, home/terug en een app openen
function tvKnoppen(t) {
  const k = (a, w, tekst, label) => `<button type="button" class="jbknop" data-tv="${a}"${w ? ` data-w="${w}"` : ''} aria-label="${label || tekst}">${tekst}</button>`;
  if (!t.aan) return '';                          // alleen bediening als hij aan staat: uit en volume
  return `<div class="jbknoppen">${k('uit', '', 'Uit')}${k('toets', 'VolumeDown', 'Vol −', 'Zachter')}${k('toets', 'VolumeUp', 'Vol +', 'Harder')}</div>`;
}
function bambuKaarten(s) {
  const b = s.bambu; if (!b || b.status === 'uit') return '';
  if (b.status === 'fout' && !b.code) return '<h2>3D-printer</h2>' + leeg('Bambu Lab: ' + esc(b.fout));
  if (!b.code) return '<h2>3D-printer</h2>' + leeg('Bambu Lab: verbinden met de printer…');
  const bezig = ['RUNNING', 'PAUSE', 'PREPARE'].includes(b.code);
  const kl = b.code === 'FAILED' ? '#ff453a' : b.code === 'FINISH' ? '#30d158' : bezig ? '#0a84ff' : '#8e8e93';
  const rest = b.rest_min != null && bezig ? (b.rest_min >= 60 ? Math.floor(b.rest_min / 60) + ' u ' + (b.rest_min % 60) + ' min' : b.rest_min + ' min') : '';
  const klaarOm = rest ? klokTijd(Date.now() + b.rest_min * 60000) : '';
  const temp = (n, d) => n == null ? '–' : Math.round(n) + '°' + (d ? ' / ' + Math.round(d) + '°' : '');
  return `<h2>3D-printer</h2><div class="kaarten"><div class="kaart bambukaart"><div class="kaartrij">${icoon('printer', kl)}<div><b>${esc(b.naam || '3D-printer')}</b><div class="sub">${esc(b.toestand || '')}${b.bestand && b.code !== 'IDLE' ? ' · ' + esc(b.bestand) : ''}</div></div></div>
    ${bezig && b.procent != null ? `<div class="grootgetal">${pct(b.procent)}</div><div class="balk"><i style="width:${b.procent}%"></i></div>` : ''}
    <div class="stats">${rest ? stat('Nog', rest, 'klaar om ' + klaarOm) : ''}${bezig && b.lagen ? stat('Laag', (b.laag || 0) + ' / ' + b.lagen) : ''}${stat('Spuitkop', temp(b.spuitkop, b.spuitkop_doel))}${stat('Bed', temp(b.bed, b.bed_doel))}</div>
    ${(b.ams || []).length ? `<div class="bb-ams">${b.ams.map(a => `<span class="${a.actief ? 'actief' : ''}" title="${esc(a.soort)}"><i style="background:${esc(a.kleur)}"></i>${esc(a.soort)}${a.rest != null ? ' · ' + a.rest + '%' : ''}</span>`).join('')}</div>` : ''}
    <img class="bb-cam" data-live src="/api/bambu/beeld" alt="Camera van de printer" onerror="this.style.display='none'"></div></div>`;
}
function stofzuigerPagina(s) {
  const r = s.roborock || {status: 'uit'}, lijst = volgordeToepassen('stofzuigers', r.stofzuigers || []);
  if (!lijst.length) return leeg(r.fout ? 'Roborock: ' + esc(r.fout) : 'Roborock: verbinden met de stofzuigers…');
  return (r.status === 'fout' ? leeg('Roborock: ' + esc(r.fout)) : '') + `<div class="kaarten" data-vl="stofzuigers">${lijst.map(v => {
    const kleur = v.fout ? '#ff453a' : v.actief ? '#5e5ce6' : v.laadt ? '#30d158' : '#8e8e93';
    const knop = (a, t, aan) => `<button type="button" class="jbknop${aan ? ' actief' : ''}" data-rr="${esc(v.id)}" data-ra="${a}" ${v.online === false ? 'disabled' : ''}>${t}</button>`;
    return `<div class="kaart" data-vk="${esc(v.id)}"><div class="kaartrij">${icoon('robot', kleur)}
        <div><b>${esc(v.naam)}</b><div class="sub">${esc(v.toestand || (v.online ? '–' : 'Offline'))}${v.fout ? ' · ' + esc(v.fout) : ''}</div></div></div>
      ${v.accu != null ? `<div class="grootgetal">${pct(v.accu)}</div><div class="balk"><i style="width:${v.accu}%"></i></div>` : ''}
      <div class="stats">${v.oppervlak != null ? stat('Laatste beurt', getal(v.oppervlak, 1) + ' m²', v.tijd != null ? v.tijd + ' min' : '') : ''}${v.zuigkracht ? stat('Zuigkracht', esc(v.zuigkracht)) : ''}${stat('Verbinding', v.online === false ? 'Offline' : v.lokaal ? 'Lokaal' : 'Cloud')}</div>
      ${v.kaart ? `<img class="rrkaart" src="/api/roborock/${encodeURIComponent(v.id)}/kaart.png?t=${v.kaart}" alt="Kaart" onload="rrDraai(this)" onerror="this.remove()">` : ''}
      ${(v.fotos || []).length ? `<div class="sub rr-fotokop">Obstakels ontweken</div><div class="rr-fotos">${v.fotos.map(f => {
        const src = `/api/roborock/${encodeURIComponent(v.id)}/foto/${encodeURIComponent(f.id)}.jpg`;
        return `<figure onclick="belTonen({terug: {id: 'rr', foto: '${src}', titel: '${esc(f.wat).replace(/'/g, '')}'}, naam: '${esc(v.naam).replace(/'/g, '')}', tijd: ${f.t}})"><img src="${src}" alt="${esc(f.wat)}" loading="lazy" onerror="this.parentNode.remove()"><figcaption>${esc(f.wat)}</figcaption></figure>`; }).join('')}</div>`
        : v.camera ? '<div class="sub rr-fotokop">Camera: nog geen obstakelfoto\'s op de kaart</div>' : ''}
      <div class="jbknoppen">${v.actief ? knop('pauze', 'Pauze', false) : knop('start', 'Start', false)}${knop('dock', 'Naar dock', v.code === 'returning_home')}${knop('zoek', 'Zoek', false)}</div></div>`;
  }).join('')}</div>`;
}
// verlichting: Hue-lampen plus de schakelaars van Jablotron
function verlichtingPagina(s) {
  const hue = s.hue && s.hue.status !== 'uit', jb = jbSchakelaarsHtml(s) + tapoStekkersHtml(s);
  return (hue || !jb ? huePagina(s) : '') + jb + (hue && !HUE_EDIT && (s.uiterlijk || {}).hue_schakelaars !== false ? hueSchakelaars(s.hue) : '');
}
// Tapo-stekkers (meestal lampen of de kerstboom) ook bij Verlichting; dezelfde knop als bij HomeWizard → Stekkers
const tapoStekkers = s => (s.meters || []).filter(m => m.merk === 'tapo');
function tapoStekkersHtml(s) {
  const lijst = volgordeToepassen('stekkers', tapoStekkers(s));
  return !lijst.length ? '' : `<h2>Stekkers</h2><div class="kaarten">${lijst.map(m => { const aan = m.ok && m.aan;
    return `<div class="kaart"><div class="kaartrij">${icoon('stekker', aan ? '#ff9f0a' : '#8e8e93')}<div><b>${esc(m.naam)}</b>
      <div class="sub">${!m.ok ? 'Niet bereikbaar' : aan ? 'Aan' : 'Uit'}</div></div>
      <button type="button" class="schakelaar${aan ? ' aan' : ''}" data-hw="${esc(m.id)}" ${m.ok ? '' : 'disabled'} aria-label="${esc(m.naam)} aan of uit"><i></i></button></div></div>`; }).join('')}</div>`;
}
const PAGINAHTML = {beveiliging: beveiligingPagina, stofzuiger: overigPagina, homewizard: hwPagina, energie: energiePagina, sonos: sonosPagina, hue: verlichtingPagina, klimaat: klimaatPagina};
// ── volgorde van kaarten per lijst (muziek, kWh-meters, stekkers, omvormers, tado, adax, camera's, jablotron) ──
// opgeslagen op de server (cfg.volgorde), dus gelijk op alle schermen; muziek bepaalt ook de volgorde op de homepagina
let VOLGORDE = {}, ORDENEN = false;
function volgordeToepassen(naam, lijst) {
  const v = VOLGORDE[naam]; if (!v || !v.length) return lijst;
  const pos = id => { const i = v.indexOf(String(id)); return i < 0 ? 1e6 : i; };
  return lijst.map((x, i) => [x, i]).sort((a, b) => (pos(a[0].id) - pos(b[0].id)) || (a[1] - b[1])).map(a => a[0]);
}
function ordenPijlen(el) {
  el.classList.toggle('ordenen', ORDENEN);
  if (ORDENEN) el.querySelectorAll('[data-vl] > [data-vk]').forEach(k => k.insertAdjacentHTML('beforeend',
    '<span class="vpijlen"><span role="button" data-vo="-1" aria-label="Eerder">‹</span><span role="button" data-vo="1" aria-label="Later">›</span></span>'));
}
document.addEventListener('click', e => {
  if (!e.target.closest) return;
  if (e.target.closest('#ordenknop')) { ORDENEN = !ORDENEN; pgHtml = ''; paginaTekenen(LAATST); return; }
  if (!ORDENEN || !e.target.closest('#pg [data-vl]')) return;
  if (e.target.closest('[data-he]')) return;               // pijlen en knoppen van Lampen ordenen werken zelf
  e.stopPropagation(); e.preventDefault();                 // tijdens ordenen niets anders bedienen
  const p = e.target.closest('[data-vo]'); if (!p) return;
  const kaart = p.closest('[data-vk]'), bak = kaart.parentElement, naam = bak.dataset.vl;
  const ids = [...bak.children].filter(k => k.dataset.vk).map(k => k.dataset.vk);
  const i = ids.indexOf(kaart.dataset.vk), j = i + +p.dataset.vo; if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  VOLGORDE[naam] = ids;
  if (naam === 'muziek') SPELERS = volgordeToepassen('muziek', SPELERS);
  pgHtml = ''; paginaTekenen(LAATST);
  fetch('/api/volgorde', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({lijst: naam, ids})})
    .then(r => { if (!r.ok) throw 0; }).catch(() => toon('Bewaren van de volgorde lukte niet'));
}, true);
// blokken van een pagina (elk begint met een kopje <h2>) in de gekozen volgorde: lijst "blok" + paginanaam
function blokkenOrdenen(pg, html) {
  if (pg === 'stofzuiger' || !html.includes('<h2')) return html;   // Overig heeft zijn eigen raster met volgorde
  const t = document.createElement('template'); t.innerHTML = html;
  const blokken = []; let b = null;
  for (const n of [...t.content.childNodes]) {
    if (n.nodeType === 1 && n.tagName === 'H2') { b = {id: n.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'blok', n: []}; blokken.push(b); }
    else if (!b) { if (n.nodeType !== 1 && !n.textContent.trim()) continue; b = {id: 'begin', n: []}; blokken.push(b); }
    b.n.push(n);
  }
  if (blokken.length < 2) return html;
  const gezien = {}; blokken.forEach(x => { gezien[x.id] = (gezien[x.id] || 0) + 1; if (gezien[x.id] > 1) x.id += gezien[x.id]; });
  const naam = ('blok' + pg.replace(/[^a-z]/g, '')).slice(0, 20), uit = document.createElement('div');
  uit.className = 'pg-blokken'; uit.dataset.vl = naam;
  for (const x of volgordeToepassen(naam, blokken)) {
    const sec = document.createElement('section'); sec.className = 'pg-blok'; sec.dataset.vk = x.id;
    x.n.forEach(n => sec.appendChild(n)); uit.appendChild(sec);
  }
  return uit.outerHTML;
}
// Overig als metselwerk: geen lege ruimte naast korte blokken; groeit een blok (meer info, foto geladen), dan schuift de rest mee
let OV_WAKER = null;
function ovMetselen(el) {
  const r = el.querySelector('.ov-raster'); if (OV_WAKER) OV_WAKER.disconnect(); if (!r) return;
  const zetten = () => { r.classList.add('metsel'); r.querySelectorAll(':scope > .ov-blok').forEach(b => {
    const h = [...b.children].reduce((s, c) => s + c.getBoundingClientRect().height + (parseFloat(getComputedStyle(c).marginTop) || 0) + (parseFloat(getComputedStyle(c).marginBottom) || 0), 0);
    b.style.gridRowEnd = 'span ' + Math.max(1, Math.ceil((h + 6) / 2)); }); };
  let wacht = 0; const plan = () => { cancelAnimationFrame(wacht); wacht = requestAnimationFrame(zetten); };
  OV_WAKER = new ResizeObserver(plan); r.querySelectorAll(':scope > .ov-blok > *').forEach(c => OV_WAKER.observe(c)); OV_WAKER.observe(r); plan();
}
// pagina bijwerken zonder hem opnieuw op te bouwen: alleen wat echt anders is wordt aangepast,
// zodat foto's niet opnieuw laden en de pagina niet knippert. Een <img data-live> houdt zijn eigen src (ververst zichzelf).
function morph(el, html) {
  const t = document.createElement('div'); t.innerHTML = html;
  morphKids(el, t);
}
function morphKids(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((y, i) => {
    const x = an[i];
    if (!x) { a.appendChild(y); return; }
    const sleutel = n => n.nodeType === 1 ? n.nodeName + '|' + (n.id || '') + '|' + (n.dataset.vk || '') : n.nodeType + n.nodeName;
    if (sleutel(x) !== sleutel(y)) { a.replaceChild(y, x); return; }
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    const live = x.hasAttribute('data-live');
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name) && !(live && at.name === 'src')) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value && !(live && at.name === 'src')) x.setAttribute(at.name, at.value);
    if (x.nodeName === 'INPUT') {                         // de getoonde waarde volgt het attribuut niet vanzelf
      if (y.hasAttribute('value') && x.value !== y.getAttribute('value')) x.value = y.getAttribute('value');
      x.checked = y.hasAttribute('checked');
    }
    if (x.nodeName === 'IFRAME') return;
    morphKids(x, y);
  });
  for (let i = an.length - 1; i >= bn.length; i--) an[i].remove();
}
// camerabeeld van de printer elke 15 s vernieuwen (eerst laden, dan wisselen: geen knipperen)
setInterval(() => {
  const i = document.querySelector('img.bb-cam[data-live]'); if (!i || document.hidden) return;
  const n = new Image(); n.onload = () => { i.src = n.src; i.style.display = ''; }; n.src = '/api/bambu/beeld?t=' + Date.now();
}, 15000);
function paginaTekenen(s) {
  const el = $('#pg'); if (!el || !PAGINAHTML[PAGINA]) return;
  if (druk || Date.now() - bezig < 2500) return;          // niet verversen terwijl iemand een schuif bedient
  let html = blokkenOrdenen(PAGINA, PAGINAHTML[PAGINA](s));
  if (html.includes('data-vl=') && (!html.includes('class="huebalk') || html.includes('pg-blokken'))) html = `<div class="ordenbalk"><button type="button" id="ordenknop" class="${ORDENEN ? 'actief' : ''}">${ORDENEN ? 'Klaar' : 'Volgorde'}</button></div>` + html;
  if (html !== pgHtml) {
    if (PAGINA === 'beveiliging') {                          // camera's verversen zichzelf: daar wel opnieuw opbouwen
      const oud = {}; el.querySelectorAll('iframe').forEach(f => oud[f.getAttribute('src')] = f);   // kaartjes niet opnieuw laden
      pgHtml = html; el.innerHTML = html;
      el.querySelectorAll('iframe').forEach(f => { const o = oud[f.getAttribute('src')]; if (o) f.replaceWith(o); });
    } else { pgHtml = html; morph(el, html); }
    ovMetselen(el); ordenPijlen(el); if (PAGINA === 'beveiliging') { camIndelen(); if (!DEMO) el.querySelectorAll('img[data-cam]').forEach(i => { i._t = Date.now(); camVernieuw(i, i.dataset.cam); }); } }
}
async function post(url, body) {
  bezig = Date.now();
  try {
    const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    if (!r.ok) { const d = await r.json().catch(() => ({})); toon(d.detail || d.fout || 'Dat lukte niet'); }
  } catch (e) { toon('Geen verbinding'); }
  bezig = 0; setTimeout(verversen, 300);
}
function toon(t) {
  let m = $('#melding'); if (!m) { m = document.createElement('div'); m.id = 'melding'; document.body.appendChild(m); }
  m.textContent = t; m.className = 'zicht'; clearTimeout(toon.t); toon.t = setTimeout(() => m.className = '', 3500);
}
$('#inhoud').addEventListener('pointerdown', e => { if (e.target.matches('input[type=range]')) druk = true; });
// app openen op de tv (keuzelijst in de tv-kaart bij Overig)
$('#inhoud').addEventListener('change', e => {
  if (e.target.id !== 'tv-app' || !e.target.value || DEMO) return;
  post('/api/tv/app', {waarde: e.target.value}); e.target.value = '';
});
addEventListener('pointerup', () => { druk = false; });
addEventListener('pointercancel', () => { druk = false; });   // schuif aangeraakt maar het werd scrollen
$('#inhoud').addEventListener('click', e => {
  const pp = e.target.closest('[data-hue-pop],[data-hue-popg]');
  if (pp && !HUE_EDIT && !DEMO) { e.stopPropagation(); return pp.dataset.huePopg ? huePopup(pp.dataset.huePopg, true) : huePopup(pp.dataset.huePop); }
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.he) return hueBewerk(b);
  if (DEMO) return;
  if (b.dataset.tz) tadoKlik(b);
  else if (b.dataset.ax) adaxKlik(b);
  else if (b.dataset.rr) { b.classList.add('actief'); post(`/api/roborock/${encodeURIComponent(b.dataset.rr)}`, {actie: b.dataset.ra}); }
  else if (b.dataset.tv) post(`/api/tv/${b.dataset.tv}`, {waarde: b.dataset.w || null});
  else if (b.dataset.atv) post(`/api/appletv/${b.dataset.atv}`, {waarde: b.dataset.w || null});
  else if (b.dataset.ja) { if (b.dataset.st === 'DISARM') codeKlavier(b.dataset.ja); else post(`/api/jablotron/${encodeURIComponent(b.dataset.ja)}`, {stand: b.dataset.st}); }
  else if (b.dataset.jb) { b.classList.toggle('aan'); post(`/api/jablotron/${encodeURIComponent(b.dataset.jb)}`, {aan: b.classList.contains('aan')}); }
  else if (b.dataset.hw) { b.classList.toggle('aan'); post(`/api/hw/${encodeURIComponent(b.dataset.hw)}/schakel`, {aan: b.classList.contains('aan')}); }
  else if (b.dataset.hueL) { b.classList.toggle('aan'); post(`/api/hue/lamp/${encodeURIComponent(b.dataset.hueL)}`, {aan: b.dataset.w === '1'}); }
  else if (b.dataset.hueG) { b.classList.toggle('aan'); post(`/api/hue/groep/${encodeURIComponent(b.dataset.hueG)}`, {aan: b.dataset.w === '1'}); }
  else if (b.dataset.sid && b.dataset.sa) {
    const a = b.dataset.sa;
    if (a === 'bron') b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('actief', x === b));
    post(`/api/sonos/${encodeURIComponent(b.dataset.sid)}/${a}`, a === 'mute' ? {waarde: b.dataset.w === '1'} : a === 'bron' ? {waarde: b.dataset.bron} : {});
  }
});
$('#inhoud').addEventListener('input', e => {
  const r = e.target; if (!r.matches('[data-hue-bri],[data-svol]')) return;
  bezig = Date.now();
  r.style.setProperty('--v', (r.dataset.hueBri ? briPct(+r.value) : r.value) + '%');
  if (r.dataset.svol && r.nextElementSibling) r.nextElementSibling.textContent = r.value;
});
$('#inhoud').addEventListener('change', e => {
  const r = e.target; if (DEMO) return;
  if (r.dataset.hueBri) post(`/api/hue/groep/${encodeURIComponent(r.dataset.hueBri)}`, {bri: +r.value});
  else if (r.dataset.svol) post(`/api/sonos/${encodeURIComponent(r.dataset.svol)}/volume`, {waarde: +r.value});
});

// ── Sonos ──
let AUTO = null;
let PLAATS = '';
let SPELERS = [], SPELER = localStorage.getItem('sonos-kamer') || '', bezig = 0;
// op het dashboard hooguit 3 spelers (de eerste 3 in de volgorde van de pagina Muziek)
const DASHSPELERS = () => SPELERS.slice(0, 3);
function gekozen() {
  const l = DASHSPELERS();
  return l.find(p => p.id === SPELER) || l.find(p => p.speelt) || l[0];
}
// speelt-teken altijd in de knop (stil: grijs en stil), zodat de knoppen niet verspringen
const EQ = speelt => `<i class="eq${speelt ? '' : ' rust'}"><i></i><i></i><i></i></i>`;
async function sonos(actie, waarde) {
  const p = gekozen(); if (!p) return;
  bezig = Date.now();
  try {
    await fetch(`/api/sonos/${encodeURIComponent(p.id)}/${actie}`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({waarde})});
  } catch (e) { /* volgende ronde toont de echte stand */ }
  setTimeout(verversen, 400);
}
function sonosKoppelen() {
  const k = document.querySelector('.sonos'); if (!k || DEMO) return;
  k.querySelectorAll('.bedien button').forEach(b => b.onclick = () => {
    const p = gekozen(); sonos(b.dataset.a === 'speel' ? (p && p.speelt ? 'pause' : 'play') : b.dataset.a);
  });
  $('#s-vol').oninput = e => { $('#s-volw').textContent = e.target.value; bezig = Date.now(); };
  $('#s-vol').onchange = e => sonos('volume', +e.target.value);
  $('#s-stil').onclick = () => { const p = gekozen(); if (p) sonos('mute', !p.stil); };
  $('#kamers').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return;
    SPELER = b.dataset.k; localStorage.setItem('sonos-kamer', SPELER); sonosTekenen(); };
}
function sonosTekenen() {
  const k = document.querySelector('.sonos'); if (!k) return;
  let p = gekozen();
  $('#kamers').innerHTML = DASHSPELERS().map(s => `<button type="button" data-k="${esc(s.id)}" class="${s === p ? 'actief' : ''}">${EQ(s.speelt)}${esc(s.naam)}</button>`).join('');
  if (!p) return;
  if (!p.ok) { $('#s-titel').textContent = 'Niet bereikbaar'; $('#s-artiest').textContent = ''; return; }
  p = sonosNet(p);
  $('#s-titel').textContent = p.titel || p.zender || (p.speelt ? 'Speelt' : 'Niets aan het afspelen');
  $('#s-artiest').textContent = [p.artiest, p.titel && p.zender ? p.zender : ''].filter(Boolean).join(' · ');
  const h = $('#hoes'), nu = h.dataset.src || '';
  if ((p.hoes || '') !== nu) {
    h.dataset.src = p.hoes || '';
    h.innerHTML = p.hoes ? `<img src="${esc(p.hoes)}" alt="" onerror="this.remove()">` : knop('noot');
  }
  $('#s-speel').innerHTML = knop(p.speelt ? 'pauze' : 'speel');
  $('#s-stil').innerHTML = knop(p.stil ? 'stil' : 'luid');
  if (Date.now() - bezig > 2500 && document.activeElement !== $('#s-vol')) {
    $('#s-vol').value = p.volume; $('#s-volw').textContent = p.volume;
  }
  $('#s-vol').style.setProperty('--v', $('#s-vol').value + '%');
}

// ── weer en klok ──
const agendaAan = () => !!(LAATST && LAATST.agenda && LAATST.agenda.status !== 'uit' && (LAATST.tegels || []).includes('agenda'));
// waar het weer van vandaag staat (Instellingen → Uiterlijk → Weer op het dashboard)
function weerPlek(ag) {
  const klok = !!document.querySelector('.kaart.klok, #sceneklok'), tek = !!document.querySelector('#sceneweer');
  let p = WEERPLEK === 'auto' ? (ag ? 'klok' : 'vak') : WEERPLEK === 'links' ? 'tekening' : WEERPLEK;
  // klok staat aan dezelfde kant in de tekening: weer eronder
  if (p === 'tekening' && document.querySelector('#sceneklok') && (WEERPLEK === 'links') === (KLOKPLEK === 'links')) p = 'klok';
  if (p === 'klok' && !klok) p = tek ? 'tekening' : 'vak';
  if (p === 'tekening' && !tek) p = klok ? 'klok' : 'vak';
  return p;
}
const weekHtml = wd => `<div class="nu">${weerIcoon(wd.code, wd.dag, 54)}<div><div class="temp">${Math.round(wd.temp)}°</div>
      <div class="sub">${weerSoort(wd.code, wd.dag)[1]} · wind ${wd.bft} Bft</div></div></div>
    <div class="dagen">${wd.dagen.map(d => `<div><span>${(I18N.taal === 'en' ? KORTEDAG_EN : KORTEDAG)[new Date(d.datum).getDay()]}</span>${weerIcoon(d.code, true, 26)}
      <b>${Math.round(d.max)}°</b><span>${Math.round(d.min)}°</span></div>`).join('')}</div>`;
function weerTekenen(wd) {
  // Google Agenda aan: de weerkaart wordt de agenda; het weer staat dan bij de klok, in de tekening of in een eigen vak
  const ag = agendaAan(), plek = weerPlek(ag);
  if (ag && !LAATST.tegels.includes('weer')) wd = null;              // weer uit bij Onderdelen op het dashboard
  klokWeer(plek === 'klok' ? wd : null);
  sceneWeer(plek === 'tekening' ? wd : null);
  { const w = $('#weerweek'); if (w) w.innerHTML = wd ? weekHtml(wd) : '<div class="sub">Geen weergegevens</div>'; }
  document.querySelector('.kaart.weer')?.classList.toggle('agenda', ag);
  if (ag) { agendaTekenen(LAATST.agenda); if (!document.querySelector('.kaart.weer.toon-meldingen')) kopZetten(false); return; }
  AGENDA_KOP = '';
  if (!document.querySelector('.kaart.weer.toon-meldingen')) kopZetten(false);
  const el = $('#weer'); if (!el) return;
  if (!wd) { el.innerHTML = '<div class="sub">Geen weergegevens</div>'; return; }
  el.innerHTML = weekHtml(wd);
}
// weer van vandaag rechtsboven in de tekening
function sceneWeer(wd) {
  const el = $('#sceneweer'); if (!el) return;
  if (!wd) { el.innerHTML = ''; el.hidden = true; return; }
  el.classList.toggle('links', WEERPLEK === 'links');   // links: smalle strook naast de zon
  const v = wd.vandaag || wd, [, tekst] = weerSoort(wd.code, wd.dag);
  el.hidden = false;
  el.innerHTML = `<div class="sw-nu">${weerIcoon(wd.code, wd.dag, 34)}<span class="sw-temp">${Math.round(wd.temp)}°</span></div>
    <div class="sw-sub">${esc(I18N.t ? I18N.t(tekst) : tekst)}${wd.vandaag ? `<br><b>${Math.round(v.max)}°</b> / ${Math.round(v.min)}°${v.regen != null && v.regen >= 20 ? ' · ' + Math.round(v.regen) + '% regen' : ''}` : ''}</div>`;
}
const weerKop = () => AGENDA_KOP || (PLAATS ? 'Weer · ' + PLAATS : 'Weer');
let AGENDA_KOP = '';
// weer van vandaag rechts naast de klok (alleen als de agenda de weerkaart inneemt)
function klokWeer(wd) {
  const el = $('#klokweer'); if (!el) return;
  el.closest('.klok, .sceneklok')?.classList.toggle('met-weer', !!wd);
  if (!wd) { el.innerHTML = ''; return; }
  const v = wd.vandaag || wd, [, tekst] = weerSoort(v.code, true);
  el.innerHTML = `<div class="kw-nu">${weerIcoon(wd.code, wd.dag, 42)}<span class="kw-temp">${Math.round(wd.temp)}°</span></div>
    <div class="sub">${esc(I18N.t ? I18N.t(tekst) : tekst)}</div>
    ${wd.vandaag ? `<div class="sub kw-mm"><b>${Math.round(v.max)}°</b> / ${Math.round(v.min)}°${v.regen != null && v.regen >= 20 ? ' · ' + Math.round(v.regen) + '% regen' : ''}</div>` : ''}`;
}
// agenda: afspraken van vandaag (die nog niet voorbij zijn); geen meer, dan de eerstvolgende dag met afspraken
const AGKLEUR = ['#0a84ff', '#30d158', '#ff9f0a', '#bf5af2', '#ff375f'];
function agendaKeuze(items) {
  const nu = Date.now() / 1000, d0 = new Date(); d0.setHours(0, 0, 0, 0);
  for (let i = 0; i < 60; i++) {
    const b = new Date(d0); b.setDate(b.getDate() + i); const e = new Date(b); e.setDate(e.getDate() + 1);
    const l = items.filter(x => x.begin < e / 1000 && x.eind > b / 1000 && (i > 0 || x.hele_dag || x.eind > nu));
    if (l.length) return {dag: b, i, lijst: l};
  }
  return null;
}
// bezorgingen van vandaag (DHL, Picnic) als afspraak in de agenda, met het verwachte tijdvak
function bezorgItems() {
  const s = LAATST || {}, d0 = new Date(), d1 = new Date(); d0.setHours(0, 0, 0, 0); d1.setHours(24, 0, 0, 0);
  const vandaag = t => t && t >= d0 / 1000 && t < d1 / 1000, uur = t => klokTijd(t * 1000), uit = [];
  const tijdvak = (v, t) => '± ' + uur(v) + (t && t !== v ? '–' + uur(t) : '');
  if (s.dhl && s.dhl.status !== 'uit') for (const x of s.dhl.pakketten || []) {
    if (x.stand === 'afhalen' || !vandaag(x.van)) continue;
    uit.push({titel: 'DHL-pakket' + (x.afzender ? ' van ' + x.afzender : ''), plaats: tijdvak(x.van, x.tot) + (x.stand === 'bezorger' ? ' · bij de bezorger' : ''),
      begin: x.van, eind: Math.max(x.tot || x.van + 3600, Date.now() / 1000 + 60), hele_dag: false, kl: '#ffcc00'});
  }
  if (s.picnic && s.picnic.status !== 'uit') for (const x of s.picnic.bezorgingen || []) {
    const v = x.eta_van || x.van, t = x.eta_van ? x.eta_tot : x.tot;
    if (!vandaag(v)) continue;
    uit.push({titel: 'Picnic-bezorging', plaats: tijdvak(v, t) + (x.bijna ? ' · bezorger is er bijna' : ''),
      begin: v, eind: Math.max(t || v + 3600, Date.now() / 1000 + 60), hele_dag: false, kl: '#e1251b'});
  }
  return uit;
}
function agendaTekenen(a) {
  const el = $('#weer'); if (!el) return;
  if (a.items) a = {...a, items: a.items.concat(bezorgItems())};
  const k = a.items ? agendaKeuze(a.items) : null;
  const dagnaam = !k ? '' : k.i === 0 ? 'Vandaag' : k.i === 1 ? 'Morgen'
    : `${(I18N.taal === 'en' ? KORTEDAG_EN : KORTEDAG)[k.dag.getDay()]} ${k.dag.getDate()} ${(I18N.taal === 'en' ? k.dag.toLocaleDateString('en-GB', {month: 'short'}) : MAANDEN[k.dag.getMonth()].slice(0, 3))}`;
  AGENDA_KOP = 'Agenda' + (dagnaam ? ' · ' + (I18N.t ? I18N.t(dagnaam) : dagnaam) : '');
  if (!a.items) { el.innerHTML = `<div class="sub">${a.status === 'fout' ? esc(a.fout || 'Agenda niet bereikbaar') : 'Agenda laden…'}</div>`; return; }
  if (!k) { el.innerHTML = '<div class="sub">Geen afspraken de komende tijd</div>'; return; }
  const nu = Date.now() / 1000, max = 5;   // hooguit 5 afspraken; de meldingen eronder krimpen dan
  // volgorde (Instellingen → Uiterlijk): standaard de laatste bovenaan, of de eerstvolgende bovenaan
  const eerst = ((LAATST && LAATST.uiterlijk) || {}).agendavolgorde === 'eerst';
  const lijst = k.lijst.slice().sort((a, b) => (eerst ? a.begin - b.begin : b.begin - a.begin) || a.hele_dag - b.hele_dag);
  el.innerHTML = '<div class="ag-lijst">' + lijst.slice(0, max).map(x => {
    const tijd = x.hele_dag ? (I18N.t ? I18N.t('Hele dag') : 'Hele dag') : klokTijd(Math.max(x.begin, k.dag / 1000) * 1000);
    const bezig = !x.hele_dag && x.begin <= nu && x.eind > nu;
    return `<div class="ag-rij${bezig ? ' nu' : ''}" style="--kl:${x.kl || AGKLEUR[x.nr % AGKLEUR.length]}"><i class="ag-streep"></i><span class="ag-tijd">${tijd}</span>
      <div class="ag-t"><b>${esc(x.titel)}</b>${x.plaats ? `<div class="sub">${esc(x.plaats)}</div>` : ''}</div></div>`;
  }).join('') + (k.lijst.length > max ? `<div class="sub ag-meer">+${k.lijst.length - max} ${I18N.t ? I18N.t('meer') : 'meer'}</div>` : '') + '</div>';
}

// ── meldingen: wisselen elke 10 s af met het weer; zonder meldingen staat altijd het weer er ──
// wasmachine, droger en vaatwasser klaar (2 uur, zoals het vinkje), auto opgeladen (zolang de stekker erin zit, max 12 uur)
const MELDING_WEG = new Set(JSON.parse(localStorage.getItem('meldingWeg') || '[]'));
const MELDING_BEWAAR = JSON.parse(localStorage.getItem('meldingBewaar') || '{}');
// soort van een melding (voor de schuifjes) uit het begin van de id
const meldingSoort = id => { const p = String(id).split(':')[0];
  return {rrfout: 'roborock_fout', rr: 'roborock', dier: 'kat', gezicht: 'gezicht', bel: 'deurbel', lijn: 'lijn', nas: 'nas'}[p] || (['was', 'droog', 'vaat', 'auto', 'bambu', 'picnic', 'dhl'].includes(p) ? p : 'automatisering'); };
// zo lang (ms) telt dezelfde tekst als dezelfde melding (elk scherm ziet een programma net op een ander moment klaar); gelijk houden met _dubbel_venster in main.py
const dubbelVenster = id => ({was: 45, droog: 45, vaat: 45, rr: 45, dier: 10, bel: 2}[String(id).split(':')[0]] || 720) * 60000;
const BAMBU_KLAAR = JSON.parse(localStorage.getItem('bambuKlaar') || '{}');
const AUTO_VOL = {}, AUTO_LAADDE = {}, RR_BEZIG = {}, RR_KLAAR = JSON.parse(localStorage.getItem('rrKlaar') || '{}');
let MELDINGEN = [], MELDING_STAND = false, MELDING_TIMER = null, MELDING_NAAR_LOG = [], MELDING_LOG_START = false;
function meldingenZoeken(s) {
  const uit = [], nu = Date.now(), keuze = (s.uiterlijk || {}).meldingen || {}, mag = k => keuze[k] !== false;   // schuifjes bij Instellingen → Meldingen
  const toestel = {was: ['Wasmachine klaar', 'wasm'], droog: ['Droger klaar', 'wasm'], vaat: ['Vaatwasser klaar', 'vaat']};
  for (const k of Object.keys(toestel)) {
    const m = wasMeter(k, s.meters), p = m && PROG[m.id];
    if (!mag(k) || !m || !p || !p.klaar || !programmaStand(m).net) continue;
    uit.push({t: p.klaar, id: k + ':' + p.klaar, ico: toestel[k][1], kleur: '#30d158', tekst: toestel[k][0], sub: 'om ' + klokTijd(p.klaar)});
  }
  for (const v of autoLijst(s)) {
    const vast = v.stekker && !/disconnect|unplug|los/i.test(v.stekker), id = v.id || v.naam || 'auto';
    const vol = v.soc != null && v.soc >= (v.doel || 100) - 1, gestopt = AUTO_LAADDE[id] && !v.laadt;
    if (v.laadt) AUTO_LAADDE[id] = true;
    if (vast && !v.laadt && (vol || gestopt || /complete|full|reached/i.test(v.laden || ''))) { if (!AUTO_VOL[id]) AUTO_VOL[id] = nu; }
    else if (!vast || v.laadt) { delete AUTO_VOL[id]; if (!vast) delete AUTO_LAADDE[id]; }
    if (mag('auto') && AUTO_VOL[id] && nu - AUTO_VOL[id] < 12 * 3600000)
      uit.push({t: AUTO_VOL[id], id: 'auto:' + id + ':' + Math.round(AUTO_VOL[id] / 60000), ico: 'auto', kleur: '#0a84ff', tekst: (v.naam || 'Auto') + ' is opgeladen',
        sub: (v.soc != null ? Math.round(v.soc) + ' %' : '') + (v.bereik != null ? ' · ' + Math.round(v.bereik) + ' km' : '')});
  }
  // stofzuigers: klaar met zuigen (2 uur) of vastgelopen / fout (zolang de fout er is)
  for (const r of ((s.roborock || {}).stofzuigers || [])) {
    if (!r.code) continue;
    if (r.actief) { RR_BEZIG[r.id] = true; delete RR_KLAAR[r.id]; }
    else if (RR_BEZIG[r.id]) { delete RR_BEZIG[r.id]; RR_KLAAR[r.id] = nu; }
    localStorage.setItem('rrKlaar', JSON.stringify(RR_KLAAR));
    if (r.fout || r.code === 'error') { if (mag('roborock_fout'))
      uit.push({t: nu, id: 'rrfout:' + r.id + ':' + (r.fout || ''), ico: 'robot', kleur: '#ff453a', tekst: r.naam + ' zit vast', sub: r.fout || r.toestand || ''}); }
    else if (mag('roborock') && RR_KLAAR[r.id] && nu - RR_KLAAR[r.id] < 2 * 3600000)
      uit.push({t: RR_KLAAR[r.id], id: 'rr:' + r.id + ':' + RR_KLAAR[r.id], ico: 'robot', kleur: '#30d158', tekst: r.naam + ' klaar', sub: 'om ' + klokTijd(RR_KLAAR[r.id]) + (r.oppervlak ? ' · ' + Math.round(r.oppervlak) + ' m²' : '')});
  }
  // meldingen uit Automatisering (actie 'Melding op het dashboard'), 2 uur
  for (const m of (mag('automatisering') ? s.automeldingen || [] : [])) uit.push({t: m.tijd * 1000, id: m.id, ico: 'bel', kleur: '#5e5ce6', tekst: m.tekst, sub: 'om ' + klokTijd(m.tijd * 1000)});
  // 3D-printer (Bambu Lab): print klaar of mislukt, 2 uur
  const bb = s.bambu;
  // de server legt vast wanneer de printer van printen naar klaar ging; een printer die al op klaar stond geeft geen melding
  if (bb && (bb.code === 'FINISH' || bb.code === 'FAILED') && bb.klaar_tijd && mag('bambu')) {
    const sl = 'bambu:' + bb.code + ':' + (bb.bestand || '');
    BAMBU_KLAAR[sl] = bb.klaar_tijd * 1000;
    if (nu - BAMBU_KLAAR[sl] < 2 * 3600000)
      uit.push({t: BAMBU_KLAAR[sl], id: sl + ':' + BAMBU_KLAAR[sl], ico: 'printer', kleur: bb.code === 'FAILED' ? '#ff453a' : '#30d158',
        tekst: bb.code === 'FAILED' ? 'Print mislukt' : 'Print klaar', sub: (bb.bestand || '') + ' · om ' + klokTijd(BAMBU_KLAAR[sl]) + (bb.klaar_foto ? ' · tik voor foto' : '')});
  }
  // kat binnengekomen (een uur lang): Sure Petcare bepaalt of de kat binnen is (ZeroMOUSE ziet ook een kat die alleen voor het luik zit);
  // heeft ZeroMOUSE rond dat moment een foto gemaakt, dan is die met een tik te zien
  const zmPas = (((s.zeromouse || {}).status !== 'uit' && (s.zeromouse || {}).passages) || []).filter(x => x.foto && x.soort !== 'naar buiten');
  for (const d of ((s.surepet || {}).dieren || [])) {
    if (!mag('kat') || !d.binnen || !d.sinds || nu / 1000 - d.sinds >= 3600) continue;
    const zm = zmPas.find(x => Math.abs(x.tijd - d.sinds) < 180);
    uit.push({t: d.sinds * 1000, id: 'dier:' + d.id + ':' + d.sinds, ico: 'kat', kleur: '#ff9f0a', tekst: d.naam + (zm && zm.soort === 'prooi' ? ' is binnen met prooi!' : ' is binnen'),
      sub: 'om ' + klokTijd(d.sinds * 1000) + (zm ? ' · tik voor foto' : ''), zm: zm ? {...zm, kat: d.naam} : null});
  }
  // aanbellen (EZVIZ): tik = foto van de camera bij de voordeur op het moment van aanbellen
  for (const b of (mag('deurbel') ? s.belmeldingen || [] : []))
    uit.push({t: b.tijd * 1000, id: 'bel:' + b.id, ico: 'bel', tekst: 'Er is aangebeld', sub: b.naam + (b.cam || b.ez ? ' · tik voor foto' : ''), bel: b});
  // meldingen blijven staan tot je erop tikt (bewaard per scherm, hooguit 7 dagen); dezelfde melding kort na elkaar niet dubbel
  for (const m of uit) {
    if (MELDING_BEWAAR[m.id] && m.bel) MELDING_BEWAAR[m.id] = {...MELDING_BEWAAR[m.id], bel: m.bel, sub: m.sub};   // foto komt net later
    if (MELDING_BEWAAR[m.id] || MELDING_WEG.has(m.id)) continue;
    const venster = dubbelVenster(m.id);
    const dubbel = Object.values(MELDING_BEWAAR).some(x => x.tekst === m.tekst && Math.abs((x.t || 0) - (m.t || 0)) < venster);
    if (!dubbel) { MELDING_BEWAAR[m.id] = {...m, t: m.t || nu}; MELDING_NAAR_LOG.push(MELDING_BEWAAR[m.id]); }
  }
  // naar het logboek op de server (Instellingen → Meldingen); de eerste keer ook wat er al stond
  if (!MELDING_LOG_START) { MELDING_LOG_START = true; MELDING_NAAR_LOG.push(...Object.values(MELDING_BEWAAR).filter(x => !MELDING_NAAR_LOG.includes(x))); }
  if (MELDING_NAAR_LOG.length && !DEMO) {
    const items = MELDING_NAAR_LOG.splice(0).map(x => ({id: x.id, t: x.t, tekst: x.tekst, sub: [meldingSub(x).tijd, meldingSub(x).rest.replace(/ · tik voor foto$/, '')].filter(Boolean).join(' · '), soort: meldingSoort(x.id), ico: x.ico, ruw: x.sub || '', kleur: x.kleur || ''}));
    fetch('/api/meldingen', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({items})}).catch(() => {});
  }
  for (const [id, m] of Object.entries(MELDING_BEWAAR)) if (MELDING_WEG.has(id) || nu - (m.t || 0) > 7 * 86400000 || id.startsWith('zm:')) delete MELDING_BEWAAR[id];   // zm: kwam uit v2.15 (kat voor het luik is niet binnen)
  localStorage.setItem('meldingBewaar', JSON.stringify(MELDING_BEWAAR));
  // wat de server heeft (alle schermen hetzelfde), aangevuld met wat dit scherm net zelf zag en nog niet op de server staat
  const server = Array.isArray(s.meldingen) ? s.meldingen.map(x => ({id: x.id, t: x.t, tekst: x.tekst, sub: x.ruw || '', ico: x.ico || 'bel', kleur: x.kleur})) : null;
  let lijst = Object.values(MELDING_BEWAAR);
  if (server) lijst = server.concat(lijst.filter(m => !server.some(x => x.id === m.id || (x.tekst === m.tekst && Math.abs(x.t - m.t) < dubbelVenster(m.id)))));
  const bels = s.belmeldingen || [];
  lijst = lijst.map(m => m.id.startsWith('bel:') ? {...m, bel: bels.find(b => 'bel:' + b.id === m.id) || m.bel} : m);
  return lijst.filter(m => mag(meldingSoort(m.id)) && !MELDING_WEG.has(m.id)).sort((a, b) => (b.t || 0) - (a.t || 0));   // nieuwste bovenaan
}
// elk product een eigen kleur voor het bolletje
const MELDING_KLEUR = {roborock: '#ff453a', roborock_fout: '#ff453a', bambu: '#30d158', kat: '#ff9f0a', auto: '#0a84ff',
  was: '#64d2ff', droog: '#64d2ff', vaat: '#ffd60a', deurbel: '#ff375f', lijn: '#bf5af2', gezicht: '#bf5af2', picnic: '#e1251b', dhl: '#ffcc00', nas: '#ff9f0a', automatisering: '#5e5ce6'};
// tweede regel: eerst de tijd (vandaag alleen de tijd, gisteren 'Gisteren 14:18', ouder de weekdag: 'di 14:18'), daarna de rest
function meldingSub(m) {
  const rest = String(m.sub || '').split(' · ').filter(x => x && !/^om \d\d?:\d\d$/.test(x)).join(' · ');
  if (!m.t) return {tijd: '', rest};
  let tijd = klokTijd(m.t);
  const d = new Date(m.t), g = new Date(); g.setDate(g.getDate() - 1);
  if (d.toDateString() === g.toDateString()) tijd = (I18N.taal === 'en' ? 'Yesterday' : 'Gisteren') + ' ' + tijd;
  else if (d.toDateString() !== new Date().toDateString()) tijd = (I18N.taal === 'en' ? KORTEDAG_EN : KORTEDAG)[d.getDay()] + ' ' + tijd;
  return {tijd, rest};
}
const mldRij = m => { const o = meldingSub(m);
  return `<div class="mld" data-id="${esc(m.id)}">${icoon(m.ico, MELDING_KLEUR[meldingSoort(m.id)] || m.kleur)}<div class="mld-t"><b>${esc(I18N.t ? I18N.t(m.tekst) : m.tekst)}</b><div class="sub">${o.tijd ? `<span class="mld-tijd">${esc(o.tijd)}</span>` : ''}${esc(o.rest)}</div></div><span class="mld-x">✕</span></div>`; };
// tik op een melding met foto = de foto; alleen het ✕ haalt hem weg; geeft true als de melding weg is
function mldKlik(r, ev) {
  ev.stopPropagation();
  const m = MELDINGEN.find(x => x.id === r.dataset.id) || MELDPOP.find(x => x.id === r.dataset.id);
  if (m && m.bel && (m.bel.cam || m.bel.ez) && !ev.target.closest('.mld-x')) { belFotoTonen(m.bel); return false; }
  if (m && m.zm && /tik voor foto/.test(m.sub || '') && !ev.target.closest('.mld-x')) {   // kat binnen: foto van ZeroMOUSE van dat moment
    belTonen({kat: m.zm, naam: 'Kattenluik', tijd: m.zm.tijd}); return false; }
  if (m && m.id.startsWith('lijn:') && /tik voor foto/.test(m.sub || '') && !ev.target.closest('.mld-x')) {   // iemand bij de voordeur: foto van dat moment
    belTonen({terug: {id: m.id.slice(5), foto: '/api/lijn/' + encodeURIComponent(m.id.slice(5)) + '/foto.jpg', titel: 'Iemand bij de voordeur'}, naam: String(m.sub).split(' · ')[0], tijd: m.t / 1000}); return false; }
  if (m && m.id.startsWith('gezicht:') && /tik voor foto/.test(m.sub || '') && !ev.target.closest('.mld-x')) {   // bekend persoon: foto van dat moment
    const t = m.id.split(':').pop();
    belTonen({terug: {id: t, foto: '/api/gezicht/' + encodeURIComponent(t) + '/foto.jpg', titel: m.tekst}, naam: String(m.sub).split(' · ')[0], tijd: m.t / 1000}); return false; }
  if (m && m.id.startsWith('bambu:') && /tik voor foto/.test(m.sub || '') && !ev.target.closest('.mld-x')) {   // printer klaar: camerabeeld van dat moment
    belTonen({terug: {id: 'bambu', foto: '/api/bambu/klaar.jpg?t=' + m.t, titel: m.tekst}, naam: (LAATST && LAATST.bambu && LAATST.bambu.naam) || '3D-printer', tijd: m.t / 1000}); return false; }
  if (!ev.target.closest('.mld-x')) return false;          // alleen het kruisje haalt een melding weg
  MELDING_WEG.add(r.dataset.id);
  fetch('/api/meldingen/weg', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id: r.dataset.id})}).catch(() => {});   // ook op de andere schermen weg
  localStorage.setItem('meldingWeg', JSON.stringify([...MELDING_WEG].slice(-60)));
  return true;
}
// meldingen als popup (Instellingen → Meldingen): een nieuwe melding verschijnt midden in beeld, 30 s; de lijst op het dashboard blijft leeg
let MELDPOP = [], MELDPOP_GEZIEN = null, MELDPOP_TIMER = null;
function meldPopup(nieuw) {
  if (MELDPOP_GEZIEN === null) { MELDPOP_GEZIEN = new Set(MELDINGEN.map(m => m.id)); return; }   // bij het laden: wat er al was niet opnieuw tonen
  const vers = nieuw.filter(m => !MELDPOP_GEZIEN.has(m.id)); vers.forEach(m => MELDPOP_GEZIEN.add(m.id));
  MELDPOP = MELDPOP.filter(m => MELDINGEN.some(x => x.id === m.id));
  if (vers.length) MELDPOP = vers.concat(MELDPOP).slice(0, 4);
  let el = document.getElementById('meldpop');
  if (!MELDPOP.length) { el?.remove(); return; }
  if (!vers.length && el) return;
  if (!el) { el = document.createElement('div'); el.id = 'meldpop'; el.onclick = e => { if (e.target === el) { MELDPOP = []; el.remove(); } }; document.body.appendChild(el); }
  el.innerHTML = `<div class="kaart meldvak meldpop"><div class="kaartkop">${esc(I18N.t ? I18N.t('Meldingen') : 'Meldingen')}</div>${MELDPOP.map(mldRij).join('')}</div>`;
  el.querySelectorAll('.mld').forEach(r => r.onclick = ev => { if (mldKlik(r, ev)) { MELDPOP = MELDPOP.filter(x => x.id !== r.dataset.id); r.remove(); if (!MELDPOP.length) el.remove(); } });
  clearTimeout(MELDPOP_TIMER); MELDPOP_TIMER = setTimeout(() => { MELDPOP = []; document.getElementById('meldpop')?.remove(); }, 30000);
}
function meldingenTekenen(s) {
  MELDINGEN = meldingenZoeken(s);
  if (MELD_POPUP) meldPopup(MELDINGEN); else { MELDPOP_GEZIEN = null; document.getElementById('meldpop')?.remove(); }
  const toon = MELD_POPUP ? [] : MELDINGEN;
  const el = $('#meldingen');
  if (!el) { clearInterval(MELDING_TIMER); MELDING_TIMER = null; if (MELDING_STAND) { MELDING_STAND = false; kopZetten(false); } nieuwsVakTekenen(s); return; }   // uit bij Onderdelen
  const vak = el.closest('.meldvak');                 // eigen vak (klok in de tekening): altijd zichtbaar, niet wisselen
  if (vak) vak.hidden = !toon.length;
  el.innerHTML = toon.slice(0, 5).map(mldRij).join('');
  el.querySelectorAll('.mld').forEach(r => r.onclick = ev => { if (mldKlik(r, ev)) meldingenTekenen(LAATST || {}); });
  nieuwsVakTekenen(s);
  if (vak) { clearInterval(MELDING_TIMER); MELDING_TIMER = null; MELDING_STAND = false; return; }
  if (!toon.length && MELDING_STAND) meldingWissel(false);
  if (!MELDING_STAND) kopZetten(false);
  if (!toon.length) { clearInterval(MELDING_TIMER); MELDING_TIMER = null; return; }
  if (toon.length && !MELDING_TIMER) MELDING_TIMER = setInterval(() => meldingWissel(!MELDING_STAND), 10000);
  if (!MELDINGEN.length) { clearInterval(MELDING_TIMER); MELDING_TIMER = null; }
}
function meldingWissel(aan) {
  MELDING_STAND = aan && MELDINGEN.length > 0;
  const k = document.querySelector('.kaart.weer'); if (!k) return;
  k.classList.toggle('toon-meldingen', MELDING_STAND);
  kopZetten(MELDING_STAND);
}
// kop van de weerkaart: bij het weer een tellertje met het aantal meldingen (tik op de kaart = meteen de meldingen)
function kopZetten(meld) {
  const kop = $('#weerkop'); if (!kop) return;
  const n = MELDINGEN.length;
  kop.innerHTML = meld ? esc(I18N.t ? I18N.t('Meldingen') : 'Meldingen') : esc(weerKop());
}
document.addEventListener('click', e => {
  const k = e.target.closest && e.target.closest('.kaart.weer'); if (!k || !k.querySelector('#meldingen') || e.target.closest('.mld') || !MELDINGEN.length || MELD_POPUP) return;
  meldingWissel(!MELDING_STAND);
  clearInterval(MELDING_TIMER); MELDING_TIMER = setInterval(() => meldingWissel(!MELDING_STAND), 10000);   // opnieuw 10 s vanaf de tik
});
function klokTekenen() {
  const d = new Date(), k = $('#klok'); if (!k) return;
  k.textContent = d.toTimeString().slice(0, 5);
  $('#klokdatum').textContent = datumTekst(d);
}


// ── regen of sneeuw over de tekening (Buienradar/Open-Meteo, aan/uit bij Uiterlijk) ──
let NS_SLEUTEL = '';
function neerslagTekenen(s) {
  const sc = document.querySelector('.scene'); if (!sc) return;
  const test = new URLSearchParams(location.search).get('neerslag');
  const n = test ? {soort: test, mmh: 2} : ((s.weer || {}).neerslag || {});
  const soort = (s.uiterlijk || {}).neerslag === false && !test ? null : n.soort;
  const zwaar = Math.min(3, Math.max(0, Math.log10((n.mmh || .1) * 10)));       // 0 = motregen … 3 = stortbui
  const sleutel = soort ? soort + ':' + zwaar.toFixed(1) : '';
  let laag = sc.querySelector('.neerslag');
  if (sleutel === NS_SLEUTEL && (laag || !soort)) return;
  NS_SLEUTEL = sleutel;
  if (!soort) { if (laag) laag.remove(); return; }
  if (!laag) { laag = document.createElement('div'); sc.insertBefore(laag, sc.querySelector('.stromen')); }   // onder de stroomlijnen en getallen
  laag.className = 'neerslag ' + soort;
  const aantal = Math.round(soort === 'regen' ? 35 + zwaar * 40 : 45 + zwaar * 30), r = Math.random;
  laag.innerHTML = Array.from({length: aantal}, () => soort === 'regen'
    ? `<i style="left:${(r() * 110 - 5).toFixed(1)}%;animation-duration:${(.55 + r() * .35).toFixed(2)}s;animation-delay:-${(r() * 2).toFixed(2)}s;opacity:${(.4 + r() * .5).toFixed(2)}"></i>`
    : `<i style="left:${(r() * 104 - 2).toFixed(1)}%;width:${(3.5 + r() * 3.5).toFixed(1)}px;height:auto;aspect-ratio:1;animation-duration:${(6 + r() * 7).toFixed(1)}s;animation-delay:-${(r() * 13).toFixed(1)}s;opacity:${(.55 + r() * .45).toFixed(2)}"></i>`).join('');
}

// ── lampen in de tekening volgen Hue (welke kamer: Instellingen → Uiterlijk; standaard op naam) ──
const LICHTPLEK = {woon: /woon|living|zitkamer|huiskamer/i, slaap: /slaap|bed/i, was: /was|zolder|bijkeuken|washok|laundry|attic/i, buiten: /voordeur|buitenlamp|gevel|entree/i};   // geen 'tuin': dat is tuinverlichting
function lichtTekenen(s) {
  const e = document.querySelector('.eieren'); if (!e) return;
  const h = s.hue && s.hue.status === 'ok' ? s.hue : null, keuze = (s.uiterlijk || {}).hue_kamers || {};
  const nacht = !!e.closest('.scene.nacht');
  for (const plek of ['woon', 'slaap', 'was', 'buiten']) {
    let aan = plek === 'buiten' ? nacht : true, kleur = '#ffd27a', helder = 1;                   // zonder Hue: warm licht aan, zoals vroeger
    const k = keuze[plek] || '';
    const kamer = h && k !== 'geen' ? (k ? h.kamers.find(x => x.id === k) : h.kamers.find(x => LICHTPLEK[plek].test(x.naam))) : null;
    if (kamer) {
      const l = kamer.lampen.find(l => l.aan && l.bereikbaar);
      aan = !!l;
      if (l) { if (l.modus === 'ct' || l.xy) kleur = lampKleur(l); helder = .35 + .65 * ((l.bri || 254) / 254); }
    }
    e.classList.toggle(plek + '-aan', aan);
    e.style.setProperty('--lk-' + plek, kleur); e.style.setProperty('--lb-' + plek, helder.toFixed(2));
  }
}

// ── lampjes op de thuisaccu: 1 per 25 %, bij laden knippert het volgende lampje ──
// ── programma van wasmachine en droger: bezig sinds / klaar om, uit het verbruik van de stekker ──
// klaar = minstens 5 minuten onder de drempel na een periode erboven (korte pauzes tijdens het programma tellen niet)
const WASNAAM = {was: /was|washer|washing/i, droog: /droger|droog|dryer/i, vaat: /vaat|dish/i};
const wasMeter = (k, meters) => (meters || []).find(m => WASNAAM[k].test(m.naam || '') && (k === 'vaat' || !/vaat|dish/i.test(m.naam || '')));
const PROG = {}, PAUZE = 5 * 60000;
// kreukbeveiliging van de droger: de trommel draait na afloop nog af en toe even; pas vanaf zoveel verbruik is het een nieuw programma
const NIEUW_KWH = .03;
// vaatwasser: na het wassen droogt hij nog een tijd op een paar watt (onder de drempel). Pas klaar als het verbruik
// onder NAWERK_W zakt (hij gaat uit of in standby), of uiterlijk NAWERK_MAX na het laatste echte werk.
const NAWERK_W = 1, NAWERK_MAX = 90 * 60000, NAWERK_STIL = 2 * 60000;
function histProgramma(m, k) {
  const r = HIST && HIST.reeks['m:' + m.id]; if (!r || !r.length) return null;
  const grens = Math.max(5, drempel(m)), aan = p => (p[1] || 0) > grens;
  let i = r.length - 1; while (i >= 0 && !aan(r[i])) i--;
  if (i < 0) return {};
  const begin = e => { let j = e; while (j > 0 && (aan(r[j - 1]) || (j > 1 && aan(r[j - 2])))) j--; return j; };
  let j = begin(i);
  while (r.slice(j, i + 1).reduce((a, p) => a + (p[1] || 0) / 6000, 0) < NIEUW_KWH) {      // te weinig verbruik voor een programma: een blok eerder kijken
    let e = j - 1; while (e >= 0 && !aan(r[e])) e--;
    if (e < 0) break;
    i = e; j = begin(i);
  }
  const laatst = (r[i][0] + 600) * 1000;
  let na = laatst;
  if (k === 'vaat') { let n = i + 1; while (n < r.length && (r[n][1] || 0) > NAWERK_W) n++; na = n < r.length ? r[n][0] * 1000 : Date.now(); }
  const klaarOm = k === 'vaat' ? Math.min(na, laatst + NAWERK_MAX) : laatst;
  const klaar = k === 'vaat' ? (Date.now() - na > NAWERK_STIL || Date.now() - laatst > NAWERK_MAX) && Date.now() - laatst > PAUZE : Date.now() - laatst > PAUZE;
  return {start: r[j][0] * 1000, laatst, nalaatst: na, klaar: klaar ? klaarOm : null};
}
function programmaBijwerken(meters) {
  const nu = Date.now();
  for (const k of Object.keys(WASNAAM)) {
    const m = wasMeter(k, meters); if (!m) continue;
    const p = PROG[m.id] || (PROG[m.id] = {});
    if (!p.uitHist && HIST) { p.uitHist = true; if (!p.start) Object.assign(p, histProgramma(m, k) || {}); }
    const w = m.w || 0;
    if (p.klaar && m.kwh != null) {                                                   // na afloop: korte stukjes draaien is nog geen nieuw programma
      const actief = w > Math.max(5, drempel(m));
      if (p.kwh == null || (!actief && nu - (p.even || 0) > PAUZE)) { p.kwh = m.kwh; p.nieuw = null; }
      if (actief) { p.even = nu; p.nieuw = p.nieuw || nu; if (m.kwh - p.kwh < NIEUW_KWH) continue; p.start = p.nieuw; }
    } else if (!p.klaar) p.kwh = p.nieuw = p.even = null;
    if (w > Math.max(5, drempel(m))) {
      if (!p.start || (p.klaar && m.kwh == null && nu - p.klaar > 15 * 60000)) p.start = nu;     // nieuw programma (kreukbeveiliging kort na klaar telt mee)
      p.klaar = null; p.laatst = nu; p.nalaatst = nu;
    } else if (p.start && !p.klaar && nu - (p.laatst || 0) > PAUZE) {
      if (k !== 'vaat') p.klaar = p.laatst;
      else {
        if (w > NAWERK_W) p.nalaatst = nu;                                          // nog aan het drogen
        if (nu - (p.nalaatst || 0) > NAWERK_STIL || nu - p.laatst > NAWERK_MAX) p.klaar = Math.min(p.nalaatst || p.laatst, p.laatst + NAWERK_MAX);
      }
    }
  }
}
const klokTijd = t => new Date(t).toLocaleTimeString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {hour: '2-digit', minute: '2-digit'});
const duurTekst = ms => { const min = Math.round(ms / 60000); return min < 60 ? min + ' min' : Math.floor(min / 60) + ' u ' + String(min % 60).padStart(2, '0') + ' min'; };
// net = vinkje op de tekening (2 uur na klaar)
function programmaStand(m) {
  const p = PROG[m.id] || {}, nu = Date.now();
  if (p.start && !p.klaar) return {bezig: true, tekst: 'Bezig sinds ' + klokTijd(p.start) + ' (' + duurTekst(nu - p.start) + ')'};
  if (p.klaar && nu - p.klaar < 12 * 3600000) return {klaar: true, net: nu - p.klaar < 2 * 3600000, tekst: 'Klaar om ' + klokTijd(p.klaar) + (p.start ? ' · duurde ' + duurTekst(p.klaar - p.start) : '')};
  return {tekst: 'Uit'};
}
// popup bij een tik op auto, zonnepanelen, wasmachine, droger, airco of thuisaccu
function infoHtml(k) {
  const s = LAATST || {}, w = s.waarden || {}, rij = (l, v) => v == null || v === '' ? '' : `<div class="ip-rij"><span>${l}</span><b>${v}</b></div>`;
  const kop = (ico, kl, t, sub) => `<div class="kaartrij">${icoon(ico, kl)}<div><b>${esc(t)}</b>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div></div>`;
  if (k === 'auto') {
    const l = autoLijst(s);
    if (!l.length) return kop('auto', '#8e8e93', 'Auto', s.auto && s.auto.fout ? s.auto.fout : 'Geen gegevens van de auto');
    return l.map(v => kop('auto', v.laadt ? '#30d158' : '#0a84ff', v.naam || 'Auto', v.laden_tekst) + rij('Accu', v.soc != null ? Math.round(v.soc) + ' %' : null)
      + rij('Bereik', v.bereik != null ? Math.round(v.bereik) + ' km' : null) + (v.laadt && v.vermogen ? rij('Laadvermogen', getal(v.vermogen, 1) + ' kW') : '')
      + (v.laadt && v.klaar ? rij('Vol om', klokTijd(v.klaar)) : '')).join('<hr>');
  }
  if (k === 'zon') return kop('zon', '#ffcc00', 'Zonnepanelen') + rij('Opbrengst nu', w.zon != null ? watt(w.zon) : null) + rij('Vandaag', vandaagKwh('se') != null ? kwh(vandaagKwh('se')) : null);
  if (k === 'was' || k === 'droog') {
    const m = wasMeter(k, s.meters), naam = k === 'was' ? 'Wasmachine' : 'Droger';
    if (!m) return kop('stekker', '#8e8e93', naam, 'Geen HomeWizard-stekker met deze naam');
    const st = programmaStand(m);
    return kop('stekker', st.bezig ? '#ff9f0a' : st.klaar ? '#30d158' : '#8e8e93', m.naam || naam, st.tekst) + rij('Verbruik nu', watt(m.w || 0)) + rij('Vandaag', vandaagKwh('m:' + m.id) != null ? kwh(vandaagKwh('m:' + m.id)) : null);
  }
  if (k === 'airco') {
    const m = (s.meters || []).find(x => x.soort === 'airco' || x.soort === 'warmtepomp');
    if (!m) return kop('airco', '#8e8e93', 'Airco', 'Geen meter');
    return kop('airco', (m.w || 0) > drempel(m) ? '#5ac8fa' : '#8e8e93', m.naam || 'Airco', (m.w || 0) > drempel(m) ? 'Aan' : 'Uit') + rij('Verbruik nu', watt(m.w || 0)) + rij('Vandaag', vandaagKwh('m:' + m.id) != null ? kwh(vandaagKwh('m:' + m.id)) : null);
  }
  if (k === 'accu') {
    const a = w.accu || 0;
    return kop('accu', '#34c759', 'Thuisbatterij', a > 5 ? 'Levert aan huis' : a < -5 ? 'Laadt' : 'In rust') + rij('Lading', w.accu_soc != null ? Math.round(w.accu_soc) + ' %' : null) + rij(a < -5 ? 'Laadt met' : 'Levert', Math.abs(a) > 5 ? watt(Math.abs(a)) : null);
  }
  return '';
}
let INFO = null;
function infoTonen(k, x, y) {
  let el = document.getElementById('infopop');
  if (!el) { el = document.createElement('div'); el.id = 'infopop'; el.className = 'kaart'; document.body.appendChild(el); }
  INFO = k; el.innerHTML = infoHtml(k); el.style.display = 'block';
  const b = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - b - 8, x - b / 2)) + 'px';
  el.style.top = Math.max(8, y - h - 14 < 8 ? y + 14 : y - h - 14) + 'px';
  clearTimeout(el._t); el._t = setTimeout(infoSluiten, 15000);
}
function infoSluiten() { const el = document.getElementById('infopop'); if (el) el.style.display = 'none'; INFO = null; }
document.addEventListener('click', e => {
  const t = e.target.closest && (e.target.closest('.infoklik') || e.target.closest('.autoklik'));
  if (t) { infoTonen(t.dataset.info || 'auto', e.clientX, e.clientY); return; }
  if (!(e.target.closest && e.target.closest('#infopop'))) infoSluiten();
}, true);
// kerstboom in de tekening: tik = stekker (HomeWizard/Tapo) of Hue-lamp met 'kerstboom' in de naam aan/uit; de lichtjes volgen
let KERST_LOKAAL = null;                                  // {aan, tot}: meteen tonen na een tik, tot de stand binnen is
function kerstDoel(s) {
  const st = (s.meters || []).find(m => /kerstboom/i.test(m.naam || '') && m.aan != null);
  if (st) return {soort: 'hw', id: st.id, aan: !!(st.ok && st.aan)};
  for (const k of ((s.hue || {}).kamers || [])) for (const l of k.lampen || [])
    if (/kerstboom/i.test(l.naam || '')) return {soort: 'hue', id: l.id, aan: !!l.aan && l.bereikbaar !== false};
  return null;
}
function kerstTekenen(s) {
  const e = document.querySelector('.eieren'); if (!e) return;
  const d = kerstDoel(s);
  let aan = d ? d.aan : true;
  if (KERST_LOKAAL && Date.now() < KERST_LOKAAL.tot) aan = KERST_LOKAAL.aan; else KERST_LOKAAL = null;
  e.classList.toggle('kerst-doel', !!d);
  e.classList.toggle('kerst-uit', !!d && !aan);
}
document.addEventListener('click', e => {
  if (!(e.target.closest && e.target.closest('.kerstklik'))) return;
  const d = LAATST && kerstDoel(LAATST); if (!d) return;
  const nu = KERST_LOKAAL ? KERST_LOKAAL.aan : d.aan;
  KERST_LOKAAL = {aan: !nu, tot: Date.now() + 15000};
  kerstTekenen(LAATST);
  const url = d.soort === 'hw' ? `/api/hw/${encodeURIComponent(d.id)}/schakel` : `/api/hue/lamp/${encodeURIComponent(d.id)}`;
  fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({aan: !nu})})
    .then(r => { if (!r.ok) throw 0; }).catch(() => { KERST_LOKAAL = null; kerstTekenen(LAATST); });
});
// wasmachine en droger (HomeWizard-stekkers, herkend aan de naam): trommel draait boven de drempel
function wasDraait(meters) {
  const e = document.querySelector('.eieren'); if (!e) return;
  // draait zolang het programma loopt (ook tijdens de stille pauzes tussendoor), niet alleen boven de drempel
  const bezig = re => meters.some(m => re.test(m.naam || '') && !/vaat/i.test(m.naam || '') && ((m.w || 0) > Math.max(5, +m.drempel || 0) || programmaStand(m).bezig));
  e.classList.toggle('was', bezig(/was|washer|washing/i));
  e.classList.toggle('droog', bezig(/droger|droog|dryer/i));
}
let GAS_STAND = null, GAS_LOOPT = 0;
function rookTekenen(w) {
  const e = document.querySelector('.eieren'); if (!e || w.gas == null) return;
  if (GAS_STAND != null && w.gas > GAS_STAND + 0.0005) GAS_LOOPT = Date.now();
  GAS_STAND = w.gas;
  e.classList.toggle('rook', Date.now() - GAS_LOOPT < 10 * 60000 || new URLSearchParams(location.search).get('rook') === 'aan');
}
function accuLampjes(w) {
  const e = document.querySelector('.eieren'); if (!e) return;
  const soc = w.accu_soc, laadt = (w.accu || 0) < -5;
  const n = soc == null ? 0 : soc >= 99 ? 4 : Math.max(soc > 0 ? 1 : 0, Math.ceil(soc / 25));
  e.querySelectorAll('.ei-accu .led').forEach((r, i) => {
    r.classList.toggle('aan', i < n);
    r.classList.toggle('laden', laadt && i === Math.min(3, n) && n < 4);
  });
}
function bijwerken(s) {
  const w = s.waarden;
  if (I18N.zet((s.uiterlijk || {}).taal)) { opbouw = ''; pgHtml = ''; tabsHtml = ''; }   // taal gewisseld: alles opnieuw opbouwen
  // na Bijwerken op de server: dit scherm laadt vanzelf de nieuwe versie (scripts en opmaak), ook als web-app op het beginscherm
  const mijnVersie = (document.querySelector('script[src*="app.js?v="]')?.src.match(/v=([\d.]+)/) || [])[1];
  if (s.versie && mijnVersie && s.versie !== mijnVersie && !DEMO && !sessionStorage.getItem('herladen-' + s.versie)) {
    sessionStorage.setItem('herladen-' + s.versie, '1'); location.reload(); return;
  }
  V = s.versie || V;
  METERS = s.meters || [];
  SCENEKEUZE = 'klassiek';   // Woning staat tijdelijk uit
  VOLGORDE = s.volgorde || {};
  SPELERS = volgordeToepassen('muziek', s.sonos || []);
  PLAATS = s.plaats || '';
  AUTO = (s.uiterlijk && s.uiterlijk.auto) || null;
  TEK = (s.uiterlijk && s.uiterlijk.tekening) || {};
  belControle(s); katControle(s);
  const hc = s.uiterlijk && s.uiterlijk.camera_hoofd, hcl = (s.cameras && s.cameras.lijst) || [];
  HOOFDCAM = hcl.find(c => c.id === hc) || null;                // aan/uit en plek: het onderdeel Camera in de lijst
  WEER_AAN = !s.bronnen || 'weer' in s.bronnen;
  WEERPLEK = ((s.uiterlijk || {}).weerplek) || 'auto';
  KLOKPLEK = ((s.uiterlijk || {}).klokplek) || 'vak';
  LAATST = s;
  tabsTekenen(s);
  NIEUWS_AAN = !!(s.nieuws && s.nieuws.status !== 'uit'); MELD_POPUP = (s.uiterlijk || {}).melding_popup === true;
  const sleutel = NIEUWS_AAN + PAGINA + s.tegels.join(',') + V + SCENEKEUZE + JSON.stringify(AUTO) + JSON.stringify(TEK) + JSON.stringify(((s.uiterlijk || {}).meter || {}).kleuren || {}) + heeftAccu() + SNEEUW() + METERS.map(m => m.id + m.naam + m.soort).join(',') + SPELERS.length + WEER_AAN + WEERPLEK + KLOKPLEK + agendaAan() + ((s.uiterlijk || {}).agendavolgorde || '') + (HOOFDCAM ? HOOFDCAM.id + HOOFDCAM.naam : '');
  if (sleutel !== opbouw) { opbouw = sleutel; opbouwen(s.tegels); }
  weerTekenen(s.weer); sonosTekenen(); klokTekenen();

  // achtergrond en kop
  // thema (licht overdag, donker na zonsondergang) en achtergrond uit de instellingen
  const u = s.uiterlijk || {};
  const licht = u.thema === 'licht' || (u.thema !== 'donker' && s.dag);
  document.body.className = (licht ? 'licht' : 'donker') + (u.tablet ? ' tablet' : '');
  const bg = u.achtergrond || 'kleur', b = $('#behang');
  b.className = 'behang bg-' + bg + (bg === 'eigen' && u.vaag ? ' vaag' : '');
  const foto = bg === 'eigen' ? `url("/achtergrond?v=${u.versie || 0}")` : '';
  if (b.style.backgroundImage !== foto) b.style.backgroundImage = foto;
  // iPad-webapp: onderin een strook buiten de pagina (fout in iPadOS) – die krijgt de kleur van de onderkant van de achtergrond
  { const kl = (getComputedStyle(b).backgroundImage.match(/rgba?\([^)]+\)/g) || []).pop(), ach = getComputedStyle(b, '::after').backgroundColor;
    let k = verloopOnder(b) || (kl ? kl.match(/[\d.]+/g).slice(0, 3).map(Number) : [27, 21, 48]);
    const a = (ach.match(/[\d.]+/g) || []).map(Number); if (a.length === 4 && a[3] > 0) k = k.map((v, i) => Math.round(v * (1 - a[3]) + a[i] * a[3]));
    const bk = (getComputedStyle(b).backgroundColor.match(/[\d.]+/g) || []).map(Number); if (bk.length === 3) k = bk.map((v, i) => a.length === 4 && a[3] > 0 ? Math.round(v * (1 - a[3]) + a[i] * a[3]) : v);   // effen kleur onder de vlekken (bv. Kleur)
    RANDKLEUR = k; RANDBEELD = bg === 'eigen' ? '' : getComputedStyle(b).backgroundImage; RANDLAAG = a.length === 4 && a[3] > 0 ? ach : ''; randZetten(); }
  $('#naam').textContent = s.naam;
  const tw = document.querySelector('.kop .rondknop');      // stipje: nieuwe versie beschikbaar
  if (tw) { tw.classList.toggle('update', !!s.update); tw.title = s.update ? 'Instellingen · nieuwe versie ' + s.update : 'Instellingen'; }
  const d = new Date();
  const tijd = '';   // de tijd staat in de klok-kaart
  $('#datum').textContent = datumTekst(d) + tijd;

  // scène
  const sc = document.querySelector('.scene');
  if (sc) {
    if (sc.querySelector('img.dag')) {
      sc.querySelector('.dag').style.display = s.dag ? '' : 'none';
      sc.querySelector('.nacht').style.display = s.dag ? 'none' : '';
    }
    sc.classList.toggle('nacht', !s.dag);
    const laadt = METERS.some(m => m.soort === 'auto' && m.ok && (m.w || 0) > drempel(m));
    const koelt = METERS.some(m => (m.soort === 'airco' || m.soort === 'warmtepomp') && m.ok && (m.w || 0) > drempel(m));
    sc.classList.toggle('bu-aan', koelt);
    // accu en net: de accu regelt het net rond 0 W, dus kleine stromen (< 40 W) tellen niet en een lijn
    // wisselt pas als de nieuwe richting 20 s aanhoudt (anders springen de lijntjes steeds heen en weer)
    const aan = flowDemping({'auto': laadt, 'airco': koelt, 'zon': (w.zon || 0) > 5, 'accu-uit': (w.accu || 0) > 40, 'accu-in': (w.accu || 0) < -40,
                 'net-in': (w.net || 0) > 40, 'net-uit': (w.net || 0) < -40});
    sc.querySelectorAll('.flow').forEach(f => f.classList.toggle('aan', !!aan[f.dataset.f]));
    // Instellingen → Stroom in de tekening: lijntjes (lengte naar het vermogen) in plaats van bolletjes
    const lijntjes = ((s.uiterlijk || {}).stroomstijl) === 'lijntjes';
    sc.classList.toggle('lijntjes', lijntjes);
    if (lijntjes) {
      const meterW = soort => METERS.filter(m => m.soort === soort && m.ok).reduce((a, m) => a + (m.w || 0), 0);
      const vermogen = {zon: w.zon, 'accu-uit': w.accu, 'accu-in': w.accu, 'net-in': w.net, 'net-uit': w.net,
                        auto: meterW('auto'), airco: meterW('airco') + meterW('warmtepomp')};
      // streepjes van vaste lengte; meer vermogen = dichter op elkaar. Vijf standen, en alleen bij een andere stand
      // aanpassen: elke wijziging laat de animatie opnieuw beginnen, met kleine schommelingen zou hij steeds verspringen.
      const NIVEAU = [[0, 32], [400, 21], [1000, 14], [2000, 9.5], [3500, 6]];                     // [vanaf W, ruimte tussen streepjes]
      sc.querySelectorAll('.flow').forEach(f => {
        const W = Math.abs(vermogen[f.dataset.f] || 0), n = NIVEAU.filter(([v]) => W >= v).length - 1;
        const c = f.dataset.niveau == null ? null : +f.dataset.niveau;
        if (c === n) return;
        if (c != null && W >= NIVEAU[c][0] * .85 && (!NIVEAU[c + 1] || W < NIVEAU[c + 1][0] * 1.15)) return;   // speling rond de grens
        f.dataset.niveau = n;
        const st = f.querySelector('.stip'), gat = NIVEAU[n][1], p = 7 + gat;
        st.style.strokeDasharray = `7 ${gat}`; st.style.setProperty('--p', p); st.style.animationName = 'stroomlijn' + n;   // vaste keyframes per stand
        st.style.animationDuration = (p / 15).toFixed(2) + 's';                                     // zelfde snelheid als de bolletjes
      });
    } else sc.querySelectorAll('.flow[data-niveau]').forEach(f => {          // terug naar bolletjes: eigen stijl van de lijntjes weg
      delete f.dataset.niveau; const st = f.querySelector('.stip'); st.style.animationName = st.style.strokeDasharray = st.style.animationDuration = '';
    });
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
    const aanw = m.ok && (m.w || 0) > drempel(m), woord = (SOORT[m.soort] || SOORT.stekker)[2];
    zet('m-' + m.id, !m.ok ? 'Niet bereikbaar' : aanw ? `${woord} · ${watt(m.w)}` : `Uit · ${getal(m.kwh, 0)} kWh`, aanw);
  }
  paginaTekenen(s);
  neerslagTekenen(s);
  lichtTekenen(s);
  accuLampjes(s.waarden || {}); rookTekenen(s.waarden || {});
  wasDraait(s.meters || []); kerstTekenen(s);
  programmaBijwerken(s.meters || []);
  { const e = document.querySelector('.eieren'); if (e) e.classList.toggle('tv', tvAan()); }
  { const e = document.querySelector('.eieren'); if (e) for (const k of Object.keys(WASNAAM)) { const m = wasMeter(k, s.meters); const ps = m ? programmaStand(m) : {}; e.classList.toggle(k + '-klaar', !!ps.net); e.classList.toggle(k + '-bezig', !!ps.bezig); } }
  if (INFO) { const el = document.getElementById('infopop'); if (el) el.innerHTML = infoHtml(INFO); }
  meldingenTekenen(s);
  histHalen();
  autoBadge(s);
  autoThuis(s);
  scenesTekenen(s);
  meterTekenen(s);
}

// ── verbruiksmeter onder de tekening: balk of cirkels (Instellingen → Verbruiksmeter) ──
// paars = verbruik van het net, blauw = uit de accu, groen = teruglevering; gas rood, water lichtblauw
const MKLEUR = {net: '#bf5af2', terug: '#30d158', accu: '#0a84ff', zelf: '#30d158', gas: '#ff5eb8', water: '#64d2ff'};   // standaard; zelf te kiezen bij Verbruiksmeter
const meterKleur = k => ((LAATST && meterCfg(LAATST).kleuren) || {})[k] || MKLEUR[k];
const ZELFPERIODE = {dag: 'vandaag', week: 'deze week', maand: 'deze maand', jaar: 'dit jaar'};
// zelfvoorzienend: deel van het verbruik van nu dat niet van het net komt (zon en accu)
const zelfPct = w => w.huis == null || w.net == null ? null : w.huis <= 5 ? 100 : Math.round(Math.max(0, Math.min(1, 1 - Math.max(0, w.net) / w.huis)) * 100);
const RING_C = 2 * Math.PI * 42;
const meterCfg = s => ({stijl: 'balk', max_w: 8000, net: true, accu: true, gas: true, water: true, zelf: false, zelf_periode: 'nu', kleuren: {}, gas_max: 5, water_max: 500,
  ...((s.uiterlijk || {}).meter || {})});
function kwKort(w) { return w >= 1000 ? getal(w / 1000, 1) + ' kW' : Math.round(w) + ' W'; }
function meterTekenen(s) {
  const el = document.getElementById('meterblok'); if (!el) return;
  const c = meterCfg(s), w = s.waarden || {}, p1 = s.p1 || {};
  if (c.stijl === 'uit') { el.innerHTML = ''; el.dataset.sl = ''; return; }
  const max = Math.max(500, +c.max_w || 8000), net = w.net, accu = c.accu && (w.accu || 0) > 5 ? w.accu : 0, terug = (net || 0) < -5;
  // gas en water vandaag (uit de historie); alleen wat aan staat en waarvoor gegevens zijn
  const water = (p1.extern || []).find(x => x.type === 'water_meter');
  if ((c.gas && w.gas != null) || (c.water && water)) histHalen();
  const gasV = vandaagKwh('gas'), waterV = vandaagKwh('water');
  // kleuren (eigen keuze of standaard) als CSS-variabelen voor balken en tekst
  const K = k => (c.kleuren || {})[k] || MKLEUR[k];
  for (const k of Object.keys(MKLEUR)) el.style.setProperty('--mk-' + k, K(k));
  // zelfvoorzienend: nu (vermogen) of over een periode (meterstanden)
  const zp = ZELFPERIODE[c.zelf_periode] ? c.zelf_periode : 'nu', zs = zp === 'nu' ? null : (s.zelf || {})[zp];
  const zelfW = !c.zelf ? null : zp === 'nu' ? zelfPct(w) : zs ? zs.pct : null;
  const zelfNaam = 'Zelfvoorzienend' + (zp === 'nu' ? '' : ' · ' + ZELFPERIODE[zp]);
  const zelfSinds = zs && !zs.volledig ? 'Sinds ' + new Date(zs.vanaf).toLocaleDateString(I18N.taal === 'en' ? 'en-GB' : 'nl-NL', {day: 'numeric', month: 'short'}) : '';
  if (c.stijl === 'balk') {
    // één lijn per onderdeel: stroom (net + accu, of teruglevering), gas vandaag, water vandaag
    const zelf = zelfW;
    const lijnen = [c.net && net != null && 'stroom', zelf != null && 'zelf', c.gas && w.gas != null && 'gas', c.water && water && 'water'].filter(Boolean);
    const sl = 'b:' + lijnen.join(',') + zp;
    const lijn = (id, naam, eind) => `<div class="vm-lijn ${id}" data-l="${id}"><div class="vm-kop"><span class="vm-label">${naam}</span><b class="vm-w">–</b></div>
      <div class="vm-baan">${id === 'stroom' ? '<i class="vm-net"></i><i class="vm-accu"></i>' : `<i class="vm-${id}"></i>`}</div>
      <div class="vm-schaal"><span>0</span><span class="vm-half"></span><span class="vm-max">${eind}</span></div>${id === 'stroom' ? '<div class="vm-uitleg sub"></div>' : ''}</div>`;
    if (el.dataset.sl !== sl) {
      el.dataset.sl = sl;
      el.innerHTML = !lijnen.length ? '' : `<div class="kaart vmeter lijnen">${lijnen.map(id => lijn(id,
        {stroom: 'Verbruik', zelf: zelfNaam, gas: 'Gas vandaag', water: 'Water vandaag'}[id], '')).join('')}</div>`;
    }
    const zet = (id, frac, tekst, half, vol) => {
      const l = el.querySelector(`[data-l="${id}"]`); if (!l) return null;
      l.querySelector('.vm-w').textContent = tekst;
      l.querySelector('.vm-half').textContent = half; l.querySelector('.vm-max').textContent = vol;
      if (id !== 'stroom') l.querySelector('.vm-' + id).style.width = (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%';
      return l;
    };
    const l = zet('stroom', 0, '', kwKort(max / 2), kwKort(max));
    if (l) {
      const afname = terug ? 0 : Math.max(0, net || 0), pct = v => Math.min(100, v / max * 100).toFixed(1) + '%';
      l.classList.toggle('terug', terug);
      l.querySelector('.vm-label').textContent = terug ? 'Teruglevering' : 'Verbruik';
      l.querySelector('.vm-w').textContent = watt(terug ? -net : afname + accu);
      l.querySelector('.vm-net').style.width = pct(terug ? -net : afname);
      l.querySelector('.vm-accu').style.width = terug ? '0%' : pct(Math.min(accu, Math.max(0, max - afname)));
      l.querySelector('.vm-uitleg').textContent = !terug && accu ? `Net ${watt(afname)} · Accu ${watt(accu)}` : '';
    }
    if (zelf != null) { const zl = zet('zelf', zelf / 100, zelf + ' %', '50 %', '100 %'); if (zl) zl.title = zelfSinds; }
    const gmax = +c.gas_max || 5, wmax = +c.water_max || 500;
    zet('gas', (gasV || 0) / gmax, gasV == null ? '–' : getal(gasV, 2) + ' m³', getal(gmax / 2, 1) + ' m³', getal(gmax, 1) + ' m³');
    zet('water', ((waterV || 0) * 1000) / wmax, waterV == null ? '–' : Math.round(waterV * 1000) + ' L', Math.round(wmax / 2) + ' L', Math.round(wmax) + ' L');
    return;
  }
  // cirkels
  const ringen = [
    c.net && net != null && ['net', terug ? 'Teruglevering' : 'Verbruik', terug ? K('terug') : K('net'), Math.abs(net) / max,
      ...(Math.abs(net) >= 1000 ? [getal(Math.abs(net) / 1000, 1), 'kW'] : [Math.round(Math.abs(net)), 'W'])],
    c.accu && w.accu_soc != null && ['accu', 'Accu', K('accu'), w.accu_soc / 100, Math.round(w.accu_soc), '%'],
    zelfW != null && ['zelf', 'Zelfvoorzienend', K('zelf'), zelfW / 100, zelfW, '%'],
    c.gas && w.gas != null && ['gas', 'Gas', K('gas'), (gasV || 0) / (+c.gas_max || 5), gasV == null ? '–' : getal(gasV, 2), 'm³'],
    c.water && water && ['water', 'Water', K('water'), ((waterV || 0) * 1000) / (+c.water_max || 500), waterV == null ? '–' : Math.round(waterV * 1000), 'L'],
  ].filter(Boolean);
  const sl = 'c:' + ringen.map(r => r[0]).join(',') + zp;
  if (el.dataset.sl !== sl) {
    el.dataset.sl = sl;
    el.innerHTML = !ringen.length ? '' : `<div class="kaart vmeter ringen">${ringen.map(([id]) => `<div class="ring" data-r="${id}">
      <svg viewBox="0 0 100 100"><circle class="spoor" cx="50" cy="50" r="42"/><circle class="boog" cx="50" cy="50" r="42" stroke-dasharray="${RING_C.toFixed(1)}" stroke-dashoffset="${RING_C.toFixed(1)}"/></svg>
      <div class="ring-tekst"><b></b><span></span></div><div class="ring-naam"></div></div>`).join('')}</div>`;
  }
  for (const [id, naam, kleur, frac, waarde, eenheid] of ringen) {
    const r = el.querySelector(`[data-r="${id}"]`); if (!r) continue;
    r.style.setProperty('--kl', kleur);
    r.querySelector('.boog').style.strokeDashoffset = (RING_C * (1 - Math.max(0, Math.min(1, frac || 0)))).toFixed(1);
    r.querySelector('.ring-tekst b').textContent = waarde; r.querySelector('.ring-tekst span').textContent = eenheid;
    r.querySelector('.ring-naam').textContent = naam; r.title = id === 'zelf' ? [zelfNaam, zelfSinds].filter(Boolean).join(' · ') : id === 'gas' || id === 'water' ? naam + ' vandaag' : '';
  }
  ringMaat();
}

// ?demo=1 (of ?demo=nacht): voorbeeldwaarden, handig om de opmaak te bekijken zonder bronnen
const DEMO = new URLSearchParams(location.search).get("demo");
function demo() {
  const t = Date.now() / 4000, zon = 420 + 60 * Math.sin(t);
  return {naam: "Thuis", dag: DEMO !== "nacht", versie: "demo", uiterlijk: {thema: "auto", tablet: new URLSearchParams(location.search).has("tablet"), achtergrond: new URLSearchParams(location.search).get("bg") || "kleur", scene: new URLSearchParams(location.search).get("scene") || "klassiek", auto: {type: new URLSearchParams(location.search).get("auto") || "enyaq", kleur: "#" + (new URLSearchParams(location.search).get("kleur") || "6e7378")}}, tegels: ["scene", "energie", "accu", "apparaten", "klok", "agenda", "weer", "meldingen", "sonos"],
    weer: {temp: 6.2, code: DEMO === "nacht" ? 0 : 2, dag: DEMO !== "nacht", bft: 4, dagen: [{datum: "2026-12-11", code: 61, max: 7, min: 3}, {datum: "2026-12-12", code: 3, max: 6, min: 2}, {datum: "2026-12-13", code: 2, max: 5, min: 0}, {datum: "2026-12-14", code: 0, max: 4, min: -1}]},
    sonos: [{id: "w", naam: "Woonkamer", ok: true, speelt: true, volume: 35, titel: "Bohemian Rhapsody", artiest: "Queen", zender: "NPO Radio 2"}, {id: "t", naam: "Tuin", ok: true, speelt: false, volume: 20}, {id: "b", naam: "Badkamer", ok: true, speelt: false, volume: 25}],
    meters: [{id: "a", naam: "Laadpaal", soort: "auto", ok: true, w: DEMO === "nacht" ? 7400 : 0, kwh: 4229, type: "HWE-KWH1", product: "kWh Meter", data: {active_voltage_v: 231, active_current_a: 0.1, total_power_export_kwh: 0}}, {id: "b", naam: "Airco", soort: "airco", ok: true, w: 820, kwh: 1520, type: "SDM230-wifi", product: "kWh Meter", data: {active_voltage_v: 229, active_current_a: 3.6}},
      {id: "s1", naam: "Kerstboom", soort: "stekker", ok: true, w: 42, kwh: 12, type: "HWE-SKT", aan: true}, {id: "s2", naam: "Wasmachine", soort: "stekker", ok: true, w: 0, kwh: 210, type: "HWE-SKT", aan: false}, {id: "s3", naam: "Vriezer", soort: "stekker", ok: true, w: 88, kwh: 340, type: "HWE-SKT", aan: true, slot: true}],
    p1: {active_power_w: 412, active_tariff: 2, montly_power_peak_w: 6830, total_power_import_kwh: 888.8, total_power_import_t1_kwh: 412.1, total_power_import_t2_kwh: 476.7, total_power_export_kwh: 91.4, total_power_export_t1_kwh: 30.2, total_power_export_t2_kwh: 61.2, total_gas_m3: 292.076, wifi_strength: 86, active_power_l1_w: 210, active_power_l2_w: 96, active_power_l3_w: 106, active_voltage_l1_v: 231, active_voltage_l2_v: 229, active_voltage_l3_v: 232, active_current_l1_a: 1.1, active_current_l2_a: 0.6, active_current_l3_a: 0.5},
    anker: {accu_soc: 72, zon: 180, accu_uit: 240, accu: -150, apparaat: "Solarbank 2 E1600 Pro"},
    solaredge: {zon: 3120, zon_dc: 3290, zon_kwh: 35930, omvormers: [{host: "192.168.2.58", w: 1580, kwh: 18120, temp: 38, status: "levert"}, {host: "192.168.2.64", w: 1540, kwh: 17810, temp: 36, status: "levert"}]},
    hue: {status: "ok", aantal: 6, aan: 3, kamers: [{id: "1", naam: "Woonkamer", aan: true, bri: 180, lampen: [{id: "1", naam: "Plafond", aan: true, bri: 180, bereikbaar: true, modus: "ct", ct: 366, dimbaar: true}, {id: "2", naam: "Leeslamp", aan: true, bri: 120, bereikbaar: true, modus: "xy", xy: [0.52, 0.41], dimbaar: true}, {id: "3", naam: "Lightstrip", aan: true, bri: 254, bereikbaar: true, modus: "xy", xy: [0.17, 0.08], dimbaar: true}]}, {id: "2", naam: "Slaapkamer", aan: false, bri: 100, lampen: [{id: "4", naam: "Bedlamp", aan: false, bri: 100, bereikbaar: true, dimbaar: true}, {id: "5", naam: "Plafond", aan: false, bereikbaar: false, dimbaar: true}]}]},
    tado: {status: "ok", zones: [{id: "1", naam: "Woonkamer", type: "HEATING", temp: 20.4, vocht: 52, aan: true, doel: 20.5, verwarmt: 34, handmatig: false, open_raam: false, online: true}, {id: "2", naam: "Slaapkamer", type: "HEATING", temp: 17.1, vocht: 58, aan: true, doel: 16, verwarmt: 0, handmatig: true, open_raam: false, online: true}, {id: "3", naam: "Badkamer", type: "HEATING", temp: 21.8, vocht: 71, aan: false, doel: null, verwarmt: 0, handmatig: true, open_raam: false, online: true}]},
    adax: {status: "ok", kamers: [{id: "11", naam: "Zolder", temp: 16.4, doel: 18, aan: true, apparaten: 1, kwh: 312.4}]},
    bronnen: {homewizard: {ok: true}, anker: {ok: true}, weer: {ok: true}}, waarden: DEMO === "nacht"
      ? {net: 180, zon: 0, accu: 390, accu_uit: 390, accu_soc: 64, huis: 570, gas: 2104.31, import_kwh: 8123.4, export_kwh: 2310.9}
      : {net: -120, zon, accu: -150, accu_uit: zon - 150, accu_soc: 72, huis: zon - 270, gas: 2104.31, import_kwh: 8123.4, export_kwh: 2310.9}};
}

async function verversen() {
  if (DEMO) return bijwerken(demo());
  try {
    const r = await fetch('/api/state', {cache: 'no-store'});
    bijwerken(await r.json());
  } catch (e) { $("#datum").textContent = "Geen verbinding met het paneel"; }
}
verversen();
setInterval(verversen, 3000);

// ── scherm aan houden zolang het dashboard open is (Wake Lock; op de iPad vanaf iPadOS 16.4, ook als web-app) ──
let WAAK = null;
async function wakkerHouden() {
  if (!('wakeLock' in navigator) || document.visibilityState !== 'visible' || DEMO) return;
  try { WAAK = await navigator.wakeLock.request('screen'); WAAK.addEventListener('release', () => { WAAK = null; }); } catch (e) { /* niet toegestaan of niet ondersteund */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !WAAK) wakkerHouden(); });
document.addEventListener('pointerdown', () => { if (!WAAK) wakkerHouden(); }, {passive: true});   // sommige browsers willen eerst een tik
wakkerHouden();
// ── Hue: venster per lamp (helderheid, kleur als de lamp dat kan, wittint) ──
const HUE_KLEUREN = [['rood', 0], ['oranje', 28], ['geel', 50], ['groen', 120], ['cyaan', 185], ['blauw', 230], ['paars', 275], ['roze', 320]];
function hoekNaarXy(h) {                                   // tint (0-360) → CIE xy voor Hue (volle verzadiging)
  const f = n => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); };
  const lin = v => v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
  const [r, g, b] = [f(5), f(3), f(1)].map(lin);
  const X = r * 0.664511 + g * 0.154324 + b * 0.162028, Y = r * 0.283881 + g * 0.668433 + b * 0.047685, Z = r * 0.000088 + g * 0.072310 + b * 0.986039;
  const s = X + Y + Z || 1; return [+(X / s).toFixed(4), +(Y / s).toFixed(4)];
}
function xyNaarHoek(xy) {                                  // benadering: via de getoonde kleur terug naar een tint
  const m = (lampKleur({xy}) || '').match(/\d+/g); if (!m) return 0;
  const [r, g, b] = m.slice(0, 3).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}
function huePopup(id, groep = false) {
  let l;
  if (groep) {                                              // hele kamer: kleur/wit als minstens één lamp het kan
    const k = (LAATST.hue && LAATST.hue.kamers || []).find(x => x.id === id); if (!k) return;
    const ls = k.lampen.filter(x => x.bereikbaar !== false), aanL = ls.filter(x => x.aan), vb = aanL.find(x => x.xy || x.ct) || aanL[0] || ls[0] || {};
    l = {naam: k.naam, aan: !!k.aan, bri: k.bri || vb.bri, dimbaar: ls.some(x => x.dimbaar), xy: (ls.find(x => x.xy) || {}).xy && (vb.xy || ls.find(x => x.xy).xy),
         ct: (ls.find(x => x.ct) || {}).ct && (vb.ct || 370), modus: vb.modus};
  } else {
    l = hueIndelen(LAATST.hue || {}, hueInd(LAATST)).flatMap(k => k.lampen).find(x => x.id === id); if (!l) return;
  }
  const url = `/api/hue/${groep ? 'groep' : 'lamp'}/${encodeURIComponent(id)}`;
  const kleur = !!l.xy, wit = !!l.ct, dim = l.dimbaar !== false;
  let aan = !!l.aan, timer = null;
  const stuur = body => { clearTimeout(timer); timer = setTimeout(() => post(url, body), 120); bezig = Date.now(); };
  const d = document.createElement('div'); d.id = 'favkeuze';
  const hoek = l.xy ? xyNaarHoek(l.xy) : 0;
  d.innerHTML = `<div class="fk-doos hp-doos" role="dialog" aria-label="${esc(l.naam)}">
    <div class="hp-kop"><i class="hp-stip" style="--lk:${aan ? lampKleur(l) : '#555'}"></i><b>${esc(l.naam)}</b>
      <button type="button" class="schakelaar${aan ? ' aan' : ''}" data-hp="aan" aria-label="Aan of uit"><i></i></button></div>
    ${dim ? `<div class="hp-blok"><span>Helderheid <em data-hp-pct>${briPct(l.bri || 254)}%</em></span>
      <input type="range" class="hp-bri" min="1" max="254" value="${l.bri || 254}" data-hp="bri" style="--v:${briPct(l.bri || 254)}%"></div>` : ''}
    ${kleur ? `<div class="hp-blok"><span>Kleur</span>
      <div class="hp-stalen">${HUE_KLEUREN.map(([n, h]) => `<button type="button" class="hp-staal" data-hp-hoek="${h}" style="background:hsl(${h} 100% 50%)" aria-label="${n}"></button>`).join('')}</div>
      <input type="range" class="hp-tint" min="0" max="359" value="${hoek}" data-hp="tint" aria-label="Kleurtint"></div>` : ''}
    ${wit ? `<div class="hp-blok"><span>Wit</span>
      <div class="hp-stalen">${[['koel', 160, '#dfe9ff'], ['daglicht', 250, '#fff4e0'], ['warm', 370, '#ffd29a'], ['kaarslicht', 480, '#ffb04a']].map(([n, c, k]) =>
        `<button type="button" class="hp-staal wit" data-hp-ct="${c}" style="background:${k}" aria-label="${n}"><small>${n}</small></button>`).join('')}</div>
      <input type="range" class="hp-ct" min="153" max="500" value="${l.ct || 370}" data-hp="ct" aria-label="Wittint"></div>` : ''}
    <button type="button" class="kp-annuleer" data-fkuit>Klaar</button></div>`;
  const stip = d.querySelector('.hp-stip'), zetStip = c => { stip.style.setProperty('--lk', c); };
  d.addEventListener('input', e => {
    const r = e.target, a = r.dataset.hp;
    if (a === 'bri') { r.style.setProperty('--v', briPct(+r.value) + '%'); d.querySelector('[data-hp-pct]').textContent = briPct(+r.value) + '%'; stuur({bri: +r.value}); }
    if (a === 'tint') { zetStip(`hsl(${r.value} 100% 50%)`); stuur({xy: hoekNaarXy(+r.value)}); }
    if (a === 'ct') { zetStip(lampKleur({modus: 'ct', ct: +r.value})); stuur({ct: +r.value}); }
    if (a !== 'bri' && !aan) { aan = true; d.querySelector('[data-hp=aan]').classList.add('aan'); }
  });
  d.onclick = e => {
    if (e.target === d || e.target.closest('[data-fkuit]')) { d.remove(); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.hp === 'aan') { aan = !aan; b.classList.toggle('aan', aan); clearTimeout(timer); post(url, {aan}); zetStip(aan ? lampKleur(l) : '#555'); }
    else if (b.dataset.hpHoek != null) { const h = +b.dataset.hpHoek; d.querySelector('.hp-tint').value = h; zetStip(`hsl(${h} 100% 50%)`); stuur({xy: hoekNaarXy(h)}); }
    else if (b.dataset.hpCt != null) { const c = +b.dataset.hpCt; d.querySelector('.hp-ct').value = c; zetStip(lampKleur({modus: 'ct', ct: c})); stuur({ct: c}); }
    if ((b.dataset.hpHoek != null || b.dataset.hpCt != null) && !aan) { aan = true; d.querySelector('[data-hp=aan]').classList.add('aan'); }
  };
  document.body.appendChild(d);
}