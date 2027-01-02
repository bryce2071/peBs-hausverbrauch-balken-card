# Hinweise für Claude

**Erster Schritt bei jeder Änderung** (Regel des Nutzers vom 2.1.2027): die Prüfliste durchgehen – `docs/pruefliste.md` im Repo
peBs-ha-assistent. Sind alle festen Regeln in dieser Karte enthalten und richtig umgesetzt, und stimmen die Hilfetexte hinter dem
Fragezeichen noch? Was fehlt oder falsch ist, gleich mit ändern und ihm danach sagen. Schnellprüfung (zeigt nur Abweichungen):
`python werkzeuge/karten_pruefen.py <Repo-Ordner>` im Repo peBs-ha-assistent.

## Was die Karte kann (Stand 1.8.0)

- **Säulen:** Hausverbrauch je Tag (bis 2 Monate, „1 Monat“ = 30 Tage) bzw. je Monat (ab 3 Monaten) aus der
  Langzeitstatistik: Verbrauch = `plus` − `minus` (ohne Angabe aus den Energie-Einstellungen von HA, `energy/get_prefs`).
  Mit `netz`/`akku` aufgeteilt nach Netz (unten), PV, Akku – PV = Haus − Netz − Akku. Der laufende Tag bzw. Monat ist
  heller. Wert über der höchsten und der neuesten Säule; Untertitel mit Σ und Ø (Ø ohne den laufenden Tag bzw. Monat).
- **Zeitraum-Umschalter** (`ranges`); Auswahl und alle Schalter merkt sich jedes Gerät (`localStorage`).
- **„ohne …“** (`geraete`): Gerät ausklammern; es bekommt den Strommix seiner Stunde (Tagesansicht) bzw. seines Tages
  (Monatsansicht, „≈“).
- **„Vorjahr“** (`vorjahr`, Schalter vorhanden, Standard aus): graue Säule links daneben, gleicher Kalendertag bzw.
  Monat ein Jahr früher; beim laufenden Tag bzw. Monat nur bis zur gleichen Uhrzeit. Tabelle dann mit Vorjahr und ±.
- **Außentemperatur** (`temperatur`, ab 1.7.0): eigener Streifen unter den Säulen mit eigener Achse in Grad – bewusst
  keine zweite Achse im Säulendiagramm. Je Säule das Tages- bzw. Monatsmittel aus der Langzeitstatistik
  (`mean`/`min`/`max`), Einheit aus `hass.config.unit_system`; laufender Tag bzw. Monat bis zur letzten vollen Stunde,
  neu geholt einmal je Stunde. Beschriftet: neuester und kältester Wert (nur wo die Zahl keine Linie trifft); Legende:
  Ø der abgeschlossenen Tage bzw. Monate; Tooltip: Ø, tiefst, höchst; mit „Vorjahr“ graue Linie und Vorjahres-Ø im
  Tooltip; Tabellenspalte „°C“; Schalter „Temperatur“ (Standard an); Lücken unterbrechen die Linie, einzelne Punkte
  bleiben sichtbar; Antippen des Streifens wählt die Säule darüber.
- **Datenlücken und Ausreißer:** Tage unter 1 kWh (`GAP_KWH`) gelten als Lücke; holt der Zähler danach auf, wird das
  gleichmäßig auf die Lücke verteilt (schraffiert, „≈“, `LOOKBACK` 62 Tage). Werte über dem Vierfachen des Medians
  (`OUTLIER`) bestimmen die Achse nicht und werden gekürzt mit ihrem Wert gezeichnet.
- **„Werte“** (zugeklappte Tabelle; auf schmalen Karten engere Spalten, sonst waagerecht scrollbar) und **„So liest du
  die Karte“** (Erklärung, ab 1.7.0; seit 1.8.0 hinter dem kleinen Fragezeichen am Kopf).
- **Markieren und Zettel** (`PebsMarkieren`): Text markierbar; Antippen einer Säule oder des Streifens zeigt den
  Tooltip-Text als Zettel zum Kopieren. **Position halten** (`PebsPosition`): siehe unten.
- Aktualisiert sich kurz nach jedem 5-Minuten-Raster (20 s danach, dann sind die neuen Statistiken geschrieben).
  Bearbeiten-Dialog für alle Optionen außer `colors`.

## Aufbau (`hausverbrauch-balken-card.js`)

| Thema | Stelle |
|---|---|
| Einstellungen prüfen | `setConfig()`; Editor `HausverbrauchBalkenCardEditor` (`SCHEMA`, Beschriftungen, `_changed()`) |
| Daten holen | `_load()` → `_days()`/`_stats()`; Vorjahr `_loadPrev()`; Temperatur `_loadTemp()` (Zwischenspeicher `_tempStore`) |
| Gerüst, Schalter, Ereignisse | `_build()` (Markup samt Temperatur-Streifen `.twrap`) |
| Säulen, Achsen, Legende, Tabelle | `_render()`; Temperaturachse `tempScale()` |
| Pixel-Lage, Beschriftungen, Temperatur-Linie | `_layout()` → `_drawTemp()` (SVG `.tsvg`) |
| Auswahl und Tooltip | `_setActive()`, `_paintActive()`, `_placeTip()` |
| Erklärung in der Karte | `_helpHtml()` – bei jeder neuen Funktion mitpflegen und mit „neu in x.y“ markieren |

## Einsatz in Home Assistant

- Sein Energie-Dashboard (`url_path` endet auf `-energie-dasboard`), Tab `stromverbrauch`, Karte „Hausverbrauch“ (24 Spalten breit), mit
  `temperatur: sensor.wp_outdoor_temperature` (Außenfühler der Wärmepumpe, Langzeitstatistik seit Oktober 2024).
- Marketplace: Repository-ID `1472236844`, installiert unter `www/community/hausverbrauch-balken-card/`.

## Testen

- Bewährt: die Karte headless in Chrome (Playwright) mit nachgebautem `hass` laden; `callWS` beantwortet
  `recorder/statistics_during_period` aus echten Statistiken (aus HA mit `ha_get_history`, `source: statistics` – je
  Abruf höchstens zwei Zähler über zwei Jahre, sonst Zeitüberschreitung). Uhr mit `page.clock.setFixedTime`,
  `timezoneId: "Europe/Berlin"`, Seite über `page.route` ausliefern (sonst kein `localStorage`). Breiten 680 px und
  360 px (Handy), hell und dunkel, mit und ohne „Vorjahr“ prüfen.

## Versionsnummern und Releases

- Umbenannt am 28.12.2026: Das Repo hieß bis dahin `peBs-hausverbrauch-balken-card`. GitHub leitet alte Adressen weiter; der Marketplace
  behält in Home Assistant Ordner, Domain und Karten-Adresse unverändert – dort heißt also nichts neu.
- Jede Änderung an `hausverbrauch-balken-card.js` bekommt eine neue Versionsnummer `x.y.z`: Fehlerbehebung → z, neue Funktion → y, große Umstellung → x.
- Die Nummer steht hier:
  - `hausverbrauch-balken-card.js` (`VERSION`)
- Nach dem Push auf `main` legt die Action „Release“ (`.github/workflows/release.yml`) Tag und GitHub-Release mit dieser Nummer an (ohne „v“, z. B. `1.4.0`). Die Commit-Texte seit dem letzten Release werden zu den Release-Notes, die Home Assistant im Update-Dialog zeigt – deshalb als Betreff „x.y.z: Was ist neu“ und darunter kurz auf Deutsch, was sich ändert.
- Ohne neue Nummer gibt es kein Release, und der Marketplace in Home Assistant bietet kein Update an; die Action schlägt dann fehl. Tags und Releases nicht von Hand anlegen oder verschieben.
- In Home Assistant installieren: warten, bis GitHub das Release in der Liste zeigt (`gh api repos/bryce2071/peBs-ha-hausverbrauch-balken-card/releases --jq '.[0].tag_name'` ergibt `x.y.z`; das dauert manchmal einige Minuten, vorher sieht es der Marketplace nicht), dann im Marketplace `update_information` und `download` für dieses Repo, danach die App bzw. den Browser neu laden.

## Position halten (gemeinsamer Baustein)

- `PebsPosition` steht vor den übrigen gemeinsamen Bausteinen und ist in allen peBs-Karten gleich (zuletzt aus peBs
  Einkäufe, Stand 28.12.2026) – Änderungen in allen Karten mitziehen. Eingebunden mit `PebsPosition.anbinden(this.shadowRoot)`
  direkt nach `attachShadow`: Was angetippt wurde, bleibt beim Neuzeichnen an seiner Stelle (verschwindet es, rückt das
  Nächste nach); ohne Tippen bleibt stehen, was oben im Bild ist. Eigenes Rollen, Mausrad, Tasten und eine Größenänderung
  des Bildes (Handy-Tastatur) beenden den Halt.
- Von selbst rollt die Karte nur über `PebsPosition.zeigen(el)`: nur so weit, dass der Anfang zu sehen ist
  (`{ ganz: true }`: das ganze Element, wenn es passt) – kein `scrollIntoView` mit `block: "start"`/`"center"`, nie von
  selbst ganz nach oben. `{ oben: true }` nur für Sprünge aus einer anderen Karte (Link mit Parameter).
- `PebsPosition` ab 1.7.1: fängt `wurzel.innerHTML = …` ab und hält die Höhe der Karte, bis die neue `ha-card` ihren
  Inhalt zeigt (Lit zeichnet erst im nächsten Microtask – vorher rollte die Seite beim Tippen ganz nach oben); beim
  Tippen gelten zuerst Elemente mit `data-…`/`id`, dann erst Klassen. Gleich in allen peBs-Karten (seit 24.12.2026).
- `PebsPosition` ab 1.7.2 (28.12.2026) wieder gleich wie in allen peBs-Karten (aus peBs Einkäufe): kennt „Weitere zeigen“-Knöpfe: Mit dem Attribut `data-pebs-weiter` am Knopf (bei Umschaltern nur zugeklappt) hält er fest, was über dem Knopf steht, und neue Zeilen wachsen nach unten.

## Kleines Fragezeichen am Kopf (ab 1.8.0)

- Regel des Nutzers für alle peBs-Karten (30./31.12.2026): Erklärungen nicht als Zeile in der Karte, sondern hinter einem
  Fragezeichen. Die Karte steht mit anderen Karten in einem Tab und hat keine eigenen Einstellungen – deshalb keine Zeile
  über der Karte (`PebsLeiste`), sondern ein kleines grünes Fragezeichen rechts neben der Überschrift (`.trow`).
- `pebsHilfeK(karte, key, titel, html)` → `{ knopf, text }` (Funktion vor der Klasse, Stil `.hk-knopf`, `.hk-text`, `.hk-zu`,
  wie `_hilfeK` in den anderen peBs-Karten): auf und zu ohne Neuzeichnen, offen bleibt über `karte._hkOffen`. Der Text steht
  als Erstes in `.content` – also auch, wenn noch keine Daten da sind. „Werte“ bleibt in der Karte (Daten).
- Geprüft am 1.1.2027 im Test-Browser (echtes Chrome, erfundene Statistik, 680 und 360 px): öffnen, schließen, bleibt nach
  neuem Aufbau offen. Nicht geprüft: echtes Home Assistant.

## Veröffentlichung: Lizenz, Haftungsausschluss, keine echten Daten

Das Repo ist öffentlich. Seit 6.12.2026 gilt (so für alle peBs-Repos festgelegt):

- Lizenz MIT (Datei `LICENSE`). Die README endet mit dem Abschnitt „Haftungsausschluss“ (privates Hobbyprojekt,
  kostenlos und ohne Gewähr, Nutzung auf eigene Gefahr, darunter eine englische Zeile) – beim Überarbeiten der
  README stehen lassen.
- Tests, Beispiele und Kommentare nur mit erfundenen Namen und Orten (z. B. „Musterstadt“): keine echten Namen,
  Adressen, Koordinaten, Kennzeichen, Vertrags- oder Versichertennummern, Zugangsdaten oder Messwerte.

## Volle Breite

Regel des Nutzers (30.12.2026) für alle peBs-Karten: Die Karte nutzt immer die ganze Breite, passend zum Gerät. Keine feste
Höchstbreite (`max-width` in Pixeln) und kein `margin: 0 auto` am äußeren Rahmen (`:host`, `ha-card`, äußerster Behälter); begrenzt
werden dürfen nur Teile im Inneren. Steht eine Karte allein auf einer Ansicht, gehört sie in eine Ansicht vom Typ `panel`.

## Auf- und Zuklappen (ab 1.8.1)

- Gemeinsamer Baustein `PebsKlappen` (gleich in allen peBs-Karten) für die Zeile „Werte“: Doppelpfeil rechts, ganze Zeile, unten
  „Zuklappen“. Eingebunden nach `PebsPosition.anbinden`.
