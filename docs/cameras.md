# Hikvision-camera's in Home Assistant

6 camera's achter een Hikvision-NVR. Tabblad **Camera's** op het paneel: raster van
3×2 live beelden, tikken = groot beeld.

## Voorbereiding op de NVR
1. Geef de NVR een vast IP-adres via DHCP-reservering. De camera's zelf blijven achter
   de NVR (PoE-poorten); Home Assistant praat alleen met de NVR.
2. Maak in de webinterface van de NVR een aparte gebruiker voor Home Assistant
   (Configuratie → Systeem → Gebruikersbeheer → Toevoegen, type Operator of Gebruiker),
   rechten: alleen **live bekijken** voor kanaal 1–6. Niet het admin-account gebruiken.
3. Per camera de substream instellen (Configuratie → Video/Audio → Substream):
   **H.264**, 640×360 of 1280×720, 10–15 fps. H.265 werkt niet in elke browser.
4. RTSP staat standaard aan op poort 554 (Netwerk → Poort).

## Koppelen: Generic Camera per kanaal (officieel)
Instellingen → Apparaten en diensten → Integratie toevoegen → **Generic Camera**,
zes keer, één per kanaal:

| Camera | Stream-URL (substream, voor het raster) | Hoofdstream (groot beeld) |
|---|---|---|
| 1 | `rtsp://<nvr-ip>:554/Streaming/Channels/102` | `…/101` |
| 2 | `rtsp://<nvr-ip>:554/Streaming/Channels/202` | `…/201` |
| 3 | `rtsp://<nvr-ip>:554/Streaming/Channels/302` | `…/301` |
| 4 | `rtsp://<nvr-ip>:554/Streaming/Channels/402` | `…/401` |
| 5 | `rtsp://<nvr-ip>:554/Streaming/Channels/502` | `…/501` |
| 6 | `rtsp://<nvr-ip>:554/Streaming/Channels/602` | `…/601` |

- Stilstaand beeld (optioneel): `http://<nvr-ip>/ISAPI/Streaming/channels/102/picture`
  (kanaalnummer gelijk aan de stream).
- Gebruikersnaam en wachtwoord in de aparte velden van het formulier, niet in de URL.
  Ze worden alleen op de Pi bewaard en komen niet in deze repo.
- Authenticatie: **digest**. RTSP-transport: TCP.
- Daarna de entiteiten hernoemen naar `camera.nvr_kanaal_1` … `_6` (of de id's in
  `dashboards/paneel.yaml` aanpassen) en de namen (Voordeur, Oprit …) invullen.

## Alternatief: HACS-integratie voor Hikvision-NVR
De community-integratie "Hikvision NVR / IP Cameras" (HACS) leest de NVR in één keer uit:
alle kanalen als camera's, plus bewegings- en lijnoverschrijdingsmeldingen. Handig als je
later automatiseringen op beweging wilt; voor alleen kijken is Generic Camera genoeg.
ONVIF via de NVR werkt bij Hikvision vaak maar half (soms alleen kanaal 1).

## Dashboard
- `dashboards/paneel.yaml`, view `cameras`: 3 kolommen, 6 kaarten, 16:9.
- Andere indeling: `columns: 2` geeft 2×3 (groter, maar scrollen op 10").
- HA gebruikt de ingebouwde go2rtc (WebRTC): weinig vertraging en weinig belasting
  voor de Pi 4, omdat er niet opnieuw wordt gecodeerd. Zes substreams tegelijk is
  voor een Pi 4 prima; zes hoofdstreams niet.

## Veiligheid
- NVR niet via port forwarding op internet zetten; bekijken van buitenaf via
  Home Assistant (Nabu Casa of Tailscale).
- Hik-Connect (de cloud-app) is niet nodig voor Home Assistant; die kan blijven werken naast HA.
