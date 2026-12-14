"""Wintertekening: sneeuw op het landschap, het huis, de bomen en de haag, plus een sneeuwpop.

Werkt op de bron-svg's van de klassieke tekening (nu-basis / nu-nacht), vóór het vergroten van het huis:
alles wat na "schaduw onder het huis" komt, wordt daarna met het huis mee vergroot.
Het paneel zet de rest (oprit, auto, buitenunit, rook en vallende vlokken) er zelf overheen."""
import re

DAG = {"sn": "#f7fafd", "sh": "#d3deeb", "hi": "#ffffff", "ver": "#d9e3ee", "mid": "#e8eef6", "bij": "#f1f5fa",
       "lucht": ["#5f93d3", "#9cc2ea", "#d6e8f7"], "grond": ["#fbfdff", "#eaf0f6", "#d6e0eb", "#bcc7d5"], "tak": "#5a4330"}
NACHT = {"sn": "#cdd7ea", "sh": "#98a6c4", "hi": "#eef3fb", "ver": "#6f7f9f", "mid": "#93a2c0", "bij": "#a9b6cf",
         "lucht": ["#0d1528", "#1f2a45", "#3e4a6a"], "grond": ["#c9d3e7", "#aebbd3", "#8f9cb7", "#707b96"], "tak": "#3a2b20"}


def _f(n):
    s = f"{n:.1f}"
    return s[:-2] if s.endswith(".0") else s


def _kap(c, cx, cy, r):
    """Sneeuwkapje op een ronde struik of boomkruin, met een golvende onderrand en een glansrand."""
    L, R = f"{_f(cx - r * .97)} {_f(cy - r * .2)}", f"{_f(cx + r * .97)} {_f(cy - r * .2)}"
    p = (f'M{L}A{_f(r + .5)} {_f(r + .5)} 0 0 1 {R}'
         f'Q{_f(cx + r * .8)} {_f(cy + r * .05)} {_f(cx + r * .56)} {_f(cy - r * .26)}'
         f'Q{_f(cx + r * .33)} {_f(cy - r * .02)} {_f(cx + r * .1)} {_f(cy - r * .32)}'
         f'Q{_f(cx - r * .14)} {_f(cy - r * .06)} {_f(cx - r * .38)} {_f(cy - r * .34)}'
         f'Q{_f(cx - r * .64)} {_f(cy - r * .04)} {L}Z')
    glans = f'M{_f(cx - r * .62)} {_f(cy - r * .72)}Q{_f(cx)} {_f(cy - r * 1.1)} {_f(cx + r * .62)} {_f(cy - r * .72)}'
    return (f'<path d="{p}" fill="{c["sn"]}"/><path d="{glans}" fill="none" stroke="{c["hi"]}" '
            f'stroke-width="{_f(max(.6, r * .09))}" stroke-linecap="round" opacity=".9"/>')


def _ijs(c, x1, x2, y, n, s=1.0):
    """Rij ijspegels van verschillende lengte."""
    p = h = ""
    for i in range(n):
        x = x1 + (x2 - x1) * (i + .5) / n + ((i * 37) % 7 - 3) * .25
        l, w = (2 + ((i * 53 + s * 11) % 9) * .7) * s, .9 * s
        p += f"M{_f(x - w)} {_f(y)}Q{_f(x)} {_f(y + l * .4)} {_f(x)} {_f(y + l)}Q{_f(x + .2)} {_f(y + l * .4)} {_f(x + w)} {_f(y)}Z"
        h += f"M{_f(x - .25)} {_f(y + .6)}V{_f(y + l * .6)}"
    return f'<path d="{p}" fill="{c["hi"]}" opacity=".85"/><path d="{h}" stroke="#fff" stroke-width=".35" opacity=".8"/>'


def _stops(svg, gid, kleuren):
    def vervang(m):
        it = iter(kleuren)
        return re.sub(r'stop-color="[^"]*"', lambda _: f'stop-color="{next(it)}"', m.group(0))
    return re.sub(rf'<linearGradient id="(?:n-)?{gid}"[\s\S]*?</linearGradient>', vervang, svg, count=1)


def _voor(svg, anker, extra):
    return svg.replace(anker, extra + anker, 1)


def winter(svg: str, nacht: bool) -> str:
    c = NACHT if nacht else DAG
    sn, sh, hi = c["sn"], c["sh"], c["hi"]
    # lucht, grond en heuvels
    svg = _stops(svg, "lucht", c["lucht"])
    svg = _stops(svg, "grond", c["grond"])
    svg = re.sub(r'(<path d="M0 290Q120 256 260 274T560 266T800 250V345H0Z" fill=")[^"]*', r"\g<1>" + c["ver"], svg)
    svg = re.sub(r'(<path d="M0 306Q170 264 380 292T800 276V345H0Z" fill=")[^"]*', r"\g<1>" + c["mid"], svg)
    svg = re.sub(r'(<path d="M0 324Q260 290 520 316T800 306V345H0Z" fill=")[^"]*', r"\g<1>" + c["bij"], svg)
    # nevel bij de horizon
    svg = _voor(svg, "<!-- verre heuvels",
                f'<defs><linearGradient id="sn-mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{sn}" stop-opacity="0"/>'
                f'<stop offset=".6" stop-color="{sn}" stop-opacity="0"/><stop offset="1" stop-color="{sn}" stop-opacity="{".22" if nacht else ".45"}"/>'
                f'</linearGradient></defs><rect width="800" height="345" fill="url(#sn-mist)"/>\n  ')
    # bomenrij in de verte
    rij = [(150, 283, 7), (161, 280, 9), (173, 284, 6), (214, 281, 8), (226, 284, 6), (642, 279, 7), (654, 276, 9), (667, 280, 6)]
    svg = _voor(svg, '<path d="M0 306Q170', "".join(_kap(c, *b) for b in rij))
    # glans op de heuvelruggen
    svg = re.sub(r'(<path d="M0 324Q260 290 520 316T800 306V345H0Z" fill="[^"]*"/>)',
                 lambda m: m.group(1) +
                 f'<path d="M0 306Q170 264 380 292T800 276" fill="none" stroke="{hi}" stroke-width="1.2" opacity=".7"/>'
                 f'<path d="M0 324Q260 290 520 316T800 306" fill="none" stroke="{hi}" stroke-width="1.4" opacity=".8"/>'
                 f'<g fill="{sh}" opacity=".35"><ellipse cx="90" cy="318" rx="60" ry="3"/><ellipse cx="700" cy="300" rx="70" ry="3"/>'
                 f'<ellipse cx="420" cy="306" rx="50" ry="2"/></g>', svg, count=1)
    # verre mast
    svg = _voor(svg, "<!-- bomen en struiken -->",
                f'<path d="M606 244.6h20M609 260.6h14" stroke="{sn}" stroke-width="1.5" stroke-linecap="round" opacity=".9"/>\n  ')
    # spar (sneeuw in lagen) en loofboom
    spar = "".join(_kap(c, *b) for b in [(94, 262, 9), (94, 275, 13), (94, 290, 15.5), (94, 305, 14)])
    spar += (f'<g fill="{sn}"><ellipse cx="81" cy="296" rx="3" ry="1.3"/><ellipse cx="107" cy="284" rx="2.6" ry="1.2"/>'
             f'<ellipse cx="86" cy="312" rx="3.2" ry="1.3"/><ellipse cx="103" cy="318" rx="2.8" ry="1.2"/></g>'
             f'<path d="M86.5 257q2-6 6-9" stroke="{sn}" stroke-width="1.6" fill="none" stroke-linecap="round"/>')
    loof = "".join(_kap(c, *b) for b in [(598, 290, 24), (590, 282, 13), (610, 296, 9), (632, 318, 15), (626, 313, 7), (572, 324, 10)])
    loof += (f'<g fill="{sn}"><ellipse cx="584" cy="300" rx="3" ry="1.2"/><ellipse cx="612" cy="306" rx="2.4" ry="1"/>'
             f'<ellipse cx="600" cy="276" rx="2.5" ry="1"/></g>')
    svg = _voor(svg, "<!-- grond -->", spar + loof + "\n  ")
    # grassprieten onder de sneeuw, horizonlijn wit
    svg = re.sub(r'(<!-- grassprieten -->\s*<g [^>]*opacity=")[^"]*', r"\g<1>0", svg, count=1)
    svg = re.sub(r'(<path d="M0 332H800" stroke=")[^"]*', r"\g<1>" + hi, svg, count=1)
    # grond: duinen, schaduwen en glinsters (vóór het huis-deel, dus niet vergroot)
    gl = ""
    for i in range(70):
        rnd = lambda k, a: ((k * 9301 + 49297) % 233280) / 233280 * a  # noqa: E731
        gl += f'<circle cx="{_f(rnd(i + 3, 800))}" cy="{_f(336 + rnd(i * 7 + 1, 100))}" r="{_f(.35 + rnd(i * 13, .6))}"/>'
    svg = _voor(svg, "<!-- schaduw onder het huis -->",
                f'<g fill="{hi}" opacity=".9"><path d="M0 338Q40 333 80 336T160 335T240 338V342H0Z"/>'
                f'<path d="M600 340Q660 333 720 337T800 335V343H600Z"/></g>'
                f'<g fill="{sh}" opacity=".45"><ellipse cx="120" cy="346" rx="70" ry="3"/><ellipse cx="380" cy="372" rx="110" ry="4"/>'
                f'<ellipse cx="690" cy="360" rx="90" ry="3.5"/><ellipse cx="560" cy="350" rx="40" ry="2"/></g>'
                f'<g fill="#fff" opacity="{".55" if nacht else ".9"}">{gl}</g>\n  ')
    # voetstappen van de voordeur
    vs = ""
    for i in range(9):
        x, y = 343 - i * 9.5, 334.5 + i * 1.6
        vs += f'<ellipse cx="{_f(x + (1.6 if i % 2 else -1.6))}" cy="{_f(y)}" rx="1.4" ry=".75" transform="rotate(-8 {_f(x)} {_f(y)})"/>'
    svg = _voor(svg, "<!-- mast voor het net -->", f'<g fill="{sh}" opacity=".8">{vs}</g>\n  ')
    # mast: dwarsbalken, isolatoren, draden en kastje
    svg = _voor(svg, "<!-- ── vaste stroomlijnen",
                f'<path d="M672 242.2h36M678 260.4h24" stroke="{sn}" stroke-width="1.8" stroke-linecap="round"/>'
                f'<g fill="{sn}"><ellipse cx="674" cy="238.8" rx="2.4" ry="1.1"/><ellipse cx="706" cy="238.8" rx="2.4" ry="1.1"/>'
                f'<ellipse cx="680" cy="257.3" rx="2" ry=".9"/><ellipse cx="700" cy="257.3" rx="2" ry=".9"/></g>'
                f'<path d="M708 243.2Q752 257.2 800 251.2M702 261.2Q750 275.2 800 269.2" fill="none" stroke="{hi}" stroke-width=".6" opacity=".7"/>'
                f'<path d="M677 318.5Q677 314.5 681 314.8H699Q703 314.5 703 318.5Z" fill="{sn}"/>{_ijs(c, 680, 700, 319.3, 5, .6)}'
                f'<path d="M688.5 230.2Q690 227 691.5 230.2Z" fill="{sn}"/>\n  ')
    # schoorsteen
    svg = _voor(svg, "<!-- ── huis: lange zijde ── -->",
                f'<path d="M489.6 143Q489.3 137.6 494.5 137.9Q497 135.6 500 137Q503.5 135.3 506.5 137.4Q511.8 137.4 511.4 143'
                f'Q509 141.6 506 142.4Q503 141 500 142.3Q496 141.2 493 142.5Q491 141.8 489.6 143Z" fill="{sn}"/>'
                f'<path d="M492 138.8Q500 136.3 509 138.5" stroke="{hi}" stroke-width=".7" fill="none"/>{_ijs(c, 492, 509, 143, 4, .55)}\n  ')
    # dak: laag sneeuw over de pannen (de panelen komen er daarna overheen)
    svg = _voor(svg, '<path d="M306 238H452"',
                f'<path d="M306 238L373 164H512L452 238Z" fill="{sn}"/><g stroke="{sh}" stroke-width=".8" opacity=".55">'
                f'<path d="M314.4 228.75H459.5M322.75 219.5H467M331.1 210.25H474.5M339.5 201H482M347.9 191.75H489.5M356.25 182.5H497M364.6 173.25H504.5"/></g>'
                f'<defs><linearGradient id="sn-dakglans" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/>'
                f'<stop offset="1" stop-color="{sh}" stop-opacity=".35"/></linearGradient></defs>'
                f'<path d="M306 238L373 164H512L452 238Z" fill="url(#sn-dakglans)"/>\n  ')
    # panelen: richel onderaan en plukjes; nok en dakrand met ijspegels
    svg = _voor(svg, "<!-- ── huis: opengewerkte kopgevel ── -->",
                f'<path d="M333.6 229Q338 225.2 346 226.3Q352 224.6 360 226Q368 224.4 377 225.9Q386 224.8 394 226.2Q404 224.4 413 226'
                f'Q422 224.9 431 226.1Q438 225 443.6 227.2L442.2 229Z" fill="{sn}"/>'
                f'<g fill="{sn}" opacity=".95"><path d="M356 226Q359 222 363 223.3Q361 225.4 358.5 226Z"/>'
                f'<path d="M379 226Q382.5 221.4 386.5 222.8Q384 225.2 381 226Z"/><path d="M401 226Q404 222.6 408.5 223.6Q406 225.4 403 226Z"/>'
                f'<path d="M424 226Q427 223 430.5 224Q428.6 225.6 426 226Z"/>'
                f'<path d="M378.5 177.4H489.6L488.4 179Q470 180.2 450 179.2T410 179.6T380 179Z"/>'
                f'<path d="M346 216Q349 214.2 353 214.8L351.6 216.4Z"/><path d="M370 190Q373 188.3 377 189L375.6 190.4Z"/></g>'
                f'<path d="M369.5 166Q370 158.4 378.5 158.6H508Q515.6 158.8 515 164.2Q512.6 167.2 507 166Q500 168.2 492 166.4Q484 168.4 476 166.6'
                f'Q466 168.6 456 166.6Q446 168.4 436 166.6Q424 168.6 414 166.6Q402 168.4 392 166.6Q382 168.2 375 166.4Q371.4 167.4 369.5 166Z" fill="{sn}"/>'
                f'<path d="M376 160.8H508" stroke="{hi}" stroke-width="1.2" stroke-linecap="round"/>'
                f'<path d="M368 172L306.5 239.5" stroke="{sn}" stroke-width="3.2" stroke-linecap="round"/>'
                f'<path d="M302 240.6Q302.6 235 309 235.4H449Q455.8 235.2 455.6 240.4Q452 242.6 446 241.4Q438 243.4 430 241.6Q420 243.6 410 241.6'
                f'Q398 243.6 388 241.6Q376 243.6 366 241.6Q354 243.6 344 241.6Q332 243.6 322 241.6Q312 243.4 306 241.8Q303 242.2 302 240.6Z" fill="{sn}"/>'
                f'<path d="M308 236.8H450" stroke="{hi}" stroke-width="1" stroke-linecap="round"/>{_ijs(c, 308, 452, 243, 20, 1.1)}'
                f'<path d="M321 243.5h8M327 243.5v3" stroke="{sn}" stroke-width="1.4" stroke-linecap="round"/>\n  ')
    # kopgevel
    svg = _voor(svg, '<path d="M452 238V332M570 238V332"',
                f'<path d="M439.8 237.6L512 152.8L584.2 237.6" fill="none" stroke="{sn}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>'
                f'<path d="M441.4 234.6L512 151L582.6 234.6" fill="none" stroke="{hi}" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"/>'
                f'<g fill="{sn}"><path d="M436 240.5Q437.5 234.5 444 236.4L446.6 241.2Q441 243 436 240.5Z"/>'
                f'<path d="M588 240.5Q586.5 234.5 580 236.4L577.4 241.2Q583 243 588 240.5Z"/></g>'
                f'{_ijs(c, 438, 446, 243, 3, .9)}{_ijs(c, 578, 586, 243, 3, .9)}\n  ')
    # berging (alleen als die er is)
    svg = _voor(svg, "<!-- SCHUUR-EIND -->",
                f'<path d="M562 262.4Q561.4 255.6 568 256H640Q646.8 255.6 646 262.4Q642 264.4 636 263Q628 265 620 263.2Q610 265 600 263.2'
                f'Q590 265 580 263.2Q570 265 566 263.4Q563.4 263.8 562 262.4Z" fill="{sn}"/>'
                f'<path d="M566 257.8H642" stroke="{hi}" stroke-width=".9" stroke-linecap="round"/>{_ijs(c, 566, 642, 270.4, 11, .9)}'
                f'<path d="M570 331.5Q585 328 600 330T644 331.5Z" fill="{sn}" opacity=".9"/>\n  ')
    # haag, bloemen onder de sneeuw en een sneeuwpop
    haag = "".join(_kap(c, *b) for b in [(270, 320, 6), (282, 318, 7), (296, 319, 6.5), (310, 318, 7), (320, 321, 5)])
    haag += f'<path d="M262 325Q264 320.5 268 322.8Q290 321 322 322.4Q326 322 326 325.2Q296 324.2 262 325Z" fill="{sn}" opacity=".85"/>'
    bloem = f'<path d="M722 334Q726 323 734 324.5Q741 323.4 745 334Z" fill="{sn}"/><circle cx="731" cy="327.4" r="1.4" fill="#ff6b6b" opacity=".75"/>'
    svg = _voor(svg, "<!-- vaste lijnen panelen", haag + bloem + _sneeuwpop(c, 748) + "\n  ")
    # labels onderin weg: op de witte grond worden ze zichtbaar, het paneel zet de waarden er zelf neer
    # (het commentaar blijft staan: daarop wacht het vergroten van het huis in main.tekening)
    svg = re.sub(r"(<!-- labels onderin[^>]*-->)[\s\S]*?</g>", r"\1", svg, count=1)
    return svg


def _sneeuwpop(c, x):
    sn, sh, tak = c["sn"], c["sh"], c["tak"]
    d = x - 757          # getekend rond x = 757
    return (f'<g transform="translate({d} 0)"><ellipse cx="757" cy="334.2" rx="11" ry="2" fill="{sh}" opacity=".7"/>'
            f'<circle cx="757" cy="326" r="8.6" fill="{sn}"/><path d="M749.6 330Q757 335.6 764.4 330" fill="none" stroke="{sh}" stroke-width="1.2"/>'
            f'<circle cx="757" cy="313.6" r="6.2" fill="{sn}"/><path d="M752 316.8Q757 320.4 762 316.8" fill="none" stroke="{sh}" stroke-width=".9"/>'
            f'<circle cx="757" cy="304" r="4.6" fill="{sn}"/><path d="M754 306.8Q757 308.6 760 306.8" fill="none" stroke="{sh}" stroke-width=".7"/>'
            f'<path d="M751.6 312.4L744 306.6M744.8 307.2L742.2 306.4M744.8 307.2L744 304.6M762.4 312.4L770 307.4M769.2 308L771.6 306.6M769.2 308L769.6 305.2" '
            f'stroke="{tak}" stroke-width=".9" stroke-linecap="round" fill="none"/>'
            f'<path d="M752.4 308.4Q757 310.4 761.6 308.4L761.8 310.6Q757 312.6 752.2 310.6Z" fill="#c8323c"/>'
            f'<path d="M759.6 310.4L761 316.4L762.8 315.8L761.6 310Z" fill="#a82a33"/>'
            f'<circle cx="755.4" cy="303" r=".6" fill="#1b1e23"/><circle cx="758.8" cy="303" r=".6" fill="#1b1e23"/>'
            f'<path d="M757 304.4L762 305.4L757 305.6Z" fill="#f08a24"/>'
            f'<g fill="#1b1e23"><circle cx="757" cy="314" r=".55"/><circle cx="757" cy="316.4" r=".55"/><circle cx="757" cy="324" r=".6"/>'
            f'<circle cx="757" cy="327" r=".6"/></g>'
            f'<rect x="752" y="299.2" width="10" height="1.4" rx=".5" fill="#23262c"/><rect x="753.6" y="293.6" width="6.8" height="6" rx=".8" fill="#2b2f36"/>'
            f'<rect x="753.6" y="297.6" width="6.8" height="1.2" fill="#c8323c"/>'
            f'<path d="M753.4 293.8Q757 292.4 760.6 293.8" stroke="{sn}" stroke-width=".9" fill="none" stroke-linecap="round"/></g>')
