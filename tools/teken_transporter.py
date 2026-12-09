#!/usr/bin/env python3
"""Tekent de VW Transporter T6.1 (Indium Grey) voor config/www/paneel/nu-basis.svg.

Het busje wordt in meters beschreven (x = lengte vanaf de neus, y = hoogte,
z = breedte vanaf de zijde die je ziet) en schuin van voren geprojecteerd.
Het resultaat vervangt het blok tussen <!-- BUSJE-BEGIN --> en <!-- BUSJE-EIND -->.

Gebruik:  python3 teken_transporter.py ../config/www/paneel/nu-basis.svg
"""
import math
import re
import sys

S = 34.0                    # pixels per meter
OX, OY = 196.0, 352.0       # scherm-positie van de neus, onderkant, zichtbare zijde
WX, WY = -0.58, -0.15       # richting van de breedte (naar achteren-links-boven)


def P(x, y, z=0.0):
    return (OX + S * x + S * WX * z, OY - S * y + S * WY * z)


def pts(*ps):
    return " ".join(f"{a:.1f},{b:.1f}" for a, b in ps)


def poly(points, fill, extra=""):
    return f'<polygon points="{pts(*points)}" fill="{fill}" {extra}/>'


def line(a, b, stroke, w, extra=""):
    return (f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" '
            f'stroke="{stroke}" stroke-width="{w}" stroke-linecap="round" {extra}/>')


def ellipse_on_front(xc, yc, zc, ry, rz, n=24):
    """Ellips op het voorvlak (x vast)."""
    return [P(xc, yc + ry * math.sin(t), zc + rz * math.cos(t))
            for t in (2 * math.pi * i / n for i in range(n))]


def arc_side(xc, yc, r, a0, a1, n=20):
    return [P(xc + r * math.cos(t), yc + r * math.sin(t))
            for t in (a0 + (a1 - a0) * i / n for i in range(n + 1))]


B = 1.92  # breedte
out = []
add = out.append

# schaduw
cx, cy = P(2.3, 0, B / 2)
add(f'<ellipse cx="{cx:.1f}" cy="{cy + 4:.1f}" rx="{S * 3.2:.1f}" ry="{S * 0.5:.1f}" fill="#000" opacity=".35"/>')

# wielen aan de verre kant (grotendeels verstopt)
for xw in (0.92, 3.92):
    c = P(xw, 0.34, B - 0.12)
    add(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{S * 0.34:.1f}" fill="#0f1011"/>')

# dak (van boven zichtbaar)
add(poly([P(1.18, 1.95, 0.05), P(4.78, 1.97, 0.05), P(4.78, 1.97, B - 0.05), P(1.18, 1.95, B - 0.05)],
         "#9ba1a7"))
add(line(P(1.25, 1.96, 0.25), P(4.7, 1.98, 0.25), "#b9bfc5", 1))
add(line(P(1.25, 1.96, B - 0.25), P(4.7, 1.98, B - 0.25), "#b9bfc5", 1))

# zijkant (silhouet met schuine voorruitstijl en korte neus)
side = [P(0, 0.34), P(0, 0.86), P(0.08, 1.02), P(0.58, 1.13), P(1.18, 1.95), P(4.78, 1.97),
        P(4.9, 1.88), P(4.92, 0.42), P(4.84, 0.34)]
add(poly(side, "url(#lak)"))
# glans over de bovenkant van de zijkant
add(poly([P(0.7, 1.16), P(4.9, 1.16), P(4.9, 1.1), P(0.6, 1.1)], "#ffffff", 'opacity=".08"'))

# ramen
glass = "url(#ruit)"
add(poly([P(0.72, 1.2), P(1.14, 1.84), P(1.62, 1.86), P(1.62, 1.2)], glass))
add(poly([P(1.74, 1.2), P(1.74, 1.86), P(3.0, 1.87), P(3.0, 1.2)], glass))
add(poly([P(3.12, 1.2), P(3.12, 1.87), P(4.6, 1.88), P(4.72, 1.78), P(4.72, 1.2)], glass))
for x0 in (1.0, 2.1, 3.5):
    add(line(P(x0, 1.26), P(x0 + 0.28, 1.8), "#ffffff", 5, 'stroke-opacity=".12"'))

# deuren, schuifdeurrail, karakterlijn, grepen
add(line(P(1.68, 0.38), P(1.68, 1.93), "#3c4044", 1.3))
add(line(P(3.06, 0.42), P(3.06, 1.94), "#3c4044", 1.3))
add(line(P(3.06, 1.6), P(4.9, 1.6), "#3c4044", 1.5))
add(line(P(0.3, 1.07), P(4.9, 1.07), "#aab0b6", 1.2))
add(line(P(0.3, 1.03), P(4.9, 1.03), "#3c4044", 1, 'opacity=".7"'))
for xh in (1.5, 1.86):
    a = P(xh, 1.12)
    add(f'<rect x="{a[0]:.1f}" y="{a[1]:.1f}" width="6" height="2" rx="1" fill="#2a2d30"/>')

# zwarte sierlijst onderlangs
add(poly([P(0.12, 0.34), P(4.84, 0.34), P(4.88, 0.46), P(0.1, 0.46)], "#25282b"))

# achterlicht
add(poly([P(4.86, 1.0), P(4.91, 1.0), P(4.91, 1.62), P(4.86, 1.62)], "#c62828"))

# koplamp loopt door op de zijkant
add(poly([P(0.02, 0.85), P(0.3, 0.9), P(0.33, 0.98), P(0.07, 1.0)], "#cfd8e2", 'stroke="#8d99a6" stroke-width=".6"'))
add(poly([P(0.36, 0.86), P(0.5, 0.88), P(0.5, 0.92), P(0.36, 0.9)], "#f39c12"))  # knipperlicht

# wielkasten
for xw in (0.92, 3.92):
    add(poly(arc_side(xw, 0.34, 0.47, 0, math.pi) + [P(xw - 0.47, 0.3), P(xw + 0.47, 0.3)], "#1b1d1f"))

# voorkant: motorkap
add(poly([P(0.08, 1.02, 0), P(0.58, 1.13, 0), P(0.58, 1.13, B), P(0.08, 1.02, B)], "url(#motorkap)"))
# voorruit-vlak met ruit
add(poly([P(0.58, 1.13, 0), P(1.18, 1.95, 0), P(1.18, 1.95, B), P(0.58, 1.13, B)], "#6e7378"))
add(poly([P(0.62, 1.18, 0.1), P(1.14, 1.9, 0.12), P(1.14, 1.9, B - 0.12), P(0.62, 1.18, B - 0.1)], glass))
for z0 in (0.5, 1.0):
    add(line(P(0.66, 1.24, z0), P(1.08, 1.82, z0 + 0.35), "#ffffff", 6, 'stroke-opacity=".13"'))
add(line(P(0.66, 1.2, 0.7), P(0.66, 1.2, 1.3), "#1b1d1f", 1.4))  # ruitenwisser

# voorkant: neus (grille, koplampen, bumper)
nose = [P(0, 0.34, 0), P(0, 0.86, 0), P(0.08, 1.02, 0), P(0.08, 1.02, B), P(0, 0.86, B), P(0, 0.34, B)]
add(poly(nose, "url(#lakvoor)"))
# bovenste grille met chromen lijsten tussen de koplampen
add(poly([P(0.02, 0.85, 0.45), P(0.04, 0.97, 0.45), P(0.04, 0.97, B - 0.45), P(0.02, 0.85, B - 0.45)], "#1f2225"))
add(line(P(0.04, 0.965, 0.05), P(0.04, 0.965, B - 0.05), "#d7dce1", 2.2))
for yb in (0.92, 0.885):
    add(line(P(0.03, yb, 0.5), P(0.03, yb, B - 0.5), "#c4c9ce", 1))
# koplampen (trapezium, LED-lijn)
for z0, z1 in ((0.04, 0.45), (B - 0.04, B - 0.45)):
    add(poly([P(0.0, 0.84, z0), P(0.04, 0.975, z0), P(0.04, 0.965, z1), P(0.02, 0.87, z1)],
             "#d3dce6", 'stroke="#8d99a6" stroke-width=".6"'))
    add(line(P(0.01, 0.875, z0 + (z1 - z0) * 0.1), P(0.02, 0.885, z1 - (z1 - z0) * 0.1), "#ffffff", 1.6))
    c = P(0.03, 0.93, z0 + (z1 - z0) * 0.45)
    add(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="2.3" fill="#f6f9ff" stroke="#8d99a6" stroke-width=".7"/>')
# embleem (neutraal, zonder merkteken)
add(poly(ellipse_on_front(0.03, 0.91, B / 2, 0.085, 0.13), "#1a1c1e", 'stroke="#d7dce1" stroke-width="1.5"'))
# kenteken (geel)
add(poly([P(0, 0.66, 0.68), P(0, 0.78, 0.68), P(0, 0.78, 1.24), P(0, 0.66, 1.24)], "#f2c230",
         'stroke="#2a2a2a" stroke-width=".5"'))
# onderste luchtinlaat
add(poly([P(0, 0.42, 0.28), P(0, 0.62, 0.22), P(0, 0.62, B - 0.22), P(0, 0.42, B - 0.28)], "#16181a"))
add(line(P(0, 0.52, 0.3), P(0, 0.52, B - 0.3), "#2f3336", 1))
# mistlampen
for z0 in (0.1, B - 0.24):
    add(poly([P(0, 0.5, z0), P(0, 0.56, z0), P(0, 0.56, z0 + 0.14), P(0, 0.5, z0 + 0.14)], "#e8edf3"))
# hoekrand neus/zijkant
add(line(P(0, 0.36), P(0, 0.86), "#8f959b", 1))

# buitenspiegel (steekt naar de kijker uit)
add(poly([P(0.62, 1.2, 0), P(0.62, 1.4, 0), P(0.68, 1.4, -0.24), P(0.68, 1.22, -0.24)], "#1e2022"))

# wielen aan de zichtbare kant
for xw in (0.92, 3.92):
    c = P(xw, 0.34)
    r = S * 0.34
    add(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r:.1f}" fill="#141516"/>')
    add(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r * 0.62:.1f}" fill="url(#velg)"/>')
    for k in range(5):
        t = 2 * math.pi * k / 5 - math.pi / 2
        add(line(c, (c[0] + r * 0.55 * math.cos(t), c[1] + r * 0.55 * math.sin(t)), "#7c838a", 1.6))
    add(f'<circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="{r * 0.18:.1f}" fill="#5c636a"/>')

block = ("<!-- BUSJE-BEGIN (gegenereerd door tools/teken_transporter.py) -->\n  <g>\n    "
         + "\n    ".join(out) + "\n  </g>\n  <!-- BUSJE-EIND -->")

path = sys.argv[1]
svg = open(path, encoding="utf-8").read()
svg, n = re.subn(r"<!-- BUSJE-BEGIN.*?<!-- BUSJE-EIND -->", lambda m: block, svg, flags=re.S)
if n != 1:
    sys.exit("markers BUSJE-BEGIN/EIND niet gevonden")
open(path, "w", encoding="utf-8").write(svg)
print("busje getekend:", len(out), "onderdelen")
