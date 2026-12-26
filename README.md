# Wie klein wir sind

Eine 3D-Reise im wahren Maßstab: von einem einzelnen Menschen in Berlin über die Erde, das Sonnensystem, die nächsten Sterne, die Milchstraße und ihre Nachbargalaxien bis zum Rand des beobachtbaren Universums.

**Online ansehen: https://chrissie2027.github.io/starspace/**

## Starten

    npm start          # dann http://localhost:8080 öffnen (anderer Port: PORT=9000 npm start)
    npm test           # Rechentests, u. a. gegen JPL-Referenzpositionen

Keine Installation nötig, nur Node.js. Three.js und die Schrift liegen in `vendor/`, die Seite läuft also auch ohne Internet.

## Vom Menschen zum Licht

- Die Tour beginnt und endet bei einer 1,70 Meter großen Person (3D-Modell) auf dem Tempelhofer Feld. Sieben ineinander geschachtelte Bilder (160 m bis 1.100 km breit) führen von dort nach oben. Am Boden ist es immer Tag.
- Der Lichtflug von der Sonne zur Erde dauert in Echtzeit gut acht Minuten, wahlweise 10- oder 60-fach gerafft. Er startet in der Tour bei den inneren Planeten oder unter „Ziele“.
- Die Raumsonden stehen in echter Größe an ihrem Ort. New Horizons ist vereinfacht nachgebaut, die übrigen Modelle stammen von der NASA.

## Nachrichten ins All

Verbindet dieses Projekt mit [Weltstimmung](https://chrissie2027.github.io/weltstimmung/): Jeder Ring im Sonnensystem ist eine Viertelstunde Weltnachrichten, die sich mit Lichtgeschwindigkeit entfernt. „Geschichte“ zeigt berühmte Sendungen zwischen den Sternen.

„Eigene“ simuliert das Senden einer selbst geschriebenen Nachricht mit Ankunfts- und frühester Antwortzeit. Es wird nichts gefunkt oder übertragen, gespeichert wird nur im Browser (localStorage).

Angezeigt werden bis zu fünf Tage. Neue Tage merkt sich der Browser, `npm run news` ergänzt sie in `data/news.json`. Fehlende Tage lassen sich mit `tools/backfill_news.py` aus den GDELT-Rohdaten nachrechnen.

Fremdsprachige Überschriften stehen übersetzt in `data/titel_de.json`. Neue übersetzt der freie Dienst MyMemory, an den dafür nur die öffentliche Überschrift geht. Geht das nicht, bleibt das Original stehen.

Beim Öffnen wird der aktuelle Tag direkt von der Weltstimmung-Seite gelesen (`js/news.js` liest das dort eingebettete `const DATA`). Geht das nicht, gilt der gespeicherte Stand `data/news.json`, zu erneuern mit `npm run news`. Ändert sich das Datenformat der Weltstimmung, muss `parsePage` angepasst werden.

## Musik

„Musik“ (Taste M) schaltet ruhige, live erzeugte Klangflächen ein. Es gibt keine Musikdateien, alles entsteht in `js/music.js` über Web Audio. Die Akkorde wechseln mit dem Abstand zur Erde. Schalter und Lautstärke merkt sich der Browser, beim ersten Besuch ist die Musik aus.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `js/math.js` | Einheiten, Koordinaten, Kepler-Bahnen, Kosmologie, Zahlenformat |
| `js/catalog.js` | alle Reiseziele mit Texten, Positionen der Himmelskörper |
| `js/camera.js` | Umkreisen, Fliegen, automatische Reise |
| `js/render.js` | alles Sichtbare (WebGL über Three.js) |
| `js/micro.js` | Nahansicht in Metern: Boden, Mensch, Raumsonden |
| `js/light.js` | Lichtflug |
| `js/music.js` | Musik |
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
- NASA/GSFC Scientific Visualization Studio, Deep Star Maps 2020: Milchstraßenpanorama (aufgehellt, große Bildschirme laden die feine Fassung nach)
- NASA/JPL-Caltech/ESO/R. Hurt: Milchstraßenkarte
- NASA/WMAP Science Team: Hintergrundstrahlung (umprojiziert, neu eingefärbt)
- Geoportal Berlin, TrueDOP 2024, dl-de/zero-2-0: Luftbilder von Berlin
- Sentinel-2 cloudless 2016 (s2maps.eu) von EOX IT Services GmbH, enthält veränderte Copernicus-Sentinel-Daten 2016, CC BY 4.0: Satellitenbilder (aufgehellt)
- NASA 3D Resources: Modelle von Voyager, Pioneer 10 und James Webb (vereinfacht)
- Microsoft Rocketbox, MIT (`vendor/ROCKETBOX-LICENSE.txt`): Modell des Menschen (Female_Adult_05, Haltung und Texturen angepasst)
- NASA GALEX (FUV) und NASA/JPL-Caltech WISE (3,4 und 12 µm), Ausschnitte über CDS hips2fits: Andromeda, auf die Scheibenebene zurückgerechnet
- MyMemory: Übersetzung neuer Überschriften
- Three.js (MIT), Overpass (OFL)

Was gemessen und was modelliert ist, steht in der App unter „Hilfe & Quellen“.

## Rohdaten

`raw/` enthält die unveränderten Downloads und ist wegen der Größe nicht in Git. Neu aufbereiten:

    python3 tools/build_data.py raw/kataloge data
    python3 tools/build_textures.py raw/bilder textures
    python3 tools/fetch_ground.py <ordner>       # Luft- und Satellitenbilder, danach aufgehellt
    python3 tools/build_andromeda.py raw/andromeda textures/andromeda.webp
    node tools/build_human.mjs raw/mensch <three-paket> .
    node tools/build_models.mjs raw/modelle data/models.json

`tools/browser/` enthält die Playwright-Skripte für Bedienungstests und Bildraten. `bugs.mjs` prüft früher behobene Fehler, `music.mjs` prüft Schalter und Klang der Musik, `crawl.mjs` sucht neue (alle Ziele, fehlende Dateien, Zufallsaktionen). Pfade zu Playwright und Chromium sind auf diesen Rechner zugeschnitten, der Server muss auf Port 8080 laufen.
