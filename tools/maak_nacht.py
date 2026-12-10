#!/usr/bin/env python3
"""Maakt de nachtversie van de scène "Nu": nu-basis.svg -> nu-nacht.svg.

Donkere lucht met maan en sterren op de plek van de zon, donkere omgeving,
binnenverlichting aan (warme ramen, lamp, lichtschijnsel op het gras).
Na elke wijziging aan nu-basis.svg opnieuw draaien:

    python3 tools/maak_nacht.py config/www/paneel
"""
import random
import re
import sys
from pathlib import Path

map_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "config/www/paneel")
svg = (map_dir / "nu-basis.svg").read_text(encoding="utf-8")

# ── kleuren: dag -> nacht ──
KLEUREN = {
    # lucht
    "#3a78d0": "#07112a", "#76ace4": "#13234a", "#bfdcf2": "#2a3961",
    # wolken
    'stop-color="#ffffff"': 'stop-color="#3a4870"', "#dbe9f6": "#26324f",
    # heuvels, bomen, gras
    "#9fd3ad": "#283d55", "#5db55f": "#1d4230", "#4aa54d": "#183a27",
    "#2f7c37": "#143a1d", "#3d9145": "#1b4624", "#3e9346": "#1b4624", "#347f3b": "#163c1d",
    "#43984a": "#1d4826", "#367f3c": "#163c1d", "#5a4330": "#2b2018",
    "#4a9e46": "#1a4520", "#2f7533": "#143218", "#1e3324": "#111a14", "#5cb55a": "#24502a",
    # windmolens en mast
    "#f2f7fb": "#4b587a", "#d4dae1": "#6f7887", "#e8edf2": "#7d8694", "#6a717b": "#3d434c",
    # huis
    "#3a3f49": "#23272e", "#4a505b": "#2d323a", "#2b2f36": "#1b1e23", "#3d424d": "#2a2e36",
    "#2a2e35": "#1a1d22", "#3b414b": "#252930", "#2c3038": "#1e2127", "#23272d": "#17191d",
    "#1f2329": "#141619", "#6a717c": "#454b55", "#5b616b": "#3c414a",
    # zonnepanelen: geen weerspiegeling
    "#3a5a9a": "#1d2e52", "#22386a": "#16264a", "#a9bbd8": "#53668a", "#7f97c2": "#3f5378",
    # binnen: licht aan
    "#d9cbb6": "#f2c97f", "#eadfcf": "#ffe0a3",
    "#3d5068": "#ffe7a6", "#1d2a3a": "#ffc95a", "#121a24": "#f0a63a",   # ruiten
    # deurklink in het donker
    "#e7e9ec": "#8d939b",
    # wolkschaduw, bomenrij in de verte
    "#c9dcef": "#222c48", "#3f8f4a": "#173a24",
    # tuinpad, bakstenen plint/schoorsteen, dakpannen
    "#d8cfbd": "#4a463e", "#bfb5a1": "#3b372f", "#6b5248": "#2e2420", "#8a736a": "#3a302b", "#353a43": "#20232a",
    # voordeur, buitenlamp aan
    "#b98a55": "#5a4126", "#9c6f3f": "#47321d", "#e8e2c8": "#ffe08a",
    # bloemen
    "#ff6b6b": "#6e3434", "#ffd166": "#7a6630", "#f78fb3": "#6a3d52",
}
for dag, nacht in KLEUREN.items():
    if dag not in svg:
        sys.exit(f"kleur {dag} niet gevonden in nu-basis.svg")
    svg = svg.replace(dag, nacht)

# ── zon -> maan met sterren ──
random.seed(7)
sterren = []
for _ in range(70):
    x, y = random.uniform(0, 800), random.uniform(0, 250)
    if (x - 175) ** 2 + (y - 90) ** 2 < 60 ** 2 or 540 < x < 690 and 120 < y < 200:
        continue
    r = random.choice((0.6, 0.8, 1.0, 1.0, 1.3, 1.7))
    o = random.uniform(0.35, 0.95) * (1 - y / 420)
    sterren.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" opacity="{o:.2f}"/>')
twinkel = "".join(
    f'<path d="M{x} {y - 6}L{x + 1.2} {y - 1.2}L{x + 6} {y}L{x + 1.2} {y + 1.2}L{x} {y + 6}'
    f'L{x - 1.2} {y + 1.2}L{x - 6} {y}L{x - 1.2} {y - 1.2}Z"/>'
    for x, y in ((420, 40), (610, 70), (300, 150), (60, 120), (745, 30)))

MAAN = f"""  <!-- ZON-BEGIN (nacht: maan en sterren) -->
  <defs>
    <radialGradient id="maangloed" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#dfe6ff" stop-opacity=".35"/>
      <stop offset="1" stop-color="#dfe6ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="maankleur" cx=".38" cy=".35" r=".75">
      <stop offset="0" stop-color="#fbf8ea"/>
      <stop offset="1" stop-color="#d5cfb4"/>
    </radialGradient>
  </defs>
  <g fill="#ffffff">{"".join(sterren)}</g>
  <g fill="#ffffff" opacity=".85">{twinkel}</g>
  <circle cx="175" cy="90" r="78" fill="url(#maangloed)"/>
  <circle cx="175" cy="90" r="27" fill="url(#maankleur)"/>
  <g fill="#bfb89c" opacity=".55">
    <circle cx="166" cy="82" r="5.5"/><circle cx="184" cy="98" r="7"/><circle cx="181" cy="77" r="3"/>
    <circle cx="164" cy="101" r="3.5"/><circle cx="191" cy="86" r="2.5"/>
  </g>
  <!-- ZON-EIND -->"""
svg, n = re.subn(r"  <!-- ZON-BEGIN.*?<!-- ZON-EIND -->", lambda m: MAAN, svg, flags=re.S)
assert n == 1, "ZON-markers niet gevonden"

# stippellijn zon -> panelen weg
svg, n = re.subn(r"  <!-- ZONLIJN-BEGIN -->.*?<!-- ZONLIJN-EIND -->", "", svg, flags=re.S)
assert n == 1, "ZONLIJN-markers niet gevonden"

# gedimde gele lijn panelen -> knooppunt weg
PANEELLIJN = '  <path d="M440 222V265" stroke="#8a7a2e" stroke-width="3" stroke-linecap="round"/>\n'
assert PANEELLIJN in svg, "gele paneellijn niet gevonden"
svg = svg.replace(PANEELLIJN, "")

# lamp binnen feller
svg = svg.replace('<circle cx="470" cy="290" r="22" fill="url(#lampgloed)"/>',
                  '<circle cx="470" cy="290" r="40" fill="url(#lampgloed)"/>')

# lichtschijnsel naar buiten
EXTRA = """  <!-- NACHT-EXTRA: licht van binnen -->
  <defs>
    <radialGradient id="schijnsel" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#ffc861" stop-opacity=".45"/>
      <stop offset="1" stop-color="#ffc861" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="lichtkegel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffd27a" stop-opacity=".5"/>
      <stop offset="1" stop-color="#ffd27a" stop-opacity=".05"/>
    </linearGradient>
  </defs>
  <ellipse cx="511" cy="338" rx="120" ry="16" fill="url(#schijnsel)"/>
  <ellipse cx="406" cy="275" rx="38" ry="38" fill="url(#schijnsel)" opacity=".5"/>
  <ellipse cx="406" cy="338" rx="40" ry="7" fill="url(#schijnsel)"/>
  <ellipse cx="454" cy="207" rx="22" ry="18" fill="url(#schijnsel)" opacity=".6"/>
  <!-- buitenlamp boven de deur: licht valt recht naar beneden op deur en stoep -->
  <circle cx="345" cy="263" r="10" fill="url(#schijnsel)"/>
  <path d="M341 265H349L368 333H322Z" fill="url(#lichtkegel)"/>
  <ellipse cx="345" cy="337" rx="30" ry="8" fill="url(#schijnsel)"/>"""
assert "<!-- NACHT-EXTRA -->" in svg
svg = svg.replace("  <!-- NACHT-EXTRA -->", EXTRA)

svg = svg.replace('<!-- Scène voor de kaart "Nu"', '<!-- NACHTVERSIE (gemaakt door tools/maak_nacht.py, niet met de hand bewerken).\n       Scène voor de kaart "Nu"', 1)

# eigen id's, zodat dag en nacht samen in één pagina kunnen staan
svg = svg.replace('id="', 'id="n-').replace("url(#", "url(#n-")

(map_dir / "nu-nacht.svg").write_text(svg, encoding="utf-8")
print("nu-nacht.svg gemaakt,", len(sterren), "sterren")
