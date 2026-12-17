// ── Instellingen → Automatisering: scènes (één knop, meerdere acties) en regels (als dit, dan dat) ──
// Elke wijziging wordt na een halve seconde vanzelf bewaard.
let AU = null, AU_TIMER = null;
const AU_ACTIES = [['hue', 'Hue-lamp'], ['stekker', 'Stekker (HomeWizard)'], ['jablotron', 'Jablotron-schakelaar'], ['muziek', 'Muziek'],
  ['tado', 'tado°-thermostaat'], ['adax', 'Adax-radiator'], ['stofzuiger', 'Stofzuiger'], ['scene', 'Andere scène'], ['melding', 'Melding op het dashboard'], ['wacht', 'Wachten']];
const AU_TRIGGERS = [['tijd', 'Op een tijdstip'], ['zon_onder', 'Zonsondergang'], ['zon_op', 'Zonsopkomst'], ['auto_thuis', 'Auto komt thuis'],
  ['auto_weg', 'Auto gaat weg'], ['auto_vol', 'Auto is opgeladen'], ['kat_binnen', 'Kat komt binnen'], ['kat_buiten', 'Kat gaat naar buiten'],
  ['deurbel', 'Er wordt aangebeld'], ['apparaat_klaar', 'Apparaat klaar (wasmachine, droger…)'], ['stofzuiger_klaar', 'Stofzuiger klaar'],
  ['teruglevering', 'Teruglevering boven'], ['verbruik', 'Verbruik van het net boven'], ['prijs_onder', 'Stroomprijs onder'], ['schakelaar', 'Hue-schakelaar ingedrukt'], ['camera_lijn', 'Camera: iemand over de lijn'], ['gezicht', 'Persoon herkend bij de voordeur']];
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

function auActieHtml(a, pad, i) {
  const p = pad + '.' + i, s = a.soort;
  let velden = '';
  const aanUit = () => auKeuze(p + '.aan', a.aan ? '1' : '', [['1', 'aan'], ['', 'uit']]);
  if (s === 'hue') velden = auKeuze(p + '.doel', a.doel, auLijst('hue'), 'Kies een lamp') + aanUit()
    + (a.aan ? `<label class="klein">helderheid ${auGetal(p + '.bri', a.bri != null ? Math.round(a.bri / 2.54) : '', 'min="1" max="100" placeholder="%" data-procent="1"')} %</label>` : '');
  else if (s === 'stekker' || s === 'jablotron') velden = auKeuze(p + '.doel', a.doel, auLijst(s), 'Kies') + aanUit();
  else if (s === 'muziek') velden = auKeuze(p + '.doel', a.doel, auLijst('muziek'), 'Kies een speler')
    + auKeuze(p + '.actie', a.actie, [['play', 'afspelen'], ['pause', 'pauze'], ['next', 'volgende']])
    + `<label class="klein">volume ${auGetal(p + '.volume', a.volume, 'min="0" max="100" placeholder="–"')}</label>`;
  else if (s === 'tado' || s === 'adax') velden = auKeuze(p + '.doel', a.doel, auLijst(s), 'Kies een kamer')
    + auKeuze(p + '.stand', a.stand, s === 'tado' ? [['temp', 'temperatuur'], ['uit', 'uit'], ['schema', 'terug naar schema']] : [['temp', 'temperatuur'], ['aan', 'aan'], ['uit', 'uit']])
    + ((a.stand || 'temp') === 'temp' ? `<label class="klein">${auGetal(p + '.temp', a.temp ?? 20, 'min="5" max="30" step="0.5"')} °C</label>` : '');
  else if (s === 'stofzuiger') velden = auKeuze(p + '.doel', a.doel, auLijst('stofzuiger'), 'Kies') + auKeuze(p + '.actie', a.actie, [['start', 'start'], ['dock', 'terug naar dock'], ['pauze', 'pauze'], ['stop', 'stop']]);
  else if (s === 'scene') velden = auKeuze(p + '.doel', a.doel, AU.scenes.map(x => [x.id, x.naam]), 'Kies een scène');
  else if (s === 'melding') velden = `<input type="text" data-au="${p}.tekst" value="${esc(a.tekst || '')}" placeholder="bv. De kat is binnen" maxlength="120">`;
  else if (s === 'wacht') velden = `<label class="klein">${auGetal(p + '.sec', a.sec ?? 10, 'min="1" max="3600"')} seconden</label>`;
  return `<div class="au-actie">${auKeuze(p + '.soort', s, AU_ACTIES)}${velden}<button type="button" class="knop klein rood" data-au-weg="${p}" aria-label="Actie weg">✕</button></div>`;
}
function auActies(lijst, pad) {
  return `<div class="au-acties">${lijst.map((a, i) => auActieHtml(a, pad, i)).join('') || '<div class="sub">Nog geen acties.</div>'}</div>
    <div class="rij"><button type="button" class="knop klein" data-au-nieuw="${pad}">+ Actie</button><button type="button" class="knop klein" data-au-test="${pad}">Nu proberen</button></div>`;
}
function auTriggerHtml(r, i) {
  const a = r.als || {}, p = 'regels.' + i + '.als';
  let extra = '';
  if (a.soort === 'tijd') extra = `<input type="time" data-au="${p}.tijd" value="${esc(a.tijd || '07:00')}">
    <span class="au-dagen">${DAGNAAM.map((d, n) => `<label><input type="checkbox" data-au-dag="${i}" value="${n}" ${(a.dagen || [0, 1, 2, 3, 4, 5, 6]).includes(n) ? 'checked' : ''}>${d}</label>`).join('')}</span>`;
  else if (a.soort === 'kat_binnen' || a.soort === 'kat_buiten') extra = auKeuze(p + '.doel', a.doel, auLijst('dieren'), 'Elk huisdier');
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
function auTekenen() {
  const sc = AU.scenes.map((s, i) => `<div class="card au-kaart">
      <div class="rij"><input type="text" data-au="scenes.${i}.naam" value="${esc(s.naam)}" maxlength="40" aria-label="Naam van de scène">${auKeuze(`scenes.${i}.ico`, s.ico, AU_ICO)}</div>
      <div class="rij"><span>Soort knop<br><small class="sub">${s.type === 'schakelaar' ? 'Eén apparaat: elke tik zet het aan of uit' : 'Voert bij elke tik alle acties uit'}</small></span>${auKeuze(`scenes.${i}.type`, s.type || 'scene', [['scene', 'Scène'], ['schakelaar', 'Schakelaar (aan/uit)']])}</div>
      <div class="rij"><span>Knop op het dashboard<br><small class="sub">Onder het overzicht, om met één tik te ${s.type === 'schakelaar' ? 'schakelen' : 'starten'}</small></span><input type="checkbox" class="schakel" data-au="scenes.${i}.dashboard" ${s.dashboard !== false ? 'checked' : ''}></div>
      ${s.type === 'schakelaar' ? `<div class="rij"><span>Apparaat</span><select data-au-schakel="${i}"><option value="">Kies een lamp, stekker of schakelaar</option>${
        [['hue', 'Hue'], ['stekker', 'Stekker'], ['jablotron', 'Jablotron']].map(([k, t]) => auLijst(k).length ? `<optgroup label="${t}">${auLijst(k).map(([v, n]) =>
          `<option value="${esc(k + '|' + v)}" ${s.schakel && s.schakel.soort === k && s.schakel.doel === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>` : '').join('')}</select></div>
      <div class="rij"><span></span><button type="button" class="knop klein" data-au-test-sc="${i}">Nu schakelen</button></div>`
      : auActies(s.acties, `scenes.${i}.acties`)}
      <div class="rij"><span></span><button type="button" class="knop klein rood" data-au-weg="scenes.${i}">Scène verwijderen</button></div></div>`).join('');
  const rg = AU.regels.map((r, i) => `<div class="card au-kaart${r.aan === false ? ' uit' : ''}">
      <div class="rij"><input type="text" data-au="regels.${i}.naam" value="${esc(r.naam)}" maxlength="60" aria-label="Naam van de regel">
        <input type="checkbox" class="schakel" data-au="regels.${i}.aan" ${r.aan !== false ? 'checked' : ''} aria-label="Regel aan"></div>
      <div class="rij au-als"><b>Als</b>${auTriggerHtml(r, i)}</div>
      <div class="rij au-als"><b>Alleen</b><label class="klein">tussen <input type="time" data-au="regels.${i}.van" value="${esc(r.van || '')}"> en <input type="time" data-au="regels.${i}.tot" value="${esc(r.tot || '')}"></label>
        <label class="klein"><input type="checkbox" data-au="regels.${i}.donker" ${r.donker ? 'checked' : ''}> als het donker is</label></div>
      <div class="au-dan"><b>Dan</b></div>${auActies(r.acties, `regels.${i}.acties`)}
      <div class="rij"><span></span><button type="button" class="knop klein rood" data-au-weg="regels.${i}">Regel verwijderen</button></div></div>`).join('');
  const lg = (AU.logboek || []).map(l => `<div class="rij"><span>${new Date(l.tijd * 1000).toLocaleString('nl-NL', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})} · ${esc(l.wat)}</span>
      <span class="${l.ok ? 'sub' : 'fout'}">${l.ok ? 'gelukt' : esc(l.fout)}</span></div>`).join('');
  $('#au-inhoud').innerHTML = `<h2>Scènes</h2><p class="voet">Eén knop die meerdere dingen tegelijk schakelt, bijvoorbeeld "Film": lampen gedimd, muziek uit. Of kies bij <b>Soort knop</b> voor een schakelaar: één lamp, stekker of poort die je met elke tik aan- of uitzet, en die op de knop laat zien of hij aan staat. De knoppen staan op het dashboard onder <b>Nu</b>.</p>
    ${sc}<p><button type="button" class="knop" data-au-nieuw="scenes">+ Scène</button></p>
    <h2>Regels</h2><p class="voet">Als dit gebeurt, dan doet het paneel dat. Een regel gaat één keer af op het moment dat het gebeurt.</p>
    ${rg}<p><button type="button" class="knop" data-au-nieuw="regels">+ Regel</button></p>
    ${lg ? `<h2>Laatst uitgevoerd</h2><div class="card">${lg}</div>` : ''}`;
}
// pad als 'regels.0.acties.1.doel' → [ouder, sleutel]
function auPlek(pad) {
  const d = pad.split('.'); let o = AU;
  for (const k of d.slice(0, -1)) o = o[/^\d+$/.test(k) ? +k : k];
  return [o, /^\d+$/.test(d.at(-1)) ? +d.at(-1) : d.at(-1)];
}
function auWijzig(e) {
  const el = e.target;
  if (el.dataset.auSchakel != null) {
    const [soort, ...rest] = el.value.split('|');
    AU.scenes[+el.dataset.auSchakel].schakel = el.value ? {soort, doel: rest.join('|')} : {};
    return auBewaren();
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
  if (k === 'soort' || k === 'stand' || k === 'type' || (k === 'aan' && el.tagName === 'SELECT') || /^regels\.\d+\.aan$/.test(pad)) auTekenen();
  auBewaren();
}
$('#au-inhoud').addEventListener('change', auWijzig);
$('#au-inhoud').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.auNieuw) {
    const pad = b.dataset.auNieuw;
    if (pad === 'scenes') AU.scenes.push({id: '', naam: 'Nieuwe scène', ico: 'lamp', dashboard: false, acties: [{soort: 'hue', aan: true}]});
    else if (pad === 'regels') AU.regels.push({id: '', naam: 'Nieuwe regel', aan: true, als: {soort: 'zon_onder'}, acties: [{soort: 'hue', aan: true}]});
    else { const [o, k] = auPlek(pad); o[k].push({soort: 'hue', aan: true}); }
    auTekenen(); auBewaren();
  } else if (b.dataset.auWeg) {
    const [o, k] = auPlek(b.dataset.auWeg);
    if (!/^(scenes|regels)\.\d+$/.test(b.dataset.auWeg) || confirm('Verwijderen?')) { o.splice(k, 1); auTekenen(); auBewaren(); }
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
