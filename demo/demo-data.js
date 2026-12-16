// Demo van het wandpaneel: draait volledig in de browser met verzonnen gegevens.
// Vangt de /api/-aanroepen van app.js af en speelt een huis na (zon, thuisaccu, net, wasmachine, droger, auto, muziek …).
// Niets hierin komt van een echt huis; schakelen verandert alleen deze simulatie.
(() => {
  // ── opslag: in een afgeschermd frame kan localStorage ontbreken of fouten geven ──
  const geheugen = () => { const m = new Map(); return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; }}; };
  for (const n of ['localStorage', 'sessionStorage']) {
    try { const s = window[n]; s.setItem('__t', '1'); s.removeItem('__t'); }
    catch (e) { try { Object.defineProperty(window, n, {value: geheugen(), configurable: true}); } catch (_) { /* niets aan te doen */ } }
  }

  const MIN = 60000, UUR = 3600000, rond = (x, n = 0) => +(+x).toFixed(n);
  // vloeiende "ruis" (som van sinussen): telkens dezelfde waarde voor hetzelfde moment
  const ruis = (t, z = 1) => (Math.sin(t / 5.3e5 * z + z) + Math.sin(t / 1.9e6 * z + 2 * z) * .6 + Math.sin(t / 7.1e4 + 3 * z) * .25) / 1.85;
  const uurVan = t => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
  const middernacht = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dagVanJaar = t => Math.floor((t - new Date(new Date(t).getFullYear(), 0, 0)) / 864e5);

  // ── zon: daglengte en piek volgen het seizoen (Nederland) ──
  function zonW(t) {
    const doy = dagVanJaar(t), sz = Math.cos((doy - 172) / 365 * 2 * Math.PI);     // 1 = midzomer, -1 = midwinter
    const lengte = 12.2 + 4.3 * sz, op = 13.6 - lengte / 2, u = uurVan(t);
    if (u <= op || u >= op + lengte) return 0;
    const piek = 3200 + 1800 * sz, wolk = .62 + .38 * (ruis(t, 1.7) * .5 + .5);
    return Math.max(0, piek * Math.pow(Math.sin(Math.PI * (u - op) / lengte), 1.4) * wolk);
  }
  const isDag = t => zonW(t + 1) > 0 || (() => { const doy = dagVanJaar(t), sz = Math.cos((doy - 172) / 365 * 2 * Math.PI), l = 12.2 + 4.3 * sz, u = uurVan(t); return u > 13.6 - l / 2 && u < 13.6 + l / 2; })();
  const buitenTemp = t => { const doy = dagVanJaar(t), sz = Math.cos((doy - 200) / 365 * 2 * Math.PI); return 10.5 + 7.5 * sz + 3 * Math.sin((uurVan(t) - 9) / 24 * 2 * Math.PI) + ruis(t, .4) * 1.5; };
  const winter = t => buitenTemp(t) < 12;

  // ── apparaten met een programma (wasmachine en droger starten kort voor het openen van de demo) ──
  const GELADEN = Date.now();
  const WAS_START = GELADEN - 1 * MIN, WAS_DUUR = 95 * MIN, DROOG_START = WAS_START + WAS_DUUR + 6 * MIN, DROOG_DUUR = 105 * MIN;
  function wasW(t) {
    const m = (t - WAS_START) / MIN; if (m < 0 || m > 95) return 0;
    if (m < 4) return 12;
    if (m < 18) return 1950 + ruis(t, 3) * 60;                          // water opwarmen
    if (m < 62) return Math.floor(m / 2) % 2 ? 9 : 160 + ruis(t, 5) * 30;   // wassen, met stille momenten (de trommel draait toch door)
    if (m < 78) return Math.floor(m) % 3 ? 95 : 7;                       // spoelen
    return 380 + ruis(t, 7) * 80;                                         // centrifugeren
  }
  function droogW(t) {
    const m = (t - DROOG_START) / MIN; if (m < 0 || m > 105) return 0;
    if (m < 92) return Math.floor(m / 3) % 4 === 3 ? 180 : 780 + ruis(t, 2) * 90;   // warmtepompdroger
    return 140;                                                                      // afkoelen
  }
  function vaatW(t) {   // vaatwasser: vannacht gedraaid
    const u = (t - middernacht(t)) / MIN, b = 6 * 60 + 10;
    if (u < b || u > b + 200) return 0;
    const m = u - b; if (m < 25) return 1900; if (m < 95) return 75; if (m < 115) return 1850; if (m < 150) return 40; return m < 170 ? 2 : 0;
  }
  const KERST_SEIZOEN = t => { const d = new Date(t); return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() < 7); };

  // schakelbare dingen (door de bezoeker te bedienen)
  const STAND = {
    stekker: {kerstboom: true, lampjes: true, koelkast: true},
    hue: {}, tv: false, tvStand: 'Uit', alarm: 'DISARM',
    tado: {woon: {doel: 20.5, aan: true}, slaap: {doel: 17, aan: true}, bad: {doel: 21, aan: false}, zolder: {doel: 18, aan: true}},
    robot: null, sturing: {aan: true, laden: 'beide', ontladen: 'duur'},
  };
  const kerstAan = (k, t) => STAND.stekker[k] && KERST_SEIZOEN(t) && (uurVan(t) > 7 && uurVan(t) < 23.5);

  function autoW(t) {   // laadpaal: 's avonds laden tot vol
    const u = uurVan(t); return u >= 18.5 && u < 21.9 ? 7300 + ruis(t, 9) * 80 : 0;
  }
  function aircoW(t) {   // airco als verwarming in de winter, koelen op warme middagen
    const u = uurVan(t);
    if (winter(t)) return u > 6.5 && u < 22.5 ? 520 + ruis(t, 4) * 180 : 0;
    return buitenTemp(t) > 23 && u > 12 && u < 19 ? 900 + ruis(t, 4) * 200 : 0;
  }
  function overigW(t) {   // rest van het huis: basis, ochtend, koken
    const u = uurVan(t);
    let w = 230 + ruis(t, 6) * 60;
    if (u > 6.8 && u < 8.6) w += 380 + ruis(t, 8) * 150;
    if (u > 17.3 && u < 18.6) w += 1500 + ruis(t, 11) * 400;
    if (u > 18.6 && u < 23) w += 320;
    return Math.max(120, w);
  }

  // ── meters (HomeWizard-stekkers, kWh-meters en Tapo) ──
  const METERDEF = [
    {id: 'laadpaal', naam: 'Laadpaal', soort: 'auto', type: 'HWE-KWH1', product: 'kWh Meter', merk: 'homewizard', drempel: 50, kwh: 4210, w: autoW},
    {id: 'airco', naam: 'Airco', soort: 'airco', type: 'SDM230-wifi', product: 'kWh Meter', merk: 'homewizard', drempel: 5, kwh: 2310, w: aircoW},
    {id: 'wasmachine', naam: 'Wasmachine', soort: 'stekker', type: 'HWE-SKT', product: 'Energy Socket', merk: 'homewizard', drempel: 5, kwh: 388, w: wasW, slot: true},
    {id: 'droger', naam: 'Droger', soort: 'stekker', type: 'HWE-SKT', product: 'Energy Socket', merk: 'homewizard', drempel: 5, kwh: 402, w: droogW, slot: true},
    {id: 'vaatwasser', naam: 'Vaatwasser', soort: 'stekker', type: 'HWE-SKT', product: 'Energy Socket', merk: 'homewizard', drempel: 5, kwh: 301, w: vaatW, slot: true},
    {id: 'koelkast', naam: 'Koelkast', soort: 'stekker', type: 'HWE-SKT', product: 'Energy Socket', merk: 'homewizard', drempel: 5, kwh: 512, w: t => STAND.stekker.koelkast ? ((t / MIN) % 40 < 14 ? 92 + ruis(t, 13) * 6 : 1.4) : 0, slot: true},
    {id: 'kerstboom', naam: 'Kerstboom', soort: 'stekker', type: 'HWE-SKT', product: 'Energy Socket', merk: 'homewizard', drempel: 5, kwh: 9.4, w: t => kerstAan('kerstboom', t) ? 38 : 0},
    {id: 'lampjes', naam: 'Kerstlampjes', soort: 'stekker', type: 'TAPO-P100', product: 'Tapo P100', merk: 'tapo', drempel: 5, kwh: null, w: t => 0},
  ];

  // ── simulatie: één stap rekent alle vermogens en tellers door ──
  const S = {t: 0, soc: 70, imp: 6120.4, exp: 2894.2, zonKwh: 18240.7, gas: 4120.31, water: 512.33, geladen: 1180.4, ontladen: 1102.9,
    autoSoc: 41, autoKm: 48210, meterKwh: Object.fromEntries(METERDEF.map(m => [m.id, m.kwh || 0])), hist: {}, dag: {}};
  const ACCU_KWH = 10;

  const duurUur = t => { const u = uurVan(t); return (u > 6.5 && u < 9.5) || (u > 16.5 && u < 23.5); };   // sturing 'duur': alleen ontladen als stroom duur is
  function vermogens(t) {
    const zon = zonW(t), ms = METERDEF.map(m => Math.max(0, m.w(t)));
    const huis = overigW(t) + ms.reduce((a, b) => a + b, 0);
    let accu = 0;   // + = ontladen naar huis, − = laden
    const over = zon - huis, st = STAND.sturing;
    if (over > 0 && S.soc < 100 && st.aan) accu = -Math.min(over, 2400);
    else if (over < 0 && S.soc > 10 && st.aan && st.ontladen !== 'nooit' && (st.ontladen !== 'duur' || duurUur(t))) accu = Math.min(-over, 800);
    const net = huis - zon - accu;
    return {zon, huis, accu, net, ms};
  }

  function stap(t, dt) {   // dt in ms
    const v = vermogens(t), h = dt / UUR / 1000;
    S.soc = Math.max(5, Math.min(100, S.soc - v.accu * h / ACCU_KWH * 100 * (v.accu < 0 ? .95 : 1.05)));
    if (v.accu < 0) S.geladen += -v.accu * h; else S.ontladen += v.accu * h;
    if (v.net > 0) S.imp += v.net * h; else S.exp += -v.net * h;
    S.zonKwh += v.zon * h;
    METERDEF.forEach((m, i) => { S.meterKwh[m.id] += v.ms[i] * h; });
    const gasM3 = winter(t) ? Math.max(0, (16 - buitenTemp(t)) * .045 + (uurVan(t) > 6.5 && uurVan(t) < 22.5 ? .12 : 0)) : (uurVan(t) > 7 && uurVan(t) < 7.4 ? .4 : 0);
    S.gas += gasM3 * dt / UUR;
    const waterL = (wasW(t) > 0 && (t - WAS_START) / MIN < 4 ? 9 : 0) + (uurVan(t) > 7.1 && uurVan(t) < 7.3 ? 9 : 0) + (uurVan(t) > 19 && uurVan(t) < 19.1 ? 7 : 0);   // liter per minuut
    S.water += waterL * dt / MIN / 1000;
    const laadt = autoW(t) > 0;
    if (laadt) S.autoSoc = Math.min(80, S.autoSoc + autoW(t) * dt / UUR / 1000 / 77 * 100);
    if (uurVan(t) > 8 && uurVan(t) < 8.5) { S.autoSoc = Math.max(20, S.autoSoc - dt / MIN * .15); S.autoKm += dt / MIN * .6; }
    // dagtellers voor "vandaag" en zelfvoorziening
    const dag = middernacht(t);
    if (S.dag.d !== dag) S.dag = {d: dag, huis: 0, net: 0};
    S.dag.huis += v.huis * h; S.dag.net += Math.max(0, v.net) * h;
    S.t = t;
    return v;
  }

  // 26 uur terugrekenen voor de historie (blokken van 10 minuten, zoals de server)
  const VAK = 600;
  const reeks = {p1: [], se: [], accu: [], gas: [], water: [], 'se:oost': [], 'se:west': []};
  METERDEF.forEach(m => { reeks['m:' + m.id] = []; });
  (function opbouwen() {
    const start = Math.floor((GELADEN - 26 * UUR) / 1000 / VAK) * VAK * 1000;
    let t = start, som = null, n = 0, vakBegin = start;
    const sluit = () => {
      if (!som) return;
      const g = k => som[k] / n, sec = vakBegin / 1000;
      reeks.p1.push([sec, rond(g('net'), 1), rond(S.imp, 3)]);
      reeks.se.push([sec, rond(g('zon'), 1), rond(S.zonKwh, 3)]);
      reeks['se:oost'].push([sec, rond(g('zon') * .54, 1), rond(S.zonKwh * .54, 3)]);
      reeks['se:west'].push([sec, rond(g('zon') * .46, 1), rond(S.zonKwh * .46, 3)]);
      reeks.accu.push([sec, rond(-g('accu'), 1), Math.round(S.soc)]);
      reeks.gas.push([sec, 0, rond(S.gas, 3)]);
      reeks.water.push([sec, 0, rond(S.water, 3)]);
      METERDEF.forEach((m, i) => { reeks['m:' + m.id].push([sec, rond(som.ms[i] / n, 1), rond(S.meterKwh[m.id], 3)]); });
    };
    while (t < GELADEN) {
      if (t - vakBegin >= VAK * 1000) { sluit(); som = null; n = 0; vakBegin = t; }
      const v = stap(t, 60000);
      if (!som) som = {net: 0, zon: 0, accu: 0, ms: METERDEF.map(() => 0)};
      som.net += v.net; som.zon += v.zon; som.accu += v.accu; v.ms.forEach((x, i) => { som.ms[i] += x; }); n++;
      t += 60000;
    }
    sluit();
  })();
  // de server levert ook het lopende blok; laatste punt bijwerken tijdens het kijken
  function histNu() {
    return {vak: VAK, reeks: JSON.parse(JSON.stringify(reeks))};
  }

  // ── muziek ──
  const hoes = (a, b, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><circle cx="84" cy="38" r="22" fill="${c}" opacity=".85"/><path d="M0 92 Q30 70 60 88 T120 80V120H0Z" fill="#000" opacity=".25"/></svg>`);
  const NUMMERS = [
    {titel: 'Lichtjes in de stad', artiest: 'De Avondploeg', album: 'Winterlicht', hoes: hoes('#1d3557', '#457b9d', '#f1c453')},
    {titel: 'Koffie om zeven', artiest: 'Maan & Mira', album: 'Ochtendmensen', hoes: hoes('#6d2e46', '#d5b9b2', '#f6e27f')},
    {titel: 'Noorderzon', artiest: 'Het Kustorkest', album: 'Getijden', hoes: hoes('#0b3d2e', '#3aa17e', '#ffd166')},
    {titel: 'Sneeuw op het dak', artiest: 'Liza Vos', album: 'December', hoes: hoes('#22223b', '#9a8c98', '#f2e9e4')},
    {titel: 'Fietsen naar huis', artiest: 'Tramlijn 9', album: 'Rechtdoor', hoes: hoes('#9c2c2c', '#f4a259', '#fff3b0')},
  ];
  const SPELERS = [
    {id: 'woonkamer', naam: 'Woonkamer', merk: 'sonos', stand: 'PLAYING', volume: 18, stil: false, start: GELADEN - 70000, nr: 0},
    {id: 'keuken', naam: 'Keuken', merk: 'sonos', stand: 'PAUSED_PLAYBACK', volume: 22, stil: false, start: 0, nr: 2},
    {id: 'tuin', naam: 'Tuin', merk: 'sonos', stand: 'STOPPED', volume: 30, stil: false, start: 0, nr: 4},
  ];
  const FAVORIETEN = [
    {id: 'f1', naam: 'Winterlicht', soort: 'lijst', dienst: 'Afspeellijst', merk: 'sonos', nr: 0},
    {id: 'f2', naam: 'Ochtendmensen', soort: 'lijst', dienst: 'Afspeellijst', merk: 'sonos', nr: 1},
    {id: 'f3', naam: 'Getijden', soort: 'lijst', dienst: 'Album', merk: 'sonos', nr: 2},
    {id: 'f4', naam: 'Demo Radio', soort: 'radio', dienst: 'Radio', merk: 'sonos', nr: 3},
  ];
  const DUUR = 214000;
  function spelerNu(p, t) {
    if (p.stand === 'PLAYING') { while (t - p.start > DUUR) { p.start += DUUR; p.nr = (p.nr + 1) % NUMMERS.length; } }
    const n = NUMMERS[p.nr];
    return {id: p.id, merk: p.merk, ok: true, naam: p.naam, stand: p.stand, speelt: p.stand === 'PLAYING', volume: p.volume, stil: p.stil,
      titel: n.titel, artiest: n.artiest, album: n.album, zender: '', hoes: n.hoes, groep: false, ingang: ''};
  }

  // ── Hue ──
  const HUE = [
    {id: '1', naam: 'Woonkamer', klasse: 'Living room', lampen: [['11', 'Plafond', 'ct', 366], ['12', 'Leeslamp', 'xy', [.52, .41]], ['13', 'Lightstrip', 'xy', [.2, .1]], ['14', 'Vensterbank', 'ct', 420]]},
    {id: '2', naam: 'Keuken', klasse: 'Kitchen', lampen: [['21', 'Spots', 'ct', 300], ['22', 'Eettafel', 'ct', 380]]},
    {id: '3', naam: 'Slaapkamer', klasse: 'Bedroom', lampen: [['31', 'Bedlamp', 'ct', 450], ['32', 'Plafond', 'ct', 350]]},
    {id: '4', naam: 'Badkamer', klasse: 'Bathroom', lampen: [['41', 'Spiegel', 'ct', 250]]},
    {id: '5', naam: 'Washok', klasse: 'Other', lampen: [['51', 'Plafond', 'ct', 300]]},
    {id: '6', naam: 'Tuin', klasse: 'Garden', lampen: [['61', 'Terras', 'ct', 450], ['62', 'Pad', 'ct', 450]]},
  ];
  // standaard: 's avonds woonkamer en keuken aan, buiten in het donker
  function hueStandaard(id, t) {
    const u = uurVan(t), donker = !isDag(t);
    if (id === '1') return donker && u > 6 && u < 23.5;
    if (id === '2') return donker && ((u > 6.5 && u < 8.5) || (u > 17 && u < 22));
    if (id === '3') return u > 22 && u < 23.5;
    if (id === '6') return donker && u > 16 && u < 23;
    return false;
  }
  function hueNu(t) {
    const kamers = HUE.map(k => {
      const lampen = k.lampen.map(([id, naam, modus, kl]) => {
        const s = STAND.hue[id];
        const aan = s && s.aan != null ? s.aan : hueStandaard(k.id, t);
        const bri = s && s.bri != null ? s.bri : 200;
        return {id, naam, aan, bri, bereikbaar: true, modus, ...(modus === 'xy' ? {xy: kl} : {ct: kl}), dimbaar: true, stekker: false};
      });
      const aan = lampen.filter(l => l.aan);
      return {id: k.id, naam: k.naam, klasse: k.klasse, aan: aan.length > 0, allemaal: aan.length === lampen.length, bri: aan.length ? Math.round(aan.reduce((a, l) => a + l.bri, 0) / aan.length) : 0, lampen};
    });
    const alle = kamers.flatMap(k => k.lampen);
    return {status: 'ok', kamers, aantal: alle.length, aan: alle.filter(l => l.aan).length, schakelaars: [], tellers: {}, indeling: STAND.indeling || {kamers: [], lampen: {}, samen: []}};
  }

  // ── meldingen en agenda ──
  let MELDINGEN = null;
  function meldingenBegin() {
    const vandaag = middernacht(GELADEN), nu = GELADEN;
    const l = [
      {id: 'vaat:demo1', t: vandaag + (6 * 60 + 10 + 150) * MIN, tekst: 'Vaatwasser klaar', ico: 'vaat'},
      {id: 'bel:demo-1', t: nu - 47 * MIN, tekst: 'Er is aangebeld', ico: 'bel'},
      {id: 'dier:minoes:1', t: nu - 95 * MIN, tekst: 'Minoes is binnen', ico: 'kat'},
      {id: 'rr:robbie:1', t: vandaag + 10.9 * UUR, tekst: 'Robbie klaar', ico: 'robot'},
      {id: 'bambu:FINISH:Sneeuwster:1', t: nu - 5.2 * UUR, tekst: 'Print klaar', ico: 'printer'},
      {id: 'auto:demo:1', t: vandaag - 2.1 * UUR, tekst: 'Auto is opgeladen', ico: 'auto'},
    ].filter(m => m.t < nu).sort((a, b) => b.t - a.t);
    return l.map(m => ({...m, ruw: null, kleur: null, soort: m.id.split(':')[0]}));
  }
  function agendaNu(t) {
    const d = middernacht(t), s = x => Math.round(x / 1000);
    const items = [
      [0, 9.5, 10.5, 'Overleg met de aannemer', 'Thuis'],
      [0, 15.75, 16.5, 'Tandarts', ''],
      [0, 19, 20.5, 'Hockeytraining', 'Sportpark'],
      [1, 0, 24, 'Oud papier aan de straat', '', true],
      [1, 18, 21, 'Etentje bij Sanne en Ruben', ''],
      [2, 10, 12, 'Kerstmarkt', 'Centrum'],
      [3, 14, 15, 'Verjaardag opa (bellen)', ''],
      [5, 0, 24, 'Vrije dag', '', true],
    ].map(([dag, b, e, titel, plaats, hele], nr) => ({titel, plaats, begin: s(d + dag * 864e5 + b * UUR), eind: s(d + dag * 864e5 + e * UUR), hele_dag: !!hele, agenda: 'Gezin', nr: 0}));
    return {status: 'ok', fout: null, items: items.filter(i => i.eind * 1000 > t), agendas: 1};
  }

  // ── weer ──
  function weerNu(t) {
    const temp = buitenTemp(t), w = ruis(t, .3), codes = [0, 1, 2, 3, 3, 61, 3, 2];
    const dagen = [1, 2, 3, 4].map(i => { const tt = middernacht(t) + i * 864e5 + 14 * UUR, mx = buitenTemp(tt) + 1;
      return {datum: new Date(tt).toLocaleDateString('sv-SE'), code: codes[(dagVanJaar(tt) * 7) % codes.length], max: rond(mx, 1), min: rond(mx - 5.5, 1), regen: (dagVanJaar(tt) * 37) % 80}; });
    const code = w > .45 ? 3 : w > 0 ? 2 : w > -.4 ? 1 : 0;
    return {neerslag: {soort: null, mmh: 0}, temp: rond(temp, 1), gevoel: rond(temp - 2.6, 1), code, dag: isDag(t), bft: 3 + Math.round(w + 1), sneeuwdek: 0,
      dagen, vandaag: {code, max: rond(buitenTemp(middernacht(t) + 15 * UUR) + 1, 1), min: rond(buitenTemp(middernacht(t) + 5 * UUR) - 1, 1), regen: 15}};
  }

  // ── stroomprijzen (dynamisch, per kwartier) ──
  function prijzenNu(t) {
    const d = middernacht(t) / 1000, stroom = [];
    for (let i = 0; i < 96; i++) {
      const u = i / 4, zonDal = Math.max(0, Math.sin((u - 8) / 9 * Math.PI)) * .11, piek = Math.exp(-((u - 18.5) ** 2) / 3) * .12 + Math.exp(-((u - 7.8) ** 2) / 1.5) * .06;
      stroom.push([d + i * 900, rond(.24 + piek - zonDal + Math.sin(i * 1.7) * .006, 4)]);
    }
    const nu = stroom[Math.min(95, Math.floor((t / 1000 - d) / 900))][1];
    return {leverancier: 'Demo Energie', soort: 'dynamisch', stroom, nu, gas: 1.31, gas_morgen: null, opslag: {stroom: .02, gas: .05}, btw: 21};
  }

  // ── staat, zoals de server die levert ──
  function staat() {
    const t = Date.now(), dt = Math.min(60000, Math.max(0, t - S.t));
    const v = stap(t, dt);
    // lopende 10-minutenblokken in de historie meenemen
    const sec = Math.floor(t / 1000 / VAK) * VAK;
    const zet = (k, w, x) => { const r = reeks[k]; if (!r) return; const p = r[r.length - 1]; if (p && p[0] === sec) { p[1] = w; p[2] = x; } else r.push([sec, w, x]); };
    zet('p1', rond(v.net, 1), rond(S.imp, 3)); zet('se', rond(v.zon, 1), rond(S.zonKwh, 3)); zet('accu', rond(-v.accu, 1), Math.round(S.soc));
    zet('se:oost', rond(v.zon * .54, 1), rond(S.zonKwh * .54, 3)); zet('se:west', rond(v.zon * .46, 1), rond(S.zonKwh * .46, 3));
    zet('gas', 0, rond(S.gas, 3)); zet('water', 0, rond(S.water, 3));
    METERDEF.forEach((m, i) => zet('m:' + m.id, rond(v.ms[i], 1), rond(S.meterKwh[m.id], 3)));

    const vandaagIso = new Date(t).toLocaleDateString('sv-SE');
    const meters = METERDEF.map((m, i) => {
      const w = rond(v.ms[i], 1), kwh = rond(S.meterKwh[m.id], 3), schakel = m.soort === 'stekker';
      const aan = schakel ? (m.id in STAND.stekker ? STAND.stekker[m.id] : true) : null;
      const tapo = m.merk === 'tapo';
      return {id: m.id, naam: m.naam, soort: m.soort, drempel: m.drempel, ok: true, w: tapo ? null : w, kwh: tapo ? null : kwh, type: m.type, product: m.product,
        aan, slot: schakel ? !!m.slot : null, merk: m.merk, fout: '',
        data: tapo ? {} : {active_power_w: w, active_voltage_v: 230.4 + ruis(t, i + 2) * 2, active_current_a: rond(w / 230, 2), total_power_import_kwh: kwh, total_power_export_kwh: 0, wifi_strength: 70 + i * 3},
        jaar: tapo ? null : {kwh: rond(kwh * .21, 2), vanaf: new Date(t).getFullYear() + '-01-01', volledig: true},
        maand: tapo ? null : {kwh: rond(kwh * .018, 2), vanaf: vandaagIso.slice(0, 8) + '01', volledig: true}};
    });

    const zelfP = (huis, net, vanaf) => ({pct: huis > 0 ? Math.round(Math.max(0, Math.min(1, 1 - net / huis)) * 100) : 100, vanaf, volledig: true, kwh_huis: rond(huis, 2), kwh_net: rond(net, 2)});
    const dagPct = zelfP(S.dag.huis, S.dag.net, vandaagIso);
    const laadt = autoW(t) > 0;
    const robot = (() => {
      const u = uurVan(t), bezig = STAND.robot ? STAND.robot.bezig && t < STAND.robot.tot : u > 10 && u < 10.9;
      const r = STAND.robot && t >= STAND.robot.tot ? (STAND.robot = null) : null; void r;
      return {id: 'robbie', naam: 'Robbie', online: true, lokaal: true, kaart: 0, toestand: bezig ? 'Schoonmaken' : 'Laadt', code: bezig ? 'cleaning' : 'charging', accu: bezig ? 64 : 100,
        actief: bezig, laadt: !bezig, oppervlak: bezig ? 23.5 : 61.2, tijd: bezig ? 21 : 54, zuigkracht: 'balanced', fout: null, camera: false, fotos: []};
    })();
    const printStart = GELADEN - 64 * MIN, printProc = Math.min(100, Math.round((t - printStart) / (180 * MIN) * 100));

    return {
      naam: 'Thuis',
      uiterlijk: {taal: 'nl', thema: 'auto', achtergrond: 'kleur', vaag: false, versie: 0, scene: 'klassiek', tablet: true, neerslag: true, grafiek: 'vandaag',
        tekening: {auto: 'auto', accu: 'auto', buiten: 'auto'}, hue_kamers: {woon: '1', slaap: '3', buiten: '6', was: '5'}, camera_hoofd: '', camera_hoofd_aan: false,
        auto: {type: 'enyaq', kleur: '#2f5fa8'},
        meter: {stijl: 'cirkels', max_w: 8000, net: true, accu: true, gas: true, water: true, gas_max: 8, water_max: 500, zelf: true, zelf_periode: 'dag', kleuren: {zelf: '#30d158'}},
        meldingen: {kat: true, roborock: true, roborock_fout: true, auto: true, was: true, droog: true, vaat: true, zeromouse: true, bambu: true, automatisering: true, deurbel: true, lijn: true, nas: false},
        stroomstijl: 'lijntjes', jaarstart: 1, startdag: 1, weerplek: 'links', klokplek: 'tekening', agendavolgorde: 'eerst'},
      dag: isDag(t),
      waarden: {net: Math.round(v.net), gas: rond(S.gas, 3), zon: rond(v.zon, 1), accu: Math.round(v.accu), accu_soc: Math.round(S.soc), accu_uit: rond(Math.max(0, v.accu), 1),
        zon_kwh: rond(S.zonKwh, 3), huis: rond(v.huis, 1), import_kwh: rond(S.imp, 2), export_kwh: rond(S.exp, 3)},
      zelf: {dag: dagPct, week: zelfP(S.dag.huis * 6.2, S.dag.net * 5.1, vandaagIso), maand: zelfP(310, 190, vandaagIso.slice(0, 8) + '01'), jaar: zelfP(4100, 1650, new Date(t).getFullYear() + '-01-01')},
      meters,
      weer: weerNu(t), plaats: 'Demo',
      sonos: SPELERS.map(p => spelerNu(p, t)),
      p1: {smr_version: 50, meter_model: 'Demo slimme meter', active_tariff: uurVan(t) > 7 && uurVan(t) < 23 ? 2 : 1,
        total_power_import_kwh: rond(S.imp, 3), total_power_import_t1_kwh: rond(S.imp * .44, 3), total_power_import_t2_kwh: rond(S.imp * .56, 3),
        total_power_export_kwh: rond(S.exp, 3), total_power_export_t1_kwh: rond(S.exp * .3, 3), total_power_export_t2_kwh: rond(S.exp * .7, 3),
        active_power_w: Math.round(v.net), active_power_l1_w: Math.round(v.net), active_voltage_l1_v: 231, active_current_a: rond(Math.abs(v.net) / 231, 2), active_current_l1_a: rond(Math.abs(v.net) / 231, 2),
        voltage_sag_l1_count: 1, voltage_swell_l1_count: 0, any_power_fail_count: 2, long_power_fail_count: 0, total_gas_m3: rond(S.gas, 3), wifi_strength: 82},
      anker: {status: v.accu < -5 ? 'Laden' : v.accu > 5 ? 'Ontladen' : 'Stand-by', accu_status: v.accu < -5 ? 'Laden' : v.accu > 5 ? 'Ontladen' : 'In rust', accu: Math.round(v.accu),
        net_anker: 0, last: Math.round(v.huis), accu_soc: Math.round(S.soc), soh: 100, geladen_kwh: rond(S.geladen, 1), ontladen_kwh: rond(S.ontladen, 1), laadbaar: 2400, ontlaadbaar: 1200,
        werkmodus: 3, werkmodus_naam: 'Gestuurd', laadgrens: 100, ontlaadgrens: 10, reserve: 10, zon: 0, accu_uit: rond(Math.max(0, v.accu), 1), geen_accu: false, via: 'demo', fouten: [], apparaat: 'Thuisaccu 10 kWh'},
      prijzen: prijzenNu(t),
      roborock: {status: 'ok', fout: '', stofzuigers: [robot]},
      auto: {status: 'ok', fout: '', wacht: false, meldingen: '', autos: [{id: 'demo-auto', bron: 'Demo', naam: 'Enyaq', merk: 'Škoda', model: null, soc: rond(S.autoSoc, 1), bereik: Math.round(S.autoSoc * 4.1),
        laden: laadt ? 'charging' : 'off', laden_tekst: laadt ? 'Laadt' : 'Laadt niet', laadt, vermogen: laadt ? 7.3 : 0,
        klaar: laadt ? new Date(t + (80 - S.autoSoc) / 100 * 77 / 7.3 * UUR).toISOString() : null, doel: 80, km: Math.round(S.autoKm),
        stekker: uurVan(t) > 18 || uurVan(t) < 7.9 ? 'connected' : 'disconnected', lat: null, lon: null, afstand: null}]},
      belmeldingen: [],
      meldingen: MELDINGEN || (MELDINGEN = meldingenBegin()),
      surepet: {status: 'ok', fout: '', dieren: [{id: 1, naam: 'Minoes', binnen: true, sinds: Math.round((GELADEN - 95 * MIN) / 1000), luik: 'Kattenluik', foto: ''}],
        luiken: [{id: 1, naam: 'Kattenluik', soort: 'Kattenluik', online: true, accu: 78, slot: 0}]},
      agenda: agendaNu(t),
      bambu: {status: 'ok', fout: '', naam: 'Printer', code: printProc < 100 ? 'RUNNING' : 'FINISH', toestand: printProc < 100 ? 'Printen' : 'Print klaar', bestand: 'Kerstster.3mf',
        procent: printProc, rest_min: Math.max(0, Math.round(180 - (t - printStart) / MIN)), laag: Math.round(printProc * 1.8), lagen: 180,
        spuitkop: printProc < 100 ? 219.6 : 31, spuitkop_doel: printProc < 100 ? 220 : 0, bed: printProc < 100 ? 54.8 : 27, bed_doel: printProc < 100 ? 55 : 0, printfout: 0,
        ams: [{soort: 'PLA', kleur: '#00AE42', rest: 72, actief: false}, {soort: 'PLA', kleur: '#FFFFFF', rest: 40, actief: true}, {soort: 'PLA', kleur: '#000000', rest: 88, actief: false}, {soort: 'PETG', kleur: '#C12E1F', rest: 15, actief: false}],
        bijgewerkt: Math.round(t / 1000), verbonden: true},
      tv: {status: 'ok', fout: '', aan: STAND.tv, stand: STAND.tv ? STAND.tvStand : 'Uit', naam: STAND.tv ? 'Televisie' : ''},
      accusturing: {aan: STAND.sturing.aan, laden: STAND.sturing.laden, ontladen: STAND.sturing.ontladen, actief: STAND.sturing.aan,
        tekst: !STAND.sturing.aan ? 'Uit' : v.accu < -5 ? 'Laadt met zon' : v.accu > 5 ? 'Ontlaadt (dure stroom)' : 'Wacht', setpunt: 0, kan: true},
      nas: {status: 'ok', fout: '', problemen: [], model: 'DS920+', dsm: '7.2', temp: 41, heet: false, aan_sinds: new Date(t - 23 * 864e5).toISOString(), cpu: Math.round(6 + ruis(t, 3) * 4), geheugen: 38,
        net_in: Math.round(12000 + ruis(t, 5) * 9000), net_uit: Math.round(3000 + ruis(t, 6) * 2000),
        volumes: [{naam: 'Volume 1', totaal: 15.9e12, gebruikt: 9.4e12, status: 'normal'}],
        schijven: [1, 2, 3, 4].map(i => ({naam: 'Drive ' + i, model: 'Demo 8TB', temp: 33 + i, ok: true, status: 'normal'})), backups: [], update: null},
      scenes: [{id: 'film', naam: 'Film kijken', ico: 'tv'}, {id: 'slapen', naam: 'Welterusten', ico: 'maan'}, {id: 'weg', naam: 'Weg van huis', ico: 'slot'}],
      automeldingen: [],
      solaredge: {zon: rond(v.zon, 1), zon_dc: rond(v.zon * 1.04, 1), zon_kwh: rond(S.zonKwh, 3),
        omvormers: [{host: 'oost', w: rond(v.zon * .54, 1), kwh: rond(S.zonKwh * .54, 3), temp: rond(18 + v.zon / 120, 1), status: v.zon > 0 ? 'levert' : 'nacht'},
          {host: 'west', w: rond(v.zon * .46, 1), kwh: rond(S.zonKwh * .46, 3), temp: rond(17 + v.zon / 130, 1), status: v.zon > 0 ? 'levert' : 'nacht'}]},
      hue: hueNu(t),
      tado: {status: 'ok', fout: '', leeftijd: 20, interval: 60, zones: [['woon', 'Woonkamer', 20.3, 52], ['slaap', 'Slaapkamer', 17.2, 58], ['bad', 'Badkamer', 19.1, 66], ['zolder', 'Zolder', 16.8, 49]].map(([id, naam, temp, vocht]) => {
        const z = STAND.tado[id], tt = rond(temp + ruis(t, temp) * .3, 1);
        return {id, naam, type: 'HEATING', temp: tt, vocht, aan: z.aan, doel: z.aan ? z.doel : null, verwarmt: z.aan && z.doel > tt ? Math.min(100, Math.round((z.doel - tt) * 60)) : 0, handmatig: false, open_raam: false, online: true}; })},
      jablotron: {status: 'ok', fout: '', schakelaars: [], secties: [{id: 'huis', naam: 'Woning', systeem: 'Demo', stand: STAND.alarm, kan: true, deels: false}]},
      tegels: ['scene', 'energie', 'accu', 'klok', 'apparaten', 'weer', 'sonos'],
      volgorde: STAND.volgorde || {},
      bronnen: Object.fromEntries(['homewizard', 'anker', 'solaredge', 'meters', 'weer', 'prijzen', 'sonos', 'hue', 'nas', 'tv', 'jablotron', 'tado', 'agenda', 'bambu', 'surepet', 'auto', 'roborock'].map(k => [k, {ok: true, leeftijd: 2}])),
      versie: 'demo', update: null,
    };
  }

  // ── bediening: alles verandert alleen de simulatie ──
  function opdracht(pad, b) {
    let m;
    if ((m = pad.match(/^\/api\/hw\/([^/]+)\/schakel$/))) { if (m[1] in STAND.stekker) STAND.stekker[m[1]] = !!b.aan; return {ok: true}; }
    if ((m = pad.match(/^\/api\/hue\/lamp\/([^/]+)$/))) { STAND.hue[m[1]] = {...STAND.hue[m[1]], aan: !!b.aan}; return {ok: true}; }
    if ((m = pad.match(/^\/api\/hue\/groep\/([^/]+)$/))) {
      const k = HUE.find(x => x.id === m[1]); if (k) k.lampen.forEach(([id]) => { STAND.hue[id] = {...STAND.hue[id], ...(b.aan != null ? {aan: !!b.aan} : {}), ...(b.bri != null ? {bri: +b.bri, aan: true} : {})}; });
      return {ok: true};
    }
    if ((m = pad.match(/^\/api\/sonos\/([^/]+)\/([^/]+)$/))) {
      const p = SPELERS.find(x => x.id === m[1]); if (!p) return {ok: false};
      const a = m[2], t = Date.now();
      if (a === 'play' || a === 'speel') { p.stand = 'PLAYING'; p.start = t; }
      else if (a === 'pause' || a === 'pauze' || a === 'stop') p.stand = 'PAUSED_PLAYBACK';
      else if (a === 'next' || a === 'volgende') { p.nr = (p.nr + 1) % NUMMERS.length; p.start = t; }
      else if (a === 'previous' || a === 'vorige') { p.nr = (p.nr + NUMMERS.length - 1) % NUMMERS.length; p.start = t; }
      else if (a === 'volume') p.volume = Math.max(0, Math.min(100, +b.waarde || 0));
      else if (a === 'mute') p.stil = !!b.waarde;
      else if (a === 'favoriet') { const f = FAVORIETEN.find(x => x.id === b.id); if (f) { p.nr = f.nr; p.start = t; p.stand = 'PLAYING'; } }
      else if (a === 'speelpauze' || a === 'toggle') { p.stand = p.stand === 'PLAYING' ? 'PAUSED_PLAYBACK' : 'PLAYING'; if (p.stand === 'PLAYING') p.start = t; }
      return {ok: true};
    }
    if ((m = pad.match(/^\/api\/tado\/([^/]+)$/))) { const z = STAND.tado[m[1]]; if (z) { if (b.temp != null) { z.doel = +b.temp; z.aan = true; } if (b.uit) z.aan = false; if (b.schema) z.aan = true; } return {ok: true}; }
    if ((m = pad.match(/^\/api\/jablotron\/([^/]+)$/))) { if (b.stand) STAND.alarm = b.stand; return {ok: true}; }
    if ((m = pad.match(/^\/api\/tv\/([^/]+)$/))) { if (m[1] === 'aan') STAND.tv = true; else if (m[1] === 'uit') STAND.tv = false; else if (m[1] === 'aanuit' || m[1] === 'power') STAND.tv = !STAND.tv; else if (b.waarde) STAND.tvStand = String(b.waarde); return {ok: true}; }
    if ((m = pad.match(/^\/api\/roborock\/([^/]+)$/))) { const a = b.actie || ''; STAND.robot = /start|schoon|clean/i.test(a) ? {bezig: true, tot: Date.now() + 20 * MIN} : {bezig: false, tot: Date.now() + 60 * MIN}; return {ok: true}; }
    if (pad === '/api/accu/sturing') { Object.assign(STAND.sturing, b || {}); return {ok: true}; }
    if (pad.startsWith('/api/scene/')) return {ok: true, fouten: []};
    if (pad === '/api/meldingen/weg') { MELDINGEN = (MELDINGEN || []).filter(x => x.id !== b.id); return {ok: true}; }
    if (pad === '/api/volgorde') { STAND.volgorde = {...(STAND.volgorde || {}), [b.lijst]: b.ids}; return {ok: true}; }
    if (pad === '/api/hue/indeling') { STAND.indeling = b; return {ok: true}; }
    return {ok: true};
  }

  const antwoord = (x, status = 200) => Promise.resolve(new Response(JSON.stringify(x), {status, headers: {'Content-Type': 'application/json'}}));
  const echteFetch = window.fetch.bind(window);
  window.fetch = (invoer, opties = {}) => {
    const url = typeof invoer === 'string' ? invoer : invoer.url;
    const pad = new URL(url, location.href).pathname.replace(/^.*?(\/api\/)/, '$1');
    if (!pad.startsWith('/api/')) return echteFetch(invoer, opties);
    const methode = (opties.method || 'GET').toUpperCase();
    if (methode === 'GET') {
      if (pad === '/api/state') return antwoord(staat());
      if (pad === '/api/historie') return antwoord(histNu());
      if (pad === '/api/sonos-favorieten') return antwoord({favorieten: FAVORIETEN.map(({nr, ...f}) => ({...f, plaat: false}))});
      return antwoord({}, 404);
    }
    let b = {}; try { b = opties.body ? JSON.parse(opties.body) : {}; } catch (e) { /* geen JSON */ }
    return antwoord(opdracht(pad, b));
  };
})();
