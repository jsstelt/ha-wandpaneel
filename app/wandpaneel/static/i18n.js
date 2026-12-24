// Wandpaneel – taal (NL/EN). De pagina's zijn in het Nederlands geschreven; in het Engels vertaalt dit script
// wat er op het scherm staat (tekst, placeholder, aria-label, title) en houdt het bij wat de app later toevoegt.
// De keuze staat in de config (uiterlijk.taal) en, tegen flitsen bij het laden, in localStorage.
// Vertalen: zinnen die als geheel in EN staan, anders per stukje tussen " · ", anders via PATRONEN.
// Alinea's met opmaak (<b>, <a>) staan als geheel in HTML (sleutel = innerHTML met enkele spaties).
(function () {
  const EN = {
    // ── algemeen ──
    'Aan': 'On', 'Uit': 'Off', 'aan': 'on', 'uit': 'off', 'Nu': 'Now', 'Klaar': 'Done', 'Geen': 'None', 'Naam': 'Name',
    'Instellingen': 'Settings', 'instellingen': 'settings', 'Woning': 'Home', 'Wandpaneel': 'Wall panel',
    'Instellingen – Wandpaneel': 'Settings – Wall panel', "Pagina's": 'Pages', 'Laden…': 'Loading…',
    'Niet bereikbaar': 'Unreachable', 'niet bereikbaar': 'unreachable', 'Nog geen gegevens': 'No data yet',
    'nog geen gegevens': 'no data yet', 'Dat lukte niet': 'That did not work', 'Geen verbinding': 'No connection',
    'Geen verbinding met het paneel': 'No connection to the panel', 'Gekoppeld': 'Linked', 'Verbonden': 'Connected',
    'Gekoppeld!': 'Linked!', 'Offline': 'Offline', 'Verwijder': 'Remove', 'Bezig…': 'Busy…', 'Zoeken…': 'Searching…',
    // ── dashboard: tabbladen en groepen ──
    'Overzicht': 'Overview', 'Zon en accu': 'Solar & battery', 'Klimaat': 'Climate', "Camera's": 'Cameras',
    'Energie': 'Energy', 'Apparaten': 'Devices', 'Muziek': 'Music', 'Weer': 'Weather', 'Klok': 'Clock',
    'Net': 'Grid', 'Zon': 'Solar', 'Verbruik': 'Usage', 'Gasmeter': 'Gas meter', 'Afgenomen': 'Imported', 'Teruggeleverd': 'Exported',
    'Zonnepanelen': 'Solar panels', 'Accu': 'Battery', 'Accustroom': 'Battery power', 'Accu naar huis': 'Battery to home',
    'Accu %': 'Battery %', 'nu in huis': 'now in the house', 'Geen opwek': 'No generation',
    'Ontladen': 'Discharging', 'Laden': 'Charging', 'In rust': 'Idle', 'ontladen': 'discharging', 'laden': 'charging',
    'Afname': 'Import', 'Teruglevering': 'Export', 'afname': 'import', 'teruglevering': 'export',
    'Nog niets ingesteld. Open de': 'Nothing set up yet. Open the',
    // ── HomeWizard ──
    'P1-meter': 'P1 meter', 'kWh-meters': 'kWh meters', 'Stekkers': 'Plugs', 'Teruglevering nu': 'Exporting now',
    'Afname nu': 'Importing now', 'Tarief': 'Tariff', 'Dal': 'Off-peak', 'Normaal': 'Normal',
    'Hoogste piek deze maand': 'Highest peak this month', 'Totaal': 'Total', 'Terug': 'Exported', 'Spanning': 'Voltage',
    'Stroom': 'Current', 'Vandaag': 'Today', 'op slot': 'locked', 'Laatste 24 uur': 'Last 24 hours',
    'De grafiek vult zich vanzelf: elke 10 minuten een streepje': 'The chart fills itself: one bar every 10 minutes',
    // ── zon en accu ──
    'Thuisaccu': 'Home battery', 'Naar huis': 'To home', 'Zon op de accu': 'Solar to battery', 'Net nu': 'Grid now',
    'Anker-account': 'Anker account', 'nog geen thuisaccu': 'no home battery yet',
    'nog geen Anker-apparaten op dit account': 'no Anker devices on this account yet', 'Omvormers': 'Inverters',
    'Van de panelen (DC)': 'From the panels (DC)', 'Totale opbrengst': 'Total yield', 'Opbrengst': 'Yield',
    'Temperatuur': 'Temperature', 'Geen accu of omvormers ingesteld.': 'No battery or inverters set up.', 'levert': 'producing',
    // ── Sonos ──
    'Speelt': 'Playing', 'Niets aan het afspelen': 'Nothing playing', 'Vorige': 'Previous', 'Volgende': 'Next',
    'Afspelen of pauzeren': 'Play or pause', 'Geluid uit': 'Mute', 'Geluid aan of uit': 'Sound on or off', 'Gereed': 'Ready',
    // ── Hue ──
    'Indelen': 'Arrange', 'Standaard': 'Default', 'Tik op lampen om ze te kiezen': 'Tap lamps to select them', 'Pijlen = volgorde': 'Arrows = order', 'Energieprijzen': 'Energy prices', 'Stofzuiger': 'Vacuum', 'Overig': 'Other', 'Stofzuigers': 'Vacuums', 'Meldingen': 'Notifications', 'Huisdieren': 'Pets', 'Binnen': 'Inside', 'Buiten': 'Outside', 'Wasmachine klaar': 'Washer done', 'Droger klaar': 'Dryer done', 'Vaatwasser klaar': 'Dishwasher done', 'Opbrengst nu': 'Output now', 'Verbruik nu': 'Using now', 'Wasmachine': 'Washing machine', 'Droger': 'Dryer', 'Thuisbatterij': 'Home battery', 'Levert aan huis': 'Supplying the house', 'In rust': 'Idle', 'Lading': 'Charge', 'Laadt met': 'Charging at', 'Levert': 'Supplying', 'Geen gegevens van de auto': 'No car data', 'Geen HomeWizard-stekker met deze naam': 'No HomeWizard plug with this name', 'Merk via VW-portaal': 'Brand via VW portal', 'Auto': 'Car', 'Bereik': 'Range', 'Laaddoel': 'Charge limit', 'Laadvermogen': 'Charging power', 'Vol om': 'Full at', 'Kilometerstand': 'Odometer', 'Klaar om te laden': 'Ready to charge', 'Accu-onderhoud': 'Battery care', 'Laadt niet': 'Not charging', 'Fout bij laden': 'Charging error', 'Ontlaadt': 'Discharging', 'Gegevens van de auto worden opgehaald…': 'Fetching car data…', 'Skoda en Volkswagen': 'Skoda and Volkswagen', 'Jablotron vraagt even te wachten; dit is de laatst bekende stand.': 'Jablotron asks to wait a moment; this is the last known state.', 'Er is aangebeld': 'Someone rang the doorbell', 'Iemand bij de voordeur': 'Someone at the front door', 'Er wordt aangebeld': 'Someone is at the door', 'Deurbel': 'Doorbell', 'Laatste melding': 'Last event', 'aangebeld': 'rang', 'Online': 'Online', 'Aanbelmelding': 'Doorbell alert', 'Test op het dashboard': 'Test on the dashboard', 'Verificatiecode deurbel': 'Doorbell verification code', 'Code (sms of e-mail)': 'Code (SMS or email)', 'Verder': 'Continue', 'Tekens uit het plaatje': 'Characters from the image', 'Deurbel en camera\'s: aanbelmelding met foto · cloud': 'Doorbell and cameras: ring alert with photo · cloud', 'EZVIZ vraagt om de tekens uit het plaatje.': 'EZVIZ asks for the characters in the image.', 'EZVIZ heeft een code gestuurd (sms of e-mail). Vul die in.': 'EZVIZ sent a code (SMS or email). Enter it.', 'Ingelogd! De deurbel staat op de pagina Beveiliging.': 'Logged in! The doorbell is on the Security page.', 'Testmelding verstuurd: kijk op het dashboard.': 'Test alert sent: check the dashboard.', 'Bezig…': 'Working…', 'Verlichting': 'Lighting', 'Schakelaars': 'Switches', 'Beveiliging': 'Security', 'Robotstofzuigers · lokaal of cloud': 'Robot vacuums · local or cloud', 'Stuur code': 'Send code', 'Code uit de e-mail': 'Code from the email', 'Inloggen': 'Log in', 'Ingelogd': 'Logged in', 'Nog niet ingelogd': 'Not logged in yet', 'Elke 15 seconden': 'Every 15 seconds', 'Laatste beurt': 'Last clean', 'Zuigkracht': 'Suction', 'Verbinding': 'Connection', 'Lokaal': 'Local', 'Cloud': 'Cloud', 'Offline': 'Offline', 'Start': 'Start', 'Pauze': 'Pause', 'Naar dock': 'To dock', 'Zoek': 'Locate', 'Kaart': 'Map', 'Zuigt': 'Cleaning', 'Laadt': 'Charging', 'Opgeladen': 'Charged', 'Klaar': 'Idle', 'Gepauzeerd': 'Paused', 'Terug naar dock': 'Returning to dock', 'Fout': 'Error', 'Kamer reinigen': 'Room cleaning', 'Zone reinigen': 'Zone cleaning', 'Leegt de bak': 'Emptying the bin', 'Wast de dweil': 'Washing the mop', 'Dockt': 'Docking', 'Code verstuurd. Kijk in je e-mail (ook bij spam).': 'Code sent. Check your email (also spam).', 'Bezig met inloggen…': 'Logging in…', 'Ingelogd! De stofzuigers staan op de pagina Stofzuiger.': 'Logged in! The vacuums are on the Vacuum page.', 'Vul het e-mailadres van je Roborock-account in.': 'Enter the email address of your Roborock account.', 'De code bestaat uit cijfers.': 'The code consists of digits.', 'Vraag eerst een code aan.': 'Request a code first.', 'Energieleverancier': 'Energy supplier', 'Leverancier': 'Supplier', 'Opslag stroom (€ per kWh, excl. btw)': 'Supplier markup electricity (€ per kWh, excl. VAT)', 'Opslag gas (€ per m³, excl. btw)': 'Supplier markup gas (€ per m³, excl. VAT)', 'Stroomtarief (€ per kWh, incl. alles)': 'Electricity rate (€ per kWh, all-in)', 'Gastarief (€ per m³, incl. alles)': 'Gas rate (€ per m³, all-in)', 'Btw (%)': 'VAT (%)', 'Prijsgrafiek op Energie': 'Price chart on Solar & battery', 'Laagste vandaag': 'Lowest today', 'Hoogste vandaag': 'Highest today', 'Gemiddeld vandaag': 'Average today', 'Goedkoopste uur': 'Cheapest hour', 'Gas vandaag': 'Gas today', 'per kWh': 'per kWh', 'Morgen': 'Tomorrow', 'Dynamisch': 'Dynamic', 'per kwartier': 'per quarter hour', 'morgen bekend': 'tomorrow known', 'Vast tarief': 'Fixed rate', 'staafjes: beursprijs': 'bars: market price', 'Stroomprijs per kwartier': 'Electricity price per quarter hour', 'Andere leverancier (dynamisch)': 'Other supplier (dynamic)', 'Vast of variabel contract': 'Fixed or variable contract', 'Kleur bij verbruik en bij teruglevering': 'Colour for usage and for export', 'Cirkel: accu %, balk: stroom uit de accu': 'Circle: battery %, bar: power from the battery', 'Deel van je verbruik dat niet uit het net komt': 'Share of your usage not coming from the grid', 'Zelfvoorzienend over': 'Self-sufficient over', 'Nu (op dit moment)': 'Now (at this moment)', 'Deze week': 'This week', 'Deze maand': 'This month', 'Dit jaar': 'This year', 'deze week': 'this week', 'deze maand': 'this month', 'dit jaar': 'this year', 'vandaag': 'today', 'Kleuren': 'Colours', 'Standaardkleuren': 'Default colours', 'Aan vanaf': 'On from', 'Aan vanaf (W)': 'On from (W)', 'Zelfvoorzienend': 'Self-sufficient', 'Alarm': 'Alarm', 'Inschakelen': 'Arm', 'Deels': 'Partial', 'Uitschakelen': 'Disarm', 'Ingeschakeld': 'Armed', 'Deels ingeschakeld': 'Partially armed', 'Uitgeschakeld': 'Disarmed', 'Onbekend': 'Unknown', 'Code om uit te schakelen': 'Code to disarm', 'Annuleren': 'Cancel', 'Automatisch': 'Automatic', 'Tonen': 'Show', 'Verbergen': 'Hide', 'Airco': 'Air conditioner', 'Warmtepomp': 'Heat pump', 'Auto met laadpaal op de tekening': 'Car with charger in the drawing', 'Automatisch: als er een kWh-meter van de soort laadpaal is': 'Automatic: when there is a kWh meter of type charger', 'Thuisaccu op de tekening': 'Home battery in the drawing', 'Automatisch: als er een accu gekoppeld is': 'Automatic: when a battery is connected', 'Buitenunit tegen de gevel': 'Outdoor unit against the wall', 'Automatisch: als er een meter van de soort airco of warmtepomp is. De ventilator draait en de lijn loopt als hij stroom gebruikt.': 'Automatic: when there is a meter of type air conditioner or heat pump. The fan spins and the line runs when it uses power.', 'Geel · deel van je verbruik van nu dat niet van het net komt': 'Yellow · share of your current usage not coming from the grid', 'de code klopt niet': 'the code is wrong', 'tik de code in om uit te schakelen': 'enter the code to disarm', 'deze sectie mag je account niet bedienen': 'your account may not control this section', 'De code bestaat uit cijfers': 'The code consists of digits', 'tik op lampen om ze samen te voegen': 'tap lamps to merge them',
    'pijlen = volgorde': 'arrows = order', 'Alles uit': 'All off', 'Kamer eerder': 'Room earlier', 'Kamer later': 'Room later',
    'Eerder': 'Earlier', 'Indeling niet bewaard': 'Layout not saved', 'Kies minstens 2 lampen': 'Select at least 2 lamps',
    'Naam voor deze lamp:': 'Name for this lamp:', 'Lampen': 'Lamps', 'Nieuwe naam:': 'New name:',
    'Standaardvolgorde terugzetten en samengevoegde lampen losmaken?': 'Restore the default order and split merged lamps?',
    // ── klimaat ──
    'Raam open': 'Window open', 'Handmatig tot het volgende blok': 'Manual until the next block',
    'Volgt het schema': 'Following the schedule', 'Ingesteld': 'Set to', 'Kouder': 'Colder', 'Volg schema': 'Follow schedule',
    'Warmt op': 'Heating up', 'Op temperatuur': 'At temperature', 'Laatste stand': 'Last reading',
    'Adax: geen kamers gevonden op dit account.': 'Adax: no rooms found on this account.',
    // ── camera's ──
    'geen beeld': 'no image', 'tik om te sluiten': 'tap to close',
    // ── weer ──
    'Geen weergegevens': 'No weather data', 'Helder': 'Clear', 'Licht bewolkt': 'Mostly clear', 'Half bewolkt': 'Partly cloudy',
    'Bewolkt': 'Cloudy', 'Mist': 'Fog', 'Motregen': 'Drizzle', 'Buien': 'Showers', 'Regen': 'Rain', 'Sneeuw': 'Snow', 'Onweer': 'Thunderstorm',

    // ── instellingen: tabbladen en kopjes ──
    'Plugins': 'Plugins', 'Plugin-instellingen': 'Plugin settings', 'Software': 'Software', 'Algemeen': 'General',
    'Uiterlijk': 'Appearance', 'Onderdelen op het dashboard': 'Dashboard items', 'Beheerwachtwoord': 'Admin password',
    'Welke bron levert wat': 'Which source provides what', 'Bewaar': 'Save', 'Log uit': 'Log out',
    // inloggen en wachtwoord
    'Inloggen': 'Log in', 'Wachtwoord': 'Password', 'vereist': 'required', 'Wachtwoord instellen': 'Set password',
    'Eerste keer: kies een wachtwoord (min. 8 tekens) voor deze instellingen.': 'First time: choose a password (at least 8 characters) for these settings.',
    'Stel in': 'Set', 'Wachtwoord vragen': 'Ask for password',
    'Uit: iedereen op je eigen netwerk kan deze instellingen openen': 'Off: anyone on your own network can open these settings',
    'Nieuw wachtwoord': 'New password', 'min. 8 tekens': 'at least 8 characters', 'leeg = niet wijzigen': 'empty = keep unchanged',
    'Bewaar wachtwoord': 'Save password', 'Wachtwoord staat aan. Deze browser blijft ingelogd.': 'Password is on. This browser stays logged in.',
    'Wachtwoord staat uit.': 'Password is off.', 'Wachtwoord bewaard.': 'Password saved.',
    // software
    'Versie': 'Version', 'Controleer': 'Check', 'Bijwerken': 'Update', 'uitrollen met deploy.sh': 'deploy with deploy.sh',
    'Bijwerken gestart. Het paneel bouwt de nieuwe versie (enkele minuten) en start daarna opnieuw.': 'Update started. The panel builds the new version (a few minutes) and then restarts.',
    'Wachten op de updater…': 'Waiting for the updater…', 'Nieuwe versie ophalen': 'Fetching the new version',
    'Nieuwe versie bouwen (enkele minuten)': 'Building the new version (a few minutes)', 'Herstarten': 'Restarting',
    // algemeen
    'Plaats': 'Place', 'Vandaag': 'Today', 'Morgen': 'Tomorrow', 'Hele dag': 'All day', 'meer': 'more', 'bv. Utrecht of Straat 12, Plaats': 'e.g. Utrecht or Street 12, Town', 'Zoek': 'Search', 'Breedtegraad': 'Latitude', 'Lengtegraad': 'Longitude',
    'Niets gevonden': 'Nothing found', 'Zoeken lukt nu niet': 'Search is not possible right now', 'Zoeken lukt nu niet.': 'Search is not possible right now.',
    // uiterlijk
    'Weergave': 'Display', 'Automatisch': 'Automatic', 'Licht': 'Light', 'Donker': 'Dark', 'Foto vervagen': 'Blur photo',
    'Regen en sneeuw op de tekening': 'Rain and snow on the drawing', 'Als het nu regent of sneeuwt (Buienradar)': 'When it is raining or snowing now (Buienradar)',
    'Lamp woonkamer volgt Hue': 'Living room lamp follows Hue', 'Aan/uit, kleur en helderheid van deze Hue-kamer': 'On/off, colour and brightness of this Hue room',
    'Lamp slaapkamer volgt Hue': 'Bedroom lamp follows Hue', 'Buitenlamp bij de deur volgt Hue': 'Outdoor lamp by the door follows Hue',
    'Camera op het hoofdscherm': 'Camera on the main screen', 'Welke camera': 'Which camera', 'Tabletmodus': 'Tablet mode',
    'Zonder titel, datum en de tegels onderin; het overzicht vult het scherm': 'Without title, date and the tiles at the bottom; the overview fills the screen',
    'Auto bij de laadpaal': 'Car at the charger', 'Kleur van de auto': 'Colour of the car', 'Klassiek': 'Classic',
    'Eigen foto': 'Own photo', 'Foto kiezen': 'Choose photo', 'Eigen kleur': 'Custom colour',
    'Foto staat erop. Hij is meteen actief op het dashboard.': 'Photo uploaded. It is active on the dashboard right away.',
    'Kleur': 'Colour', 'Avond': 'Evening', 'Oceaan': 'Ocean', 'Bos': 'Forest', 'Lavendel': 'Lavender', 'Grafiet': 'Graphite',
    'Grijs metallic': 'Metallic grey', 'Wit': 'White', 'Zwart': 'Black', 'Blauw': 'Blue', 'Rood': 'Red', 'Groen': 'Green', 'Zilver': 'Silver',
    'Automatisch (op naam)': 'Automatic (by name)', "Niet volgen ('s avonds aan)": 'Do not follow (on in the evening)',
    'Niet volgen (altijd aan)': 'Do not follow (always on)',
    // onderdelen op het dashboard
    'Staat in de tekening. Aanpassen: Uiterlijk → Klok op het dashboard': 'Shown in the drawing. Change it under Appearance → Clock', 'Staat in de tekening. Aanpassen: Uiterlijk → Weer op het dashboard': 'Shown in the drawing. Change it under Appearance → Weather', 'Staat bij de klok. Aanpassen: Uiterlijk → Weer op het dashboard': 'Shown next to the clock. Change it under Appearance → Weather', 'Niet te zien in de tabletweergave': 'Not shown in tablet view',
    'Schakelaars tonen bij Verlichting': 'Show switches on the Lighting page', 'Onderaan de pagina: wat elke Hue-schakelaar doet': 'At the bottom of the page: what each Hue switch does',
    'Dit blok kan nu niet getoond worden.': 'This block cannot be shown right now.',
    'Agenda (Google)': 'Calendar (Google)', 'Wisselt af met de agenda of het weer zolang de klok in een vak staat': 'Alternates with the calendar or weather while the clock is in a box', 'Zet eerst de plugin Google Agenda aan': 'Turn on the Google Calendar plugin first', 'Afspraken van vandaag op het dashboard · iCal-adres': "Today's appointments on the dashboard · iCal address",
    'Nu (huis, zon, accu, net)': 'Now (house, solar, battery, grid)', 'Apparaten (losse meters)': 'Devices (separate meters)',
    'Muziek (Sonos)': 'Music (Sonos)', 'omhoog': 'up', 'omlaag': 'down',
    'Bewaard. Bronnen worden opnieuw gestart…': 'Saved. Sources are restarting…',
    // plugins
    'Binnenkort': 'Coming soon', 'HomeWizard P1-meter': 'HomeWizard P1 meter', 'Stroom en gas van de slimme meter · lokaal': 'Power and gas from the smart meter · local',
    'Losse meters (HomeWizard)': 'Separate meters (HomeWizard)', 'kWh-meters en Energy Sockets · lokaal': 'kWh meters and Energy Sockets · local',
    'SolarEdge-omvormer': 'SolarEdge inverter', 'Zonnestroom via Modbus TCP · lokaal': 'Solar power via Modbus TCP · local',
    'Thuisaccu en Anker-meter · cloud': 'Home battery and Anker meter · cloud', 'Lampen per kamer · lokaal': 'Lamps per room · local',
    'Muziek en volume · lokaal': 'Music and volume · local', 'Thermostaten per kamer · cloud': 'Thermostats per room · cloud',
    'Elektrische radiatoren · cloud': 'Electric heaters · cloud', 'Beelden via ONVIF · lokaal': 'Images via ONVIF · local',
    'Open-Meteo en Buienradar · zonder account': 'Open-Meteo and Buienradar · no account',
    'Gebruiken': 'Use', 'Niet actief': 'Not active',
    // plugin-instellingen
    'IP-adres': 'IP address', 'IP-adres(sen)': 'IP address(es)', 'Poort': 'Port', 'Apparaat-id': 'Device ID',
    'E-mail': 'Email', 'Land': 'Country', 'Ophalen elke (s)': 'Fetch every (s)', 'ingevuld': 'filled in',
    'ingevuld – leeg laten = niet wijzigen': 'filled in – leave empty = keep unchanged',
    'Zoek apparaten': 'Find devices', '+ Handmatig': '+ Manually', 'Soort': 'Type', 'Kamer': 'Room',
    'Laadpaal / auto': 'Charger / car', 'Airco': 'Air conditioning', 'Warmtepomp': 'Heat pump', 'Stekker / overig': 'Plug / other',
    'Nog niet opgehaald – druk op Bewaar': 'Not fetched yet – press Save',
    'Geen nieuwe apparaten met Lokale API.': 'No new devices with Local API.', 'Lokale API staat nog': 'Local API is still',
    'IP-adres bridge': 'Bridge IP address', 'Nog niet gekoppeld': 'Not linked yet', 'Zoek bridge': 'Find bridge', 'Koppelen': 'Link',
    'Geen bridge gevonden.': 'No bridge found.', 'Druk nu op de knop op de bridge… (30 s)': 'Now press the button on the bridge… (30 s)',
    'Gekoppeld! De lampen staan op de pagina Hue.': 'Linked! The lamps are on the Hue page.',
    'Gebruikersnaam': 'Username', 'bv. admin': 'e.g. admin', "Zelfde inlog voor alle camera's": 'Same login for all cameras',
    "Zoek camera's": 'Find cameras', "Geen camera's gevonden.": 'No cameras found.',
    'Verversen': 'Refresh', 'Elke 15 minuten': 'Every 15 minutes', 'Elke 5 minuten (Auto-Assist)': 'Every 5 minutes (Auto-Assist)',
    'Elke minuut (Auto-Assist)': 'Every minute (Auto-Assist)', 'Elke minuut': 'Every minute', 'Elke 2 minuten': 'Every 2 minutes',
    'Elke 5 minuten': 'Every 5 minutes', 'Log in bij tado:': 'Log in to tado:', 'open de inlogpagina': 'open the login page',
    '. Dit venster wacht tot je klaar bent…': '. This window waits until you are done…',
    'Gekoppeld! De kamers staan op de pagina Klimaat.': 'Linked! The rooms are on the Climate page.',
    'De tijd is verstreken. Klik opnieuw op Koppelen.': 'Time is up. Click Link again.',
    'Account-ID': 'Account ID', 'getal uit de Adax-app': 'number from the Adax app', 'Zoek spelers': 'Find speakers',
    'Accu –': 'Battery –',
    'Druk op Bewaar om het dashboard ook in deze taal te zetten.': 'Press Save to switch the dashboard to this language too.',
    // ── verbruiksmeter ──
    'Verbruiksmeter': 'Usage meter', 'Balk': 'Bar', 'Cirkels': 'Circles', 'Maximaal vermogen (W)': 'Maximum power (W)',
    'Verbruik / teruglevering': 'Usage / export', 'Paars bij verbruik, groen bij teruglevering': 'Purple for usage, green for export',
    'Gas vandaag': 'Gas today', 'Water vandaag': 'Water today', 'Lichtblauw': 'Light blue',
    'Gas vol bij (m³ per dag)': 'Gas full at (m³ per day)', 'Water vol bij (liter per dag)': 'Water full at (litres per day)',
    'Blauw · cirkel: accu %, balk: stroom uit de accu': 'Blue · circle: battery %, bar: power from the battery',
    // ── meldingen van de server ──
    'Adax staat uit': 'Adax is off', 'niet (meer) ingelogd – probeert het opnieuw': 'not logged in (anymore) – trying again',
    'te veel aanvragen – probeert het zo opnieuw': 'too many requests – trying again shortly',
    'Alleen JPEG, PNG of WebP.': 'Only JPEG, PNG or WebP.', 'beeld: inloggen geweigerd': 'image: login refused',
    'Begin eerst met koppelen.': 'Start linking first.', 'camera geeft geen momentopname': 'camera gives no snapshot',
    "Camera's staan uit": 'Cameras are off', 'De foto is groter dan 10 MB.': 'The photo is larger than 10 MB.',
    'deze stekker staat op slot (in de HomeWizard-app)': 'this plug is locked (in the HomeWizard app)',
    'Deze versie kan niet (meer) worden geïnstalleerd; controleer opnieuw.': 'This version can no longer be installed; check again.',
    'Er loopt al een update.': 'An update is already running.', 'fout van de bridge': 'error from the bridge',
    'geen antwoord van GitHub': 'no answer from GitHub', 'geen enkele meter bereikbaar': 'no meter reachable',
    'geen enkele Sonos bereikbaar': 'no Sonos reachable', 'geen IP-adres ingevuld': 'no IP address filled in',
    'Geen knop ingedrukt. Druk op de ronde knop op de bridge en probeer het opnieuw.': 'No button pressed. Press the round button on the bridge and try again.',
    'geen tado-huis op dit account': 'no tado home on this account',
    'inloggen bij Adax mislukt – controleer account-ID en wachtwoord van de Remote API': 'logging in to Adax failed – check the account ID and password of the Remote API',
    'inloggen geweigerd – klopt de gebruikersnaam en het wachtwoord?': 'login refused – are the username and password correct?',
    'inloggen mislukt': 'login failed', 'Kies een wachtwoord van minstens 8 tekens.': 'Choose a password of at least 8 characters.',
    'Kies eerst een wachtwoord (min. 8 tekens).': 'First choose a password (at least 8 characters).', 'Niet ingelogd': 'Not logged in',
    'nog niet gekoppeld': 'not linked yet', 'onbekende fout': 'unknown error', 'Ongeldige temperatuur': 'Invalid temperature',
    'Op deze installatie is geen updater; werk bij met app/deploy.sh.': 'This installation has no updater; update with app/deploy.sh.',
    'Op dit adres staat geen Hue-bridge.': 'There is no Hue bridge at this address.', 'start op': 'starting',
    'tado gaf geen code': 'tado gave no code', 'tado staat uit': 'tado is off',
    'daglimiet bereikt (te veel aanvragen) – probeert het later opnieuw': 'daily limit reached (too many requests) – trying again later',
    'tado-sleutel verlopen – koppel opnieuw in de instellingen': 'tado key expired – link again in the settings',
    "vul de inlog van de camera's in": 'fill in the camera login', 'Vul eerst het IP-adres van de bridge in.': 'First fill in the IP address of the bridge.',
    'vul het account-ID en het wachtwoord van de Remote API in': 'fill in the account ID and password of the Remote API',
    'Mislukt': 'Failed', 'Ophalen': 'Fetching', 'Bouwen': 'Building', 'Wachten': 'Waiting',
    'Ongeldige versie gevraagd': 'Invalid version requested', 'Ophalen mislukt – is er internet?': 'Fetching failed – is there internet?',
    'Bouwen mislukt – de vorige versie blijft draaien': 'Building failed – the previous version keeps running',
    'Starten van de nieuwe versie mislukt': 'Starting the new version failed',
    // 0.31: watermeter, WiiM, Hikvision
    'Muziek en volume (ook andere LinkPlay-spelers) · lokaal': 'Music and volume (also other LinkPlay players) · local',
    "IP-camera's (Safire, Dahua, Reolink e.a.) · lokaal": 'IP cameras (Safire, Dahua, Reolink and others) · local',
    "Camera's en recorders via ISAPI · lokaal": 'Cameras and recorders via ISAPI · local',
    'Muziek (Sonos en WiiM)': 'Music (Sonos and WiiM)', "ONVIF-camera's": 'ONVIF cameras',
    'Watermeter (IP-adres)': 'Water meter (IP address)', 'leeg = geen losse watermeter': 'empty = no separate water meter',
    'Watermeter': 'Water meter', 'Stand': 'Reading', 'Kanaal': 'Channel', 'alle': 'all', '+ Toevoegen': '+ Add',
    'Naam · IP-adres · kanaal (leeg = alle kanalen van een recorder)': 'Name · IP address · channel (empty = all channels of a recorder)',
    "vul de inlog van de Hikvision-camera's in": 'fill in the Hikvision camera login',
    'recorder geeft geen kanalen': 'recorder reports no channels', 'camera gaf geen JPEG': 'camera did not return a JPEG',
    'deze gebruiker mag dit niet (geef hem kijkrechten op de camera)': 'this user is not allowed (give it view rights on the camera)',
    'geen enkele WiiM bereikbaar': 'no WiiM reachable', 'geen beeld': 'no image', 'Optisch': 'Optical',
    // 0.33: Jablotron, volgorde, grafieken
    'Volgorde': 'Order', 'Eerder': 'Earlier', 'Later': 'Later', 'Bewaren van de volgorde lukte niet': 'Saving the order failed',
    'Grafieken': 'Charts', 'Vandaag (vanaf 0:00)': 'Today (from 0:00)', 'Schakelaars': 'Switches', 'alleen lezen': 'read only',
    'Schakelaars (PG-uitgangen) van de alarmcentrale · cloud': 'Switches (PG outputs) of the alarm panel · cloud',
    'MyJABLOTRON-account': 'MyJABLOTRON account', 'Code van de centrale': 'Control panel code', 'nodig om te schakelen': 'needed to switch',
    'Elke 30 seconden': 'Every 30 seconds', 'nog geen schakelaars': 'no switches yet',
    'vul het MyJABLOTRON-account in': 'fill in the MyJABLOTRON account',
    'inloggen bij MyJABLOTRON geweigerd – klopt het e-mailadres en wachtwoord?': 'MyJABLOTRON login refused – are the e-mail address and password correct?',
    'Jablotron gaf geen sessie terug': 'Jablotron returned no session', 'te veel aanvragen bij Jablotron – even wachten': 'too many requests to Jablotron – wait a moment',
    'geen Jablotron-centrale gevonden op dit account': 'no Jablotron control panel found on this account',
    'deze uitgang mag je account niet bedienen': 'your account is not allowed to control this output',
    'vul de code van de centrale in (Instellingen → Jablotron)': 'fill in the control panel code (Settings → Jablotron)',
    'de code van de centrale klopt niet': 'the control panel code is wrong',
  };

  // alinea's met opmaak, als geheel (sleutel: innerHTML met witruimte samengevoegd)
  const HTML = {
    'Via de cloud van de MyJABLOTRON-app; Jablotron heeft geen officiële koppeling, dus dit kan stoppen als Jablotron hun dienst verandert. Vul je MyJABLOTRON-account in en de code waarmee je op het bedieningspaneel bedient; die code is nodig om de schakelaars (PG-uitgangen) aan en uit te zetten. Alles staat alleen op de server. Je ziet alleen de uitgangen die je account in de app mag bedienen.':
      'Through the cloud of the MyJABLOTRON app; Jablotron has no official interface, so this may stop working if Jablotron changes its service. Fill in your MyJABLOTRON account and the code you use on the keypad; that code is needed to switch the switches (PG outputs) on and off. Everything is stored only on the server. You only see the outputs your account may control in the app.',
    'De prijzen per kwartier komen van EnergyZero: beursprijs plus energiebelasting. Daar telt het paneel de <b>opslag</b> (inkoopvergoeding) van je leverancier en de btw bij. De opslag staat op je contract of in de app van je leverancier en verschilt per leverancier. Bij een <b>vast of variabel contract</b> vul je je eigen tarief in; de staafjes tonen dan ter vergelijking de beursprijs. De prijzen voor morgen komen rond 14 uur.':
      'The quarter-hour prices come from EnergyZero: market price plus energy tax. The panel adds your supplier\'s <b>markup</b> and VAT. The markup is on your contract or in your supplier\'s app and differs per supplier. With a <b>fixed or variable contract</b> you enter your own rate; the bars then show the market price for comparison. Tomorrow\'s prices arrive around 2 pm.',
    'De meter staat op het dashboard onder de tekening. Het maximum is het vermogen van je hoofdzekering: bij 35 A is dat ongeveer 8000 W (35 A × 230 V). Bij <b>Balk</b> krijgt elk onderdeel dat aan staat een eigen lijn, bij <b>Cirkels</b> een eigen cirkel. Tik op een kleurvakje om de kleur te kiezen. Onderdelen zonder gegevens (bijvoorbeeld geen accu of watermeter) blijven weg. Zelfvoorzienend over een week, maand of jaar telt vanaf de dag dat het paneel de meterstanden bijhoudt (vanaf versie 0.41.0); tot die periode compleet is, staat bij de cirkel "sinds".':
      'The meter is on the dashboard below the drawing. The maximum is the capacity of your main fuse: at 35 A that is about 8000 W (35 A × 230 V). With <b>Bar</b> every part that is on gets its own line, with <b>Circles</b> its own circle. Tap a colour swatch to choose the colour. Parts without data (for example no battery or water meter) are left out. Self-sufficiency over a week, month or year counts from the day the panel started keeping meter readings (from version 0.41.0); until that period is complete, the circle shows "since".',
    'Zet aan wat je gebruikt en druk op <b>Bewaar</b>. Wat uit staat, haalt het paneel niet op en verdwijnt van het dashboard en uit Plugin-instellingen. Je gegevens blijven bewaard, dus later weer aanzetten kan zonder alles opnieuw in te vullen.':
      'Turn on what you use and press <b>Save</b>. What is off is not fetched by the panel and disappears from the dashboard and from Plugin settings. Your details are kept, so you can turn it on again later without filling everything in again.',
    'De naam staat bovenaan het dashboard. Typ je plaats, of je adres met huisnummer, en tik op <b>Zoek</b>; de ligging wordt dan ingevuld (met een adres tot op de meter, dan herkent het paneel ook of de auto thuis staat). Die gebruikt het paneel voor het weer en voor zonsopkomst en -ondergang.':
      'The name is shown at the top of the dashboard. Type your place, or your address with house number, and tap <b>Search</b>; the location is then filled in (with an address to the metre, so the panel also knows whether the car is home). The panel uses it for the weather and for sunrise and sunset.',
    'Automatisch = licht overdag, donker na zonsondergang. Tik op <b>+</b> voor een eigen foto (JPEG, PNG of WebP, max. 10 MB).':
      'Automatic = light during the day, dark after sunset. Tap <b>+</b> for your own photo (JPEG, PNG or WebP, max. 10 MB).',
    'Er staan nog geen plugins aan. Zet ze aan bij het tabblad <b>Plugins</b>; hun instellingen verschijnen dan hier.':
      'No plugins are on yet. Turn them on in the <b>Plugins</b> tab; their settings then appear here.',
    'In de HomeWizard-app: Instellingen → Meters → P1-meter → Lokale API aan. Een losse HomeWizard-watermeter vul je hier ook in (<b>Zoek apparaten</b> bij Losse meters vindt hem); hij moet op de USB-voeding zitten, op batterijen meldt hij zich te weinig.':
      'In the HomeWizard app: Settings → Meters → P1 meter → Local API on. A separate HomeWizard water meter is also filled in here (<b>Find devices</b> under Separate meters finds it); it has to be on USB power, on batteries it reports too rarely.',
    'Live zonnestroom, lokaal via Modbus TCP. Laat de installateur (of de SetApp) op de omvormer <b>Modbus TCP</b> aanzetten: poort 1502, apparaat-id 1. Daarna hier het IP-adres van de omvormer invullen; meerdere omvormers scheiden met een komma (ze worden opgeteld).':
      'Live solar power, locally via Modbus TCP. Have the installer (or the SetApp) turn on <b>Modbus TCP</b> on the inverter: port 1502, device ID 1. Then enter the inverter\'s IP address here; separate several inverters with a comma (they are added up).',
    'Je gewone Anker-account; de Anker-app blijft ingelogd. Gegevens staan alleen op de server. Zonder accu kan het account al gekoppeld zijn; zodra er een Solarbank bij komt, verschijnen accu en zon vanzelf.':
      'Your normal Anker account; the Anker app stays logged in. The details are only stored on the server. The account can be linked without a battery; as soon as a Solarbank is added, battery and solar appear automatically.',
    'kWh-meters of Energy Sockets, bv. laadpaal of airco. Zet in de HomeWizard-app per apparaat de Lokale API aan (apparaat → Instellingen → Lokale API). <b>Zoek apparaten</b> vindt ze op je netwerk; daarna Bewaar. Stekkers kun je op de pagina HomeWizard aan- en uitzetten.':
      'kWh meters or Energy Sockets, e.g. a charger or air conditioning. In the HomeWizard app, turn on the Local API for each device (device → Settings → Local API). <b>Find devices</b> finds them on your network; then Save. You can switch plugs on and off on the HomeWizard page.',
    'Lokaal, zonder Hue-account. Koppelen: druk op de ronde knop bovenop de bridge en klik daarna binnen 30 seconden op <b>Koppelen</b>. De sleutel staat alleen op de server.':
      'Local, without a Hue account. To link: press the round button on top of the bridge, then click <b>Link</b> within 30 seconds. The key is only stored on the server.',
    "Via ONVIF, lokaal (Safire, Dahua, Reolink en andere; Hikvision kan ook, maar daarvoor is er ook de eigen plugin Hikvision). Het paneel haalt de beelden zelf op; de inlog staat alleen op de server. Maak bij voorkeur op de camera's een aparte gebruiker met alleen kijkrechten.":
      'Via ONVIF, locally (Safire, Dahua, Reolink and others; Hikvision works too, but there is also the separate Hikvision plugin for it). The panel fetches the images itself; the login is only stored on the server. Preferably create a separate view-only user on the cameras.',
    "Lokaal via de eigen Hikvision-aansluiting (ISAPI); ONVIF hoeft niet aan. Vul een losse camera of een recorder (NVR) in. Bij een recorder laat je het kanaal leeg: dan verschijnen alle camera's die erop zitten. Zelfde inlog voor alle apparaten; maak er bij voorkeur een aparte gebruiker met alleen kijkrechten voor. De beelden staan bij het tabblad Camera's.":
      "Locally via Hikvision's own interface (ISAPI); ONVIF does not need to be on. Fill in a single camera or a recorder (NVR). For a recorder, leave the channel empty: all cameras connected to it then appear. Same login for all devices; preferably create a separate view-only user for it. The images are on the Cameras tab.",
    'WiiM Amp, Pro, Mini en andere LinkPlay-spelers, lokaal en zonder account. <b>Zoek spelers</b> doorzoekt je netwerk; daarna Bewaar. Ze staan samen met de Sonos-spelers bij het tabblad Muziek.':
      'WiiM Amp, Pro, Mini and other LinkPlay players, locally and without an account. <b>Find speakers</b> searches your network; then Save. They appear together with the Sonos speakers on the Music tab.',
    'tado° werkt alleen via de cloud. <b>Koppelen</b> opent de inlogpagina van tado; log daar zelf in en keur het goed. Het paneel krijgt alleen een vernieuwbare sleutel, die op de server staat. Zonder Auto-Assist-abonnement staat tado ongeveer 100 aanvragen per dag toe: houd dan "Elke 15 minuten" aan.':
      'tado° only works through the cloud. <b>Link</b> opens the tado login page; log in there yourself and approve it. The panel only gets a renewable key, which is stored on the server. Without an Auto-Assist subscription tado allows about 100 requests per day: then keep "Every 15 minutes".',
    'Adax werkt via de cloud. In de <b>Adax WiFi</b>-app: Account → <b>Remote API</b> (soms "Integraties met derden") → maak een inlog aan. Daar staan je account-ID en een wachtwoord dat alleen voor deze koppeling geldt; dat is niet je gewone Adax-wachtwoord. Adax staat één aanvraag per 30 seconden toe, dus een nieuwe temperatuur is binnen een halve minuut op de radiator.':
      'Adax works through the cloud. In the <b>Adax WiFi</b> app: Account → <b>Remote API</b> (sometimes "Third-party integrations") → create a login. It shows your account ID and a password that only applies to this link; it is not your normal Adax password. Adax allows one request per 30 seconds, so a new temperature reaches the heater within half a minute.',
    'Werkt lokaal, zonder Sonos-account. <b>Zoek spelers</b> doorzoekt je netwerk; daarna Bewaar.':
      'Works locally, without a Sonos account. <b>Find speakers</b> searches your network; then Save.',
    'Nog geen stekkers. Zet in de HomeWizard-app per stekker de <b>Lokale API</b> aan en kies dan in de <a href="/admin">instellingen</a> bij Losse meters <b>Zoek apparaten</b>.':
      'No plugs yet. In the HomeWizard app, turn on the <b>Local API</b> for each plug, then choose <b>Find devices</b> under Separate meters in the <a href="/admin">settings</a>.',
    'Hue is nog niet gekoppeld. Open de <a href="/admin">instellingen</a> → <b>Philips Hue</b> → Koppelen.':
      'Hue is not linked yet. Open the <a href="/admin">settings</a> → <b>Philips Hue</b> → Link.',
    'Nog geen klimaat gekoppeld. Zet in de <a href="/admin">instellingen</a> bij <b>Plugins</b> tado° of Adax aan.':
      'No climate linked yet. Turn on tado° or Adax under <b>Plugins</b> in the <a href="/admin">settings</a>.',
    'Nog geen camera\'s. Open de <a href="/admin">instellingen</a> → <b>Plugins</b> en zet <b>ONVIF</b> of <b>Hikvision</b> aan.':
      'No cameras yet. Open the <a href="/admin">settings</a> → <b>Plugins</b> and turn on <b>ONVIF</b> or <b>Hikvision</b>.',
    'Nog niets ingesteld. Open de <a href="/admin">instellingen</a>.': 'Nothing set up yet. Open the <a href="/admin">settings</a>.',
  };

  // [regex op de hele tekst, vervanging (tekst of functie; v = vertaal een stuk)]
  const PATRONEN = [
    [/^Watermeter gevonden op (\S+); die staat nu bij HomeWizard P1-meter\.$/, (m, a) => `Water meter found at ${a}; it is now under HomeWizard P1 meter.`],    [/^Apparaten worden op MAC-adres herkend \((\d+) bekend\): krijgt er een een nieuw IP-adres, bijvoorbeeld na een stroomstoring, dan zoekt het paneel het binnen een paar minuten vanzelf op\.(?: Laatst bijgewerkt (.+?): (.+)\.)?$/, (m, n, t, w) => `Devices are recognised by MAC address (${n} known): if one gets a new IP address, for example after a power cut, the panel finds it again within a few minutes.${t ? ` Last updated ${t}: ${w}.` : ''}`],
    [/^Sinds (.+)$/, 'Since $1'],
    [/^incl\. (\d+) % btw$/, 'incl. $1 % VAT'],
    [/^morgen (.+)$/, 'tomorrow $1'],
    [/^Kleur (.+)$/, 'Colour $1'],
    [/^Accu (.+)$/, 'Battery $1'],
    [/^Net (\d.*)$/, 'Grid $1'],
    [/^(.+) gebruiken$/, (m, a) => `Use ${v(a)}`],
    [/^(\d+) van (\d+) aan$/, '$1 of $2 on'],
    [/^verwarmt (\d+)%$/, 'heating $1%'],
    [/^Vochtigheid (\d+)%$/, 'Humidity $1%'],
    [/^Verbruik (.+)$/, 'Usage $1'],
    [/^Laatste stand van (\d+) min geleden$/, 'Last reading from $1 min ago'],
    [/^Omvormer (\d+)$/, 'Inverter $1'],
    [/^(\d+) radiatoren$/, '$1 heaters'],
    [/^piek (.+)$/, 'peak $1'],
    [/^Fase L(\d)$/, 'Phase L$1'],
    [/^dal (.+)$/, 'off-peak $1'],
    [/^normaal (.+)$/, 'normal $1'],
    [/^wind (\d+) Bft$/, 'wind $1 Bft'],
    [/^Helderheid (.+)$/, 'Brightness $1'],
    [/^(.+) aan of uit$/, '$1 on or off'],
    [/^Samenvoegen( \(\d+\))?$/, 'Merge$1'],
    [/^· (\d+) lampen$/, '· $1 lamps'],
    [/^nieuwe versie (.+)$/, 'new version $1'],
    [/^(\S+) s geleden$/, '$1 s ago'],
    [/^Bijwerken naar (.+)$/, 'Updating to $1'],
    [/^Bijgewerkt naar (.+)$/, 'Updated to $1'],
    [/^Nieuwe versie (.+)$/, 'New version $1'],
    [/^Gecontroleerd om (.+)$/, 'Checked at $1'],
    [/^Gevonden: (.+)$/, 'Found: $1'],
    [/^(\d+) camera's gevonden(?:, (\d+) nieuw)?\. Vergeet niet op Opslaan te drukken\.$/,
      (m, a, b) => `${a} camera${a === '1' ? '' : 's'} found${b ? `, ${b} new` : ''}. Don't forget to press Save.`],
    [/^(\d+) nieuw toegevoegd – geef ze een naam en druk op Bewaar\.$/, '$1 new added – give them a name and press Save.'],
    [/^op (.+)\. Zet hem aan in de HomeWizard-app en zoek opnieuw\.$/, 'on $1. Turn it on in the HomeWizard app and search again.'],
    [/^tado°: (.+)\. Koppelen kan in de$/, (m, a) => `tado°: ${v(a)}. You can link it in the`],
    [/^Bridge niet bereikbaar: (.+)$/, 'Bridge unreachable: $1'],
    [/^tado niet bereikbaar: (.+)$/, 'tado unreachable: $1'],
    [/^camera gaf HTTP (\d+)$/, 'camera returned HTTP $1'],
    [/^controleren lukt nu niet \((.+)\)$/, 'checking is not possible right now ($1)'],
    [/^geen Modbus-verbinding op (\S+) – staat Modbus TCP aan\? \((.+)\)$/, 'no Modbus connection on $1 – is Modbus TCP on? ($2)'],
    [/^geen SunSpec-omvormer op dit adres \((.+)\)$/, 'no SunSpec inverter at this address ($1)'],
    [/^Jablotron gaf HTTP (\d+)$/, (m, a) => `Jablotron returned HTTP ${a}`],
    [/^schakelen mislukt \((.+)\)$/, (m, a) => `switching failed (${a})`],
    [/^(Adax|Hue-bridge|Camera's|tado°|tado|ONVIF|Hikvision|WiiM|Sonos|Jablotron): (.+)$/, (m, a, b) => `${a === "Camera's" ? 'Cameras' : a}: ${v(b)}`],
  ];

  const plat = s => s.replace(/\s+/g, ' ').trim();
  function stuk(s) {                               // één stuk zonder " · "
    if (EN[s] !== undefined) return EN[s];
    if (HTML[s] !== undefined && !/[<>]/.test(s)) return HTML[s];      // alinea zonder opmaak
    for (const [re, r] of PATRONEN) if (re.test(s)) return s.replace(re, r);
    return null;
  }
  function v(s) {                                  // hele tekst; witruimte eromheen blijft staan
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), kern = m[2];
    if (!kern) return s;
    let uit = stuk(kern);
    if (uit === null && kern.includes(' · ')) {
      const delen = kern.split(' · '), vt = delen.map(d => stuk(d));
      if (vt.some(x => x !== null)) uit = delen.map((d, i) => vt[i] === null ? d : vt[i]).join(' · ');
    }
    if (uit === null && EN[plat(kern)] !== undefined) uit = EN[plat(kern)];
    return uit === null ? s : m[1] + uit + m[3];
  }

  // ?taal=en (of nl) in de adresbalk: dit scherm vast in die taal, los van de instelling
  const VAST = ['nl', 'en'].includes(new URLSearchParams(location.search).get('taal')) ? new URLSearchParams(location.search).get('taal') : null;
  let taal = VAST || (localStorage.getItem('taal') === 'en' ? 'en' : 'nl');
  const ATTR = ['placeholder', 'aria-label', 'title'];
  const OVERSLAAN = 'script,style,pre,textarea,[translate="no"]';
  const RIJK = '.voet,.leeg';                       // alinea's met opmaak: als geheel vertalen

  function tekst(n) {
    if (n._en !== undefined && n.nodeValue === n._en) return;
    const p = n.parentElement; if (!p || p.closest(OVERSLAAN)) return;
    const nl = n.nodeValue, en = v(nl);
    if (en !== nl) { n._nl = nl; n._en = en; n.nodeValue = en; }
  }
  function element(el) {
    if (el.closest(OVERSLAAN)) return;
    for (const a of ATTR) {
      const w = el.getAttribute(a); if (!w) continue;
      el._attr = el._attr || {};
      if (el._attr[a] && el._attr[a][1] === w) continue;
      const en = v(w); if (en !== w) { el._attr[a] = [w, en]; el.setAttribute(a, en); }
    }
    if (el.matches(RIJK) && el.children.length) {
      const sl = plat(el.innerHTML);
      if (HTML[sl] && el._enHtml !== sl) { el._nlHtml = el.innerHTML; el.innerHTML = HTML[sl]; el._enHtml = plat(el.innerHTML); return true; }
      if (el._enHtml === sl) return true;
    }
  }
  function boom(root) {
    if (root.nodeType === 3) return tekst(root);
    if (root.nodeType !== 1 || root.closest(OVERSLAAN)) return;
    if (element(root)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.nodeType === 1 && n.matches(OVERSLAAN) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    const lijst = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) lijst.push(n);
    const klaar = new Set();
    for (const n of lijst) {
      if ([...klaar].some(k => k.contains(n))) continue;
      if (n.nodeType === 3) tekst(n); else if (element(n)) klaar.add(n);
    }
  }
  function terug() {                               // terug naar het Nederlands zonder herladen
    obs.disconnect();
    document.querySelectorAll('*').forEach(el => {
      if (el._nlHtml !== undefined && plat(el.innerHTML) === el._enHtml) el.innerHTML = el._nlHtml;
      delete el._nlHtml; delete el._enHtml;
      if (el._attr) { for (const [a, [nl, en]] of Object.entries(el._attr)) if (el.getAttribute(a) === en) el.setAttribute(a, nl); delete el._attr; }
    });
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n._en !== undefined) { if (n.nodeValue === n._en) n.nodeValue = n._nl; delete n._en; delete n._nl; }
  }

  const obs = new MutationObserver(lijst => {
    for (const m of lijst) {
      if (m.type === 'characterData') tekst(m.target);
      else if (m.type === 'attributes') { if (m.target.nodeType === 1) element(m.target); }
      else m.addedNodes.forEach(boom);
    }
  });
  const kijk = () => obs.observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR});

  let titelNl = document.title;
  function toepassen() {
    document.documentElement.lang = taal;
    if (taal === 'en') { document.title = v(titelNl); boom(document.body); kijk(); }
    else { document.title = titelNl; terug(); }
  }

  window.I18N = {
    get taal() { return taal; },
    t: s => (taal === 'en' ? v(s) : s),
    locale: () => (taal === 'en' ? 'en-GB' : 'nl-NL'),
    zet(t) {
      t = VAST || (t === 'en' ? 'en' : 'nl');
      if (!VAST) localStorage.setItem('taal', t);
      if (t === taal) return false;
      taal = t; toepassen(); return true;
    },
  };
  if (document.body) toepassen(); else document.addEventListener('DOMContentLoaded', toepassen);
})();
