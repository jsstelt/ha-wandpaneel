# Wandpaneel

Eigen dashboard voor de woning (FastAPI, in Docker), met een beheerpagina: energie (HomeWizard, Anker Solix, SolarEdge),
licht (Hue), muziek (Sonos, WiiM), verwarming (tado, Adax), camera's, alarm (Jablotron) en meer. Draait zonder Home Assistant;
apparaten kunnen via de ingebouwde HomeKit-brug in Apple Woning.

## Repo-indeling
```
app/                     de webapp (Dockerfile, wandpaneel/ met de Python-code en static/ met de pagina's)
config/www/paneel/       tekeningen van het huis (SVG), worden bij het bouwen in de app gezet
tools/maak_nacht.py      maakt nu-nacht.svg uit nu-basis.svg (na elke wijziging aan de dagversie draaien)
pi/                      installatie en updates op een Raspberry Pi of server (zie docs/pi.md)
demo/                    online demo met voorbeeldgegevens
```
Echte wachtwoorden en tokens komen nooit in de repo.
## Paneel-app (algemeen, met beheerpagina) – `app/`
Draait in Docker op de L4D2-server (192.168.2.5), poort 8080, alleen LAN.
- Dashboard `http://192.168.2.5:8080/` – schaalt mee (telefoon, tablet, pc, wandpaneel).
- Beheer `http://192.168.2.5:8080/admin` – standaard zonder wachtwoord (aan te zetten), plugins, bronnen,
  welke bron welke waarde levert, tegels aan/uit en volgorde.
- Instellingen en geheimen alleen op de server in `/opt/wandpaneel/data/config.json` (600).
- v1.95.0: nieuw kattenpictogram; de kat in het huis heeft ogen, oren, snorharen, poten en een gekrulde staart; kleine zenderlogo's bij favorieten op wit
- v1.94.0: per stekker kiezen wanneer hij weer aan gaat: als hij er weer bij past, of 15 min onder de grens; poort open groen, dicht rood
- v1.93.0: poort-plaatje groen (dicht) of rood (open); meldingen: tijd, Gisteren of weekdag in plaats van de datum
- v1.92.0: stekker die het paneel uitzette gaat na 15 min ruimte weer aan en blijft bewaard na een herstart; instelling HomeWizard op de pagina Energie
- v1.91.0: tijd van de automatische back-up instelbaar; iPad: overzicht vult het scherm, achtergrond tot onderin
- v1.90.0: Automatisering: Hue-stopcontacten weer los te kiezen (alleen aan/uit)
- v1.89.0: trigger ZeroMOUSE ziet een kat (elke kat, schoon of met prooi)
- v1.88.0: schakelknop zonder gekozen apparaat doet niets en zegt dat er een apparaat gekozen moet worden
- v1.87.0: schakelaars met poort of hek in de naam tonen Dicht (aan) en Open (uit)
- v1.86.0: eigen pictogrammen: boodschappenkar (Picnic) en pakketje (DHL)
- v1.85.0: bezorgingen van vandaag (DHL, Picnic) met verwacht tijdvak in de agenda
- v1.84.0: plugin DHL (Mijn DHL): pakketten onderweg, melding bij de bezorger en bezorgd, triggers voor Automatisering
- v1.83.0: Picnic: melding bij Inloggen zichtbaar, reden van Picnic bij een geweigerde login
- v1.82.0: plugin Picnic: volgende bezorging, verwachte aankomst, melding als de bezorger er bijna is, triggers voor Automatisering
- v1.81.0: Lampen ordenen werkt weer (pijlen werden door de ordenmodus van de pagina afgevangen)
- v1.80.0: Verlichting: ook een venster per kamer (helderheid, kleur, wittint)
- v1.79.0: Verlichting: tik op een lamp voor helderheid, kleur (kleurlampen) en wittint
- v1.78.0: Hue-schakelaars niet meer bij Verlichting; batterij bij Automatisering → Hue-schakelaars
- v1.77.0: tv als accessoire (aan, uit, geluid, pauze, harder/zachter, app openen)
- v1.76.0: accessoirelijst: Hue per kamer, Hue-scènes voorlopig verborgen
- v1.75.0: knipperen in een kleur (kleurlampen), daarna oude kleur, helderheid en stand terug
- v1.74.0: Hue-lamp laten knipperen (kort of ± 15 s) zonder de stand te veranderen; Hue-scènes per kamer
- v1.73.0: Hue-scènes (uit de Hue-app) als accessoire in scènes, regels en Hue-schakelaars
- v1.72.0: Automatisering → Hue-schakelaars: per knop in een afbeelding instellen wat kort en lang drukken doen
- v1.70.0: automatisering opgeknapt: inklapbare kaarten met samenvatting, accessoires kiezen per groep, tijdvenster met vinkje
- v1.69.0: HomeKit: X-Sense-melders van twee basisstations kregen dezelfde id (Duplicate AID)
- v1.68.0: back-up naar de NAS ook via SMB (geen tweestapsverificatie)
- v1.67.0: SolarEdge: omvormers zoeken op het netwerk (Modbus TCP, SunSpec)
- v1.66.0: back-up: reden van een geweigerde login tonen, meteen opnieuw proberen met Nu back-up, back-upgebruiker logt in via File Station
- v1.65.0: netwerkinstellingen op een eigen tabblad
- v1.64.0: gezichten: laatst gezien 7 dagen bewaard (ook na herstart), logboek van elke keer kijken, ook de foto van de deurbel
- v1.63.0: stroomlijntjes in de tekening bewegen ook in Safari (iPad/iPhone): vaste keyframes per stand
- v1.62.0: Energie: dag terug (tot een week), week- en maandoverzicht met totalen; Tapo-stekkers niet meer op de HomeWizard-pagina
- v1.61.0: back-up naar de NAS met een eigen gebruiker en wachtwoord; tabbladen bij Instellingen in twee rijen
- v1.60.0: gezichtsherkenning bij de voordeur (alleen x86; personen, trigger in Automatisering); melding print klaar alleen als de print hier klaar ging
- v1.59.0: HomeKit: stekkers per merk (HomeWizard en TP-Link)
- v1.58.0: alle grafieken aan te tikken (tijd en waarde, zoals de energieprijzen); Sonos en WiiM in HomeKit (afspelen/pauze en volume)
- v1.57.0: HomeKit: Hue-schakelaars als knoppen (kort en lang drukken) en camera's met momentopname en live beeld (ffmpeg)
- v1.56.0: plugin X-Sense (rook-, CO- en andere melders) op de pagina Beveiliging, met alarmmelding, batterijmelding en in HomeKit
- v1.55.0: ingebouwde HomeKit-brug (tabblad HomeKit): per apparaat kiezen wat in Apple Woning komt (stekkers, Hue, Jablotron, scènes, thermostaten, apparaat bezig, katten, buitentemperatuur); Home Assistant-resten verwijderd
- v1.54.0: schakelaar Geavanceerd in de instellingen: uit verbergt de ruwe gegevens van de koppelingen
- v1.53.0: nieuwe auto in de tekening: Crafter (bestelbus)
- v1.52.0: netgrens van de accu op de pagina Energie en per stekker op de stekkerkaart, met aan/uit-knop en − / + (stappen van 500 W)
- v1.51.0: instellingen beveiligen met een pincode van 4 cijfers, met een groot ontgrendelscherm met cijfertoetsen (ook handig op tablet en iPad)
- v1.50.0: deurbelmelding vast rechtsboven; stekker uitzetten als het net boven een grens komt; accu laadt nooit boven een maximale netafname; IP-adres van de server instellen (DHCP of vast) met netwerkhulp en automatisch terugzetten
- v1.49.0: trommel van wasmachine en droger draait zolang het programma loopt, afwisselend links- en rechtsom
- v1.48.0: grafiek zon/accu/net als gestapelde staafjes met een lijn voor het saldo (verbruik)
- v1.47.0: Energie: grafiek met zon, accu en net samen, elke lijn aan/uit te zetten; muziekvak weer groot, meldingenvak zo hoog als de meldingen
- v1.46.0: Tapo: status-stipje bij de plugin, stekkers ook op de pagina Verlichting
- v1.45.0: achterste windmolen links uit de tekening; klok in de tekening: meldingen weer normaal (max 5), agenda max 3; keuze volgorde agenda (laatste of eerstvolgende bovenaan)
- v1.44.0: weer in de tekening groter (links: icoon boven de temperatuur); stroomstreepjes langer met meer ruimte
- v1.43.0: klok in de tekening: agenda-vak zo klein als de afspraken, meldingen compact en groter; kerstboom in de tekening schakelt de stekker of Hue-lamp 'Kerstboom'
- v1.42.0: klok en weer ook links in de tekening (naast de zon); Tapo P100 uitlezen hersteld (missing field charging_status)
- v1.41.0: klok rechts in de tekening (agenda op de plek van de klok, meldingen in een eigen vak); zonnestraal eindigt boven de lijn naar het energielogo
- v1.40.0: Sonos-favorieten spelen weer af (metadata werd verminkt ingelezen, fout 402)
- v1.39.0: plugin TP-Link Tapo: stekkers lokaal (ook het nieuwe TPAP-protocol) aan/uit, P110/P115 met verbruik; zoeken in het netwerk; korte teksten bij 'Weer op het dashboard'
- v1.38.0: Sonos-favoriet mislukt: de foutcode van Sonos in de melding en het logboek
- v1.37.0: instelling 'Weer op het dashboard': automatisch, in een vak met de week, bij de klok of rechtsboven in de tekening (klok uit: vanzelf in de tekening); zonnestroom loopt van de panelen met een hoek het logo in
- v1.36.0: vaatwasser pas klaar na het drogen (verbruik onder 1 W, uiterlijk 90 min na het wassen)
- v1.35.0: muziek op het dashboard: max. 3 spelers, speel-streepjes altijd op hun plek (niets verspringt); WiiM-bronnen alleen nog bij Favorieten
- v1.34.0: liggende tablet met scèneknoppen: knoppen onder de ringen (muziek loopt door tot onderaan), tekening bovenin bijgesneden, ringen kleiner; tabbladen Meldingen en Automatisering omgedraaid; schakelaar neemt apparaat over uit bestaande actie
- v1.33.0: scène als schakelaar: één Hue-lamp, stekker of Jablotron-uitgang aan/uit met één knop, met stand op de knop
- v1.32.0: overzicht op iPad liggend: rechterkolom niet hoger dan de tekening, agenda compacter en scrollbaar
- v1.31.0: back-up bij Instellingen, met keuzelijst van gedeelde mappen op de NAS; 'Nu back-up' bewaart de map zelf
- v1.30.0: kattenluik (ZeroMOUSE) toont weer 5 passages
- v1.29.0: startdag van maand/jaar instelbaar; verbruik dit jaar per meter invullen bij Instellingen; 'deze maand' bij kWh-meters en stekkers
- v1.28.0: lijntjes van vaste lengte, dichter bij meer vermogen (5 standen, zonder verspringen); leiding naar de auto grijs
- v1.27.0: energiestekkers: verbruik dit jaar i.p.v. totaalstand
- v1.26.0: instelling 'Jaar begint in' (contractjaar) voor kWh-meters en zelfvoorzienend; zelf ingevulde beginstand per meter
- v1.25.0: kWh-meters: verbruik dit jaar (dagstanden per meter) i.p.v. totaalstand; geen teruglevering bij airco en auto
- v1.24.0: stroom in de tekening als lijntjes (lengte naar vermogen) of bolletjes; vaste leiding in de grond grijs; 'WiiM' correct gespeld
- v1.23.0: Sonos- en WiiM-favorieten naast elkaar in één blok Favorieten (alleen Sonos: hele breedte)
- v1.22.0: pictogram in het venster 'Afspelen op'
- v1.21.0: zonnepanelen-grafiek alleen van 04:00 tot 23:00 (nacht weggelaten)
- v1.20.0: duidelijkere pictogrammen op de WiiM-brontegels
- v1.19.0: logo's van oude TuneIn-favorieten (3FM) via het huidige TuneIn-adres
- v1.18.0: WiiM-bronnen als tegels naast de WiiM-favorieten
- v1.17.0: prijsgrafiek: tik of veeg over een balkje voor tijd en prijs; opmaak bronknoppen op de WiiM-kaart
- v1.16.0: Sonos Favorieten met spelerkeuze na aantikken; aparte WiiM-kaart met bronnen en voorkeuzes; accusturing-schakelaar gaf 'Method Not Allowed'
- v1.15.0: Anker: schakelaar voor het account, knop Zoek accu (Modbus), meerdere accu's samen uitlezen en sturen
- v1.14.0: Anker-accu lokaal via Modbus (elke 5 s), grafiek laden/ontladen met lading, en sturen vanaf het paneel (laden: zon/goedkoop/beide; ontladen: altijd/bij dure stroom/nooit)
- v1.13.0: WiiM: ingangen (Wi-Fi, Bluetooth, Line-in, Optisch, HDMI …) zien en kiezen op de kaart bij Muziek
- v1.12.0: favorieten ook voor de WiiM (zijn voorkeuzes); icoon niet meer over de plaatjes
- v1.11.0: Sonos-favorieten (radio, Spotify-lijsten) bij Muziek: kies een speler en tik om af te spelen
- v1.10.0: Volgorde op elke pagina: ook de plugin-blokken (elk kopje) zijn te verschuiven
- v1.09.0: sneeuwtekening: huis weer even groot als zonder sneeuw (lijnen en stippen vielen ernaast)
- v1.08.0: obstakelfoto's van Roborock-robots met camera op de stofzuigerkaart (tik voor groot)
- v1.07.0: tv-kaart alleen nog Uit, Vol − en Vol +
- v1.06.0: back-up van het hele paneel (alle plugins en instellingen) naar de Synology NAS, elke nacht of met een knop, en als download
- v1.05.0: plugin Synology NAS: kaart bij Overig (volumes, schijven, systeem, back-ups, DSM-update) en meldingen bij problemen
- v1.04.0: tv-kaart toont HDMI als er een externe bron kijkt, in plaats van de laatste zender
- v1.03.0: tv bedienen bij Overig (aan/uit, volume, zender, home/terug, app openen); blokken bij Overig verplaatsbaar met Volgorde
- v1.02.0: plugin Philips TV (koppelen met pincode): tv in het huis als hij echt aan staat, kaart bij Overig
- v0.101.0: wintertekening als er sneeuw ligt en op 1e/2e kerstdag; rook in wolkjes; accu-lijn recht omhoog
- v0.100.0: energielogo hoger; accu-lijn door de verdiepingsvloer, airco-lijn links uit het logo (alleen als de airco draait)
- v0.99.0: up/down-lamp buiten is vierkant
- v0.98.0: hanglamp in de wasruimte; het lampje kleurt mee met de Hue-lamp
- v0.97.0: Accu-lijn met een donkere leiding onder de bolletjes, zodat ze in de verlichte woonkamer blauw blijven.
- v0.96.0: Accu-lijn dieper blauw met donkerder randje: op het gele lamplicht leek hij paars.
- v0.95.0: Kerstboom gedetailleerder: vier lagen met takpunten en schaduw, slingers met lichtjes, kerstballen, mand en cadeautjes.
- v0.94.0: Bolletjes van de stroomlijnen met een donker randje: in de verlichte woonkamer bleef blauw anders niet blauw.
- v0.93.0: Accu: ontladen/laden uit de losse Anker-velden (bleef soms op 0 W staan); camera's: lijnoverschrijding (ONVIF) als trigger in Automatisering; melding 'Iemand bij de voordeur' met foto (tik erop), aan/uit bij Instellingen → Meldingen.
- v0.92.0: Gekleurde bolletjes in Alle meldingen (Instellingen) niet meer uitgerekt; bij Software geen oude 'Bijgewerkt naar …' meer.
- v0.91.0: Van 6 december t/m 1 januari staat er een kerstboom met twinkelende lichtjes in de woonkamer in plaats van de staande lamp.
- v0.90.0: Scènes: duidelijke schakelaar 'Knop op het dashboard', nieuwe scènes staan standaard niet op het dashboard.
- v0.89.0: Huisdier (Sure Petcare) en kattenluik (ZeroMOUSE) in één vak: foto en binnen/buiten bovenin, passages eronder.
- v0.88.0: Hue-schakelaars (Verlichting + trigger in Automatisering); twee kamers boven apart verlicht; up/down-lamp rechts van de voordeur; geen lichtstreepjes meer tegen het dak; rook uit de schoorsteen bij gasverbruik; draden naar de verre mast hersteld; gekozen achtergrond duidelijker; camera-optie bij Onderdelen op het dashboard; meldingen centraal op de server (elk scherm dezelfde, wegtikken geldt overal); lange uitleg in Instellingen loopt niet meer buiten beeld.
- v0.87.0: web-app op het beginscherm (manifest, icoon, scherm blijft aan, laadt vanzelf de nieuwe versie); tekening: huis, auto en lijnen 10% groter, achtergrond gelijk.
- v0.86.0: Anker: na een IP-blokkade (26161) 36 uur wachten i.p.v. 24, zodat de poging de blokkade niet steeds verlengt.
- v0.85.0: Instellingen-tabblad Meldingen (logboek 30 dagen, keuze beeld bij aanbellen); aanbellen toont altijd de gekozen camera; lijntjes accu/net gedempt (40 W, 20 s); Sonos-bron-URI niet meer als titel; geen teller/+x meer bij meldingen; iPad mini: meldingen scrollen.
- v0.84.0: kattenfoto en aanbelmelding blijven 2 minuten staan; iPad mini: muziekkaart compact (knoppen naast de hoes).
- v0.83.0: aanbellen in de meldingen; tik = momentopname van de voordeurcamera op het moment van aanbellen. Wasmachine en droger zelfde blauw. Overig: huisdieren en kattenluik in één blok. Met agenda: muziekkaart compacter, agenda groter.
- v0.82.0: meldingen: bolletje in de kleur van het product (Roborock rood, Bambu groen, kat oranje, auto blauw), tijd vooraan op de tweede regel.
- v0.81.0: meldingen blijven staan tot je erop tikt (max. 7 dagen, per scherm), 5 onder elkaar, nieuwste bovenaan, met datum als ze van een andere dag zijn
- v0.80.0: Overig in blokken naast elkaar (stofzuigers over de volle breedte eronder); Bambu: naam van de printer en status botst niet meer met de verbindingsstatus; ZeroMOUSE: naam van het luik als de kat geen naam heeft
- v0.79.0: ZeroMOUSE (cloud, alleen lezen): kattenfoto op de plek van klok en weer als de kat binnenkomt, laatste passages bij Overig; Bambu Lab-printer lokaal (MQTT + camera): voortgang, temperaturen, filament, camerabeeld bij Overig en melding print klaar/mislukt; meldingen en agenda nieuwste bovenaan
- v0.78.0: Instellingen → Meldingen: per soort melding een schuifje (kat, stofzuiger klaar/vast, auto opgeladen, was/droog/vaat, automatisering)
- v0.77.0: Google Agenda (geheim iCal-adres): op het dashboard in plaats van het weer, wisselend met meldingen; afspraken van vandaag of anders de eerstvolgende dag; het weer van vandaag staat dan naast de klok
- v0.76.0: bij aanbellen springt het paneel naar het overzicht, zodat de melding altijd op de plek van klok en weer staat
- v0.75.0: Anker-fout 26161 (IP-adres een etmaal geblokkeerd): het paneel wacht 24 uur en legt uit dat een nieuw IP-adres (router herstarten) sneller is
- v0.74.0: locatie van de auto niet meer afgerond op 0,1 graad (~10 km), waardoor 'thuis' nooit klopte
- v0.73.0: bij Plaats kun je ook een adres met huisnummer zoeken (OpenStreetMap); de ligging wordt dan tot op de meter ingevuld
- v0.72.0: eigen thuisplek voor de auto (vanzelf geleerd bij laden aan de eigen laadpaal, of 'De auto staat nu thuis' bij Plugin-instellingen → Auto), want de ligging bij Algemeen is vaak het midden van de plaats
- v0.71.0: meldingen in de weerkaart bovenaan uitgelijnd
- v0.70.0: Anker: na een geweigerde login probeert het paneel niet meer vanzelf (anders blokkeert Anker het account); opnieuw na Bewaar bij Anker of na 6 uur, ook na een herstart
- v0.69.0: staand tablet (iPad mini): klok en weer naast elkaar, muziek over de volle breedte; auto rijdt niet heen en weer als de auto even geen gegevens geeft; kopjes in de instellingen groter en vet; Anker bewaart de login in /data en wacht na een geweigerde login een half uur (fout 26161); tellertje met meldingen in de weerkaart, tik = meldingen
- v0.68.0: nieuw tabblad Automatisering in de instellingen: scènes (één knop op het dashboard die meerdere dingen tegelijk schakelt) en regels (als dit, dan dat), met Hue, stekkers, Jablotron, muziek, tado, Adax, stofzuigers en meldingen
- v0.67.0: de auto staat alleen in de tekening als hij thuis is (binnen 100 m); hij rijdt van links aan en achteruit naar links weg
- v0.66.0: parkeerplek van de auto (Skoda) op de pagina Overig: thuis of een kaartje met de afstand; nieuwe plugin Sure Petcare (SureFlap-kattenluik): huisdieren binnen/buiten op Overig en een melding als de kat binnenkomt
- v0.65.0: kat komt natuurlijker de deur uit (zit achter de deur, wandelt, staat stil, springt in een boogje, rent weg); na 5 tikken op de deur kijkt de kat even om het hoekje
- v0.64.0: meldingen op het dashboard (wasmachine, droger, vaatwasser klaar, auto opgeladen, stofzuiger klaar of vast) wisselen elke 10 s af met het weer; aanbelmelding korter (25 s), wacht op de foto van de bezoeker en toont tot dan de voordeurcamera; mooiere was in de trommels, grotere droogtrommel
- v0.63.0: wasmachine en droger: groter groen vinkje (2 uur na klaar), oranje draaiend teken zolang een programma bezig is.
- v0.62.0: tabblad Stofzuiger heet Overig, met de auto en de stofzuigers; het tabblad verdwijnt niet meer zolang Roborock (opnieuw) verbindt.
- v0.61.0: Roborock-kaarten bijgesneden (zonder blauwe rand, doorzichtig) en allemaal even groot; een lange kaart draait een kwartslag als hij zo groter past.
- v0.60.0: Jablotron: per zone kiezen of die op het dashboard staat; camera's netjes onder het kopje; Roborock-kaart blijft altijd zichtbaar (laatst bekende kaart wordt bewaard, na een mislukte poging na een minuut opnieuw); instellingen Auto (VIN, e-mail) werden niet getoond en bij bewaren leeggemaakt – opgelost.
- v0.59.0: accupercentage op de auto groter (beter leesbaar).
- v0.58.0: Roborock: verborgen stofzuigers blijven verborgen als je bewaart terwijl de lijst (nog) niet geladen is.
- v0.57.0: tabblad "Zon en accu" heet nu "Energie".
- v0.56.0: instellingen: lukt het laden niet (bv. vlak na bijwerken), dan een melding en vanzelf opnieuw proberen; accupercentage van de auto op de portieren, label in evenwicht.
- v0.55.0: tekening: muur van de wasruimte naar links, bredere wasmachine en droger, bed op de achtergrond met het nachtkastje ervoor; energielogo boven de bewegende bolletjes; lijn naar de auto blauw (als de accu) met een hoekige bocht bij de laadpaal.
- v0.54.0: tik in de tekening op auto, zonnepanelen, wasmachine, droger, airco of thuisaccu voor een popup met de actuele stand; wasmachine en droger: "bezig sinds" en "klaar om" (met vinkje in de tekening); Volkswagen via het officiële EU Data Act-portaal (VW blokkeert de oude koppeling); Skoda en VW los van elkaar met duidelijke foutmeldingen; thuisaccu met één module minder.
- v0.53.0: tekening: muur tussen slaapkamer en wasruimte tot aan het dak, wasruimte binnen de dakhelling, wasmachine (wit, druppel, blauw water) en droger (grijs, display, rooster) duidelijk verschillend, bed op de vloer met het nachtkastje ernaast, thuisaccu als gestapelde modules.
- v0.52.0: Skoda en Volkswagen: accu, bereik en laden van de auto (Skoda via de officiële API-sleutel uit de MyŠkoda-app, Volkswagen via je Volkswagen ID); kaart bij HomeWizard en percentage boven de auto in de tekening.
- v0.51.0: instellingen Sonos en WiiM: kruisje staat weer naast de regel (overbodig veld "Aan vanaf" weg).
- v0.50.0: tekening aangepast: wasruimte met wasmachine en droger (trommel draait als de HomeWizard-stekker stroom meet), nieuwe thuisaccu, kastje en brievenbus naast de deur weg; zelfvoorzienend standaard groen; konijn en uil verwijderd.
- v0.49.0: per Roborock-stofzuiger kiezen of hij op het dashboard staat; Jablotron: bij "te veel aanvragen" (HTTP 429) 5 minuten wachten met de laatste stand in beeld, en de centrale minder vaak live bevragen.
- v0.48.0: EZVIZ: fout "Channel-99 host feature code changed" opgelost (de installatie-ID uit de login wordt hergebruikt).
- v0.47.0: Beveiliging: deurbel links met de camera's ernaast; camerabeelden houden hun grootte bij scrollen.
- v0.46.0: geen "-0 W" meer (afgerond naar 0); de accu blijft in de tekening staan als Anker even niet antwoordt.
- v0.45.0: EZVIZ-deurbel (bijv. EP8) via de cloud met pushmeldingen: bij aanbellen schuift de foto met animatie over klok en weer; deurbel met laatste foto en accu op Beveiliging.
- v0.44.0: Hue heet nu Verlichting, met de Jablotron-schakelaars eronder; de Volgorde-knop staat op een eigen rij en valt niet meer over kaarten heen.
- v0.43.0: Roborock-stofzuigers (inloggen met e-mailcode; status, accu, kaart, start/pauze/dock/zoek) op een nieuwe pagina Stofzuiger; camera's en Jablotron samen onder Beveiliging.
- v0.42.0: energieprijzen per kwartier (EnergyZero) als grafiek op Zon en accu, met goedkoopste uur en gasprijs; energieleverancier met opslag of vast tarief in de instellingen.
- v0.41.0: kleuren van de verbruiksmeter zelf kiezen (standaard zelfvoorzienend oranje, gas roze); zelfvoorzienend nu, vandaag, deze week, maand of jaar (dagelijkse meterstanden in standen.json).
- v0.40.0: Anker: fout 'strptime() argument 1 must be str, not None' opgelost (ontbrekend tijdstempel van Anker); verbruik in huis klopt ook met een AC-gekoppelde accu (Solarbank Max AC).
- v0.39.0: per meter instelbaar vanaf hoeveel watt hij als aan telt; laadpaal standaard 50 W, zodat een lampje op de laadpaal niet als laden telt.
- v0.38.0: apparaten worden op MAC-adres herkend; krijgt een apparaat een nieuw IP-adres (bv. na een stroomstoring), dan zoekt het paneel het vanzelf op en past de instellingen aan.
- v0.37.0: konijn kleiner en huppelt in losse sprongetjes met snuffelpauzes; zonder thuisaccu verdwijnt ook de berging uit de tekening.
- v0.36.0: Jablotron-alarm in- en uitschakelen (uit alleen met code op het paneel) en minder onterechte foutmeldingen bij schakelen; tekening: auto, thuisaccu en buitenunit (airco/warmtepomp) automatisch, tonen of verbergen; op/neer-lamp rechts naast de deur; cirkel en lijn zelfvoorzienend; Hue-stekkers met stekker-icoon.
- v0.35.0: volgorde-pijltjes bij de camera's op de goede plek; op de Hue-pagina heet Indelen nu **Volgorde**; tik op het gras linksvoor op de tekening voor het konijn (overdag) of de uil (nacht).
- v0.34.0: eenheden in de cirkels (W, %, m³, L) vetgedrukt, groter en in de kleur van de cirkel.
- v0.33.0: nieuwe plugin **Jablotron** (schakelaars/PG-uitgangen via de MyJABLOTRON-cloud, eigen tabblad); knop **Volgorde** op elke dashboardpagina om kaarten te verschuiven (de volgorde van de muziekspelers geldt ook op de homepagina); instelling **Grafieken**: laatste 24 uur of vandaag (vanaf 0:00).
- v0.32.0: verbruiksmeter als **balk** heeft nu een eigen lijn voor stroom, gas en water (aan/uit met dezelfde vinkjes als de cirkels); grotere getallen in de **cirkels**; de vaste lichtgele lijn van de zon naar de panelen is weg (de bewegende lijn verschijnt alleen bij opwek).
- v0.31.0: losse HomeWizard-**watermeter** (verbruik nu, vandaag, stand en grafiek; ook in de cirkel Water vandaag); nieuwe plugin **WiiM** (WiiM Amp e.a., lokaal) samen met Sonos in het tabblad **Muziek**; camera-plugin heet nu **ONVIF**; nieuwe plugin **Hikvision** (losse camera's en recorders via ISAPI).
- v0.30.0: grafiek van de zonnepanelen (en per omvormer) groen in plaats van paars.
- v0.29.0: zelfde inhoud als 0.28.3. Vanaf nu gaat elke uitgave een stap omhoog in het middelste getal (0.30.0, 0.31.0, …).
- v0.28.3: **verbruiksmeter** onder de tekening (Instellingen → Verbruiksmeter): een bewegende balk (paars = net, blauw = accu, groen = teruglevering) of cirkels zoals op het HomeWizard-display (verbruik/teruglevering, accu %, gas en water vandaag), met een instelbaar maximum (bv. 35 A ≈ 8000 W) en vinkjes per cirkel. Grafieken paars in plaats van geel/oranje; knoppen bij tado en Adax in kleur.
- v0.28.2: instellingen in drie tabbladen: **Instellingen** (software, algemeen, uiterlijk, onderdelen op het dashboard, beheerwachtwoord), **Plugins** (aan/uit) en **Plugin-instellingen** (de instellingen van elke plugin die aan staat, en welke bron wat levert). Taal **NL/EN** bij Instellingen → Algemeen: de instellingenpagina wisselt meteen, met Bewaar ook het dashboard (en de labels in de huistekening); `?taal=en` in de adresbalk zet één scherm vast in een taal.
- v0.28.1: Sonos via de tv of line-in toont "TV" of "Line-in" in plaats van een interne code (RINCON_…); zulke codes worden ook bij radio en groepen weggefilterd.
- v0.28.0: **Pi-image en updates**: image voor een Raspberry Pi dat bij de eerste start alles uit deze repo installeert (Actions → "Pi-image maken", zie docs/pi.md); Instellingen → Software toont een nieuwe uitgebrachte versie (git-tag, via tools/release.sh) met wat er nieuw is en een knop Bijwerken; rood stipje op het tandwiel bij een update. Beheerwachtwoord is een schakelaar en staat standaard uit.
- v0.27.0: tabblad **Plugins** in de instellingen: elke koppeling aan/uit (uit = niet ophalen, weg van het dashboard en uit Instellingen; gegevens blijven bewaard). Adax WiFi-radiatoren (cloud, Remote API) op de pagina Klimaat: temperatuur, +/−, aan/uit; max. 1 aanvraag per 30 s, opdrachten gaan gebundeld op de achtergrond. Anker zonder accu geeft geen fout meer ("Gekoppeld · nog geen thuisaccu"); een Anker-meter in een systeem met accu levert ook "net". Pagina's Hue en Klimaat alleen als de plugin aan staat; weerkaart weg als Weer uit staat.
- v0.26.2: schakelaar Camera op het hoofdscherm (aan/uit + welke camera); camerapagina meteen goed ingedeeld (sprong niet meer van klein naar groot).
- v0.26.0: één camera op het hoofdscherm (Instellingen → Uiterlijk → Camera op het hoofdscherm), tik = groot beeld.
- v0.25.2: camerabeelden verdeeld over de hele pagina: zo groot mogelijk, aantal kolommen hangt af van het aantal camera's.
- v0.25.1: camera's via ONVIF (Safire, Hikvision e.a.): zoeken op het netwerk, één inlog op de server, pagina Camera's met tegels en groot beeld. Maan-paasei: shuttle met oranje tank van rechts, astronaut plant een NL-vlaggetje. Up/downlighter volgt geen tuinverlichting meer.
- v0.24.0: lampjes op de thuisaccu volgen het accupercentage (1 per 25 %), bij laden knippert het volgende lampje.
- v0.23.1: lampen in de tekening volgen Hue (woonkamer, nieuw nachtkastje met lampje in de slaapkamer, nieuwe up/downlighter naast de voordeur): aan/uit, kleur en helderheid, 's avonds donkere kamer als alles uit is; kamer per lamp kiezen bij Uiterlijk (standaard op naam). Hue-pagina als blokjes per kamer met een lijst lampen.
- v0.22.0: tv aan van 18:00 tot 23:00 (beeld en ambilight in de animatielaag, anders zwart scherm; test: ?tv=aan|uit); kat alleen bij een tik op de voordeur, kruipt naar buiten, wacht op de stoep en galoppeert steeds sneller weg.
- v0.21.1: regen en sneeuw op de tekening (Buienradar-minutenverwachting, terugval Open-Meteo; sneeuw bij sneeuwcode of ≤ 0,5 °C), hoeveelheid naar de buienintensiteit, aan/uit bij Uiterlijk (test: ?neerslag=regen|sneeuw). Woonkamer: tv meer naar het midden, bank van schuin achteren, vloerkleed.
- v0.20.0: woonkamer – tv aan de muur met ambilight (kleuren lopen langzaam door), tv-meubel, bank van opzij gedraaid naar de tv; nachtversie opnieuw gemaakt.
- v0.19.1: Zon en accu – alleen de gecombineerde 24-uursgrafiek bij Zonnepanelen, geen grafiek meer per omvormer.
- v0.19.0: auto ID. Buzz (geel/wit) als keuze bij Uiterlijk, met koplamp/achterlicht voor de easter egg.
- v0.18.2: Zon en accu – 24-uursgrafiek en "Vandaag" voor de zonnepanelen (totaal) en per omvormer.
- v0.18.1: Hue indelen – de hele tegel is tikbaar om een lamp te kiezen (was alleen de bovenkant).
- v0.18.0: easter eggs – tik op de maan (avond): spaceshuttle landt achter de maan en een astronautje loopt over de rand; tik op het huis: voordeur gaat open en een zwarte kat rent weg.
- v0.17.1: HomeWizard-pagina – stekkers als kaarten met schakelaar, nu/vandaag/totaal en een grafiek van de laatste 24 uur; ook grafieken bij de kWh-meters en de P1 (teruglevering groen). Historie per 10 min in /data/historie.json (/api/historie). Hue: lege kamers verborgen.
- v0.16.0: Hue indelen op de pagina zelf (knop Indelen): kamers en lampen in eigen volgorde, meerdere lampen samenvoegen tot één knop (hernoemen/losmaken), bewaard in hue_indeling; tado X "Volg schema" gaf 400 (JSON vereist); foutmeldingen tonen de reden.
- v0.15.1: tado X (generation LINE_X) via hops.tado.com – kamers in één aanvraag, handmatige stand/Volg schema/Uit via manualControl en resumeSchedule.
- v0.15.0: tado° (cloud) – pagina Klimaat met per kamer temperatuur, vochtigheid, ingestelde temperatuur (+/−, tot het volgende schemablok), Volg schema en Uit; koppelen via Instellingen → tado° (inloggen bij tado zelf, sleutel alleen op de server); standaard elke 15 min verversen i.v.m. de daglimiet.
- v0.14.1: easter eggs – overdag af en toe een huppelend konijntje, 's avonds een uil die op de schoorsteen landt en weer wegvliegt (elke 15–45 min), tik op de auto = koplampen en knipperlichten (test: ?ei=konijn of ?ei=uil).
- v0.13.0: tabletmodus (Instellingen → Uiterlijk): zonder titel/datum, kopje Nu en de tegels onderin; tandwiel naast de paginaknoppen.
- v0.12.2: paginaknoppen bovenaan (Overzicht, HomeWizard, Zon en accu, Sonos, Hue) i.p.v. bronnen en samenvatting; HomeWizard-pagina (P1 met fasen/tarieven/gas, kWh-meters, stekkers aan/uit), Zon en accu (Anker + omvormers), Sonos per speler, Hue (koppelen in de instellingen, lampen per kamer, helderheid); HomeWizard-apparaten zoeken; getekende auto's weg.
- v0.11.0: eigen auto-afbeeldingen (Enyaq, Tiguan, Transporter; uitgeknipt, vaste kleur) naast de getekende; plank in de berging weg, bezem aan de wand; nette bronnamen.
- v0.10.3: berging kleiner; thuisaccu als platte thuisbatterij met lichtbalk op een extra accu.
- v0.10.2: SUV opnieuw getekend naar het voorbeeld (zwarte ruitenband en wielkasten, turbinevelgen, ledstrip).
- v0.10.1: meerdere SolarEdge-omvormers (IP-adressen met komma), waarden opgeteld; per omvormer vermogen/opbrengst/temperatuur/status in de status.
- v0.10.0: SolarEdge-omvormer lokaal via Modbus TCP (SunSpec, poort 1502): live zonnestroom, totale opbrengst, status; verbruik = net + omvormer + Solarbank. Instellen bij Instellingen → SolarEdge-omvormer.
- v0.9.2: auto's opnieuw getekend op echte verhoudingen (SUV 4,65×1,62 m, bus 4,9×1,97 m, hatchback 4,28×1,46 m).
- v0.9.0: berging naast het huis met de thuisaccu als echte batterij (staande cel, pluspool, groene band, laadvenster); auto kiesbaar (SUV, bus, hatchback) met eigen kleur in de instellingen.
- v0.8.0: Klassiek bijgewerkt: accu liggend, dakraam weg, lichtstraat in de nok boven de slaapkamer, geen licht bij de deur, draaiende windmolens met meer detail (3 stuks), auto op een oprit met laadpaal (alleen als er een laadpaal-meter is) met laadlijn.
- v0.7.2: tekening Klassiek weer standaard; keuze Woning tijdelijk verborgen (woning.svg blijft in de repo).
- v0.7.1: tekening Woning opnieuw (groot huis, auto ervoor, grote wolken); plaats zoeken voor het weer in de instellingen (Open-Meteo geocoding).
- v0.6.2: overzicht in de eerdere indeling (tekening links, klok/weer/muziek rechts); weer via Open-Meteo; Sonos lokaal (UPnP, poort 1400) met kamers, hoes, bediening en volume; Sonos zoeken in de instellingen; tekening Woning dichter bij de HomeWizard-stijl (lang dakvlak, airco-unit, laadpaal).
- v0.5.0: nieuwe tekening "Woning" (vlakke stijl, auto + laadpaal met laadlijn, dag/nacht inline); oude tekening blijft als "Klassiek" (Instellingen → Uiterlijk → Tekening). Demo: ?demo=1&scene=klassiek.
- v0.4.0: losse HomeWizard-meters (bron "meters"): tegels onder Apparaten (laadpaal, airco, stekker, warmtepomp), beheren in de instellingen.
- v0.3.4: panelen terug op hun plek, dakraam in het schuine gaveldak (doorsnede, met daglicht), zonlijn begint onder de dakgoot.
- v0.3.3: dakraam links op het dak, zijraam en tuinpad weg, donkere accu met 3 groene streepjes, lamp lager (accu-lijn loopt er niet meer overheen), tweede mast voor de netdraden, stroomlijnen geanimeerd in de pagina zelf.
- v0.3.2: huisscène rustiger binnen (bed, lamp, bank), grote duidelijke accu, dakraam, buitenlamp boven de deur, rond raam en warmtepomp weg.
- v0.3.1: Apple Woning-stijl (vierkante tegels, licht/donker, achtergronden + eigen foto), instellingen in
  Apple-stijl via het tandwiel, gedetailleerdere huisscène. Voorbeeld zonder bronnen: `/?demo=1`, `/?demo=nacht`.
  Bij een nieuwe versie ook `?v=` in index.html en admin.html ophogen (cache).
- v0.1.0: HomeWizard P1 (lokale API v1), Anker Solix (cloud, anker-solix-api), scène dag/nacht
  (zonnestand uit breedte-/lengtegraad), tegels Energie, Accu, Tijd.
  Volgt: Home Assistant, Homebridge, Hue, Sonos, camera's (go2rtc).
- Eenmalig: `sudo bash install-docker.sh` op de server. Uitrollen: `bash app/deploy.sh` (Git Bash).
- Voor iemand anders op een Raspberry Pi, met updates via Instellingen → Software: zie **docs/pi.md**.
  Eigen server ook op de updater: eenmalig `bash tools/server-updater.sh`; daarna rolt `deploy.sh` testversies uit naar /opt/wandpaneel/dev.
  Versie uitbrengen: regel `- vX.Y.Z: …` hierboven schrijven, committen, dan `bash tools/release.sh X.Y.Z`.
