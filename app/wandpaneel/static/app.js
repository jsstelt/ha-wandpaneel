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
    'accu-uit': ['M604 280V270H456', '#35a7ff'],
    'accu-in':  ['M456 270H604V280', '#35a7ff'],
    'net-in':   ['M690 340V355H452Q440 355 440 343V296', '#3ddc4a'],
    'net-uit':  ['M440 296V343Q440 355 452 355H690V340', '#c158ff'],
    'auto':     ['M440 296V343Q440 355 428 355H264Q252 355 252 343V337', '#2ee6c8'],
  },
  woning: {
    'zon':      ['M175 80L330 150M390 168V237', '#ffd54f'],
    'accu-uit': ['M580 282V250H403', '#35a7ff'],
    'accu-in':  ['M403 250H580V282', '#35a7ff'],
    'net-in':   ['M800 340H400Q390 340 390 330V263', '#3ddc4a'],
    'net-uit':  ['M390 263V330Q390 340 400 340H800', '#c158ff'],
    'auto':     ['M390 263V330Q390 340 380 340H322', '#2ee6c8'],
    'airco':    ['M377 250H310', '#5ac8fa'],
  },
};

// auto op een oprit met laadpaal: alleen in beeld als er een meter van de soort "auto" (laadpaal) is.
// Drie eigen silhouetten (geen merktekens): suv (lange elektrische crossover), bus (bestelbus) en hatchback.
function mengKleur(hex, doel, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = p(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#6e7378'), b = p(doel);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const wiel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#16181c"/>
  <circle cx="${x}" cy="${y}" r="${r * .64}" fill="url(#a-velg)"/>
  <g stroke="#6b737d" stroke-width="1.6" stroke-linecap="round">${[0, 72, 144, 216, 288].map(h =>
    `<path d="M${x} ${y}l${(Math.sin(h * Math.PI / 180) * r * .58).toFixed(2)} ${(-Math.cos(h * Math.PI / 180) * r * .58).toFixed(2)}"/>`).join('')}</g>
  <circle cx="${x}" cy="${y}" r="${r * .17}" fill="#4a515b"/>`;
const AUTOS = {
  suv: () => `
  <ellipse cx="176" cy="344" rx="76" ry="3.5" fill="#000" opacity=".32"/>
  <path d="M104 325V306Q104 299 111 297L126 293Q138 280 152 277L196 276Q208 276 216 283L228 294L238 297Q245 299 245 308V325Q245 331 238 331H110Q104 331 104 325Z" fill="url(#a-lak)"/>
  <path d="M104 318H245V325Q245 331 238 331H110Q104 331 104 325Z" fill="#25282d"/>
  <path d="M131 293Q140 284 150 282L152 293Z" fill="url(#a-ruit)"/>
  <path d="M156 293V281L178 280V293Z" fill="url(#a-ruit)"/>
  <path d="M182 280H195Q204 280 210 286L218 293H182Z" fill="url(#a-ruit)"/>
  <path d="M160 293L170 281H175L165 293Z" fill="#fff" opacity=".14"/>
  <path d="M150 276.5H200" stroke="#2a2d33" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M112 303H240" stroke="#fff" stroke-opacity=".2" stroke-width="1.2"/>
  <path d="M180 294V318M154 294Q153 306 155 318" stroke="#1d2024" stroke-opacity=".5" stroke-width="1"/>
  <path d="M161 300h8M190 300h8" stroke="#1d2024" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M213 290l7-1.5v5h-7z" fill="url(#a-lak)" stroke="#1d2024" stroke-opacity=".4" stroke-width=".8"/>
  <path d="M233 299L245 301V305L235 304Z" fill="#eaf4ff"/><path d="M236 306.5H245" stroke="#9fb4c8" stroke-width="1"/>
  <path d="M104 301H112L111 306H104Z" fill="#c93434"/><path d="M104 302.5H111" stroke="#ff8a8a" stroke-width=".8"/>
  <path d="M114 331A18 18 0 0 1 150 331M200 331A18 18 0 0 1 236 331" fill="none" stroke="#25282d" stroke-width="5"/>
  ${wiel(132, 331, 14)}${wiel(218, 331, 14)}`,
  bus: () => `
  <ellipse cx="172" cy="344" rx="78" ry="3.5" fill="#000" opacity=".32"/>
  <path d="M100 325V266Q100 259 107 259H206Q214 259 218 266L232 293Q244 296 244 306V325Q244 331 238 331H106Q100 331 100 325Z" fill="url(#a-lak)"/>
  <path d="M100 318H244V325Q244 331 238 331H106Q100 331 100 325Z" fill="#25282d"/>
  <path d="M106 266H149V289H106Z" fill="url(#a-ruit)"/>
  <path d="M155 266H186V289H155Z" fill="url(#a-ruit)"/>
  <path d="M191 266H209Q214 266 216 270L226 289H191Z" fill="url(#a-ruit)"/>
  <path d="M196 289L208 266H213L201 289Z" fill="#fff" opacity=".14"/>
  <path d="M152 263V318M188 263V318M153 292H187" stroke="#1d2024" stroke-opacity=".45" stroke-width="1"/>
  <path d="M104 296H240" stroke="#fff" stroke-opacity=".18" stroke-width="1.2"/>
  <path d="M157 300h7M196 300h7" stroke="#1d2024" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M218 282l7-1.5v6h-7z" fill="url(#a-lak)" stroke="#1d2024" stroke-opacity=".4" stroke-width=".8"/>
  <path d="M232 294L244 297V302L234 301Z" fill="#eaf4ff"/>
  <path d="M236 304H244V313H236Z" fill="#1d2024"/><path d="M237 307H244M237 310H244" stroke="#4b525d" stroke-width="1"/>
  <rect x="100" y="268" width="4" height="22" rx="1.5" fill="#c93434"/>
  <path d="M112 331A17 17 0 0 1 146 331M196 331A17 17 0 0 1 230 331" fill="none" stroke="#25282d" stroke-width="5"/>
  ${wiel(129, 331, 13.5)}${wiel(213, 331, 13.5)}`,
  hatchback: () => `
  <ellipse cx="175" cy="343" rx="68" ry="3.5" fill="#000" opacity=".3"/>
  <path d="M112 324V311Q112 303 120 301L140 297L158 284Q164 280 172 280H204Q213 280 219 286L230 297Q238 299 238 307V324Q238 330 232 330H118Q112 330 112 324Z" fill="url(#a-lak)"/>
  <path d="M112 319H238V324Q238 330 232 330H118Q112 330 112 324Z" fill="#25282d"/>
  <path d="M150 297L162 286Q165 284 169 284H184V297Z" fill="url(#a-ruit)"/>
  <path d="M188 284H203Q209 284 213 288L221 297H188Z" fill="url(#a-ruit)"/>
  <path d="M120 302H236" stroke="#fff" stroke-opacity=".2" stroke-width="1.2"/>
  <path d="M186 299V319M150 299Q149 310 151 319" stroke="#1d2024" stroke-opacity=".5" stroke-width="1"/>
  <path d="M160 304h7M194 304h7" stroke="#1d2024" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M214 293l6-1.3v4.5h-6z" fill="url(#a-lak)"/>
  <path d="M229 301L238 303V307L231 306Z" fill="#eaf4ff"/>
  <path d="M112 303H118V309H112Z" fill="#c93434"/>
  <path d="M124 330A17 17 0 0 1 158 330M196 330A17 17 0 0 1 230 330" fill="none" stroke="#25282d" stroke-width="5"/>
  ${wiel(141, 330, 13)}${wiel(213, 330, 13)}`,
};
function autolaag(auto) {
  const soort = AUTOS[auto && auto.type] ? auto.type : 'suv', k = (auto && auto.kleur) || '#6e7378';
  return `<svg class="autolaag" viewBox="0 0 800 450" aria-hidden="true">
  <defs>
    <linearGradient id="a-lak" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${mengKleur(k, '#ffffff', .3)}"/><stop offset=".22" stop-color="${k}"/>
      <stop offset=".65" stop-color="${mengKleur(k, '#000000', .2)}"/><stop offset="1" stop-color="${mengKleur(k, '#000000', .45)}"/>
    </linearGradient>
    <radialGradient id="a-velg" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#e2e6ea"/><stop offset="1" stop-color="#8d949b"/></radialGradient>
    <linearGradient id="a-ruit" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4a5f7a"/><stop offset=".5" stop-color="#1d2a3a"/><stop offset="1" stop-color="#121a24"/>
    </linearGradient>
  </defs>
  <!-- oprit van klinkers -->
  <path d="M86 351L110 333H270L280 351Z" fill="#8e9196"/>
  <path d="M95 345H278M103 339H275M149 333L139 351M190 333L187 351M229 333L232 351" stroke="#a8abb0" stroke-width="1"/>
  <path d="M86 351L110 333M270 333L280 351" stroke="#6b6e73" stroke-width="2"/>
  <!-- vaste (gedimde) laadlijn van het knooppunt naar de laadpaal -->
  <path d="M440 296V343Q440 355 428 355H264Q252 355 252 343V337" fill="none" stroke="#1f5a56" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- laadpaal -->
  <rect x="248" y="296" width="12" height="41" rx="3" fill="#eef1f4"/>
  <rect x="248" y="331" width="12" height="6" rx="1.5" fill="#c9ced6"/>
  <rect x="250.5" y="301" width="7" height="8" rx="1.5" fill="#1d2a3a"/>
  <circle cx="254" cy="313" r="1.6" fill="#3ddc4a"/>
  ${AUTOS[soort]()}
  <!-- laadkabel naar de laadklep -->
  <rect x="240" y="308" width="4" height="5" rx="1" fill="#1d2024"/>
  <path d="M251 318Q246 330 242 312" fill="none" stroke="#22252c" stroke-width="2.2" stroke-linecap="round"/>
</svg>`;
}
const heeftLader = () => METERS.some(m => m.soort === 'auto');

// ── opbouw per ingeschakelde tegelgroep ──
let SCENEKEUZE = 'klassiek';
const SCENE = () => {
  const lijnen = STROMEN[SCENEKEUZE] || STROMEN.woning;
  const tek = SCENEKEUZE === 'klassiek'
    ? `<img class="dag" src="/static/scene/nu-basis.svg?v=${V}" alt="">
  <img class="nacht" src="/static/scene/nu-nacht.svg?v=${V}" alt="" style="display:none">${heeftLader() ? autolaag(AUTO) : ''}`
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

// ── overzicht: links de tekening met twee tegels eronder, rechts klok, weer en Sonos ──
const KNOP = {
  vorige: '<path d="M6 5v14"/><path d="M19 5L9 12l10 7z"/>',
  volgende: '<path d="M18 5v14"/><path d="M5 5l10 7-10 7z"/>',
  speel: '<path d="M7 4.5l13 7.5-13 7.5z"/>',
  pauze: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
  noot: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  stil: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l4 6M21 9l-4 6"/>',
  luid: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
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
const KORTEDAG = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

const RECHTS = {
  klok: () => `<div class="kaart klok"><div class="tijd" id="klok">--:--</div><div class="sub" id="klokdatum"></div></div>`,
  weer: () => `<div class="kaart weer"><div class="kaartkop" id="weerkop">Weer</div><div id="weer"><div class="sub">Laden…</div></div></div>`,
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
const SCENEBLOK = () => `<div class="ov-links">${SCENE()}
      <div class="ov-rij">
        <div class="tegel groot" data-t="g-accu">${icoon('accu', '#34c759')}
          <div style="width:100%"><div class="naam">Accu</div><div class="waarde">–</div><div class="balk"><i></i></div><div class="status">–</div></div></div>
        <div class="tegel groot" data-t="g-huis">${icoon('huis', '#0a84ff')}
          <div><div class="naam">Verbruik</div><div class="waarde">–</div><div class="status">nu in huis</div></div></div>
      </div></div>`;

const GROEPEN = {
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
  const rechts = ['klok', 'weer', 'sonos'].filter(t => tegels.includes(t) && (t !== 'sonos' || SPELERS.length));
  const links = tegels.includes('scene');
  const ov = links || rechts.length ? `<h2>Nu</h2><div class="overzicht${links ? '' : ' zonder-scene'}">${links ? SCENEBLOK() : ''}
      ${rechts.length ? `<div class="ov-rechts">${rechts.map(t => RECHTS[t]()).join('')}</div>` : ''}</div>` : '';
  $('#inhoud').innerHTML = ov || groepen.length ? ov + groepen.map(t => GROEPEN[t]()).join('')
    : '<div class="leeg">Nog niets ingesteld. Open de <a href="/admin">instellingen</a>.</div>';
  woningLaden();
  sonosKoppelen();
}

// ── Sonos ──
let AUTO = null;
let PLAATS = '';
let SPELERS = [], SPELER = localStorage.getItem('sonos-kamer') || '', bezig = 0;
function gekozen() {
  return SPELERS.find(p => p.id === SPELER) || SPELERS.find(p => p.speelt) || SPELERS[0];
}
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
  const p = gekozen();
  $('#kamers').innerHTML = SPELERS.map(s => `<button type="button" data-k="${esc(s.id)}" class="${s === p ? 'actief' : ''}">${
    s.speelt ? '<i class="eq"><i></i><i></i><i></i></i>' : ''}${esc(s.naam)}</button>`).join('');
  if (!p) return;
  if (!p.ok) { $('#s-titel').textContent = 'Niet bereikbaar'; $('#s-artiest').textContent = ''; return; }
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
function weerTekenen(wd) {
  const kop = $('#weerkop'); if (kop) kop.textContent = PLAATS ? 'Weer · ' + PLAATS : 'Weer';
  const el = $('#weer'); if (!el) return;
  if (!wd) { el.innerHTML = '<div class="sub">Geen weergegevens</div>'; return; }
  const [, tekst] = weerSoort(wd.code, wd.dag);
  el.innerHTML = `<div class="nu">${weerIcoon(wd.code, wd.dag, 54)}<div><div class="temp">${Math.round(wd.temp)}°</div>
      <div class="sub">${tekst} · wind ${wd.bft} Bft</div></div></div>
    <div class="dagen">${wd.dagen.map(d => `<div><span>${KORTEDAG[new Date(d.datum).getDay()]}</span>${weerIcoon(d.code, true, 26)}
      <b>${Math.round(d.max)}°</b><span>${Math.round(d.min)}°</span></div>`).join('')}</div>`;
}
function klokTekenen() {
  const d = new Date(), k = $('#klok'); if (!k) return;
  k.textContent = d.toTimeString().slice(0, 5);
  $('#klokdatum').textContent = `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]}`;
}

function bijwerken(s) {
  const w = s.waarden;
  V = s.versie || V;
  METERS = s.meters || [];
  SCENEKEUZE = 'klassiek';   // Woning staat tijdelijk uit
  SPELERS = s.sonos || [];
  PLAATS = s.plaats || '';
  AUTO = (s.uiterlijk && s.uiterlijk.auto) || null;
  const sleutel = s.tegels.join(',') + V + SCENEKEUZE + JSON.stringify(AUTO) + METERS.map(m => m.id + m.naam + m.soort).join(',') + SPELERS.length;
  if (sleutel !== opbouw) { opbouw = sleutel; opbouwen(s.tegels); }
  weerTekenen(s.weer); sonosTekenen(); klokTekenen();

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
  const tijd = '';   // de tijd staat in de klok-kaart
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
    const koelt = METERS.some(m => m.soort === 'airco' && m.ok && (m.w || 0) > 5);
    const aan = {'auto': laadt, 'airco': koelt, 'zon': (w.zon || 0) > 5, 'accu-uit': (w.accu || 0) > 5, 'accu-in': (w.accu || 0) < -5,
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
  return {naam: "Thuis", dag: DEMO !== "nacht", versie: "demo", uiterlijk: {thema: "auto", achtergrond: new URLSearchParams(location.search).get("bg") || "kleur", scene: new URLSearchParams(location.search).get("scene") || "klassiek", auto: {type: new URLSearchParams(location.search).get("auto") || "suv", kleur: "#" + (new URLSearchParams(location.search).get("kleur") || "6e7378")}}, tegels: ["scene", "energie", "accu", "apparaten", "klok", "weer", "sonos"],
    weer: {temp: 6.2, code: DEMO === "nacht" ? 0 : 2, dag: DEMO !== "nacht", bft: 4, dagen: [{datum: "2026-12-11", code: 61, max: 7, min: 3}, {datum: "2026-12-12", code: 3, max: 6, min: 2}, {datum: "2026-12-13", code: 2, max: 5, min: 0}, {datum: "2026-12-14", code: 0, max: 4, min: -1}]},
    sonos: [{id: "w", naam: "Woonkamer", ok: true, speelt: true, volume: 35, titel: "Bohemian Rhapsody", artiest: "Queen", zender: "NPO Radio 2"}, {id: "t", naam: "Tuin", ok: true, speelt: false, volume: 20}, {id: "b", naam: "Badkamer", ok: true, speelt: false, volume: 25}],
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
