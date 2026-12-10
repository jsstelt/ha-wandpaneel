// Wandpaneel – dashboard. Haalt elke 3 s /api/state op en tekent de ingeschakelde tegels.
const $ = s => document.querySelector(s);
const DAGEN = ['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'];
const MAANDEN = ['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];

function watt(v) {
  if (v === null || v === undefined || isNaN(v)) return '–';
  const a = Math.abs(v);
  return a >= 1000 ? (v / 1000).toLocaleString('nl-NL', {maximumFractionDigits: 1}) + ' kW'
                   : Math.round(v).toLocaleString('nl-NL') + ' W';
}
const getal = (v, d = 1) => v === null || v === undefined ? '–' : Number(v).toLocaleString('nl-NL', {maximumFractionDigits: d});

// ── tegels ──
const TEGELS = {
  scene: {
    klasse: 'scene span2',
    html: `<img class="dag" src="/static/scene/nu-basis.svg" alt="">
           <img class="nacht" src="/static/scene/nu-nacht.svg" alt="" style="display:none">
           <img class="flow" data-f="zon" src="/static/scene/flow-zon.svg" alt="">
           <img class="flow" data-f="accu-uit" src="/static/scene/flow-accu-uit.svg" alt="">
           <img class="flow" data-f="accu-in" src="/static/scene/flow-accu-in.svg" alt="">
           <img class="flow" data-f="net-in" src="/static/scene/flow-net-in.svg" alt="">
           <img class="flow" data-f="net-uit" src="/static/scene/flow-net-uit.svg" alt="">
           <div class="l" data-v="soc" style="left:62.5%;top:88%">Accu –</div>
           <div class="w" data-v="zon" style="left:12.5%;top:94.7%">–</div>
           <div class="w" data-v="huis" style="left:37.5%;top:94.7%">–</div>
           <div class="w" data-v="accu" style="left:62.5%;top:94.7%">–</div>
           <div class="w" data-v="net" style="left:87.5%;top:94.7%">–</div>`,
    bijwerken(el, s) {
      const w = s.waarden;
      el.querySelector('.dag').style.display = s.dag ? '' : 'none';
      el.querySelector('.nacht').style.display = s.dag ? 'none' : '';
      const aan = {
        'zon': (w.zon || 0) > 5,
        'accu-uit': (w.accu || 0) > 5, 'accu-in': (w.accu || 0) < -5,
        'net-in': (w.net || 0) > 5, 'net-uit': (w.net || 0) < -5,
      };
      el.querySelectorAll('.flow').forEach(f => f.classList.toggle('aan', !!aan[f.dataset.f]));
      el.querySelector('[data-v=soc]').textContent = 'Accu ' + (w.accu_soc == null ? '–' : Math.round(w.accu_soc) + ' %');
      el.querySelector('[data-v=zon]').textContent = watt(w.zon);
      el.querySelector('[data-v=huis]').textContent = watt(w.huis);
      el.querySelector('[data-v=accu]').textContent = watt(w.accu);
      el.querySelector('[data-v=net]').textContent = watt(w.net);
    },
  },
  energie: {
    html: `<h3>Energie</h3>
           <div class="big" data-v="net">–</div><div class="sub" data-v="richting">&nbsp;</div>
           <div style="margin-top:12px">
             <div class="rij"><span>Afgenomen (totaal)</span><span data-v="imp">–</span></div>
             <div class="rij"><span>Teruggeleverd (totaal)</span><span data-v="exp">–</span></div>
             <div class="rij"><span>Gasmeter</span><span data-v="gas">–</span></div>
           </div>`,
    bijwerken(el, s) {
      const w = s.waarden;
      el.querySelector('[data-v=net]').textContent = watt(w.net);
      el.querySelector('[data-v=richting]').textContent =
        w.net == null ? ' ' : w.net < 0 ? 'Teruglevering aan het net' : 'Afname van het net';
      el.querySelector('[data-v=imp]').textContent = w.import_kwh == null ? '–' : getal(w.import_kwh) + ' kWh';
      el.querySelector('[data-v=exp]').textContent = w.export_kwh == null ? '–' : getal(w.export_kwh) + ' kWh';
      el.querySelector('[data-v=gas]').textContent = w.gas == null ? '–' : getal(w.gas, 2) + ' m³';
    },
  },
  accu: {
    html: `<h3>Accu</h3>
           <div class="big" data-v="soc">–</div>
           <div class="balk"><i data-v="balk" style="width:0"></i></div>
           <div class="sub" data-v="status">&nbsp;</div>
           <div style="margin-top:12px">
             <div class="rij"><span>Zon</span><span data-v="zon">–</span></div>
             <div class="rij"><span>Naar huis</span><span data-v="uit">–</span></div>
           </div>`,
    bijwerken(el, s) {
      const w = s.waarden;
      el.querySelector('[data-v=soc]').textContent = w.accu_soc == null ? '–' : Math.round(w.accu_soc) + ' %';
      el.querySelector('[data-v=balk]').style.width = (w.accu_soc || 0) + '%';
      el.querySelector('[data-v=status]').textContent =
        w.accu == null ? ' ' : w.accu > 5 ? 'Ontladen · ' + watt(w.accu) : w.accu < -5 ? 'Laden · ' + watt(-w.accu) : 'In rust';
      el.querySelector('[data-v=zon]').textContent = watt(w.zon);
      el.querySelector('[data-v=uit]').textContent = watt(w.accu_uit);
    },
  },
  klok: {
    html: `<h3>Tijd</h3><div class="big" data-v="tijd">–</div><div class="sub" data-v="datum"></div>`,
    bijwerken(el) {
      const d = new Date();
      el.querySelector('[data-v=tijd]').textContent = d.toTimeString().slice(0, 5);
      el.querySelector('[data-v=datum]').textContent = `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]}`;
    },
  },
};

let opbouw = '';
function tekenen(s) {
  const sleutel = s.tegels.join(',');
  if (sleutel !== opbouw) {                       // tegels gewijzigd → opnieuw opbouwen
    opbouw = sleutel;
    $('#grid').innerHTML = s.tegels.length ? '' :
      '<div class="leeg">Nog niets ingesteld. Ga naar <a href="/admin">beheer</a>.</div>';
    for (const id of s.tegels) {
      const t = TEGELS[id]; if (!t) continue;
      const el = document.createElement('section');
      el.className = 'card ' + (t.klasse || ''); el.dataset.tegel = id; el.innerHTML = t.html;
      $('#grid').appendChild(el);
    }
  }
  document.querySelectorAll('[data-tegel]').forEach(el => TEGELS[el.dataset.tegel].bijwerken(el, s));
  $('#naam').textContent = s.naam;
  const d = new Date();
  $('#datum').textContent = `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]} · ${d.toTimeString().slice(0, 5)}`;
  $('#bronnen').innerHTML = Object.entries(s.bronnen)
    .map(([n, b]) => `<span class="stip ${b.ok ? 'ok' : 'bad'}"></span>${n}`).join('');
}

async function verversen() {
  try {
    const r = await fetch('/api/state', {cache: 'no-store'});
    tekenen(await r.json());
  } catch (e) { $('#bronnen').textContent = 'geen verbinding'; }
}
verversen();
setInterval(verversen, 3000);
