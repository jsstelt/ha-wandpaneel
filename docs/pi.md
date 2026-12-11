# Wandpaneel op een Raspberry Pi (voor iemand anders)

De Pi krijgt alleen een basis: Raspberry Pi OS Lite (64-bit) met een dienst die bij de eerste start de
paneel-app uit deze repo installeert. Daarna haalt de Pi updates zelf op: bij **Instellingen → Software**
verschijnt "Nieuwe versie", met een knop **Bijwerken**.

## Nodig
- Raspberry Pi 4 of 5, voeding, SD-kaart van minstens 16 GB (liefst "A2" of "high endurance").
- Internet via een netwerkkabel of wifi.

## 1. Image maken (eenmalig, of als je een nieuwere Raspberry Pi OS wilt)
1. Op GitHub: **Actions → Pi-image maken → Run workflow**.
2. Na ongeveer 10 minuten staat onder die run bij **Artifacts** het bestand `wandpaneel-image`.
   Download het en pak de zip uit: daarin zit `wandpaneel-JJJJMMDD.img.xz`.

Het image bevat de app zelf niet. Bij de eerste start haalt de Pi altijd de nieuwste uitgebrachte
versie op, dus een oud image installeert toch de nieuwste app.

## 2. Flashen
1. Open **Raspberry Pi Imager** → Apparaat: je Pi → Besturingssysteem: **Eigen image gebruiken** →
   kies het `.img.xz`-bestand → kies de SD-kaart.
2. Bij **Instellingen aanpassen**:
   - hostnaam `wandpaneel`
   - een gebruiker met wachtwoord (voor als je later via SSH wilt inloggen)
   - wifi met land **NL** (niet nodig met een netwerkkabel)
   - SSH aan
3. Schrijven, SD-kaart in de Pi, stroom erop.

Biedt Imager voor dit image geen instellingen aan, gebruik dan een netwerkkabel: het paneel installeert
zich ook zonder die instellingen.

## 3. Eerste start
De eerste start duurt **15 à 25 minuten**: de Pi installeert Docker, haalt de app op en bouwt die.
Daarna:
- dashboard: `http://wandpaneel.local:8080` (of `http://<ip-van-de-pi>:8080`)
- instellingen: `http://wandpaneel.local:8080/admin`

Meekijken met de installatie (via SSH):
```bash
sudo journalctl -u wandpaneel-eerste-start -f
```
Het verslag staat ook in `/var/log/wandpaneel-installatie.log`. Mislukt de installatie, bijvoorbeeld
door geen internet, dan probeert de Pi het bij de volgende start opnieuw.

## Zonder image
Op een Pi met Raspberry Pi OS Lite (64-bit), of op een andere Debian- of Ubuntu-machine:
```bash
curl -fsSL https://raw.githubusercontent.com/jsstelt/ha-wandpaneel/main/pi/install.sh | sudo bash
```
Hetzelfde commando herstelt een installatie; de instellingen in `/opt/wandpaneel/data` blijven staan.

## Bijwerken
- De Pi kijkt elke 6 uur of er een nieuwere **uitgebrachte versie** is, en meteen als je bij
  Software op **Controleer** tikt. Is er een nieuwe versie, dan staat er een rood stipje op het tandwiel
  van het dashboard.
- **Bijwerken** haalt die versie op, bouwt hem (enkele minuten) en herstart de app. Mislukt het bouwen,
  dan blijft de vorige versie gewoon draaien en staat de foutmelding bij Software.
- Hoe het werkt: de app schrijft `data/update-aanvraag.json`; systemd (`wandpaneel-update.path`) start
  dan `pi/update.sh` op de Pi zelf. De app heeft dus geen toegang tot Docker nodig.

## Een versie uitbrengen (thuis)
Je werkt en commit gewoon op `main` en rolt uit naar je eigen server met `bash app/deploy.sh`. Panelen
elders merken daar niets van, tot je een versie uitbrengt:

1. Schrijf in `README.md` een regel `- v0.29.0: wat er nieuw is`. Die tekst ziet de ander in de
   updatemelding.
2. Commit dat.
3. Breng de versie uit:
   ```bash
   bash tools/release.sh 0.29.0
   ```
   Het script zet het versienummer in de code, maakt de tag `v0.29.0` en pusht alles naar GitHub.

## Je eigen server op de updater
Eenmalig, vanuit Git Bash op de pc (vraagt je sudo-wachtwoord op de server):
```bash
bash tools/server-updater.sh
```
Daarna werkt je server net als een Pi elders: **Bijwerken** bij Instellingen → Software zet hem op de
nieuwste uitgebrachte versie. Een testversie die je nog niet hebt uitgebracht, rol je uit zoals altijd met
`bash app/deploy.sh`. Die komt in `/opt/wandpaneel/dev` en laat de updater ongemoeid; **Bijwerken** zet
de server daarna weer op de uitgebrachte versie.

## Goed om te weten
- De repo moet **openbaar** blijven: de Pi haalt hem op zonder in te loggen. Wordt de repo privé, dan
  heeft de Pi een leessleutel nodig (nog niet ingebouwd).
- Het beheerwachtwoord staat standaard uit: iedereen op het netwerk van de Pi kan de instellingen
  openen. Aanzetten kan bij Instellingen → Beheerwachtwoord.
