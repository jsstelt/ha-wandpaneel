# Hikvision-camera's in Home Assistant

Tabblad **Camera's** op het paneel: raster van 2×2 live beelden, tikken = groot beeld.

## Voorbereiding op de camera / NVR
1. Geef elke camera (of de NVR) een vast IP-adres via DHCP-reservering.
2. Maak in de Hikvision-webinterface een aparte gebruiker voor Home Assistant
   (Configuratie → Systeem → Gebruikersbeheer), rechten: alleen live bekijken.
   Gebruik niet het admin-account.
3. Zet bij Netwerk → Geavanceerd → Integratieprotocol **ONVIF** aan en maak daar
   dezelfde (of een aparte) ONVIF-gebruiker aan.
4. Controleer de substream (Video/Audio → Substream): H.264, 640×360 of 1280×720,
   10–15 fps. H.265 werkt niet in elke browser; kies H.264.

## Koppelen – aanbevolen: ONVIF (officieel)
Instellingen → Apparaten en diensten → Integratie toevoegen → **ONVIF**.
Meestal vindt HA de camera's vanzelf. Vul de HA-gebruiker en het wachtwoord in.
Je krijgt per camera een entiteit voor de hoofd- en de substream (en bewegingsmeldingen,
en PTZ als de camera dat kan).

## Alternatief: Generic Camera (RTSP)
Instellingen → Integratie toevoegen → **Generic Camera**, stream-URL:

| Wat | URL |
|---|---|
| Losse camera, hoofdstream | `rtsp://<ip>:554/Streaming/Channels/101` |
| Losse camera, substream | `rtsp://<ip>:554/Streaming/Channels/102` |
| NVR, camera 1 / 2 / 3 … | `…/Channels/101`, `201`, `301` … (substream `102`, `202` …) |

Gebruikersnaam en wachtwoord in de aparte velden van het formulier, niet in de URL.
Ze worden alleen op de Pi bewaard en komen niet in deze repo.

## Dashboard
- In `dashboards/paneel.yaml` (view `cameras`) de entity-id's met `# PAS AAN` vervangen,
  bij voorkeur door de substream-entiteiten.
- Minder camera's: blokken weghalen; bij 1 camera `columns: 1`. Meer dan 4: `columns: 3`.
- HA gebruikt de ingebouwde go2rtc (WebRTC): weinig vertraging en weinig belasting
  voor de Pi 4, omdat er niet opnieuw wordt gecodeerd.

## Veiligheid
- Camera's niet via port forwarding op internet zetten; bekijken van buitenaf via
  Home Assistant (Nabu Casa of Tailscale).
- Eventueel de camera's in een eigen VLAN zonder internettoegang.
