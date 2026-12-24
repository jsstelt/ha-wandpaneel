// ── Instellingen → Automatisering: scènes (één knop, meerdere acties) en regels (als dit, dan dat) ──
// Elke wijziging wordt na een halve seconde vanzelf bewaard.
let AU = null, AU_TIMER = null;
const AU_ACTIES = [['hue', 'Hue-lamp'], ['stekker', 'Stekker (HomeWizard)'], ['jablotron', 'Jablotron-schakelaar'], ['muziek', 'Muziek'],
  ['tado', 'tado°-thermostaat'], ['adax', 'Adax-radiator'], ['stofzuiger', 'Stofzuiger'], ['scene', 'Andere scène'], ['melding', 'Melding op het dashboard'], ['wacht', 'Wachten']];
const AU_TRIGGERS = [['tijd', 'Op een tijdstip'], ['zon_onder', 'Zonsondergang'], ['zon_op', 'Zonsopkomst'], ['auto_thuis', 'Auto komt thuis'],
  ['auto_weg', 'Auto gaat weg'], ['auto_vol', 'Auto is opgeladen'], ['kat_binnen', 'Kat komt binnen'], ['kat_buiten', 'Kat gaat naar buiten'],
  ['deurbel', 'Er wordt aangebeld'], ['apparaat_klaar', 'Apparaat klaar (wasmachine, droger…)'], ['stofzuiger_klaar', 'Stofzuiger klaar'],
  ['teruglevering', 'Teruglevering boven'], ['verbruik', 'Verbruik van het net boven'], ['prijs_onder', 'Stroomprijs onder'], ['schakelaar', 'Hue-schakelaar ingedrukt'], ['camera_lijn', 'Camera: iemand over de lijn'], ['gezicht', 'Persoon herkend bij de voordeur'], ['picnic_bijna', 'Picnic-bezorger is er bijna'], ['picnic_bezorgd', 'Picnic heeft bezorgd'], ['dhl_onderweg', 'DHL-pakket is bij de bezorger'], ['dhl_bezorgd', 'DHL-pakket is bezorgd'], ['zeromouse', 'ZeroMOUSE ziet een kat']];
const AU_ICO = [['lamp', 'Lamp'], ['huis', 'Huis'], ['maan', 'Nacht'], ['zon', 'Ochtend'], ['noot', 'Muziek'], ['film', 'Film'], ['weg', 'Weg'], ['thermo', 'Warmte'], ['poort', 'Poort'], ['stekker', 'Stekker']];
const DAGNAAM = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

async function auLaden() {
  try { AU = await api('/api/admin/automatisering'); } catch (e) { $('#au-inhoud').innerHTML = `<div class="melding bad">Laden mislukt: ${esc(e.message)}</div>`; return; }
  auTekenen();
}
function auBewaren() {
  clearTimeout(AU_TIMER); $('#au-status').textContent = 'Bewaren…';
  AU_TIMER = setTimeout(async () => {
    try { const d = await api('/api/admin/automatisering', {method: 'PUT', body: JSON.stringify({scenes: AU.scenes, regels: AU.regels})});
      AU.scenes = d.scenes; AU.regels = d.regels; $('#au-status').textContent = 'Bewaard'; }
    catch (e) { $('#au-status').textContent = 'Bewaren mislukt: ' + e.message; }
  }, 500);
}
const auKeuze = (pad, waarde, opties, leegTekst) => `<select data-au="${pad}">${leegTekst ? `<option value="">${esc(leegTekst)}</option>` : ''}${opties.map(([v, t]) =>
  `<option value="${esc(v)}" ${String(v) === String(waarde ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const auLijst = soort => ((AU.opties || {})[soort] || []).map(x => [x.id, x.naam]);
const auGetal = (pad, waarde, attr = '') => `<input type="number" data-au="${pad}" value="${waarde ?? ''}" ${attr}>`;

// accessoire = soort + apparaat in één keuzelijst, per groep
const AU_GROEPEN = [['scene', 'Scènes van het paneel'], ['hue_scene', 'Hue-scènes'], ['hue', 'Lampen (Hue)'], ['stekker', 'Stekkers'], ['jablotron', 'Jablotron'], ['muziek', 'Muziek'], ['tv', 'Tv'],
  ['tado', 'tado°'], ['adax', 'Adax'], ['stofzuiger', 'Stofzuiger']];
const AU_OVERIG = [['melding', 'Melding op het dashboard'], ['wacht', 'Even wachten']];
function auAccLijst(s) { return s === 'scene' ? AU.scenes.filter(x => x.id).map(x => [x.id, x.naam]) : auLijst(s); }
// lampen zoals bij Verlichting: per kamer de hele kamer en de lampen, een samengevoegd groepje als één keuze
// (een los lid van zo'n groepje alleen als hij al gekozen was)
const auHue = doel => ((AU.opties || {}).hue || []).find(x => x.id === doel) || {};
function auHueOpties(gekozen) {
  const kamers = new Map();
  for (const x of (AU.opties || {}).hue || []) {
    if (x.lid && x.id !== gekozen) continue;
    if (!kamers.has(x.kamer)) kamers.set(x.kamer, []);
    kamers.get(x.kamer).push(x);
  }
  return [...kamers].map(([k, xs]) => `<optgroup label="Hue · ${esc(k)}">${xs.map(x =>
    `<option value="${esc('hue|' + x.id)}" ${x.id === gekozen ? 'selected' : ''}>${esc(x.naam)}</option>`).join('')}</optgroup>`).join('');
}
// kleur of wittint van een lamp in een scène: tint (graden) of ct (mired); niets gekozen = de lamp houdt zijn kleur
let AU_KLEUR = null;
const AU_TINTEN = [['rood', 0], ['oranje', 28], ['geel', 50], ['groen', 120], ['cyaan', 185], ['blauw', 230], ['paars', 275], ['roze', 320]];
const AU_WITTEN = [['koel', 160, '#dfe9ff'], ['daglicht', 250, '#fff4e0'], ['warm', 370, '#ffd29a'], ['kaarslicht', 480, '#ffb04a']];
const auDichtst = (lijst, v, rond) => lijst.map(x => { const d = Math.abs(x[1] - v); return [rond ? Math.min(d, 360 - d) : d, x]; }).sort((a, b) => a[0] - b[0])[0][1];
const auKleurNaam = a => a.tint != null ? auDichtst(AU_TINTEN, a.tint, true)[0] : a.ct != null ? auDichtst(AU_WITTEN, a.ct)[0] : '';
const auKleurCss = a => a.tint != null ? `hsl(${a.tint} 100% 50%)` : a.ct != null ? auDichtst(AU_WITTEN, a.ct)[2] : '';
function auKleurHtml(a, p, x) {
  const staal = (v, css, naam, aan) => `<button type="button" class="au-staal${aan ? ' kies' : ''}" data-au-kl="${p}|${v}" style="background:${css}" aria-label="${naam}" title="${naam}"></button>`;
  return `<div class="au-kleurvak">
    ${x.kleur ? `<div class="au-stalen"><span>Kleur</span>${AU_TINTEN.map(([n, h]) => staal('tint|' + h, `hsl(${h} 100% 50%)`, n, a.tint === h)).join('')}</div>
      <input type="range" class="au-tint" min="0" max="359" value="${a.tint ?? 0}" data-au-schuif="${p}|tint" aria-label="Kleurtint">` : ''}
    ${x.wit ? `<div class="au-stalen"><span>Wit</span>${AU_WITTEN.map(([n, c, k]) => staal('ct|' + c, k, n, a.ct === c)).join('')}</div>
      <input type="range" class="au-ct" min="153" max="500" value="${a.ct ?? 370}" data-au-schuif="${p}|ct" aria-label="Wittint, van koel naar warm">` : ''}
    <div class="au-stalen"><button type="button" class="knop klein grijs" data-au-kl="${p}|geen">Kleur niet wijzigen</button><button type="button" class="knop klein" data-au-kleur="${p}">Klaar</button></div></div>`;
}
function auAccKeuze(p, a) {
  const huidig = a.soort && (a.doel || ['melding', 'wacht'].includes(a.soort)) ? a.soort + '|' + (a.doel || '') : '';
  const opt = (v, t) => `<option value="${esc(v)}" ${v === huidig ? 'selected' : ''}>${esc(t)}</option>`;
  return `<select class="au-acc" data-au-acc="${p}"><option value="">Kies een accessoire…</option>${
    AU_GROEPEN.map(([s, t]) => {
      let l = auAccLijst(s);
      if (s === 'hue') return auHueOpties(a.soort === 'hue' ? a.doel : '');
      if (s === 'hue_scene' && a.soort !== 'hue_scene') return '';   // Hue-scènes voorlopig niet in de lijst
      if (!l.length) return '';
      if (s !== 'hue_scene') return `<optgroup label="${t}">${l.map(([v, n]) => opt(s + '|' + v, n)).join('')}</optgroup>`;
      const kamers = {};                                   // Hue-scènes per kamer
      for (const [v, n] of l) { const [k, ...r] = n.split(': '); (kamers[r.length ? k : ''] = kamers[r.length ? k : ''] || []).push([v, r.length ? r.join(': ') : n]); }
      return Object.entries(kamers).map(([k, xs]) => `<optgroup label="Hue-scènes${k ? ' · ' + esc(k) : ''}">${xs.map(([v, n]) => opt(s + '|' + v, n)).join('')}</optgroup>`).join('');
    }).join('')
  }<optgroup label="Overig">${AU_OVERIG.map(([s, t]) => opt(s + '|', t)).join('')}</optgroup></select>`;
}
function auActieHtml(a, pad, i) {
  const p = pad + '.' + i, s = a.soort, gekozen = a.doel || ['melding', 'wacht'].includes(s);
  let velden = '', onder = '';
  const aanUit = () => auKeuze(p + '.aan', a.aan ? '1' : '', [['1', 'aan'], ['', 'uit']]);
  if (!gekozen) velden = '';
  else if (s === 'hue' && auHue(a.doel).stekker) velden = aanUit();   // Hue-stopcontact: alleen aan of uit
  else if (s === 'hue') velden = `<select data-au-hue="${p}">${[['aan', 'aan'], ['uit', 'uit'], ['kort', 'knipper kort'], ['lang', 'knipper ± 15 s']].map(([v, t]) =>
      `<option value="${v}" ${(a.knipper || (a.aan ? 'aan' : 'uit')) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`
    + (a.knipper && ((AU.opties || {}).hue || []).some(x => x.id === a.doel && x.kleur)
      ? auKeuze(p + '.kleur', a.kleur || '', [['', 'eigen kleur'], ['rood', 'rood'], ['oranje', 'oranje'], ['geel', 'geel'], ['groen', 'groen'], ['blauw', 'blauw'], ['paars', 'paars'], ['roze', 'roze'], ['wit', 'wit']]) : '')
    + (a.aan && !a.knipper ? `<label class="klein">${auGetal(p + '.bri', a.bri != null ? Math.round(a.bri / 2.54) : '', 'min="1" max="100" placeholder="–" data-procent="1"')} %</label>` : '');
  else if (s === 'stekker' || s === 'jablotron') velden = aanUit();
  else if (s === 'muziek') velden = auKeuze(p + '.actie', a.actie, [['play', 'afspelen'], ['pause', 'pauze'], ['next', 'volgende']])
    + `<label class="klein">volume ${auGetal(p + '.volume', a.volume, 'min="0" max="100" placeholder="–"')}</label>`;
  else if (s === 'tado' || s === 'adax') velden = auKeuze(p + '.stand', a.stand, s === 'tado' ? [['temp', 'temperatuur'], ['uit', 'uit'], ['schema', 'terug naar schema']] : [['temp', 'temperatuur'], ['aan', 'aan'], ['uit', 'uit']])
    + ((a.stand || 'temp') === 'temp' ? `<label class="klein">${auGetal(p + '.temp', a.temp ?? 20, 'min="5" max="30" step="0.5"')} °C</label>` : '');
  else if (s === 'tv') velden = auKeuze(p + '.actie', a.actie || 'aan', [['aan', 'aan'], ['uit', 'uit (stand-by)'], ['dempen', 'geluid uit/aan'], ['pauze', 'pauze/afspelen'], ['harder', 'harder'], ['zachter', 'zachter'], ['app', 'app openen']])
    + (a.actie === 'app' ? auKeuze(p + '.app', a.app, auLijst('tv_apps'), auLijst('tv_apps').length ? 'Kies een app' : 'Zet de tv een keer aan') : '');
  else if (s === 'stofzuiger') velden = auKeuze(p + '.actie', a.actie, [['start', 'start'], ['dock', 'terug naar dock'], ['pauze', 'pauze'], ['stop', 'stop']]);
  else if (s === 'melding') velden = `<input type="text" data-au="${p}.tekst" value="${esc(a.tekst || '')}" placeholder="bv. De kat is binnen" maxlength="120">`;
  else if (s === 'wacht') velden = `<label class="klein">${auGetal(p + '.sec', a.sec ?? 10, 'min="1" max="3600"')} seconden</label>`;
  if (s === 'hue' && gekozen && a.aan && !a.knipper && (auHue(a.doel).kleur || auHue(a.doel).wit)) {
    const n = auKleurNaam(a);
    velden += `<button type="button" class="au-kleurknop" data-au-kleur="${p}"><i${n ? ` style="background:${auKleurCss(a)}"` : ' class="geen"'}></i>${n || (auHue(a.doel).kleur ? 'kleur' : 'wittint')}</button>`;
    if (AU_KLEUR === p) onder = auKleurHtml(a, p, auHue(a.doel));
  }
  return `<div class="au-actie">${auAccKeuze(p, a)}<span class="au-velden">${velden}</span><button type="button" class="au-weg" data-au-weg="${p}" aria-label="Accessoire weghalen">✕</button>${onder}</div>`;
}
function auActies(lijst, pad) {
  return `<div class="au-acties">${lijst.map((a, i) => auActieHtml(a, pad, i)).join('') || '<div class="sub">Nog niets gekozen.</div>'}</div>
    <div class="au-knoppen"><button type="button" class="knop klein" data-au-nieuw="${pad}">+ Accessoire</button><button type="button" class="knop klein grijs" data-au-test="${pad}">Nu proberen</button></div>`;
}
// korte samenvatting voor de dichtgeklapte kaart
function auNaamVan(s, doel) { const x = auAccLijst(s).find(([v]) => String(v) === String(doel)); return x ? x[1] : ''; }
function auActieTekst(a) {
  const n = auNaamVan(a.soort, a.doel);
  if (a.soort === 'melding') return 'melding' + (a.tekst ? ` "${a.tekst}"` : '');
  if (a.soort === 'wacht') return `${a.sec ?? 10} s wachten`;
  if (!n) return '';
  if (a.soort === 'hue' && a.knipper) return `knipper ${n}${a.kleur ? ' ' + a.kleur : ''}` + (a.knipper === 'lang' ? ' (15 s)' : '');
  if (['hue', 'stekker', 'jablotron'].includes(a.soort)) return `${n} ${a.aan ? 'aan' + (a.soort === 'hue' && a.bri ? ' ' + Math.round(a.bri / 2.54) + '%' : '') + (a.soort === 'hue' && auKleurNaam(a) ? ' ' + auKleurNaam(a) : '') : 'uit'}`;
  if (a.soort === 'muziek') return `${n} ${({play: 'afspelen', pause: 'pauze', next: 'volgende'})[a.actie || 'play']}`;
  if (a.soort === 'tado' || a.soort === 'adax') return `${n} ${(a.stand || 'temp') === 'temp' ? (a.temp ?? 20) + ' °C' : a.stand}`;
  if (a.soort === 'tv') return `tv ${a.actie === 'app' ? (auNaamVan('tv_apps', a.app) || 'app') : ({aan: 'aan', uit: 'uit', dempen: 'geluid uit/aan', pauze: 'pauze', harder: 'harder', zachter: 'zachter'})[a.actie || 'aan']}`;
  if (a.soort === 'stofzuiger') return `${n} ${a.actie || 'start'}`;
  return a.soort === 'hue_scene' ? 'Hue-scène ' + n : n;
}
function auAlsTekst(a) {
  let t = (AU_TRIGGERS.find(([k]) => k === a.soort) || [, ''])[1];
  if (a.soort === 'tijd') t = 'Om ' + (a.tijd || '07:00') + ((a.dagen && a.dagen.length < 7) ? ' (' + a.dagen.map(n => DAGNAAM[n]).join(' ') + ')' : '');
  const lijst = {kat_binnen: 'dieren', kat_buiten: 'dieren', apparaat_klaar: 'meters', stofzuiger_klaar: 'stofzuiger', camera_lijn: 'cameras', gezicht: 'personen', schakelaar: 'schakelaars'}[a.soort];
  const d = lijst && a.doel ? (auLijst(lijst).find(([v]) => String(v) === String(a.doel)) || [, ''])[1] : '';
  if (d) t += ': ' + d;
  if (a.soort === 'teruglevering' || a.soort === 'verbruik') t += ` ${a.w ?? 1000} W`;
  if (a.soort === 'prijs_onder') t += ` € ${a.prijs ?? 0.1}`;
  if (a.soort === 'zeromouse' && a.doel) t += a.doel === 'prooi' ? ': met prooi' : ': schoon';
  return t;
}
const auDan = l => l.map(auActieTekst).filter(Boolean).join(', ') || 'nog niets gekozen';
const auZonderNaam = n => !n || n === 'Nieuwe regel' || n === 'Regel' || n === 'Nieuwe scène';
const AU_OPEN = new Set();
const PIJL = '<svg class="au-pijl" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
function auTriggerHtml(r, i) {
  const a = r.als || {}, p = 'regels.' + i + '.als';
  let extra = '';
  if (a.soort === 'tijd') extra = `<input type="time" data-au="${p}.tijd" value="${esc(a.tijd || '07:00')}">
    <span class="au-dagen">${DAGNAAM.map((d, n) => `<label><input type="checkbox" data-au-dag="${i}" value="${n}" ${(a.dagen || [0, 1, 2, 3, 4, 5, 6]).includes(n) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</span>`;
  else if (a.soort === 'kat_binnen' || a.soort === 'kat_buiten') extra = auKeuze(p + '.doel', a.doel, auLijst('dieren'), 'Elk huisdier');
  else if (a.soort === 'zeromouse') extra = auKeuze(p + '.doel', a.doel || '', [['', 'elke kat'], ['schoon', 'schoon (zonder prooi)'], ['prooi', 'met prooi']]);
  else if (a.soort === 'apparaat_klaar') extra = auKeuze(p + '.doel', a.doel, auLijst('meters'), 'Kies een meter');
  else if (a.soort === 'stofzuiger_klaar') extra = auKeuze(p + '.doel', a.doel, auLijst('stofzuiger'), 'Elke stofzuiger');
  else if (a.soort === 'teruglevering' || a.soort === 'verbruik') extra = `<label class="klein">${auGetal(p + '.w', a.w ?? 1000, 'min="0" step="100"')} W</label>`;
  else if (a.soort === 'camera_lijn') extra = auKeuze(p + '.doel', a.doel, auLijst('cameras'), 'Kies een camera');
  else if (a.soort === 'gezicht') extra = auKeuze(p + '.doel', a.doel, auLijst('personen'), 'Iemand die bekend is');
  else if (a.soort === 'schakelaar') {
    const sw = ((AU.opties || {}).schakelaars || []).find(x => x.id === a.doel), n = sw ? sw.knoppen : 4;
    extra = auKeuze(p + '.doel', a.doel, auLijst('schakelaars'), 'Kies een schakelaar')
      + (n > 1 ? auKeuze(p + '.knop', a.knop || '*', [['*', 'elke knop'], ...Array.from({length: n}, (_, k) => [String(k + 1), 'knop ' + (k + 1)])]) : '')
      + auKeuze(p + '.druk', a.druk || '*', [['*', 'kort of lang'], ['kort', 'kort drukken'], ['lang', 'lang drukken']]);
  }
  else if (a.soort === 'prijs_onder') extra = `<label class="klein">€ ${auGetal(p + '.prijs', a.prijs ?? 0.1, 'step="0.01"')} per kWh</label>`;
  return auKeuze(p + '.soort', a.soort || 'tijd', AU_TRIGGERS) + extra;
}
// ── Hue-schakelaars: per knop wat kort en lang drukken doet (opgeslagen als regels met bron "knop") ──
let AU_PAGINA = 'regels', AU_SW = null, AU_KNOP = '1';
const SW_MODEL = {RWL020: 'Dimmer switch', RWL021: 'Dimmer switch', RWL022: 'Dimmer switch', ZGPSWITCH: 'Tap', RDM002: 'Tap dial switch',
  RDM001: 'Wall switch module', RDM003: 'Smart button', ROM001: 'Smart button', RDM004: 'Wall switch module'};
function auSwSoort(sw) {
  const m = (sw.model || '').toUpperCase();
  if (/^RWL02/.test(m)) return 'dimmer';
  if (m === 'ZGPSWITCH' || /^FOHSWITCH/.test(m)) return 'tap';
  if (m === 'RDM002') return 'dial';
  if (/^RDM00[14]/.test(m)) return 'muur';
  return 'los';
}
function auSwSvg(sw, gekozen, ingesteld) {
  const k = (n, inhoud) => `<g class="sw-knop${String(n) === gekozen ? ' kies' : ''}${ingesteld.has(String(n)) ? ' heeft' : ''}" data-au-knop="${n}" role="button" tabindex="0" aria-label="Knop ${n}">${inhoud}</g>`;
  const stip = (cx, cy, n) => Array.from({length: n}, (_, i) => `<circle class="sw-stip" cx="${cx + (i - (n - 1) / 2) * 9}" cy="${cy}" r="3"/>`).join('');
  const soort = auSwSoort(sw);
  if (soort === 'dimmer') {
    const lab = ['I', '☼+', '☼−', 'O'];
    return `<svg viewBox="0 0 140 300" class="sw-svg"><rect class="sw-romp" x="10" y="5" width="120" height="290" rx="22"/>${
      [0, 1, 2, 3].map(i => k(i + 1, `<rect x="24" y="${20 + i * 68}" width="92" height="60" rx="12"/><text x="70" y="${57 + i * 68}">${lab[i]}</text>`)).join('')}</svg>`;
  }
  if (soort === 'tap') {
    const plek = [[110, 62], [158, 110], [110, 158], [62, 110]], pad = [
      'M110 110 L54 54 A79 79 0 0 1 166 54 Z', 'M110 110 L166 54 A79 79 0 0 1 166 166 Z', 'M110 110 L166 166 A79 79 0 0 1 54 166 Z', 'M110 110 L54 166 A79 79 0 0 1 54 54 Z'];
    return `<svg viewBox="0 0 220 220" class="sw-svg"><circle class="sw-romp" cx="110" cy="110" r="104"/>${
      [0, 1, 2, 3].map(i => k(i + 1, `<path d="${pad[i]}"/>${stip(plek[i][0], plek[i][1], i + 1)}`)).join('')}<circle class="sw-romp" cx="110" cy="110" r="20"/></svg>`;
  }
  if (soort === 'dial') {
    const xy = [[70, 70], [130, 70], [70, 130], [130, 130]];
    return `<svg viewBox="0 0 200 200" class="sw-svg"><rect class="sw-romp" x="5" y="5" width="190" height="190" rx="26"/><circle class="sw-ring" cx="100" cy="100" r="84"/>${
      xy.map(([x, y], i) => k(i + 1, `<rect x="${x - 26}" y="${y - 26}" width="52" height="52" rx="12"/>${stip(x, y, i + 1)}`)).join('')}</svg>`;
  }
  if (soort === 'muur') {
    const n = Math.max(1, Math.min(2, sw.knoppen || 2));
    return `<svg viewBox="0 0 200 200" class="sw-svg"><rect class="sw-romp" x="5" y="5" width="190" height="190" rx="14"/>${
      Array.from({length: n}, (_, i) => k(i + 1, `<rect x="${n === 1 ? 30 : 25 + i * 78}" y="30" width="${n === 1 ? 140 : 72}" height="140" rx="10"/><text x="${n === 1 ? 100 : 61 + i * 78}" y="108">${i + 1}</text>`)).join('')}</svg>`;
  }
  const n = Math.max(1, sw.knoppen || 1);
  return `<svg viewBox="0 0 140 ${20 + n * 68}" class="sw-svg"><rect class="sw-romp" x="10" y="5" width="120" height="${10 + n * 68}" rx="20"/>${
    Array.from({length: n}, (_, i) => k(i + 1, `<rect x="24" y="${18 + i * 68}" width="92" height="56" rx="12"/><text x="70" y="${53 + i * 68}">${i + 1}</text>`)).join('')}</svg>`;
}
const auAccu = x => x.accu == null ? '' : `<span class="sw-accu${x.accu <= 20 ? ' laag' : ''}"> · batterij ${x.accu} %</span>`;
const auKnopRegel = (doel, knop, druk) => AU.regels.findIndex(r => r.bron === 'knop' && r.als && r.als.doel === doel && String(r.als.knop) === String(knop) && r.als.druk === druk);
function auKnoppenHtml() {
  const sws = (AU.opties || {}).schakelaars || [];
  if (!sws.length) return '<div class="card"><div class="rij"><span class="sub">Geen Hue-schakelaars gevonden. Staat de plugin Philips Hue aan?</span></div></div>';
  if (!sws.find(x => x.id === AU_SW)) AU_SW = sws[0].id;
  const sw = sws.find(x => x.id === AU_SW), n = auSwSoort(sw) === 'muur' ? Math.min(2, sw.knoppen || 2) : (sw.knoppen || 1);
  if (+AU_KNOP > n) AU_KNOP = '1';
  const ingesteld = new Set(AU.regels.filter(r => r.bron === 'knop' && r.als && r.als.doel === sw.id && (r.acties || []).some(a => a.soort)).map(r => String(r.als.knop)));
  const laatst = sw.knop ? `Laatst ingedrukt: knop ${sw.knop}${sw.druk ? ', ' + sw.druk : ''}${sw.tijd ? ' · ' + new Date(sw.tijd).toLocaleString('nl-NL', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : ''}` : 'Nog niet ingedrukt sinds het paneel meekijkt';
  const vak = druk => {
    const i = auKnopRegel(sw.id, AU_KNOP, druk), r = AU.regels[i];
    return `<div class="card sw-vak"><div class="au-kopwrap"><div class="au-kop"><span class="au-titel"><b>${druk === 'kort' ? 'Kort drukken' : 'Lang drukken'}</b><small>${r ? esc(auDan(r.acties)) : 'nog niets ingesteld'}</small></span></div>
      ${r ? `<input type="checkbox" class="schakel" data-au="regels.${i}.aan" ${r.aan !== false ? 'checked' : ''} aria-label="Aan">` : ''}</div>
      <div class="au-body">${r ? auActies(r.acties, `regels.${i}.acties`)
        : `<div class="au-knoppen" style="padding-top:12px"><button type="button" class="knop klein" data-au-knop-nieuw="${esc(sw.id)}|${AU_KNOP}|${druk}">+ Accessoire</button></div>`}</div></div>`;
  };
  const andere = AU.regels.filter(r => r.bron !== 'knop' && r.als && r.als.soort === 'schakelaar' && r.als.doel === sw.id && (r.als.knop === '*' || String(r.als.knop) === AU_KNOP));
  return `<p class="voet">Kies een schakelaar en tik op een knop in de afbeelding. Stel daarna in wat <b>kort</b> en <b>lang</b> drukken doen: een scène of losse lampen, stekkers en meer. Weet je niet welke knop welke is? Druk erop en tik op <b>Ververs</b>.</p>
    <div class="sw-lijst">${sws.map(x => `<button type="button" class="sw-chip${x.id === sw.id ? ' actief' : ''}" data-au-sw="${esc(x.id)}"><b>${esc(x.naam)}</b><small>${esc(SW_MODEL[(x.model || '').toUpperCase()] || x.model || 'Schakelaar')}${auAccu(x)}</small></button>`).join('')}</div>
    <div class="sw-indeling">
      <div class="sw-beeld">${auSwSvg(sw, AU_KNOP, ingesteld)}<div class="sub sw-laatst">${esc(laatst)}${sw.accu != null ? '<br>' + (sw.accu <= 20 ? '<span class="sw-accu laag">Batterij ' + sw.accu + ' %, bijna leeg</span>' : 'Batterij ' + sw.accu + ' %') : ''}</div><button type="button" class="knop klein grijs" data-au-ververs="1">Ververs</button>
        ${auSwSoort(sw) === 'dial' ? '<div class="sub sw-laatst">Het draaien aan de ring kan het paneel (nog) niet gebruiken.</div>' : ''}</div>
      <div class="sw-paneel"><h2 style="margin-top:0">Knop ${AU_KNOP} · ${esc(sw.naam)}</h2>${vak('kort')}${vak('lang')}
        ${andere.length ? `<p class="voet">Ook bij <b>Regels</b>: ${andere.map(r => esc(r.naam)).join(', ')}.</p>` : ''}</div>
    </div>`;
}
function auTekenen() {
  const heeftSw = ((AU.opties || {}).schakelaars || []).length;
  const seg = heeftSw ? `<div class="segment au-seg"><button type="button" data-au-pagina="regels" class="${AU_PAGINA === 'regels' ? 'actief' : ''}">Scènes en regels</button><button type="button" data-au-pagina="knoppen" class="${AU_PAGINA === 'knoppen' ? 'actief' : ''}">Hue-schakelaars</button></div>` : '';
  if (AU_PAGINA === 'knoppen' && heeftSw) { $('#au-inhoud').innerHTML = seg + auKnoppenHtml(); return; }
  const max = (AU.opties || {}).max_knoppen || 6, opDash = AU.scenes.map((s, i) => i).filter(i => AU.scenes[i].dashboard !== false);
  const volg = opDash.length ? `<div class="au-kopje"><h2>Knoppen op het dashboard</h2><span class="sub">${opDash.length} van ${max}</span></div>
    <div class="card au-volg">${opDash.map((i, n) => `<div class="rij"><span><b>${n + 1}.</b> ${esc(auZonderNaam(AU.scenes[i].naam) ? 'Nieuwe scène' : AU.scenes[i].naam)}</span><span class="au-pijlen">
      <button type="button" data-au-schuifop="${n}|-1" ${n ? '' : 'disabled'} aria-label="Naar links">←</button><button type="button" data-au-schuifop="${n}|1" ${n < opDash.length - 1 ? '' : 'disabled'} aria-label="Naar rechts">→</button></span></div>`).join('')}</div>
    <p class="voet">Van links naar rechts zoals op het dashboard. Er passen er ${max} naast elkaar; bij veel knoppen worden ze vanzelf iets kleiner.</p>` : '';
  const sc = AU.scenes.map((s, i) => {
    const open = AU_OPEN.has('scenes.' + i), titel = auZonderNaam(s.naam) ? 'Nieuwe scène' : s.naam;
    const sam = s.type === 'schakelaar' ? 'Schakelaar: ' + (auNaamVan((s.schakel || {}).soort, (s.schakel || {}).doel) || 'kies een apparaat') : auDan(s.acties);
    return `<div class="card au-kaart${open ? ' open' : ''}">
      <button type="button" class="au-kop" data-au-open="scenes.${i}"><span class="au-titel"><b>${esc(titel)}</b><small>${esc(sam)}</small></span>${s.dashboard !== false ? '<span class="au-label">op dashboard</span>' : ''}${PIJL}</button>
      ${open ? `<div class="au-body">
      <div class="rij"><span>Naam</span><input type="text" data-au="scenes.${i}.naam" value="${esc(auZonderNaam(s.naam) ? '' : s.naam)}" placeholder="bv. Film" maxlength="40" aria-label="Naam van de scène">${auKeuze(`scenes.${i}.ico`, s.ico, AU_ICO)}</div>
      <div class="rij"><span>Soort knop<br><small class="sub">${s.type === 'schakelaar' ? 'Eén apparaat: elke tik zet het aan of uit' : 'Voert bij elke tik alles hieronder uit'}</small></span>${auKeuze(`scenes.${i}.type`, s.type || 'scene', [['scene', 'Scène'], ['schakelaar', 'Schakelaar (aan/uit)']])}</div>
      <div class="rij"><span>Knop op het dashboard<br><small class="sub">Onder het overzicht, om met één tik te ${s.type === 'schakelaar' ? 'schakelen' : 'starten'}${s.dashboard === false && opDash.length >= max ? `. Er staan al ${max} knoppen, meer past niet: haal er eerst een weg` : ''}</small></span><input type="checkbox" class="schakel" data-au="scenes.${i}.dashboard" ${s.dashboard !== false ? 'checked' : opDash.length >= max ? 'disabled' : ''}></div>
      ${s.type === 'schakelaar' ? `<div class="rij"><span>Apparaat</span><select data-au-schakel="${i}"><option value="">Kies een lamp, stekker of schakelaar</option>${
        [['hue', 'Hue'], ['stekker', 'Stekker'], ['jablotron', 'Jablotron']].map(([k, t]) => k === 'hue' ? auHueOpties((s.schakel || {}).soort === 'hue' ? s.schakel.doel : '') : auLijst(k).length ? `<optgroup label="${t}">${auLijst(k).map(([v, n]) =>
          `<option value="${esc(k + '|' + v)}" ${s.schakel && s.schakel.soort === k && s.schakel.doel === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>` : '').join('')}</select></div>
      <div class="au-knoppen"><button type="button" class="knop klein grijs" data-au-test-sc="${i}">Nu schakelen</button></div>`
      : `<div class="au-dan"><b>Accessoires</b></div>${auActies(s.acties, `scenes.${i}.acties`)}`}
      <div class="au-voet"><button type="button" class="au-verwijder" data-au-weg="scenes.${i}">Scène verwijderen</button></div></div>` : ''}</div>`;
  }).join('');
  const rg = AU.regels.map((r, i) => {
    if (r.bron === 'knop') return '';                    // staat op de pagina Hue-schakelaars
    const open = AU_OPEN.has('regels.' + i), als = auAlsTekst(r.als || {}), titel = auZonderNaam(r.naam) ? als : r.naam;
    const voorw = [r.van && r.tot ? `${r.van}–${r.tot}` : '', r.donker ? 'als het donker is' : ''].filter(Boolean).join(', ');
    return `<div class="card au-kaart${r.aan === false ? ' uit' : ''}${open ? ' open' : ''}">
      <div class="au-kopwrap"><button type="button" class="au-kop" data-au-open="regels.${i}"><span class="au-titel"><b>${esc(titel)}</b>
        <small>${auZonderNaam(r.naam) ? '' : esc(als) + (voorw ? ' · ' + esc(voorw) : '') + ' → '}${!auZonderNaam(r.naam) ? '' : (voorw ? esc(voorw) + ' → ' : '→ ')}${esc(auDan(r.acties))}</small></span>${PIJL}</button>
        <input type="checkbox" class="schakel" data-au="regels.${i}.aan" ${r.aan !== false ? 'checked' : ''} aria-label="Regel aan"></div>
      ${open ? `<div class="au-body">
      <div class="rij"><span>Naam</span><input type="text" data-au="regels.${i}.naam" value="${esc(auZonderNaam(r.naam) ? '' : r.naam)}" placeholder="${esc(als)}" maxlength="60" aria-label="Naam van de regel"></div>
      <div class="au-blok"><b>Als</b><div class="au-velden">${auTriggerHtml(r, i)}</div></div>
      <div class="au-blok"><b>Alleen</b><div class="au-voorw">
        <div class="au-velden"><label class="klein"><input type="checkbox" data-au-tussen="${i}" ${r.van || r.tot ? 'checked' : ''}> tussen</label>
          <input type="time" data-au="regels.${i}.van" value="${esc(r.van || '')}" ${r.van || r.tot ? '' : 'disabled'}><span class="klein sub">en</span><input type="time" data-au="regels.${i}.tot" value="${esc(r.tot || '')}" ${r.van || r.tot ? '' : 'disabled'}></div>
        <div class="au-velden"><label class="klein"><input type="checkbox" data-au="regels.${i}.donker" ${r.donker ? 'checked' : ''}> als het donker is</label></div>
      </div></div>
      <div class="au-dan"><b>Dan</b></div>${auActies(r.acties, `regels.${i}.acties`)}
      <div class="au-voet"><button type="button" class="au-verwijder" data-au-weg="regels.${i}">Regel verwijderen</button></div></div>` : ''}</div>`;
  }).join('');
  const lg = (AU.logboek || []).map(l => `<div class="rij"><span>${new Date(l.tijd * 1000).toLocaleString('nl-NL', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})} · ${esc(l.wat)}</span>
      <span class="${l.ok ? 'sub' : 'fout'}">${l.ok ? 'gelukt' : esc(l.fout)}</span></div>`).join('');
  $('#au-inhoud').innerHTML = seg + volg + `<div class="au-kopje"><h2>Scènes</h2><button type="button" class="knop klein" data-au-nieuw="scenes">+ Scène</button></div>
    <p class="voet">Eén knop die meerdere dingen tegelijk schakelt, bijvoorbeeld "Film": lampen gedimd, muziek uit. Of een schakelaar: één lamp, stekker of poort die je met elke tik aan- of uitzet. De knoppen staan op het dashboard onder <b>Nu</b>. Tik op een kaart om hem te openen.</p>
    ${sc || '<div class="card"><div class="rij"><span class="sub">Nog geen scènes.</span></div></div>'}
    <div class="au-kopje"><h2>Regels</h2><button type="button" class="knop klein" data-au-nieuw="regels">+ Regel</button></div>
    <p class="voet">Als dit gebeurt, dan doet het paneel dat. Een regel gaat één keer af op het moment dat het gebeurt.</p>
    ${rg || '<div class="card"><div class="rij"><span class="sub">Nog geen regels.</span></div></div>'}
    ${lg ? `<h2>Laatst uitgevoerd</h2><div class="card">${lg}</div>` : ''}`;
}// pad als 'regels.0.acties.1.doel' → [ouder, sleutel]
function auPlek(pad) {
  const d = pad.split('.'); let o = AU;
  for (const k of d.slice(0, -1)) o = o[/^\d+$/.test(k) ? +k : k];
  return [o, /^\d+$/.test(d.at(-1)) ? +d.at(-1) : d.at(-1)];
}
function auKleurZet(pad, wat, v) {
  const [o, k] = auPlek(pad); delete o[k].tint; delete o[k].ct;
  if (wat !== 'geen') o[k][wat] = v;
  auTekenen(); auBewaren();
}
function auWijzig(e) {
  const el = e.target;
  if (el.dataset.auSchakel != null) {
    const [soort, ...rest] = el.value.split('|');
    AU.scenes[+el.dataset.auSchakel].schakel = el.value ? {soort, doel: rest.join('|')} : {};
    return auBewaren();
  }
  if (el.dataset.auAcc != null) {                     // ander accessoire gekozen
    if (!el.value) return;
    const [o, k] = auPlek(el.dataset.auAcc), oud = o[k] || {}, [soort, ...rest] = el.value.split('|'), doel = rest.join('|');
    const nieuw = {soort}; if (doel) nieuw.doel = doel;
    if (['hue', 'stekker', 'jablotron'].includes(soort)) nieuw.aan = oud.soort === soort ? oud.aan !== false : true;
    if (soort === 'hue' && oud.soort === 'hue') {
      if (oud.bri != null) nieuw.bri = oud.bri;
      if (oud.tint != null && auHue(doel).kleur) nieuw.tint = oud.tint;
      if (oud.ct != null && auHue(doel).wit) nieuw.ct = oud.ct;
    }
    if (soort === 'muziek') { nieuw.actie = oud.soort === soort ? oud.actie || 'play' : 'play'; if (oud.soort === soort && oud.volume != null) nieuw.volume = oud.volume; }
    if (soort === 'tado' || soort === 'adax') { nieuw.stand = 'temp'; nieuw.temp = 20; if (oud.soort === soort) Object.assign(nieuw, {stand: oud.stand || 'temp', temp: oud.temp ?? 20}); }
    if (soort === 'stofzuiger') nieuw.actie = 'start';
    if (soort === 'tv') nieuw.actie = oud.soort === 'tv' ? oud.actie || 'aan' : 'aan';
    if (soort === 'wacht') nieuw.sec = 10;
    o[k] = nieuw; auTekenen(); return auBewaren();
  }
  if (el.dataset.auSchuif != null) {                  // kleurtint of wittint met de schuif
    const [pad, wat] = el.dataset.auSchuif.split('|'); auKleurZet(pad, wat, +el.value); return;
  }
  if (el.dataset.auHue != null) {                     // Hue: aan, uit of alleen knipperen
    const [o, k] = auPlek(el.dataset.auHue), a = o[k];
    if (el.value === 'kort' || el.value === 'lang') { a.knipper = el.value; a.aan = true; delete a.bri; }
    else { delete a.knipper; delete a.kleur; a.aan = el.value === 'aan'; }
    auTekenen(); return auBewaren();
  }
  if (el.dataset.auTussen != null) {                  // tijdvenster aan/uit
    const r = AU.regels[+el.dataset.auTussen];
    if (el.checked) { r.van = r.van || '18:00'; r.tot = r.tot || '23:00'; } else { r.van = ''; r.tot = ''; }
    auTekenen(); return auBewaren();
  }
  if (el.dataset.auDag != null) {
    const r = AU.regels[+el.dataset.auDag];
    r.als.dagen = [...$('#au-inhoud').querySelectorAll(`[data-au-dag="${el.dataset.auDag}"]`)].filter(c => c.checked).map(c => +c.value);
    return auBewaren();
  }
  const pad = el.dataset.au; if (!pad) return;
  const [o, k] = auPlek(pad);
  let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value;
  if (el.dataset.procent && v != null) v = Math.round(v * 2.54);
  if (k === 'aan' && el.tagName === 'SELECT') v = !!v;
  if (k === 'soort') { for (const x of Object.keys(o)) delete o[x]; o.soort = v; if (pad.includes('.acties.')) o.aan = true; }   // andere soort: velden opnieuw
  else o[k] = v;
  if (k === 'type' && v === 'schakelaar' && !(o.schakel || {}).doel) {   // apparaat overnemen uit de eerste passende actie
    const a = (o.acties || []).find(x => ['hue', 'stekker', 'jablotron'].includes(x.soort) && x.doel);
    if (a) o.schakel = {soort: a.soort, doel: a.doel};
  }
  if (k === 'naam' && el.value.trim() === '') o[k] = '';
  if (k === 'soort' || k === 'stand' || k === 'type' || (k === 'actie' && o.soort === 'tv') || (k === 'aan' && el.tagName === 'SELECT') || /^regels\.\d+\.aan$/.test(pad) || /^scenes\.\d+\.dashboard$/.test(pad)) auTekenen();
  auBewaren();
}
$('#au-inhoud').addEventListener('change', auWijzig);
$('#au-inhoud').addEventListener('click', async e => {
  const kn = e.target.closest('[data-au-knop]');
  if (kn) { AU_KNOP = kn.dataset.auKnop; return auTekenen(); }
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.auKleur) { AU_KLEUR = AU_KLEUR === b.dataset.auKleur ? null : b.dataset.auKleur; return auTekenen(); }
  if (b.dataset.auKl) { const [pad, wat, v] = b.dataset.auKl.split('|'); return auKleurZet(pad, wat, +v); }
  if (b.dataset.auSchuifop) {                         // knop op het dashboard een plek naar links of rechts
    const [n, d] = b.dataset.auSchuifop.split('|').map(Number), op = AU.scenes.map((s, i) => i).filter(i => AU.scenes[i].dashboard !== false), i = op[n], j = op[n + d];
    if (j == null) return;
    [AU.scenes[i], AU.scenes[j]] = [AU.scenes[j], AU.scenes[i]]; AU_OPEN.clear(); AU_KLEUR = null; auTekenen(); return auBewaren();
  }
  if (b.dataset.auPagina) { AU_PAGINA = b.dataset.auPagina; return auTekenen(); }
  if (b.dataset.auSw) { AU_SW = b.dataset.auSw; AU_KNOP = '1'; return auTekenen(); }
  if (b.dataset.auVervers) { b.textContent = 'Bezig…'; return auLaden(); }
  if (b.dataset.auKnopNieuw) {
    const [doel, knop, druk] = b.dataset.auKnopNieuw.split('|'), sw = ((AU.opties || {}).schakelaars || []).find(x => x.id === doel) || {};
    AU.regels.push({id: '', naam: `${sw.naam || 'Schakelaar'} knop ${knop} ${druk}`, aan: true, bron: 'knop', als: {soort: 'schakelaar', doel, knop, druk}, acties: [{soort: ''}]});
    auTekenen(); return auBewaren();
  }
  if (b.dataset.auOpen) {
    const k = b.dataset.auOpen; AU_OPEN.has(k) ? AU_OPEN.delete(k) : AU_OPEN.add(k); return auTekenen();
  }
  if (b.dataset.auNieuw) {
    const pad = b.dataset.auNieuw;
    if (pad === 'scenes') { AU.scenes.push({id: '', naam: 'Nieuwe scène', ico: 'lamp', dashboard: false, acties: []}); AU_OPEN.add('scenes.' + (AU.scenes.length - 1)); }
    else if (pad === 'regels') { AU.regels.push({id: '', naam: '', aan: true, als: {soort: 'zon_onder'}, acties: []}); AU_OPEN.add('regels.' + (AU.regels.length - 1)); }
    else { const [o, k] = auPlek(pad); o[k].push({soort: ''}); }
    auTekenen(); auBewaren();
  } else if (b.dataset.auWeg) {
    const [o, k] = auPlek(b.dataset.auWeg);
    if (!/^(scenes|regels)\.\d+$/.test(b.dataset.auWeg) || confirm('Verwijderen?')) {
      o.splice(k, 1); AU_KLEUR = null;
      if (/^(scenes|regels)\.\d+$/.test(b.dataset.auWeg)) AU_OPEN.clear();
      auTekenen(); auBewaren();
    }
  } else if (b.dataset.auTestSc != null) {
    const sc = AU.scenes[+b.dataset.auTestSc];
    if (!sc.id || !(sc.schakel || {}).doel) { b.textContent = 'Kies eerst een apparaat (en wacht tot het bewaard is)'; setTimeout(() => { b.textContent = 'Nu schakelen'; }, 3000); return; }
    b.disabled = true; b.textContent = 'Bezig…';
    try { const r = await fetch('/api/scene/' + encodeURIComponent(sc.id), {method: 'POST'}); const d = await r.json().catch(() => ({}));
      b.textContent = r.ok && !(d.fouten || []).length ? 'Geschakeld' : 'Fout: ' + (d.detail || (d.fouten || []).join('; ')); }
    catch (err) { b.textContent = 'Fout: ' + err.message; }
    setTimeout(() => { b.disabled = false; b.textContent = 'Nu schakelen'; }, 3000);
  } else if (b.dataset.auTest) {
    const [o, k] = auPlek(b.dataset.auTest), naam = (auPlek(b.dataset.auTest.replace(/\.acties$/, '.naam'))[0] || {}).naam;
    b.disabled = true; b.textContent = 'Bezig…';
    try { const d = await api('/api/admin/automatisering/test', {method: 'POST', body: JSON.stringify({acties: o[k], naam})});
      b.textContent = d.ok ? 'Gelukt' : 'Fout: ' + d.fouten.join('; '); }
    catch (err) { b.textContent = 'Fout: ' + err.message; }
    setTimeout(() => { b.disabled = false; b.textContent = 'Nu proberen'; }, 3500);
  }
});
