# Wie klein wir sind

Eine 3D-Reise im wahren Maßstab: von der Erde über das Sonnensystem, die nächsten Sterne, die Milchstraße und ihre Nachbargalaxien bis zum Rand des beobachtbaren Universums.

## Starten

    npm start          # dann http://localhost:8080 öffnen (anderer Port: PORT=9000 npm start)
    npm test           # Rechentests, u. a. gegen JPL-Referenzpositionen

Keine Installation nötig, nur Node.js. Three.js und die Schrift liegen in `vendor/`, die Seite läuft also auch ohne Internet.

## Nachrichten ins All

Verbindet dieses Projekt mit [Weltstimmung](https://chrissie2027.github.io/weltstimmung/): Jeder Ring im Sonnensystem ist eine Viertelstunde Weltnachrichten, die sich mit Lichtgeschwindigkeit entfernt. „Geschichte“ zeigt berühmte Sendungen zwischen den Sternen.

„Eigene“ simuliert das Senden einer selbst geschriebenen Nachricht mit Ankunfts- und frühester Antwortzeit. Es wird nichts gefunkt oder übertragen, gespeichert wird nur im Browser (localStorage).

Beim Öffnen wird der aktuelle Tag direkt von der Weltstimmung-Seite gelesen (`js/news.js` liest das dort eingebettete `const DATA`). Geht das nicht, gilt der gespeicherte Stand `data/news.json`, zu erneuern mit `npm run news`. Ändert sich das Datenformat der Weltstimmung, muss `parsePage` angepasst werden.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `js/math.js` | Einheiten, Koordinaten, Kepler-Bahnen, Kosmologie, Zahlenformat |
| `js/catalog.js` | alle Reiseziele mit Texten, Positionen der Himmelskörper |
| `js/camera.js` | Umkreisen, Fliegen, automatische Reise |
| `js/render.js` | alles Sichtbare (WebGL über Three.js) |
| `js/news.js` | Nachrichtenwellen: Tagesdaten, historische Sendungen, Ankunftszeiten |
| `js/tour.js` | Stationen und Texte der Tour |
| `js/main.js` | Laden, Anzeigen, Bedienung |
| `data/`, `textures/` | aufbereitete Kataloge und Karten |
| `tools/` | Server und Skripte, mit denen `data/` und `textures/` erzeugt wurden |

Neues Ziel: Eintrag in `js/catalog.js`. Neue Tour-Station: Eintrag in `js/tour.js`.

Positionen werden in Metern mit doppelter Genauigkeit und der Sonne als Nullpunkt gerechnet. An die Grafikkarte gehen nur Werte relativ zur Kamera, sonst würde das Bild bei diesen Größenunterschieden zittern.

## Quellen und Lizenzen

- NASA/JPL Horizons (Stand 26.12.2026) und Small-Body Database: Bahnen
- HYG-Datenbank v4.1, David Nash, CC BY-SA 4.0: Sterne (`data/stars.csv`, `data/named_stars.json` stehen unter derselben Lizenz)
- Karachentsev u. a. 2013 (UNGC) und Huchra u. a. 2012 (2MRS), über VizieR: Galaxien
- Sloan Digital Sky Survey DR18: ferne Galaxien und Quasare
- Weltstimmung / GDELT 2.0: Nachrichten des Tages
- Solar System Scope, CC BY 4.0: Planetenkarten (Erde verkleinert)
- NASA/GSFC Scientific Visualization Studio, Deep Star Maps 2020: Milchstraßenpanorama (aufgehellt)
- NASA/JPL-Caltech/ESO/R. Hurt: Milchstraßenkarte
- NASA/WMAP Science Team: Hintergrundstrahlung (umprojiziert, neu eingefärbt)
- Three.js (MIT), Overpass (OFL)

Was gemessen und was modelliert ist, steht in der App unter „Hilfe & Quellen“.

## Rohdaten

`raw/` enthält die unveränderten Downloads und ist wegen der Größe nicht in Git. Neu aufbereiten:

    python3 tools/build_data.py raw/kataloge data
    python3 tools/build_textures.py raw/bilder textures

`tools/browser/` enthält die Playwright-Skripte für Bedienungstests und Bildraten. Pfade zu Playwright und Chromium sind auf diesen Rechner zugeschnitten, der Server muss auf Port 8080 laufen.
