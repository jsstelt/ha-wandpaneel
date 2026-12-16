# Bouwt de online demo van het wandpaneel in demo\dist: dezelfde app, met demo-data.js in plaats van de server.
# Gebruik: powershell -File demo\bouw.ps1 [-Server http://192.168.2.5:8080]
# De tekeningen worden van de (eigen) server gehaald, omdat die ze bij het bouwen van de container bewerkt.
param([string]$Server = 'http://192.168.2.5:8080')
$ErrorActionPreference = 'Stop'
$wortel = Split-Path $PSScriptRoot -Parent
$bron = Join-Path $wortel 'app\wandpaneel\static'
$uit = Join-Path $PSScriptRoot 'dist'
$utf8 = New-Object Text.UTF8Encoding $false
if (Test-Path $uit) { Remove-Item $uit -Recurse -Force }
New-Item -ItemType Directory -Force (Join-Path $uit 'scene'), (Join-Path $uit 'autos') | Out-Null

function Vervang([string]$tekst, [string]$zoek, [string]$door, [int]$verwacht) {
  $n = ([regex]::Matches($tekst, $zoek)).Count
  if ($n -ne $verwacht) { throw "Patroon $zoek gevonden: $n keer (verwacht $verwacht)" }
  return [regex]::Replace($tekst, $zoek, $door)
}

# app.js: tekeningen en auto-plaatjes als eigen bestanden; geen instellingenpagina
$js = [IO.File]::ReadAllText((Join-Path $bron 'app.js'))
$js = Vervang $js '/scene/(nu-basis|nu-nacht)\$\{TEKENING\(\)\}\.svg\?v=\$\{V\}&s=\$\{VOOR\}[^"]*"' 'scene/$1${KERST() ? ''-kerst'' : ''''}.svg"' 2
$js = Vervang $js '`/static/scene/woning\$\{TEKENING\(\)\}\.svg\?v=\$\{V\}`' '`scene/woning.svg`' 1
$js = Vervang $js '"/static/autos/\$\{s\}\.png\?v=\$\{V\}"' '"autos/${s}.png"' 1
$js = $js.Replace('"/admin', '"#')
[IO.File]::WriteAllText((Join-Path $uit 'app.js'), $js, $utf8)

$i18n = [IO.File]::ReadAllText((Join-Path $bron 'i18n.js')).Replace('"/admin', '"#')
[IO.File]::WriteAllText((Join-Path $uit 'i18n.js'), $i18n, $utf8)
Copy-Item (Join-Path $bron 'home.css'), (Join-Path $bron 'achtergronden.css') $uit
Copy-Item (Join-Path $bron 'autos\enyaq.png') (Join-Path $uit 'autos')
Copy-Item (Join-Path $PSScriptRoot 'demo-data.js') $uit

# tekeningen (dag/nacht, met en zonder kerstboom)
foreach ($t in 'nu-basis', 'nu-nacht') {
  Invoke-WebRequest -UseBasicParsing "$Server/scene/$t.svg?s=1.1" -OutFile (Join-Path $uit "scene\$t.svg")
  Invoke-WebRequest -UseBasicParsing "$Server/scene/$t.svg?s=1.1&kerst=1" -OutFile (Join-Path $uit "scene\$t-kerst.svg")
}
Invoke-WebRequest -UseBasicParsing "$Server/static/scene/woning.svg" -OutFile (Join-Path $uit 'scene\woning.svg')

# index.html
$html = [IO.File]::ReadAllText((Join-Path $bron 'index.html'))
$html = Vervang $html '\s*<link rel="(manifest|apple-touch-icon|icon)"[^>]*>' '' 3
$html = Vervang $html '<title>Wandpaneel</title>' '<title>Wandpaneel demo</title>
<meta name="claude:search" content="Demo van een wandpaneel voor het huis: een getekend huis met zonnepanelen, thuisaccu, laadpaal en bewegende stroomlijnen, met daarnaast weer, agenda, muziek en meldingen. Je kunt door de pagina''s bladeren en lampen, stekkers en muziek bedienen; alle gegevens zijn verzonnen en lopen mee met de klok. Lijkt op een smart-home dashboard of energiemonitor.">' 1
$html = Vervang $html '/static/(achtergronden|home)\.css\?v=[\d.]+\w?' '$1.css' 2
$html = Vervang $html '<a class="rondknop" href="/admin"[\s\S]*?</a>' '<span class="demolabel" title="Demo met verzonnen gegevens">Demo</span>' 1
$html = Vervang $html '<script src="/static/i18n\.js\?v=[\d.]+\w?"></script>' '<script src="demo-data.js"></script>
<script src="i18n.js"></script>' 1
$html = Vervang $html '/static/app\.js\?v=[\d.]+\w?' 'app.js' 1
$html = $html.Replace('</head>', '<style>.demolabel{height:40px;display:grid;place-items:center;padding:0 14px;border-radius:999px;background:var(--chip);border:1px solid var(--rand);font-size:14px;font-weight:600;white-space:nowrap}</style>
</head>')
[IO.File]::WriteAllText((Join-Path $uit 'index.html'), $html, $utf8)

Get-ChildItem $uit -Recurse -File | ForEach-Object { '{0,8} {1}' -f $_.Length, $_.FullName.Substring($uit.Length + 1) }
