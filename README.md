# Hausverbrauch-Balken

Zeigt den gesamten Stromverbrauch des Hauses als Säulen – je Tag (z. B. 14 Tage, 1 Monat) oder je Monat
(3, 6, 12 Monate), umschaltbar oben rechts. Jede Säule ist nach Herkunft aufgeteilt: **Netz** (unten),
**PV** und **Akku**. Der laufende Tag bzw. Monat ist heller. Ein Tipp auf eine Säule zeigt Datum, Summe
und Aufteilung; unter „Werte“ stehen alle Zahlen als Tabelle.

Optional lassen sich einzelne Großverbraucher ausklammern (z. B. das Laden des E-Autos): Für jedes Gerät
gibt es oben einen Schalter „ohne …“. Der Schalter **„Vorjahr“** zeigt neben jeder Säule grau den Verbrauch
im gleichen Zeitraum ein Jahr früher.

Mit `temperatur` zeigt ein schmaler Streifen **unter den Säulen die Außentemperatur** – genau unter jeder Säule
das Tages- bzw. Monatsmittel, mit eigener Achse in Grad. So ist auf einen Blick zu sehen, ob ein hoher Verbrauch
auf kalte Tage fiel. Mit „Vorjahr“ kommt eine graue Linie für die Temperatur ein Jahr früher dazu.

*English: Total household electricity consumption as daily or monthly columns, split into grid, solar and
battery; optional switches to exclude big consumers such as EV charging. German user interface.*

## Installation

1. **Einstellungen → Marketplace → Über Link hinzufügen** und
   `https://github.com/bryce2071/peBs-ha-hausverbrauch-balken-card` eintragen (Typ *Dashboard*), dann
   **peBs Hausverbrauch-Balken** herunterladen. Die Ressource trägt der Marketplace selbst ein.
2. Browser bzw. App einmal neu laden. Danach steht die Karte in der Kartenauswahl.

Ohne weitere Angaben nimmt die Karte alles aus den **Energie-Einstellungen**: Verbrauch = Netzbezug −
Einspeisung + Solar + Akku-Entladung − Akku-Ladung.

## Beispiele

Nur aus den Energie-Einstellungen:

```yaml
type: custom:hausverbrauch-balken-card
title: Hausverbrauch
```

Mit eigenen Zählern und einem Schalter für das Auto:

```yaml
type: custom:hausverbrauch-balken-card
title: Hausverbrauch
range: 14d
ranges: [14d, 1m, 3m, 6m, 12m]
plus:
  - sensor.netzbezug
  - sensor.wechselrichter_energie
minus:
  - sensor.einspeisung
netz: [sensor.netzbezug]
akku: [sensor.akku_entladung]
geraete:
  - name: Auto laden
    entity: sensor.wallbox_energie
temperatur: sensor.aussentemperatur
```

## Optionen

Alle außer `colors` auch im Bearbeiten-Dialog.

| Feld | Bedeutung |
|---|---|
| `title` | optional, Überschrift |
| `range` | optional, Start-Zeitraum: 1–90 Tage (`14d`) oder 1–36 Monate (`3m`); Standard `14d` |
| `ranges` | optional, Zeiträume im Umschalter (Standard `[14d, 1m, 3m, 6m, 12m]`); `[]` blendet ihn aus. Die Auswahl merkt sich der Browser. |
| `plus` | optional, Zähler (Langzeitstatistik), die addiert werden – leer = aus den Energie-Einstellungen |
| `minus` | optional, Zähler, die abgezogen werden (z. B. Einspeisung, Akku-Ladung) |
| `netz` | optional, Netzbezug für die Aufteilung; ohne `netz` eine Farbe |
| `akku` | optional, Akku-Entladung für die Aufteilung |
| `split` | optional, `false` = nicht aufteilen |
| `colors` | optional, `{ netz: "#488fc2", pv: "#ff9800", akku: "#4db6ac", vorjahr: "#c8c8c8", temperatur: "#ec4647" }` |
| `color` | optional, Säulenfarbe ohne Aufteilung (Standard `#6250d6`) |
| `vorjahr` | optional, `false` = kein Schalter „Vorjahr“ (Standard: Schalter vorhanden, aus) |
| `geraete` | optional, Geräte zum Ausklammern: je Gerät `name` und `entity` (ein Zähler oder eine Liste) |
| `temperatur` | optional, Außentemperatur-Sensor mit Langzeitstatistik (`state_class: measurement`), z. B. der Außenfühler der Wärmepumpe – zeigt den Streifen unter den Säulen und den Schalter „Temperatur“ (Standard: an) |

Bis 2 Monate zeigt die Karte Tage (1 Monat = 30 Tage), ab 3 Monaten Monate.

## So wird gerechnet

- Verbrauch je Zeitraum = Summe der `plus`-Zähler − Summe der `minus`-Zähler aus der Langzeitstatistik.
- Aufteilung je Abschnitt: Netz = Netzbezug (höchstens der Verbrauch), Akku = Akku-Entladung (höchstens der
  Rest), PV = was übrig bleibt.
- Zählersprünge (negativ oder mehr als 500 kWh am Tag bzw. 50 kWh je Stunde) gelten als Zählerfehler und
  zählen nicht.
- Datenlücken: Tage ohne Werte oder mit unter 1 kWh (die Zähler standen still) erscheinen als Lücke. Holen die
  Zähler danach alles auf einmal nach, wird dieser Nachholwert gleichmäßig auf die Lücke verteilt (≈ geschätzt).
- Einzelne Ausreißer (über dem Vierfachen des Medians) bestimmen die Achse nicht: Ihre Säule wird gekürzt
  gezeichnet und trägt ihren Wert.
- Der heutige Tag kommt aus den Stundenwerten plus den 5-Minuten-Werten der laufenden Stunde.
- Ein ausgeklammertes Gerät bekommt den Strommix des Hauses in derselben Stunde (Tagesansicht) bzw. am
  selben Tag (Monatsansicht, dort deshalb „≈“). Die Schalter merkt sich der Browser.
- Vorjahr: derselbe Kalendertag bzw. Monat ein Jahr früher. Beim laufenden Tag bzw. Monat zählt das Vorjahr nur
  bis zur gleichen Uhrzeit (Stundenwerte, die angebrochene Stunde anteilig); den ganzen Vorjahrestag bzw.
  -monat zeigt der Tooltip. Ausgeklammerte Geräte fehlen auch im Vorjahr; der 29. Februar hat keinen
  Vorjahrestag. Die Tabelle unter „Werte“ zeigt dann Summe, Vorjahr und Änderung.
- Außentemperatur: Mittel, Tiefst- und Höchstwert je Tag bzw. Monat aus der Langzeitstatistik des Sensors, in der
  Einheit von Home Assistant (°C oder °F). Der laufende Tag bzw. Monat zählt bis zur letzten vollen Stunde; die
  Werte werden einmal je Stunde neu geholt. Die Achse des Streifens passt sich den Werten an (sie beginnt nicht bei
  0). Beschriftet sind der neueste und der kälteste Wert, die Legende nennt das Mittel der abgeschlossenen Tage bzw.
  Monate. Der Tooltip zeigt Mittel, Tiefst- und Höchstwert (mit „Vorjahr“ auch das Mittel ein Jahr früher), die
  Tabelle unter „Werte“ das Mittel in der Spalte „°C“. Tage ohne Werte unterbrechen die Linie.

## Erklärung in der Karte

Hinter dem kleinen grünen Fragezeichen rechts neben der Überschrift („So liest du die Karte“, seit 1.8.0) erklärt die Karte selbst, was sie zeigt und wie sie rechnet –
neue Funktionen sind dort mit „neu in …“ markiert.

## Markieren und kopieren

Texte und Zahlen lassen sich markieren – am Handy lange antippen, am Rechner mit der Maus ziehen oder doppelt klicken – und dann wie gewohnt kopieren. Home Assistant sperrt das im Dashboard sonst. Solange etwas markiert ist, aktualisiert sich die Karte nicht, damit die Markierung bleibt; danach holt sie es nach. Ein Tipp auf eine Säule zeigt ihre Werte als Zettel. Der Zettel bleibt stehen, bis du daneben tippst, lässt sich markieren und kopiert mit „Kopieren“ alles. Die Tabelle unter „Werte“ lässt sich ebenfalls markieren.

## Hinweise

- Wer die Datei vorher von Hand eingebunden hatte (`/local/hausverbrauch-balken-card.js`), entfernt diese
  Ressource (**Einstellungen → Dashboards → ⋮ → Ressourcen**), sonst lädt der Browser die ältere Fassung.

## Lizenz

MIT

## Haftungsausschluss

Privates Hobbyprojekt – kostenlos und ohne Gewähr. Die Nutzung erfolgt auf eigene Gefahr; prüfe Ergebnisse und
Einstellungen selbst, bevor du dich darauf verlässt.

*Private hobby project, provided free of charge and without any warranty – use at your own risk.*
