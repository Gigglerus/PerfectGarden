# 🌿 PerfectGarden – Gartenplaner im Browser

Gartenplanung wie in einem 2D-CAD-Programm: Maße eintippen, Punkte fangen und verbinden, einen Grundriss als PDF hinterlegen. Jede Fläche bekommt Material, Farbe und Schichtdicken. Daraus entsteht automatisch eine Einkaufsliste mit Volumen, Gewicht, Gebinden und Kosten.

![Screenshot](docs/screenshot.png)

**Online starten:** https://gigglerus.github.io/PerfectGarden/

## Funktionen

- **Planungsassistent** beim Start und bei „Neues Projekt“:
  1. Grundriss aus PDF/Bild laden **oder** die Fläche frei zeichnen
  2. Grundstück anlegen (Rechteck mit Maßen oder selbst/im Plan nachzeichnen) und den vorhandenen Untergrund festlegen (Rasen, Wiese, Erde, Kies, Pflaster …)
  3. Bestehende Gebäude auswählen – Wohnhaus, Garage, Carport, Gartenhaus, Wintergarten, Nebengebäude – mit Größe und Dachform (Sattel-, Walm-, Pult-, Flachdach)
  4. Danach wird die Rasterweite automatisch an die Grundstücksgröße angepasst (≤ 10 m: 0,10 m · ≤ 25 m: 0,25 m · ≤ 60 m: 0,50 m · ≤ 150 m: 1 m)
- **Ebenen**, jede einzeln ein-/ausblendbar und sperrbar:
  1. Grundstück · 2. Bestehende Gebäude · 3. Vorhandener Untergrund · 4. Neue Untergründe (Terrassensteine, Wege, Rinnen …) · 5. Pflanzen & Bäume · 6. Bauten & Ausstattung (Hütten, Pools, Bänke …)
  - Neue Formen landen auf der aktiven Ebene, die Materialpalette zeigt die passenden Materialien.
  - Ebenen 1–3 sind Bestand und werden nicht in die Einkaufsliste gerechnet.
  - Gezeichnet wird so, dass nichts verdeckt wird: Grundstück → Untergrund → neue Beläge → Gebäude → Bauten → Pflanzen.
- **CAD-Zeichnen**: Linie/Polylinie, Fläche (Polygon), Rechteck, Kreis, Freihand (geglättete Freiform), Bäume/Sträucher, Bemaßung
- **Maßeingabe** über die Befehlszeile: `4.5` (Länge in Mausrichtung), `5<90` (Länge<Winkel), `@2;1.5` (relativ), `10;5` (absolut), `4x3` (Rechteck), `d3` (Kreisdurchmesser), `450cm`
- **Fang**: Endpunkte □, Mittelpunkte △, Kanten ×, Kreismittelpunkte ○, Raster. Dazu Ortho 0°/45°/90° (F8 oder Shift halten)
- **Verbinden**: Eine Linie, die am Endpunkt einer anderen beginnt, wird angehängt. Schließt sich der Zug, wird er automatisch zur Fläche
- **Bearbeiten**: Punkte ziehen, Punkte per Doppelklick einfügen, mit Alt+Klick löschen; Kantenlängen und Winkel numerisch ändern (die folgenden Punkte wandern mit), Rechteck-Breite/-Tiefe, drehen, duplizieren, Rückgängig/Wiederholen
- **Wege als Spline** (Werkzeug „Weg“, Taste `W`, Ebene „Neue Untergründe“): Mittellinie Punkt für Punkt klicken, Breite unten einstellen (oder vor dem ersten Punkt eintippen). Die Wegfläche entsteht automatisch als glatte Kurve. Start und Ende können frei liegen oder an Punkten, Mitten und Kanten von Objekten ansetzen – angesetzte Enden bleiben angebunden und folgen dem Objekt, an Kanten wird der Weg sauber entlang der Kante abgeschnitten. Material standardmäßig Zierkies, Menge = Länge × Breite
- **Pflanzen-Katalog** mit über 90 Einträgen: Laubbäume, Nadelbäume, Obstbäume, Sträucher, Hecken (Stück je m), Stauden & Blumen, Bodendecker, Gemüse & Kräuter (Stück je m²) – mit Kronendurchmesser, Blüten-/Fruchtfarbe, Info und Richtpreis. Eigene Draufsichten für Laub-, Nadel-, Obstbaum und Strauch. Ein Klick auf eine Pflanze wählt das passende Werkzeug (Baum setzen, Beet als Fläche, Hecke als Linie); die Palette hat eine Suche
- **Auffahrten** (Kategorie „Auffahrt“): befahrbares Betonpflaster, Verbundpflaster, Granit-Kleinpflaster, Pflasterklinker, Großformatpflaster, Rasengitter- und Rasenfugenpflaster, Kiesauffahrt mit Kiesgitter, Schotterrasen, Betonfläche, Asphalt. Jedes Material bringt seinen typischen Unterbau mit (Bettung, Tragschicht, Frostschutz) – er wird beim Zeichnen bzw. beim Zuweisen per Doppelklick automatisch als Schichten angelegt
- **Verlegemuster** für alles aus Steinen, Platten oder Dielen: Kreuzfuge, Läuferverband (½, ⅓, ¼ Versatz), Fischgrät 90°/45°, Block-/Parkettverband, wilder Verband (freie Längen) und römischer Verband (Mehrformat). Die Steine werden einzeln gezeichnet, in der Zeichnung und im Präsentationsmodus
  - **Muster-Editor** (rechts „Muster-Editor …“): gängige Standardformate (Betonpflaster, Naturstein/Klinker, Terrassenplatten, Feinsteinzeug, Dielen, Rasengitter) oder eigenes Format, Dicke, Fuge in mm, Drehung, Ausrichtung an einer Kante, Startpunkt, Steinfarbe, Farbspiel, zweite Mischfarbe und Fugenfarbe – mit Live-Vorschau und Stückzahl. Speichern für die einzelne Fläche oder als Standard für das Material
  - Wird ein Belag in Stück bestellt (z. B. Platten, Klinker, Rasengitter), rechnet die Einkaufsliste die Stückzahl aus Format und Fuge
- **Treppen** (Werkzeug „Treppe“, Taste `T`): zwei Ecken klicken (vom Antritt unten zum Austritt oben) oder `Breite x Lauflänge` eintippen. Gezeichnet werden Stufenlinien und die Lauflinie mit Kreis am Antritt und Pfeil nach oben, dazu „unten“/„oben“ an den Enden und Stufenzahl, Steigung/Auftritt und Höhe. Rechts lassen sich Stufenzahl (oder automatisch), Steigung, Auftritt und Gesamthöhe einstellen, die Richtung umkehren oder um 90° drehen. Das Schrittmaß (2 × Steigung + Auftritt) wird geprüft
  - Treppenmaterialien: Blockstufen Beton und Granit, Betontreppe (Ortbeton), Stufenbelag Feinsteinzeug, Natursteinplatten-Stufen, Holzstufen Lärche, Holz-Palisaden, WPC-Stufen – mit Mengen nach Stufenlänge, Belagfläche (Tritt + Setzstufe), Betonvolumen oder Stufenzahl und passendem Unterbau
- **Bezugssystem (BKS)** (Werkzeug „Bezug“, Taste `K`): Ursprung und Richtung klicken oder einfach eine Kante, z. B. die Hauswand, anklicken. Danach gelten Koordinaten, Raster, Rasterfang, Ortho, Rechtecke und Maßeingaben (`x;y`, `@dx;dy`, `L<Winkel`, Punkt-/Winkelfelder rechts) im BKS. X-Achse, Y-Achse und Ursprung sind Bezüge für Maße (`D`) und Abstände (`A`) – gebundene Objekte folgen, wenn das BKS verschoben oder gedreht wird. Ein-/ausschalten mit „BKS“ unten oder im Projekt-Panel (Ursprung und Winkel numerisch)
- **Beschriftungen der Flächen**: rechts unter „Beschriftung“ ins Zentrum oder in eine der vier Ecken legen oder einzeln ausblenden. Bei einer gewählten Fläche lässt sich die Beschriftung mit der Maus frei verschieben. Der Schalter „Beschriftung“ unten blendet alle aus
- **Alle Maße ausblenden**: Zeile „Maße & Bindungen“ im Ebenen-Panel bzw. Schalter „Bemaßung“ unten
- **Bemaßung** (Werkzeug „Maß“, Taste `D`) an Punkten, Mitten oder Kanten von Objekten – umschaltbar unten rechts:
  - **verändernd** (Standard): der Wert legt die Geometrie fest. Zwei benachbarte Punkte einer Form = Kantenlänge (folgende Punkte wandern mit), sonst wird das zuerst angeklickte Objekt bewegt („⇄ Anderes Objekt bewegen“ tauscht das)
  - **anzeigend**: misst nur mit und folgt der Geometrie, Wert in Klammern, grau gestrichelt
  - Maße anklicken zum Bearbeiten, Umschalten oder Löschen (`Entf`); freie Punkte ergeben ein einfaches Maß
- **Rückprüfung Zeichnung ⇄ Panel**: Beim Ziehen in der Zeichnung laufen alle Werte unter „Segmente & Punkte“ live mit. Nach einer Eingabe werden alle Felder aus der tatsächlichen Geometrie neu gelesen. Hat eine Bemaßung, Bindung oder Sperre den eingegebenen Wert verändert, wird das Feld gelb markiert und der tatsächliche Wert gemeldet
- **Abstände festlegen und binden** (Werkzeug „Abstand“, Taste `A`): Punkt, Kantenmitte, Mitte oder Kante des zu verschiebenden Objekts anklicken, dann den Bezug – Punkt, Mitte oder Kante eines anderen Objekts, die Grundstücksgrenze oder die **nächste Kante einer Fläche mit einem Material** (z. B. „Baum 2 m vom Rasenrand“). Abstand eintippen; optional dauerhaft gebunden: wird der Bezug verschoben, folgt das Objekt. Bindungen erscheinen als lila Maß ⛓ und lassen sich rechts ändern oder lösen
  - Alle Bindungen eines Objekts werden gemeinsam gelöst: zuerst nur durch Verschieben, wenn nötig zusätzlich mit Drehung – so lassen sich z. B. zwei Eckpunkte auf eine Linie legen. Alternativ „nur diesen Punkt / diese Kante bewegen“ (die Form wird angepasst)
  - Zwei Kanten: **aufeinanderlegen** (deckungsgleich auf einer Linie, im Plan als „≡ aufeinander“ markiert), **parallel im Abstand** oder nur Abstand der Kantenmitte
- **Gruppen**: Mehrfachauswahl mit `Strg`+Klick (Plan oder Objektliste), `Strg`+`G` gruppiert, `Strg`+`Umschalt`+`G` hebt auf. Eine Gruppe verhält sich wie ein Objekt: Auswählen, Verschieben, Drehen, Duplizieren, Löschen und Bindungen wirken auf alle Mitglieder. Einzelne Mitglieder lassen sich über das Gruppen-Panel bearbeiten
- **Sperren** je Form im Bereich „Segmente & Punkte“: Punktposition (**fix**), Kantenlänge (**L**) und Kantenlage (**Lage** – die Kante bleibt auf ihrer Linie, die Länge ist frei); Kreismittelpunkt fixierbar. Beim Ziehen werden Punkte entlang der zulässigen Bahn geführt, Eingaben, die eine Sperre verletzen, werden zurückgenommen
- **Grundriss-Import**: PDF (Seitenauswahl, Maßstab z. B. 1:100 → echte Größe) oder Bild (PNG/JPG). Kalibrieren über zwei Punkte einer bekannten Strecke, Deckkraft einstellbar
- **Schichtaufbau** je Fläche, z. B. Pflaster 8 cm / Splitt 4 cm / Schotter 25 cm, optional mit Aushubberechnung
- **Materialbibliothek** mit Schüttdichte (t/m³), Verdichtungsfaktor, Gebindegröße (Sack/Big Bag), Stück pro m² bzw. m, Verschnitt, Preis und Textur. Alles editierbar, dazu ein Umrechner Volumen ⇄ Gewicht ⇄ Fläche
- **Einkaufsliste**: Mengen je Material (Fläche, Länge, Volumen eingebaut/lose, Gewicht, Bestellmenge, Kosten), Aushub, Details je Objekt. Export als CSV (Excel) oder Druck/PDF
- **Darstellung**: Plan-Modus (technisch, mit Raster) und Präsentationsmodus (Texturen für Rasen, Kies, Pflaster, Holz, Wasser, Pflanzen, Bäume mit Schatten, Nordpfeil, Maßstab). Export als PNG/SVG
- **Speichern**: automatisch im Browser (IndexedDB), dazu Projektdatei `.garden.json` zum Speichern und Öffnen. Drag & Drop von PDF/Bild/Projekt auf die Zeichenfläche

## So wird gerechnet

| Größe | Formel |
|---|---|
| Volumen eingebaut | Fläche × Schichtdicke |
| Volumen lose (Liefermenge) | Volumen eingebaut × Verdichtungsfaktor |
| Gewicht | Volumen lose × Schüttdichte |
| Gebinde | Volumen lose ÷ Gebindegröße (aufgerundet) |
| Flächen-/Längenmaterial | Fläche bzw. Länge × Faktor × (1 + Verschnitt) |
| Aushub | Fläche × Summe der Schichtdicken × Auflockerungsfaktor |

Offene Linien mit Breite (z. B. ein Kiesweg) rechnen mit der Fläche Länge × Breite.

## Lokal starten

Kein Build nötig, reines HTML/CSS/JavaScript (ES-Module). Wegen der Module muss die App über einen lokalen Webserver laufen:

```bash
python -m http.server 8000
# dann http://localhost:8000 öffnen
```

pdf.js wird nur beim PDF-Import vom CDN (jsdelivr) nachgeladen.

## Projektstruktur

```
index.html            Oberfläche
css/style.css         Styles
js/main.js            Start, Tabs, Datei-Menü, Import/Export
js/editor.js          SVG-Zeichenfläche, Werkzeuge, Fang, Befehlszeile
js/geometry.js        Geometrie (Flächen, Längen, Glättung, Kanten bearbeiten)
js/materials.js       Materialbibliothek, Umrechnung, Texturen
js/props.js           Eigenschaften-Panel
js/materialsView.js   Materialtabelle & Umrechner
js/shopping.js        Einkaufsliste
js/pdfimport.js       PDF/Bild-Import
js/state.js           Projektzustand, Undo/Redo
js/storage.js         Autosave (IndexedDB), Datei-Helfer
js/demo.js            Beispielgarten
js/levels.js          Ebenen, Sichtbarkeit, Rasterweite
js/constraints.js     Abstandsbindungen und Sperren
js/paving.js          Verlegemuster: Standardformate, Verbände, Steine, Stückzahl
js/paveEditor.js      Mini-Editor für Verlegemuster
js/ucs.js             Bezugskoordinatensystem (BKS)
js/stairs.js          Treppen: Stufen, Lauflinie, Kenngrößen
js/wizard.js          Planungsassistent
tests/                Browser-Selbsttests (selftest.html, featuretest.html, patterns.html, stairs.html, pdftest.html)  – index.html?nowizard überspringt den Assistenten
```
