/*
 * Hausverbrauch-Balken-Karte für Home Assistant  –  v1.7.0
 * Zeigt den gesamten Stromverbrauch des Hauses als Säulen: je Tag (14 Tage, 1 Monat) oder je Monat
 * (3, 6, 12 Monate) – umschaltbar oben rechts, die Auswahl wird gemerkt. Jede Säule ist nach Herkunft
 * aufgeteilt: Netz (unten), PV, Akku. Der laufende Tag bzw. Monat ist heller. Ein Tipp auf eine Säule
 * zeigt Datum, Summe und Aufteilung; unter „Werte“ stehen alle Zahlen als Tabelle.
 *
 * Verbrauch je Zeitraum = Summe der plus-Zähler − Summe der minus-Zähler aus der Langzeitstatistik.
 * Aufteilung je Abschnitt: Netz = Netzbezug (höchstens der Verbrauch), Akku = Akku-Entladung (höchstens
 * der Rest), PV = was übrig bleibt – wie bei „Hausverbrauch heute“. Ohne plus/minus nimmt die Karte die
 * Energie-Einstellungen: Netzbezug − Einspeisung + Solar + Akku-Entladung − Akku-Ladung.
 * Zählersprünge (negativ oder mehr als 500 kWh am Tag bzw. 50 kWh je Stunde) gelten als Fehler und zählen nicht.
 * Datenlücken: Tage ohne Werte oder mit unter 1 kWh (die Zähler standen still) zeigt die Karte als Lücke. Holen die
 * Zähler danach alles auf einmal nach, wird dieser Nachholwert gleichmäßig auf die Lücke verteilt (≈ geschätzt).
 * Einzelne Ausreißer (über dem Vierfachen des Medians) bestimmen die Achse nicht: Ihre Säule wird gekürzt gezeichnet
 * und trägt ihren Wert.
 * Der heutige Tag kommt aus den Stundenwerten plus den 5-Minuten-Werten der laufenden Stunde.
 *
 * Geräte ausklammern: Für jedes Gerät unter „geraete“ gibt es oben einen Schalter „ohne …“. Ist er an, zählt
 * sein Verbrauch nicht mit. Es bekommt dabei den Strommix des Hauses in derselben Stunde (Tagesansicht) bzw.
 * am selben Tag (Monatsansicht, deshalb dort „≈“). Die Schalter merkt sich jedes Gerät.
 *
 * Vorjahr: Der Schalter „Vorjahr“ zeigt links neben jeder Säule grau den Verbrauch im gleichen Zeitraum ein Jahr
 * früher – derselbe Kalendertag bzw. Monat. Beim laufenden Tag bzw. Monat zählt das Vorjahr nur bis zur gleichen
 * Uhrzeit (Stundenwerte, die angebrochene Stunde anteilig), damit der Vergleich fair ist; den ganzen Vorjahrestag
 * bzw. -monat zeigt der Tooltip. Ausgeklammerte Geräte fehlen auch im Vorjahr; der 29. Februar hat keinen
 * Vorjahrestag. Die Tabelle unter „Werte“ zeigt dann Summe, Vorjahr und Änderung. Auch diesen Schalter merkt sich
 * jedes Gerät.
 *
 * Außentemperatur (temperatur): Ein schmaler Streifen unter den Säulen zeigt je Säule genau darunter das Tagesmittel
 * (Monatsansicht: Monatsmittel) eines Temperatursensors aus der Langzeitstatistik – mit eigener Achse in °, damit die
 * Säulen ihre kWh-Achse für sich behalten. Der laufende Tag bzw. Monat zählt bis zur letzten vollen Stunde. Mit
 * „Vorjahr“ zeigt eine graue Linie die Temperatur ein Jahr früher. Tooltip: Mittel, Tiefst- und Höchstwert; Tabelle:
 * Spalte „°C“. Der Schalter „Temperatur“ blendet den Streifen aus (Standard: an, gemerkt je Gerät).
 *
 * type: custom:hausverbrauch-balken-card
 * title: Hausverbrauch                  # optional, Überschrift
 * range: 14d                            # optional, Start-Zeitraum: 1–90 Tage (14d) oder 1–36 Monate (3m)
 * ranges: [14d, 1m, 3m, 6m, 12m]        # optional, Zeiträume im Umschalter; [] blendet ihn aus
 * plus:                                 # optional, Zähler (Langzeitstatistik), die addiert werden
 *   - sensor.netzbezug
 *   - sensor.wechselrichter_energie
 * minus:                                # optional, Zähler, die abgezogen werden
 *   - sensor.einspeisung
 * netz: [sensor.netzbezug]              # optional, Netzbezug für die Aufteilung (ohne: eine Farbe)
 * akku: [sensor.akku_entladung]         # optional, Akku-Entladung für die Aufteilung
 * split: true                           # optional, false = nicht aufteilen
 * colors: { netz: "#488fc2", pv: "#ff9800", akku: "#4db6ac" }   # optional, auch vorjahr: "#c8c8c8"
 * color: "#6250d6"                      # optional, Säulenfarbe ohne Aufteilung
 * vorjahr: true                         # optional, false = kein Schalter „Vorjahr“
 * temperatur: sensor.aussentemperatur   # optional, Außentemperatur (Langzeitstatistik) als Streifen unter den Säulen
 * geraete:                              # optional, Geräte zum Ausklammern (Schalter „ohne …“)
 *   - name: Auto laden
 *     entity: sensor.wallbox_energie    # ein Zähler oder eine Liste
 *
 * Bis 2 Monate zeigt die Karte Tage (1 Monat = 30 Tage), ab 3 Monaten Monate.
 *
 * Quelle: https://github.com/bryce2071/peBs-ha-hausverbrauch-balken-card (MIT-Lizenz)
 */
(() => {
  const TAG = "hausverbrauch-balken-card";
  const EDITOR_TAG = `${TAG}-editor`;
  const VERSION = "1.8.1";
  if (customElements.get(TAG)) return;

  const DEFAULT_RANGE = "14d";
  const DEFAULT_RANGES = ["14d", "1m", "3m", "6m", "12m"];
  const RANGE_CHOICES = ["7d", "14d", "1m", "2m", "3m", "6m", "12m", "24m"];
  const STEP_MS = 5 * 60 * 1000; // Home Assistant schreibt alle 5 Minuten Statistiken
  const STORE_KEY = `${TAG}:range`;
  const STORE_OFF = `${TAG}:ohne`;
  const STORE_VJ = `${TAG}:vorjahr`;
  const STORE_TEMP = `${TAG}:temperatur`;
  const TEMP_PAD = 8; // Platz über und unter der Temperatur-Linie für Punkte und Beschriftung
  const LIMIT = { day: 500, hour: 50, "5minute": 50 }; // kWh je Zähler und Abschnitt – mehr gilt als Zählerfehler
  const PAD_TOP = 24; // Platz über der höchsten Säule für ihren Wert
  const GAP_KWH = 1; // Tage mit weniger Hausverbrauch gelten als Datenlücke (Zähler standen still)
  const LOOKBACK = 62; // Tage Vorlauf, um den Anfang einer Datenlücke zu finden
  const OUTLIER = 4; // Werte über dem Vierfachen des Medians bestimmen die Achse nicht
  const MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const MONTHS_LONG = [
    "Januar", "Februar", "März", "April", "Mai", "Juni",
    "Juli", "August", "September", "Oktober", "November", "Dezember",
  ];
  const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const NBSP = String.fromCharCode(160); // geschütztes Leerzeichen
  const NL = String.fromCharCode(10); // Zeilenumbruch
  const PARTS = [
    ["netz", "Netz"],
    ["pv", "PV"],
    ["akku", "Akku"],
  ];

  const STYLE = `
    :host {
      display: block;
      --hvb-bar: var(--hausverbrauch-balken-color, #6250d6);
      --hvb-grid: var(--divider-color, rgba(127, 127, 127, 0.25));
      --hvb-base: rgba(127, 127, 127, 0.45);
      --hvb-wash: rgba(var(--rgb-primary-text-color, 33, 33, 33), 0.06);
      --hvb-netz: var(--hausverbrauch-netz-color, #488fc2);
      --hvb-pv: var(--hausverbrauch-pv-color, #ff9800);
      --hvb-akku: var(--hausverbrauch-akku-color, #4db6ac);
      --hvb-vj: var(--hausverbrauch-vorjahr-color, #c8c8c8);
      --hvb-vjl: color-mix(in srgb, var(--hvb-vj) 72%, #000); /* Vorjahr als Linie: eine Stufe dunkler */
      --hvb-temp: var(--hausverbrauch-temperatur-color, #ec4647);
      --hvb-ring: var(--card-background-color, var(--ha-card-background, #fff));
      --gutter: 34px;
    }
    :host([dark]) {
      --hvb-bar: var(--hausverbrauch-balken-color, #9085e9);
      --hvb-vj: var(--hausverbrauch-vorjahr-color, #686868);
      --hvb-vjl: color-mix(in srgb, var(--hvb-vj) 85%, #fff);
      --hvb-temp: var(--hausverbrauch-temperatur-color, #eb6263);
    }
    [hidden] { display: none !important; }
    ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
    .head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 4px 12px; padding: 16px 16px 2px; }
    .titles { flex: 1 1 170px; min-width: 0; }
    .title {
      font-family: var(--ha-card-header-font-family, inherit);
      font-size: var(--ha-card-header-font-size, 24px);
      color: var(--ha-card-header-color, var(--primary-text-color));
      line-height: 32px; letter-spacing: -0.012em;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .sub { color: var(--secondary-text-color); font-size: 13px; line-height: 18px; }
    .controls { flex: none; max-width: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 4px; }
    .toggle {
      flex: none; display: inline-flex; overflow: hidden;
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3)); border-radius: 999px;
    }
    .chip {
      font: inherit; font-size: 12px; line-height: 16px; padding: 4px 11px; margin: 0; cursor: pointer; white-space: nowrap;
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3)); border-radius: 999px;
      background: none; color: var(--secondary-text-color);
    }
    .chip.on { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
    .toggle button {
      font: inherit; font-size: 12px; line-height: 16px; min-width: 34px; padding: 4px 9px; margin: 0; border: 0;
      background: none; color: var(--secondary-text-color); cursor: pointer; white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .toggle button + button { border-left: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3)); }
    .toggle button.on { background: var(--primary-color); color: var(--text-primary-color, #fff); }
    .content { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; padding: 10px 16px 12px; }
    .msg { color: var(--secondary-text-color); font-size: 14px; padding: 6px 0 4px; }
    .msg.error { color: var(--error-color, #db4437); }
    .chart { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; transition: opacity 0.2s ease; }
    .chart.loading { opacity: 0.5; }
    .plotwrap {
      flex: 1 1 auto; display: grid; grid-template-columns: var(--gutter) minmax(0, 1fr);
      height: var(--hausverbrauch-balken-height, 200px); min-height: 140px;
    }
    .yaxis { position: relative; }
    .unit, .yticks span, .tticks span {
      position: absolute; right: 6px; color: var(--secondary-text-color);
      font-size: 11px; line-height: 14px; white-space: nowrap; font-variant-numeric: tabular-nums;
    }
    .unit { top: 0; }
    .yticks { position: absolute; left: 0; right: 0; top: ${PAD_TOP}px; bottom: 0; }
    .yticks span, .tticks span { transform: translateY(50%); }
    /* Außentemperatur: eigener Streifen unter den Säulen, gleiche Spalten, eigene Achse */
    .twrap {
      flex: none; display: grid; grid-template-columns: var(--gutter) minmax(0, 1fr);
      height: var(--hausverbrauch-temperatur-height, 72px); margin-top: 10px;
    }
    .tyaxis { position: relative; }
    .tticks { position: absolute; left: 0; right: 0; top: ${TEMP_PAD}px; bottom: ${TEMP_PAD}px; }
    .tplot { position: relative; }
    .tcols { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(var(--n, 1), minmax(0, 1fr)); }
    .tslot { position: relative; margin: 0 1px; border-radius: 4px; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background 0.15s ease; }
    .tslot.none { cursor: default; }
    .tslot.on { background: var(--hvb-wash); }
    .tinner { position: absolute; left: 0; right: 0; top: ${TEMP_PAD}px; bottom: ${TEMP_PAD}px; pointer-events: none; }
    .tsvg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }
    .tsvg path { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    .tsvg .tln { stroke: var(--hvb-temp); }
    .tsvg .tvj { stroke: var(--hvb-vjl); }
    .tsvg circle { fill: var(--hvb-temp); stroke: var(--hvb-ring); stroke-width: 2; }
    .tsvg circle.vj { fill: var(--hvb-vjl); }
    .tsvg circle.cur { fill: color-mix(in srgb, var(--hvb-temp) 50%, var(--hvb-ring)); }
    .tsvg.dense circle:not(.on):not(.solo), .tsvg circle.vj:not(.on):not(.solo) { display: none; }
    .tlbl {
      position: absolute; pointer-events: none; padding: 0 2px; border-radius: 3px; background: var(--hvb-ring);
      color: var(--secondary-text-color); font-size: 11px; line-height: 14px; white-space: nowrap; font-variant-numeric: tabular-nums;
    }
    .tmsg {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none;
      color: var(--secondary-text-color); font-size: 12px;
    }
    .plot { position: relative; outline: none; border-radius: 4px; }
    .plot:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
    .inner { position: absolute; left: 0; right: 0; top: ${PAD_TOP}px; bottom: 0; }
    .gl { position: absolute; left: 0; right: 0; height: 1px; background: var(--hvb-grid); }
    .gl.base { background: var(--hvb-base); }
    .bars { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(var(--n, 1), minmax(0, 1fr)); }
    .slot { position: relative; height: 100%; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .slot.none { cursor: default; }
    .slot::before {
      content: ""; position: absolute; left: 1px; right: 1px; top: -${PAD_TOP}px; bottom: 0;
      border-radius: 4px; background: transparent; transition: background 0.15s ease;
    }
    .slot.on::before { background: var(--hvb-wash); }
    .bar {
      position: absolute; bottom: 0; left: 50%; transform: translateX(-50%);
      width: min(24px, calc(100% - 2px)); height: 0; border-radius: 4px 4px 0 0; overflow: hidden;
      display: flex; flex-direction: column-reverse; gap: 2px;
      background: var(--hvb-bar); transition: height 0.5s ease, filter 0.15s ease, opacity 0.15s ease;
    }
    .bar.split { background: none; }
    .seg { display: none; flex: 0 1 0px; min-height: 0; }
    .bar.split .seg.show { display: block; }
    .netz { background: var(--hvb-netz); }
    .pv { background: var(--hvb-pv); }
    .akku { background: var(--hvb-akku); }
    .vj { background: var(--hvb-vj); }
    .temp { background: var(--hvb-temp); }
    .haus { background: var(--hvb-bar); }
    .slot.cur .bar { opacity: 0.5; }
    .slot.on .bar { filter: brightness(1.15) saturate(1.1); }
    .slot.cur.on .bar { opacity: 0.7; }
    .vbar {
      display: none; position: absolute; bottom: 0; right: calc(50% + 1px);
      width: min(14px, calc(50% - 2px)); height: 0; border-radius: 4px 4px 0 0;
      background: var(--hvb-vj); transition: height 0.5s ease; overflow: hidden;
    }
    .chart.pair .vbar { display: block; }
    .chart.pair .bar { left: calc(50% + 1px); transform: none; width: min(14px, calc(50% - 2px)); }
    .bar.clip::after, .vbar.clip::after {
      content: ""; position: absolute; left: -1px; right: -1px; top: 8px; height: 3px;
      background: var(--card-background-color, var(--ha-card-background, #fff)); transform: skewY(-14deg);
    }
    .bar.est::before, .vbar.est::before {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--card-background-color, #fff) 55%, transparent) 0 2px, transparent 2px 6px);
    }
    .sw.est { background: repeating-linear-gradient(135deg, var(--hvb-vj) 0 2px, transparent 2px 4px); }
    .lbl {
      position: absolute; left: 50%; transform: translateX(-50%); pointer-events: none; padding: 0 2px; border-radius: 3px;
      background: var(--card-background-color, var(--ha-card-background, #fff));
      color: var(--secondary-text-color); font-size: 11px; line-height: 14px; white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .lbl[data-align="l"] { left: 0; transform: none; }
    .lbl[data-align="r"] { left: auto; right: 0; transform: none; }
    .tip {
      position: absolute; z-index: 2; pointer-events: none; padding: 6px 10px; border-radius: 8px;
      background: var(--card-background-color, var(--ha-card-background, #fff));
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18); white-space: nowrap;
    }
    .tv { color: var(--primary-text-color); font-size: 14px; font-weight: 600; line-height: 18px; font-variant-numeric: tabular-nums; }
    .tl { color: var(--secondary-text-color); font-size: 12px; line-height: 16px; }
    .tp {
      display: grid; grid-template-columns: auto auto auto auto; justify-content: start; column-gap: 8px; align-items: center;
      margin-top: 4px; font-size: 12px; line-height: 17px; font-variant-numeric: tabular-nums;
    }
    .key { display: inline-block; width: 10px; height: 3px; border-radius: 2px; }
    .tp .tn, .tp .tq { color: var(--secondary-text-color); }
    .tp .tk { color: var(--primary-text-color); text-align: right; }
    .tp .tq { text-align: right; }
    .tx { margin-top: 3px; color: var(--secondary-text-color); font-size: 12px; line-height: 16px; white-space: pre-line; }
    .ty, .tt { margin-top: 4px; font-size: 12px; line-height: 17px; font-variant-numeric: tabular-nums; }
    .tyl { display: flex; align-items: center; gap: 8px; color: var(--primary-text-color); }
    .tyd { padding-left: 18px; color: var(--secondary-text-color); line-height: 16px; white-space: pre-line; }
    .xaxis {
      display: grid; grid-template-columns: repeat(var(--n, 1), minmax(0, 1fr));
      margin: 5px 0 0 var(--gutter); min-height: 28px;
    }
    .xl {
      display: flex; flex-direction: column; align-items: center; min-width: 0;
      color: var(--secondary-text-color); font-size: 11px; line-height: 14px; white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .xl .b { font-size: 10px; line-height: 13px; opacity: 0.85; }
    .foot {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; margin-top: 6px;
      color: var(--secondary-text-color); font-size: 12px; line-height: 16px;
    }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
    .lg { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .sw { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
    .sw.ln { width: 14px; height: 2px; border-radius: 1px; }
    .values { margin-top: 6px; color: var(--secondary-text-color); font-size: 12px; line-height: 16px; }
    .values summary { cursor: pointer; display: flex; align-items: center; }
    .hk-knopf { flex: none; align-self: center; width: 40px; height: 40px; margin: -9px -8px -9px auto; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--success-color, #43a047); cursor: pointer; display: inline-grid; place-items: center; font: inherit; vertical-align: middle; }
    .hk-knopf ha-icon, h2 .hk-knopf ha-icon, h3 .hk-knopf ha-icon, h4 .hk-knopf ha-icon { --mdc-icon-size: 22px; color: var(--success-color, #43a047); }
    .hk-knopf:hover, .hk-knopf:focus-visible { background: color-mix(in srgb, var(--success-color, #43a047) 18%, transparent); outline: none; }
    .hk-kopf { display: flex; align-items: center; gap: 6px; }
    .hk-text { margin: 6px 0 8px; border: 2px solid var(--success-color, #43a047); border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--success-color, #43a047) 9%, var(--card-background-color, #fff)); font-weight: 400; text-align: left; }
    .hk-text[hidden] { display: none; }
    .hk-inhalt { padding: 8px 12px; font-size: 13px; line-height: 1.45; color: var(--primary-text-color); }
    .hk-inhalt ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; } .hk-inhalt p { margin: 6px 0 0; } .hk-inhalt b { font-weight: 600; }
    .hk-zu { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 26px; margin: 0; padding: 2px 12px; border: 0; border-radius: 0; background: var(--success-color, #43a047); color: #fff; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; text-align: left; --mdc-icon-size: 16px; }
    .hk-zu ha-icon { color: #fff; --mdc-icon-size: 16px; }
    .hk-text p { margin: 8px 2px 0; line-height: 1.4; } .hk-text ul { margin: 0; padding-left: 18px; line-height: 1.4; } .hk-text li { margin-bottom: 5px; }
    .trow { display: flex; align-items: center; gap: 6px; }
    .trow .title { flex: 1 1 auto; min-width: 0; }
    .trow > .hk-knopf { margin: -4px -8px -4px auto; }
    .hk-text { margin: 0 0 10px; flex: none; }
    .tscroll { overflow-x: auto; container-type: inline-size; }
    @container (max-width: 380px) {
      .values th, .values td { padding-left: 8px; }
    }
    .values table { border-collapse: collapse; margin-top: 6px; font-variant-numeric: tabular-nums; }
    .values th { font-weight: 500; text-align: right; padding: 2px 0 2px 12px; white-space: nowrap; }
    .values th .key { width: 8px; margin-right: 4px; vertical-align: middle; }
    .values td { padding: 2px 0 2px 12px; text-align: right; color: var(--primary-text-color); white-space: nowrap; }
    .values th:first-child, .values td:first-child { text-align: left; padding-left: 0; }
    .values td:first-child { color: var(--secondary-text-color); }
    .values td.sum { font-weight: 500; }
    .values tr.cur td { opacity: 0.75; }
    .stamp { margin-left: auto; white-space: nowrap; }
    .stamp.error { color: var(--error-color, #db4437); }
    .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  `;

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const toMs = (v) => (typeof v === "number" ? v : Date.parse(v));
  const pad2 = (n) => String(n).padStart(2, "0");
  const startOfDay = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const addDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
  };
  const startOfMonth = (d) => {
    const x = startOfDay(d);
    x.setDate(1);
    return x;
  };
  const addMonths = (d, n) => {
    const x = startOfMonth(d);
    x.setMonth(x.getMonth() + n);
    return x;
  };
  const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const ym = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  const isStatId = (s) => typeof s === "string" && /^[a-z0-9_]+[.:][a-z0-9_]+$/i.test(s.trim());

  // "14d" → 14 Tagessäulen, "1m" → 30 Tagessäulen, "3m" → 3 Monatssäulen
  const parseRange = (value) => {
    const m = /^\s*(\d{1,2})\s*([dmtDMT])\s*$/.exec(String(value));
    if (!m) return null;
    const n = Number(m[1]);
    const unit = m[2].toLowerCase();
    if ((unit === "d" || unit === "t") && n >= 1 && n <= 90) {
      return { key: `${n}d`, unit: "day", n, short: `${n} T`, long: n === 1 ? "1 Tag" : `${n} Tage` };
    }
    if (unit === "m" && n >= 1 && n <= 36) {
      const long = n === 1 ? "1 Monat" : `${n} Monate`;
      return n < 3
        ? { key: `${n}m`, unit: "day", n: n * 30, short: `${n} M`, long }
        : { key: `${n}m`, unit: "month", n, short: `${n} M`, long };
    }
    return null;
  };
  const spanDays = (r) => (r.unit === "day" ? r.n : r.n * 30.44);
  const cleanRanges = (list) => {
    const out = [];
    (Array.isArray(list) ? list : []).forEach((x) => {
      const p = parseRange(x);
      if (p && !out.some((o) => o.key === p.key)) out.push(p);
    });
    return out.sort((a, b) => spanDays(a) - spanDays(b));
  };

  // Je Abschnitt: Haus = plus − minus (nie unter 0), Netz = Netzbezug (höchstens Haus),
  // Akku = Akku-Entladung (höchstens der Rest), PV = was übrig bleibt. Zählersprünge zählen nicht.
  // Ergebnis: Map start(ms) → { haus, netz, pv, akku } – nur Abschnitte mit Werten der plus-Zähler
  const usage = (res, src, period, devs = []) => {
    const limit = LIMIT[period];
    const acc = new Map();
    const add = (ids, key) =>
      ids.forEach((id) =>
        ((res && res[id]) || []).forEach((r) => {
          const c = Number(r.change);
          if (r.change === null || r.change === undefined || !Number.isFinite(c)) return;
          const s = toMs(r.start);
          let e = acc.get(s);
          if (!e) {
            e = { p: 0, m: 0, n: 0, a: 0, rp: 0, rm: 0, rn: 0, ra: 0, has: false };
            acc.set(s, e);
          }
          e[key] += c >= 0 && c <= limit ? c : 0;
          if (c >= 0) e[`r${key}`] += c; // ohne Obergrenze – für Nachholwerte nach einer Datenlücke
          if (key === "p") e.has = true;
        }),
      );
    add(src.plus, "p");
    add(src.minus, "m");
    add(src.netz, "n");
    add(src.akku, "a");
    // Geräte zum Ausklammern: Verbrauch je Gerät und Abschnitt
    devs.forEach((d) =>
      d.ids.forEach((id) =>
        ((res && res[id]) || []).forEach((r) => {
          const c = Number(r.change);
          const e = acc.get(toMs(r.start));
          if (!e || r.change === null || r.change === undefined || !Number.isFinite(c)) return;
          if (!e.dev) e.dev = {};
          e.dev[d.name] = (e.dev[d.name] || 0) + (c >= 0 && c <= limit ? c : 0);
        }),
      ),
    );
    const out = new Map();
    acc.forEach((e, s) => {
      if (!e.has) return;
      const haus = Math.max(0, e.p - e.m);
      const netz = Math.min(e.n, haus);
      const akku = Math.max(0, Math.min(e.a, haus - netz));
      const rh = Math.max(0, e.rp - e.rm);
      const rn = Math.min(e.rn, rh);
      const ra = Math.max(0, Math.min(e.ra, rh - rn));
      const raw = { haus: rh, netz: rn, akku: ra, pv: Math.max(0, rh - rn - ra) };
      out.set(s, { haus, netz, akku, pv: Math.max(0, haus - netz - akku), dev: e.dev || {}, raw });
    });
    return out;
  };
  // Ohne die ausgeklammerten Geräte: Sie bekommen den Strommix des Hauses im selben Abschnitt
  // (Netz, PV und Akku schrumpfen anteilig); höchstens so viel, wie das Haus im Abschnitt verbraucht hat.
  const without = (u, names) => {
    if (!names.length) return { haus: u.haus, netz: u.netz, pv: u.pv, akku: u.akku, ohne: 0 };
    const d = Math.min(u.haus, names.reduce((a, n) => a + ((u.dev && u.dev[n]) || 0), 0));
    const f = u.haus > 0 ? (u.haus - d) / u.haus : 0;
    return { haus: u.haus - d, netz: u.netz * f, pv: u.pv * f, akku: u.akku * f, ohne: d };
  };
  const addUsage = (a, b) =>
    a
      ? { haus: a.haus + b.haus, netz: a.netz + b.netz, pv: a.pv + b.pv, akku: a.akku + b.akku, ohne: (a.ohne || 0) + (b.ohne || 0) }
      : { haus: b.haus, netz: b.netz, pv: b.pv, akku: b.akku, ohne: b.ohne || 0 };
  const scaleUsage = (u, f) => ({ haus: u.haus * f, netz: u.netz * f, pv: u.pv * f, akku: u.akku * f, ohne: (u.ohne || 0) * f });
  // Derselbe Kalendertag ein Jahr früher – den 29. Februar gibt es im Vorjahr nicht
  const yearBack = (d) => {
    const x = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate());
    return x.getMonth() === d.getMonth() ? x : null;
  };
  // Datenlücken: Tage ohne Werte oder mit (fast) keinem Verbrauch – die Zähler standen still. Holen die Zähler danach
  // alles auf einmal nach, wird der Nachholwert gleichmäßig auf die Lücke und den Nachholtag verteilt (geschätzt);
  // ohne erkennbaren Nachholwert bleiben die Tage leer. Ergebnis: Lückentage (Set) und geschätzte Tage (Map → Zeitraum).
  const repairGaps = (days, start, to) => {
    const gaps = new Set();
    const est = new Map();
    const keys = [];
    for (let d = new Date(start); d < to; d = addDays(d, 1)) keys.push(ymd(d));
    const ok = keys
      .map((k) => days.get(k))
      .filter((u) => u && u.haus >= GAP_KWH)
      .map((u) => u.haus)
      .sort((a, b) => a - b);
    const typical = ok.length >= 5 ? ok[Math.floor(ok.length / 2)] : null;
    const empty = (list) => {
      list.forEach((g) => {
        days.delete(g);
        gaps.add(g);
      });
    };
    let run = [];
    let seen = false; // gab es vor der Lücke schon einen normalen Tag?
    keys.forEach((k) => {
      const u = days.get(k);
      if (!u || u.haus < GAP_KWH) {
        run.push(k);
        return;
      }
      if (run.length) {
        const r = u.raw || u;
        const n = run.length + 1;
        if (seen && typical && r.haus > 1.5 * typical && r.haus / n <= 3 * typical) {
          const span = { from: run[0], to: k };
          const devOf = (g) => (days.get(g) || {}).dev || {};
          // Geräte, die in der Lücke ebenfalls standen, holen am Nachholtag mit nach – auch sie werden verteilt
          const names = new Set([...run.flatMap((g) => Object.keys(devOf(g))), ...Object.keys(u.dev || {})]);
          const frozen = new Set([...names].filter((name) => run.reduce((a, g) => a + (devOf(g)[name] || 0), 0) < 0.1));
          [...run, k].forEach((g) => {
            const own = devOf(g);
            const dev = {};
            names.forEach((name) => {
              dev[name] = frozen.has(name) ? ((u.dev || {})[name] || 0) / n : own[name] || 0;
            });
            days.set(g, { haus: r.haus / n, netz: r.netz / n, pv: r.pv / n, akku: r.akku / n, dev, est: span });
            est.set(g, span);
          });
        } else {
          empty(run);
        }
        run = [];
      }
      seen = true;
    });
    empty(run);
    return { gaps, est };
  };
  // „08.11.–23.11.2025“ aus zwei Tagesschlüsseln
  const spanText = (s) => {
    const [y1, m1, d1] = s.from.split("-");
    const [y2, m2, d2] = s.to.split("-");
    return `${d1}.${m1}.${y1 === y2 ? "" : y1}–${d2}.${m2}.${y2}`;
  };
  // Prozente, die zusammen 100 ergeben (größter Rest bekommt die Rundungsdifferenz)
  const percents = (values) => {
    const total = values.reduce((a, v) => a + v, 0);
    if (!(total > 0)) return values.map(() => 0);
    const raw = values.map((v) => (v * 100) / total);
    const out = raw.map((v) => Math.floor(v));
    let rest = 100 - out.reduce((a, v) => a + v, 0);
    raw
      .map((v, i) => [v - Math.floor(v), i])
      .sort((x, y) => y[0] - x[0])
      .forEach(([, i]) => {
        if (rest > 0) {
          out[i] += 1;
          rest -= 1;
        }
      });
    return out;
  };
  const lastEnd = (res, from) => {
    let t = from;
    Object.values(res || {}).forEach((rows) =>
      (rows || []).forEach((r) => {
        t = Math.max(t, toMs(r.end));
      }),
    );
    return t;
  };

  // Achse mit runden Schritten (1, 2, 2,5, 5 × 10ⁿ), etwa vier Abschnitte
  const niceScale = (peak) => {
    if (!(peak > 0)) return { max: 4, step: 1 };
    const rough = peak / 4;
    const mag = 10 ** Math.floor(Math.log10(rough));
    const n = rough / mag;
    const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
    return { max: Math.ceil(peak / step - 1e-9) * step, step };
  };
  // Temperaturachse: runde Schritte (1, 2, 2,5, 5, 10 × 10ⁿ), meist drei Abschnitte, mindestens 4 Grad hoch –
  // anders als bei kWh nicht ab 0, sondern so, dass die Werte den Streifen gut ausfüllen
  const tempScale = (lo, hi) => {
    let a = lo;
    let b = hi;
    if (b - a < 4) {
      const m = (a + b) / 2;
      a = m - 2;
      b = m + 2;
    }
    const rough = (b - a) / 3;
    const mag = 10 ** Math.floor(Math.log10(rough));
    const n = rough / mag;
    const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
    return { min: Math.floor(a / step + 1e-9) * step, max: Math.ceil(b / step - 1e-9) * step, step };
  };
  const decimalsOf = (x) => {
    for (let d = 0; d < 4; d += 1) if (Math.abs(Math.round(x * 10 ** d) - x * 10 ** d) < 1e-6) return d;
    return 4;
  };

  // ------------------------------------------------------------------ Position halten (gleich in allen peBs-Karten)
  // Was man antippt, bleibt beim Neuzeichnen der Karte genau an seiner Stelle auf dem Bildschirm – auch wenn sie kurz
  // nachlädt (solange hält die Karte ihre Höhe). Verschwindet es (z. B. ein erledigter Eintrag), rückt das Nächste an
  // seine Stelle. Zeichnet die Karte ohne Tippen neu (neue Daten), bleibt stehen, was oben im Bild ist. Rollt man selbst
  // (Wischen, Mausrad, Tasten), tippt man außerhalb der Karte oder ändert sich die Größe des Bildes (Tastatur auf dem
  // Handy), hält der Baustein nichts mehr fest; Elemente in einem Fenster über der Seite hält er nie. Von selbst rollt
  // eine Karte nie mehr ganz nach oben: PebsPosition.zeigen(el) bringt Aufgeklapptes nur so weit ins Bild, dass sein
  // Anfang zu sehen ist ({ ganz: true }: das ganze Element, wenn es passt); nur Sprünge aus einer anderen Karte dürfen
  // mit { oben: true } an den oberen Rand. Erkannt werden Elemente am Merkmal (data-…, id, name, for, href; sonst Tag und
  // Klassen) und ihrer Nummer darunter – so übersteht der Halt das Neuzeichnen (innerHTML).
  // „Weitere zeigen“ (Attribut data-pebs-weiter am Knopf, bei Umschaltern nur im zugeklappten Zustand): gehalten wird,
  // was über dem Knopf steht, nicht der Knopf oder das Nächste – neue Zeilen wachsen nach unten, die Ansicht bleibt stehen.
  // Einbinden: PebsPosition.anbinden(this.shadowRoot) direkt nach attachShadow; mehrfaches Anbinden schadet nicht.
  class PebsPosition {
    static anbinden(wurzel) {
      if (!wurzel || typeof MutationObserver === "undefined" || typeof wurzel.addEventListener !== "function") return null;
      let p = PebsPosition.gebunden.get(wurzel);
      if (!p) {
        try {
          p = new PebsPosition(wurzel);
        } catch (_e) {
          return null; // Tests ohne echtes DOM: ohne Halt
        }
        PebsPosition.gebunden.set(wurzel, p);
      }
      return p;
    }

    // Element ins Bild bringen, ohne zu springen: nur wenn sein Anfang nicht zu sehen ist, und nur so weit wie nötig.
    static zeigen(el, { oben = false, ganz = false, glatt = true } = {}) {
      if (!el?.isConnected || typeof el.getBoundingClientRect !== "function") return;
      for (const w of [el.shadowRoot, el.getRootNode?.()]) {
        const p = w && PebsPosition.gebunden.get(w);
        if (!p) continue;
        p.loslassen(); // die Karte will selbst dorthin – nichts mehr festhalten …
        p.frei = Date.now() + 1200; // … auch nicht beim gleich folgenden Neuzeichnen
      }
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) return;
      const kopf = PebsPosition.kopf(el);
      const hoehe = window.innerHeight || document.documentElement.clientHeight || 0;
      let dy = 0;
      if (oben || r.top < kopf) dy = r.top - kopf - 8;
      else {
        // so viel vom Anfang soll zu sehen sein: ein Drittel des Bildes – mit ganz das ganze Element, wenn es passt
        const passt = ganz && r.height <= hoehe - kopf - 16;
        const anfang = passt ? r.height : Math.min(r.height, Math.max(80, (hoehe - kopf) * 0.33));
        if (r.top + anfang > hoehe) dy = Math.min(r.top + anfang - hoehe + 8, r.top - kopf - 8);
      }
      if (Math.abs(dy) >= 1) PebsPosition.rollen(el, dy, glatt);
    }

    // Unterkante der Kopfleiste von Home Assistant (Titel und Tabs) – darunter beginnt das Sichtbare
    static kopf(start) {
      let n = start;
      for (let i = 0; i < 40 && n; i += 1) {
        const host = n.getRootNode?.()?.host;
        if (!host) break;
        if (host.localName === "hui-root") {
          const r = host.shadowRoot?.querySelector(".header")?.getBoundingClientRect();
          if (r) return r.height > 0 ? Math.max(0, r.bottom) : 0;
          break;
        }
        n = host;
      }
      try {
        const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-height"));
        return Number.isFinite(h) && h > 0 ? h : 56;
      } catch (_e) {
        return 56;
      }
    }

    // Der Bereich, in dem die Karte rollt (in Home Assistant meist die ganze Seite)
    static rollbar(start) {
      for (let n = start; n;) {
        n = n.assignedSlot || n.parentElement || n.parentNode?.host || null;
        if (!n || n === document.body || n === document.documentElement) break;
        let oy = "";
        try {
          oy = getComputedStyle(n).overflowY;
        } catch (_e) {
          oy = "";
        }
        if (["auto", "scroll", "overlay"].includes(oy) && n.scrollHeight > n.clientHeight + 1) return n;
      }
      return document.scrollingElement || document.documentElement;
    }

    // Rollen; gibt den Bereich zurück und wie weit er sich (sofort) bewegt hat
    static rollen(start, dy, glatt = false) {
      const s = PebsPosition.rollbar(start);
      const vorher = s.scrollTop;
      let ruhig = false;
      try {
        ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
      } catch (_e) {
        ruhig = false;
      }
      try {
        s.scrollBy({ top: dy, behavior: glatt && !ruhig ? "smooth" : "instant" });
      } catch (_e) {
        s.scrollTop += dy;
      }
      return { s, bewegt: s.scrollTop - vorher };
    }

    // Merkmal eines Elements, das das Neuzeichnen übersteht (leer: keins)
    static merkmal(el) {
      if (!el || el.nodeType !== 1 || !el.attributes) return "";
      const teile = [];
      for (const a of el.attributes) {
        const stark = (a.name.startsWith("data-") && !a.name.startsWith("data-pebs")) ||
          ["id", "name", "for", "href"].includes(a.name);
        if (stark && a.value.length <= 300) teile.push(`[${a.name}="${window.CSS.escape(a.value)}"]`);
      }
      if (teile.length) return el.localName + teile.join("");
      const klassen = [...(el.classList || [])].filter((k) => !/^(auf|zu|offen|aktiv|an|aus|busy|laeuft|neu|gewaehlt|markiert)$/.test(k));
      return klassen.length ? el.localName + klassen.map((k) => `.${window.CSS.escape(k)}`).join("") : "";
    }

    static global() {
      if (PebsPosition.angemeldet) return;
      PebsPosition.angemeldet = true;
      const nutzer = () => {
        const t = Date.now();
        for (const p of PebsPosition.alle) {
          if (!p.wurzel.host?.isConnected) PebsPosition.alle.delete(p); // kommt beim nächsten Tippen wieder dazu
          p.bewegt = t;
          p.loslassen();
        }
      };
      let startY = null;
      window.addEventListener("wheel", nutzer, { passive: true, capture: true });
      window.addEventListener("touchstart", (ev) => { startY = ev.touches?.[0]?.clientY ?? null; }, { passive: true, capture: true });
      window.addEventListener("touchmove", (ev) => {
        const y = ev.touches?.[0]?.clientY;
        if (startY === null || y === undefined || Math.abs(y - startY) > 10) nutzer(); // kleines Zittern beim Tippen zählt nicht
      }, { passive: true, capture: true });
      window.addEventListener("keydown", (ev) => {
        const t = ev.composedPath?.()[0];
        if (t && (t.isContentEditable || ["input", "textarea", "select"].includes(t.localName))) return;
        if (["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "].includes(ev.key)) nutzer();
      }, true);
      // Ein Tipp außerhalb einer Karte (auch auf die Bildlaufleiste) beendet ihren Halt
      window.addEventListener("pointerdown", (ev) => {
        const pfad = ev.composedPath?.() || [];
        for (const p of PebsPosition.alle) if (!pfad.includes(p.wurzel)) p.loslassen();
      }, { passive: true, capture: true });
      // Tastatur auf dem Handy, Drehen, anderes Fenster: das Bild ändert sich – der Browser rollt dann selbst
      window.addEventListener("resize", nutzer, { passive: true });
      window.visualViewport?.addEventListener("resize", nutzer, { passive: true });
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      this.halt = null; // nach dem Tippen: { kette, seit, ende, max, hoehe }
      this.oben = null; // ohne Tippen: was oben im Bild ist
      this.bewegt = 0;
      this.gerollt = 0;
      this.min = null;
      this.box = null;
      this.uhr = null;
      this.bild = 0;
      this.frei = 0; // bis dahin hält der Baustein nichts fest (die Karte rollt selbst, zeigen)
      const merken = (ev) => this.tippen(ev);
      wurzel.addEventListener("pointerdown", merken, true);
      wurzel.addEventListener("click", merken, true);
      wurzel.addEventListener("change", merken, true);
      wurzel.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") merken(ev); }, true);
      PebsPosition.global();
      this.zeichnenAbfangen();
      this.beob = new MutationObserver(() => this.neu());
      this.beob.observe(wurzel, { childList: true, subtree: true });
    }

    // Zeichnet die Karte alles neu (wurzel.innerHTML = …), ist die neue ha-card einen Moment lang leer. Der Browser
    // rollte dann ganz nach oben. Deshalb vorher die Höhe festhalten; neu() gibt sie wieder frei.
    zeichnenAbfangen() {
      const art = typeof ShadowRoot === "undefined" ? null : Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "innerHTML")
        || Object.getOwnPropertyDescriptor(window.Element?.prototype || {}, "innerHTML");
      if (!art?.set || !(this.wurzel instanceof ShadowRoot)) return;
      const p = this;
      Object.defineProperty(this.wurzel, "innerHTML", {
        configurable: true,
        get() { return art.get.call(this); },
        set(html) {
          const host = this.host;
          if (!p.min && host?.isConnected && host.style) {
            const h = host.getBoundingClientRect().height;
            if (h && PebsPosition.rollbar(host).scrollTop >= 1) {
              p.min = { alt: host.style.minHeight };
              host.style.minHeight = `${Math.round(h)}px`;
            }
          }
          art.set.call(this, html);
        },
      });
    }

    // Die neue ha-card, solange sie ihren Inhalt noch nicht zeigt (Lit zeichnet erst im nächsten Schritt)
    unfertig() {
      const k = this.wurzel.querySelector("ha-card");
      return k?.shadowRoot && !k.shadowRoot.querySelector("slot") ? k : null;
    }

    tippen(ev) {
      const jetzt = Date.now();
      if (ev.type !== "pointerdown" && this.halt && jetzt - this.halt.seit < 800) return; // schon gemerkt
      const host = this.wurzel.host;
      if (!host?.isConnected) return;
      const pfad = ev.composedPath?.() || [];
      const ziel = pfad.find((n) => n?.nodeType === 1 && n.getRootNode?.() === this.wurzel);
      const kette = [];
      for (let el = ziel; el && kette.length < 8; el = el.parentElement) {
        const k = this.eintrag(el);
        if (k) kette.push(k);
      }
      // Eindeutige Merkmale (data-…, id) zuerst: Klassen allein treffen nach dem Aufklappen leicht die nächste Zeile
      kette.sort((a, b) => b.sel.includes("[") - a.sel.includes("["));
      const oben = this.obenFinden();
      if (oben) kette.push(oben); // zur Not: was oben im Bild ist
      const weiter = pfad.find((n) => n?.nodeType === 1 && n.hasAttribute?.("data-pebs-weiter"));
      const fest = weiter ? this.darueber(weiter) : null;
      if (fest) kette.splice(0, kette.length, fest);
      if (!kette.length) return;
      PebsPosition.alle.add(this);
      this.anschliessen();
      this.mindestEnde();
      this.halt = { kette, seit: jetzt, ende: jetzt + PebsPosition.FENSTER, max: jetzt + PebsPosition.MAX,
        hoehe: host.getBoundingClientRect().height || 0 };
      this.wecker();
    }

    // Was über einem Knopf „Weitere zeigen“ steht (am Knopf hochsteigen, bis davor etwas mit Merkmal kommt)
    darueber(knopf) {
      for (let n = knopf; n && n.getRootNode?.() === this.wurzel; n = n.parentElement) {
        const oben = n.getBoundingClientRect().top;
        for (let v = n.previousElementSibling; v; v = v.previousElementSibling) {
          const k = v.getBoundingClientRect().bottom <= oben + 1 ? this.eintrag(v) : null;
          if (k) return { ...k, danach: null, davor: null };
        }
      }
      return null;
    }

    eintrag(el) {
      const sel = PebsPosition.merkmal(el);
      if (!sel) return null;
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) return null;
      return { sel, nr: this.nummer(el, sel), top: r.top, danach: this.nachbar(el, "nextElementSibling"),
        davor: this.nachbar(el, "previousElementSibling") };
    }

    nachbar(el, richtung) {
      let n = el[richtung];
      for (let i = 0; n && i < 6; i += 1, n = n[richtung]) {
        const sel = PebsPosition.merkmal(n);
        const r = n.getBoundingClientRect();
        if (sel && (r.height || r.width)) return { sel, nr: this.nummer(n, sel), top: r.top };
      }
      return null;
    }

    nummer(el, sel) {
      try {
        return Math.max(0, [...this.wurzel.querySelectorAll(sel)].indexOf(el));
      } catch (_e) {
        return 0;
      }
    }

    finden(sel, nr) {
      try {
        return this.wurzel.querySelectorAll(sel)[nr] || null;
      } catch (_e) {
        return null;
      }
    }

    // Nach dem Neuzeichnen (MutationObserver – noch vor dem nächsten Bild)
    neu(versuch = 0) {
      const jetzt = Date.now();
      if (this.halt && jetzt > this.halt.ende) this.loslassen(false);
      const host = this.wurzel.host;
      if (!host?.isConnected) {
        this.mindestEnde();
        return;
      }
      const karte = versuch < 5 ? this.unfertig() : null;
      if (karte) { // erst messen, wenn die ha-card fertig ist – noch vor dem nächsten Bild, notfalls im nächsten
        const weiter = () => this.neu(versuch + 1);
        if (versuch < 4) Promise.resolve(karte.updateComplete).then(weiter, weiter);
        else requestAnimationFrame(weiter);
        return;
      }
      PebsPosition.alle.add(this);
      this.anschliessen(); // ab jetzt merkt sich der Baustein beim Rollen, was oben im Bild ist
      if (jetzt < this.frei) {
        // die Karte rollt gerade selbst (zeigen) – nichts festhalten
      } else if (this.halt) {
        this.halt.ende = Math.min(this.halt.max, Math.max(this.halt.ende, jetzt + PebsPosition.NACHLAUF));
        this.mindestHalten(); // erst die Höhe halten, dann messen – sonst rollt der Browser schon nach oben
        if (this.halten(this.halt.kette, true)) this.mindestEnde();
        this.wecker();
      } else if (this.oben && jetzt - this.bewegt > 400 && jetzt - this.gerollt > 200) {
        this.halten([this.oben], false); // nicht, während die Seite noch rollt (Schwung nach dem Wischen)
      }
      if (!this.halt) this.mindestEnde();
      this.oben = this.obenFinden();
    }

    halten(kette, tipp) {
      for (const k of kette) {
        let el = this.finden(k.sel, k.nr);
        let soll = k.top;
        if (!el && k.danach) el = this.finden(k.danach.sel, k.danach.nr); // das Nächste rückt an die Stelle
        if (!el && k.davor) {
          el = this.finden(k.davor.sel, k.davor.nr);
          soll = k.davor.top;
        }
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (!r.height && !r.width) continue;
        const dy = r.top - soll;
        if (Math.abs(dy) < 1) return true;
        const { s, bewegt } = PebsPosition.rollen(this.wurzel.host, dy, false);
        if (Math.abs(bewegt) >= 1 && Math.abs(el.getBoundingClientRect().top - r.top) < 0.5) {
          // bleibt beim Rollen stehen (z. B. in einem Fenster über der Seite): zurück, das Nächste versuchen
          try {
            s.scrollBy({ top: -bewegt, behavior: "instant" });
          } catch (_e) {
            s.scrollTop -= bewegt;
          }
          continue;
        }
        return true;
      }
      return !tipp;
    }

    // Was oben im Bild ist (nur wenn die Karte oben aus dem Bild ragt)
    obenFinden() {
      const host = this.wurzel.host;
      if (!host?.isConnected || typeof this.wurzel.elementFromPoint !== "function") return null;
      const kopf = PebsPosition.kopf(host);
      const h = host.getBoundingClientRect();
      if (h.top >= kopf || h.bottom <= kopf + 20) return null;
      const x = Math.min(Math.max(h.left + h.width / 2, 1), (window.innerWidth || 1) - 1);
      let el = this.wurzel.elementFromPoint(x, kopf + 12);
      for (; el && el.getRootNode?.() === this.wurzel; el = el.parentElement) {
        const k = this.eintrag(el);
        if (k) return k;
      }
      return null;
    }

    anschliessen() {
      const s = PebsPosition.rollbar(this.wurzel.host);
      if (s === this.box) return;
      const auf = s === document.scrollingElement || s === document.documentElement ? window : s;
      if (this.box) (this.box === document.scrollingElement || this.box === document.documentElement ? window : this.box)
        .removeEventListener("scroll", this.beimRollen);
      this.beimRollen = this.beimRollen || (() => {
        this.gerollt = Date.now();
        if (this.bild) return;
        this.bild = requestAnimationFrame(() => {
          this.bild = 0;
          if (!this.halt) this.oben = this.obenFinden();
        });
      });
      auf.addEventListener("scroll", this.beimRollen, { passive: true });
      this.box = s;
    }

    mindestHalten() {
      const host = this.wurzel.host;
      if (this.min || !host?.style || !this.halt?.hoehe) return;
      this.min = { alt: host.style.minHeight };
      host.style.minHeight = `${Math.round(this.halt.hoehe)}px`;
    }

    mindestEnde() {
      const host = this.wurzel.host;
      if (!this.min) return;
      if (host?.style) host.style.minHeight = this.min.alt;
      this.min = null;
    }

    wecker() {
      clearTimeout(this.uhr);
      const h = this.halt;
      if (!h) return;
      this.uhr = setTimeout(() => {
        if (this.halt === h && Date.now() >= h.ende) this.loslassen();
        else if (this.halt === h) this.wecker();
      }, Math.max(50, h.ende - Date.now() + 20));
    }

    loslassen(freigeben = true) {
      this.halt = null;
      clearTimeout(this.uhr);
      if (freigeben) this.mindestEnde();
    }
  }
  PebsPosition.gebunden = new WeakMap();
  PebsPosition.alle = new Set();
  PebsPosition.angemeldet = false;
  PebsPosition.FENSTER = 2500; // so lange nach dem Tippen hält der Baustein fest …
  PebsPosition.NACHLAUF = 1500; // … und nach jedem Neuzeichnen noch so lange (die Antwort des Diensts kommt später) …
  PebsPosition.MAX = 10000; // … höchstens aber so lange

  // ------------------------------------------------------------------ Auf- und Zuklappen (gleich in allen peBs-Karten)
  // Jeder aufklappbare Bereich (<details>) zeigt rechts in seiner Überschrift einen Doppelpfeil als Markierung: nach unten =
  // lässt sich aufklappen, nach oben = ist offen. Die ganze Zeile der Überschrift reagiert auf Tipp und Klick, ein Tipp auf
  // eine offene Überschrift klappt den Bereich wieder zu. Ist ein Bereich offen, steht an seinem Ende die Zeile „Zuklappen“
  // mit Doppelpfeil nach oben – auch sie reagiert auf ganzer Breite. Danach rollt die Überschrift wieder ins Bild, falls sie
  // nach oben hinausgeschoben war. Am Aufbau der Karte ändert sich nichts: Pfeil und Zeile unten sind reine Gestaltung
  // (::after), der Tipp auf die Zeile unten wird an der Wurzel abgefangen; die Karte erfährt das Zuklappen wie gewohnt über
  // „toggle“. Ausnehmen: <details data-pebs-klapp="aus"> (z. B. Menüs, die nur wie ein Aufklapp-Bereich gebaut sind).
  // Bereiche mit eigenem Verfahren (die Karte merkt sich selbst, was offen ist, und zeichnet neu; ab 02.01.2027): In die Zeile
  // oben kommt ${PebsKlappen.kopf(offen)} – Doppelpfeil rechts, mit kopf(offen, true) steht davor „aufklappen“ bzw.
  // „zuklappen“, mit kopf(offen, false, true) sitzt der Pfeil oben (der aufgeklappte Inhalt steckt in derselben Zeile). Ans
  // Ende des offenen Bereichs kommt ${PebsKlappen.fuss(`data-aktion="…"`)} mit genau den data-Angaben der Zeile oben: eine
  // Zeile über die ganze Breite, die dasselbe auslöst; danach rollt die Zeile oben wieder ins Bild. Ein kleiner Knopf oder Link,
  // der darunter etwas aufklappt, bekommt ${PebsKlappen.kopfKlein(offen)}: kleiner Doppelpfeil hinter dem Text.
  // Einbinden: PebsKlappen.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
  class PebsKlappen {
    static anbinden(wurzel) {
      if (!wurzel) return null;
      let k = PebsKlappen.gebunden.get(wurzel);
      if (!k) {
        k = new PebsKlappen(wurzel);
        PebsKlappen.gebunden.set(wurzel, k);
      }
      return k;
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsKlappen.stil());
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), blatt];
      } catch (e) {
        return; // ältere Browser oder Tests ohne echtes DOM: ohne Pfeil und ohne Zeile unten
      }
      if (typeof wurzel.addEventListener !== "function") return;
      wurzel.addEventListener("click", (e) => this.klick(e));
      wurzel.addEventListener("click", (e) => this.fussKlick(e), true);
      wurzel.addEventListener("keydown", (e) => {
        if (e.defaultPrevented || (e.key !== "Enter" && e.key !== " ") || !e.target?.classList?.contains("pebs-klapp-fuss")) return;
        e.preventDefault();
        e.target.click();
      });
    }

    // Angaben für die Zeile oben eines Bereichs mit eigenem Verfahren
    static kopf(auf, wort = false, innen = false) {
      return ` data-pebs-kopf="${auf ? "auf" : "zu"}"${wort ? " data-pebs-wort" : ""}${innen ? " data-pebs-innen" : ""}`;
    }

    // kleiner Doppelpfeil hinter einem Knopf oder Link, der darunter etwas aufklappt
    static kopfKlein(auf) {
      return ` data-pebs-auf="${auf ? "auf" : "zu"}"`;
    }

    // Zeile „Zuklappen“ unten; angaben = dieselben data-Angaben wie in der Zeile oben
    static fuss(angaben, text = "Zuklappen") {
      return `<div class="pebs-klapp-fuss" role="button" tabindex="0" ${angaben}>${text}</div>`;
    }

    // Tipp auf „Zuklappen“ unten: Die Karte klappt selbst zu (gleiche data-Angaben) – hier rollt nur die Zeile oben ins Bild
    fussKlick(e) {
      const f = e.target?.closest?.(".pebs-klapp-fuss");
      if (!f || typeof requestAnimationFrame !== "function") return;
      const daten = [...f.attributes].filter((a) => a.name.startsWith("data-") && !/^data-pebs-(kopf|auf|wort|innen|weiter)$/.test(a.name));
      if (!daten.length) return;
      const passt = (el) => daten.every((a) => el.getAttribute(a.name) === a.value);
      const wahl = daten.map((a) => `[${a.name}]`).join("");
      const zeigen = (rest) => {
        const kopf = [...this.wurzel.querySelectorAll(`[data-pebs-kopf]${wahl}, [data-pebs-auf]${wahl}`)].find(passt);
        if (kopf && (kopf.getAttribute("data-pebs-kopf") || kopf.getAttribute("data-pebs-auf")) === "zu") {
          if (typeof PebsPosition !== "undefined" && PebsPosition.zeigen) return PebsPosition.zeigen(kopf);
          const r = kopf.getBoundingClientRect();
          const hoehe = window.innerHeight || document.documentElement.clientHeight;
          if (r.top < 64 || r.top > hoehe - 40) kopf.scrollIntoView({ block: "center", behavior: "auto" });
        } else if (rest) setTimeout(() => zeigen(rest - 1), 120);
      };
      requestAnimationFrame(() => requestAnimationFrame(() => zeigen(5)));
    }

    // Ein Klick, der den Bereich selbst trifft (nicht seinen Inhalt), und zwar in der Zeile ganz unten
    klick(e) {
      const d = e.target;
      if (!d || d.localName !== "details" || !d.open || d.getAttribute("data-pebs-klapp") === "aus") return;
      if (!PebsKlappen.inZeileUnten(d, e.clientY)) return;
      e.preventDefault();
      d.open = false;
      const kopf = d.querySelector(":scope > summary") || d;
      const zeigen = () => {
        const r = kopf.getBoundingClientRect();
        const hoehe = window.innerHeight || document.documentElement.clientHeight;
        if (r.top < 64 || r.bottom > hoehe) kopf.scrollIntoView({ block: "center", behavior: "auto" });
      };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(zeigen);
      else zeigen();
    }

    static inZeileUnten(d, y) {
      const r = d.getBoundingClientRect();
      let hoehe = 40, rand = 0;
      try {
        const zeile = getComputedStyle(d, "::after"), eigen = getComputedStyle(d);
        const px = (v) => parseFloat(v) || 0;
        hoehe = (px(zeile.height) || 20) + px(zeile.paddingTop) + px(zeile.paddingBottom) + px(zeile.borderTopWidth);
        rand = px(eigen.paddingBottom) + px(eigen.borderBottomWidth);
      } catch (e) {
        /* dann mit den üblichen Maßen */
      }
      return y >= r.bottom - rand - hoehe - 1 && y <= r.bottom;
    }

    static pfeil(pfad) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#8a8a8a" d="${pfad}"/></svg>`;
      return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }

    static stil() {
      const K = `details:not([data-pebs-klapp="aus"])`;
      const runter = PebsKlappen.pfeil("M16.59,5.59L18,7L12,13L6,7L7.41,5.59L12,10.17L16.59,5.59M16.59,11.59L18,13L12,19L6,13L7.41,11.59L12,16.17L16.59,11.59Z");
      const hoch = PebsKlappen.pfeil("M7.41,18.41L6,17L12,11L18,17L16.59,18.41L12,13.83L7.41,18.41M7.41,12.41L6,11L12,5L18,11L16.59,12.41L12,7.83L7.41,12.41Z");
      return `
        ${K} > summary { cursor: pointer; list-style: none; position: relative; box-sizing: border-box; padding-right: 30px;
          min-height: 28px; -webkit-tap-highlight-color: transparent; }
        ${K} > summary::-webkit-details-marker { display: none; }
        ${K} > summary::marker { content: ""; }
        ${K} > summary::after { content: ""; position: absolute; right: 4px; top: 50%; width: 22px; height: 22px;
          margin: -11px 0 0; padding: 0; border: 0; transform: none; background: ${runter} center / 22px 22px no-repeat; }
        ${K}[open] > summary::after { background-image: ${hoch}; }
        ${K}[open]::after { content: "Zuklappen"; display: block; box-sizing: content-box; height: 20px; line-height: 20px;
          margin: 8px 0 0; padding: 10px 30px 10px 4px; border-top: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
          color: var(--secondary-text-color, #727272); font-size: 13px; font-weight: 400; text-align: left; cursor: pointer;
          background: ${hoch} right 4px center / 22px 22px no-repeat; -webkit-tap-highlight-color: transparent; }
        [data-pebs-kopf] { position: relative; box-sizing: border-box; cursor: pointer; padding-right: 34px !important;
          -webkit-tap-highlight-color: transparent; }
        [data-pebs-kopf][data-pebs-innen] { padding-right: 0 !important; }
        [data-pebs-kopf]::after { content: ""; position: absolute; right: 6px; top: 50%; width: 22px; height: 22px; margin: -11px 0 0;
          padding: 0; border: 0; transform: none; background: #8a8a8a; pointer-events: none;
          -webkit-mask: ${runter} center / 22px 22px no-repeat; mask: ${runter} center / 22px 22px no-repeat; }
        [data-pebs-kopf="auf"]::after { -webkit-mask-image: ${hoch}; mask-image: ${hoch}; }
        [data-pebs-kopf][data-pebs-innen]::after { top: 10px; margin: 0; }
        [data-pebs-kopf][data-pebs-wort] { padding-right: 112px !important; }
        [data-pebs-kopf][data-pebs-wort]::before { content: "aufklappen"; position: absolute; right: 31px; top: 50%; height: 20px;
          margin: -10px 0 0; line-height: 20px; font-size: 12px; font-weight: 600; color: var(--primary-color, #03a9f4);
          white-space: nowrap; pointer-events: none; }
        [data-pebs-kopf="auf"][data-pebs-wort]::before { content: "zuklappen"; }
        [data-pebs-kopf][data-pebs-wort]::after { background: var(--primary-color, #03a9f4); }
        [data-pebs-auf]::after { content: ""; display: inline-block; flex: none; width: 16px; height: 16px; margin: 0 -2px 0 4px; padding: 0;
          border: 0; vertical-align: -3px; background: currentColor; -webkit-mask: ${runter} center / 16px 16px no-repeat;
          mask: ${runter} center / 16px 16px no-repeat; }
        [data-pebs-auf="auf"]::after { -webkit-mask-image: ${hoch}; mask-image: ${hoch}; }
        :is(.kpi, .kachel)[data-pebs-auf] { position: relative; }
        :is(.kpi, .kachel)[data-pebs-auf]::after { position: absolute; top: 7px; right: 8px; margin: 0; background: #8a8a8a; }
        .pebs-klapp-fuss { display: block; box-sizing: border-box; width: 100%; margin: 8px 0 2px; padding: 8px 34px 8px 10px;
          min-height: 36px; line-height: 20px; border: 0; border-radius: 8px; font-size: 13px; font-weight: 600; text-align: left;
          color: var(--secondary-text-color, #727272); cursor: pointer; user-select: none; -webkit-user-select: none;
          background: ${hoch} right 6px center / 22px 22px no-repeat rgba(127, 127, 127, 0.14);
          -webkit-tap-highlight-color: transparent; }
        @media (max-width: 480px) {
          [data-pebs-kopf][data-pebs-wort] { padding-right: 34px !important; }
          [data-pebs-kopf][data-pebs-wort]::before { display: none; }
        }
      `;
    }
  }
  PebsKlappen.gebunden = new WeakMap();
  // ------------------------------------------------------------------ Ende „Auf- und Zuklappen“

  // ------------------------------------------------------------------ Markieren und kopieren (gleich in allen peBs-Karten)
  // Home Assistant sperrt im Dashboard das Markieren (hui-root: user-select:none). Der Baustein macht Texte und Zahlen der
  // Karte wieder markierbar (am Handy lange drücken, am Rechner ziehen oder doppelklicken); Knöpfe, Reiter und Schalter
  // bleiben ausgenommen. Solange etwas markiert oder ein Zettel offen ist, hält halten() das Neuzeichnen an und holt es
  // danach nach. Der Klick am Ende einer Markierung löst nichts aus. In Diagrammen öffnet ein Tipp auf einen Teil mit
  // data-tip (HTML) oder SVG-<title> einen Zettel mit den Werten: Er bleibt stehen, bis woanders getippt wird, lässt sich
  // markieren und kopiert mit „Kopieren“ alles. zeigen(html|{text}, ereignis, element[, behaelter]) öffnet ihn auch für eigene Tooltips.
  // Optionen: nurIn = nur diese Teile markierbar, tips = eigene Tooltips der Karte (bei offenem Zettel ausgeblendet),
  // aktionen = weitere Teile, die selbst etwas tun (dort kein Zettel), titel = auch der Hinweistext (title) von HTML-Teilen.
  class PebsMarkieren {
    constructor(wurzel, optionen = {}) {
      this.wurzel = wurzel;
      this.opt = optionen;
      this.wartet = new Map(); // aufgeschobenes Neuzeichnen, je Aufruf nur das letzte
      this.zettelEl = null;
      this.tippsBlatt = null;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsMarkieren.stil(optionen));
        const neu = [blatt];
        if (optionen.tips) {
          this.tippsBlatt = new CSSStyleSheet();
          this.tippsBlatt.replaceSync(`${optionen.tips} { visibility:hidden !important; }`);
          this.tippsBlatt.disabled = true;
          neu.push(this.tippsBlatt);
        }
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), ...neu];
      } catch (e) {
        /* ältere Browser: ohne eigenen Stil */
      }
      if (!wurzel || typeof wurzel.addEventListener !== "function") return; // ohne echtes DOM (Tests)
      wurzel.addEventListener("pointerdown", (e) => this._runter(e), true);
      wurzel.addEventListener("click", (e) => this._klickVorher(e), true);
      wurzel.addEventListener("click", (e) => this._klickNachher(e));
      PebsMarkieren.global();
    }

    static stil(o) {
      return `${o.nurIn || ":host"} { -webkit-user-select:text; user-select:text; -webkit-touch-callout:default; }
      ${PebsMarkieren.NICHT_MARKIERBAR} { -webkit-user-select:none; user-select:none; }
      input, textarea, [contenteditable]:not([contenteditable="false"]) { -webkit-user-select:text; user-select:text; }
      .pebs-mk-zettel { position:absolute; z-index:30; box-sizing:border-box; min-width:130px; max-width:min(300px, calc(100% - 8px));
        padding:8px 10px 6px; border-radius:10px; border:1px solid var(--divider-color, #ddd); text-align:left; white-space:normal;
        background:var(--card-background-color, var(--ha-card-background, #fff)); color:var(--primary-text-color, #212121);
        box-shadow:0 4px 14px rgba(0,0,0,.22); font-size:.82rem; line-height:1.4; font-weight:normal; letter-spacing:normal;
        -webkit-user-select:text; user-select:text; pointer-events:auto; cursor:auto; }
      .pebs-mk-inhalt { overflow-wrap:anywhere; }
      .pebs-mk-inhalt.pebs-mk-text { white-space:pre-line; }
      .pebs-mk-leiste { display:flex; justify-content:flex-end; gap:6px; margin-top:6px; }
      .pebs-mk-zettel button { all:unset; display:inline-flex; align-items:center; box-sizing:border-box; padding:3px 10px; min-height:26px;
        border-radius:13px; border:1px solid var(--divider-color, #ddd); font:inherit; font-size:.78rem; line-height:1.2;
        color:var(--primary-color, #03a9f4); background:transparent; cursor:pointer; -webkit-user-select:none; user-select:none; }
      .pebs-mk-zettel button:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:1px; }
      .pebs-mk-zettel button.pebs-mk-zu { color:var(--secondary-text-color, #727272); }`;
    }

    // Markierter Text in dieser Karte?
    markiert() {
      let s = null;
      try {
        s = this.wurzel.getSelection ? this.wurzel.getSelection() : document.getSelection();
      } catch (e) {
        s = null;
      }
      if (!s || s.isCollapsed || !s.rangeCount || !String(s).trim()) return false;
      const drin = (n) => !!n && (n === this.wurzel.host || this.wurzel.contains(n));
      if (drin(s.anchorNode) || drin(s.focusNode)) return true;
      try {
        const r = s.getComposedRanges ? s.getComposedRanges({ shadowRoots: [this.wurzel] })[0] : null;
        return !!r && (drin(r.startContainer) || drin(r.endContainer));
      } catch (e) {
        return false;
      }
    }

    belegt() {
      if (this.zettelEl && !this.zettelEl.isConnected) this.zettelZu(false);
      return !!this.zettelEl || this.markiert();
    }

    // Am Anfang des Neuzeichnens: if (this._mk.halten(() => this._render())) return; – später kommt jeder Aufruf einmal dran
    halten(weiter) {
      if (!this.belegt()) return false;
      const k = String(weiter);
      this.wartet.delete(k);
      this.wartet.set(k, weiter);
      PebsMarkieren.wartende.add(this);
      return true;
    }

    nachholen() {
      if (PebsMarkieren.unten || this.belegt()) return;
      PebsMarkieren.wartende.delete(this);
      const alle = [...this.wartet.values()];
      this.wartet.clear();
      alle.forEach((f) => {
        try {
          f();
        } catch (e) {
          console.error(e);
        }
      });
    }

    // Knopf antippen beendet die Markierung, damit er wirkt; in Text tippen erledigt der Browser selbst
    _runter(e) {
      if (e.button || !this.markiert()) return;
      let weg = !!this.opt.nurIn;
      for (const el of e.composedPath()) {
        if (el === this.wurzel) break;
        if (!el || el.nodeType !== 1) continue;
        if (el.matches(PebsMarkieren.STEUERUNG)) {
          weg = true;
          break;
        }
        const st = getComputedStyle(el);
        const us = st.userSelect || st.webkitUserSelect;
        if (us && us !== "auto") {
          weg = us === "none";
          break;
        }
      }
      if (weg) {
        try {
          document.getSelection().removeAllRanges();
        } catch (e2) {
          /* nichts */
        }
      }
    }

    // Ende einer Markierung (ziehen, doppelt oder dreifach klicken): nicht auf- und zuklappen oder auswählen
    _klickVorher(e) {
      if (e.button || !this.markiert()) return;
      let zusammenfassung = false;
      for (const el of e.composedPath()) {
        if (el === this.wurzel) break;
        if (!el || el.nodeType !== 1) continue;
        if (el.matches(PebsMarkieren.STEUERUNG)) return;
        if (el.localName === "summary") zusammenfassung = true;
      }
      e.stopImmediatePropagation();
      e.stopPropagation();
      if (zusammenfassung) e.preventDefault();
    }

    _klickNachher(e) {
      if (e.button || this.markiert()) return;
      let quelle = null;
      for (const el of e.composedPath()) {
        if (el === this.wurzel) break;
        if (!el || el.nodeType !== 1) continue;
        if (el.classList.contains("pebs-mk-zettel") || el.matches(PebsMarkieren.AKTION)) return;
        if (this.opt.aktionen && el.matches(this.opt.aktionen)) return;
        if (!quelle) quelle = PebsMarkieren.quelle(el, this.opt.titel);
      }
      if (!quelle) return;
      // erst nach den Klick-Handlern der Karte: zeichnet sie dabei neu, war es eine Aktion – dann kein Zettel
      const pfad = e.composedPath();
      const ort = { clientX: e.clientX, clientY: e.clientY, composedPath: () => pfad };
      setTimeout(() => {
        if (quelle.el.isConnected && !this.markiert()) {
          this.zeigen(quelle.html != null ? quelle.html : { text: quelle.text }, ort, quelle.el);
        }
      }, 0);
    }

    static quelle(el, mitTitel) {
      const tip = el.getAttribute("data-tip");
      if (tip && tip.trim()) return { el, html: tip };
      if (typeof SVGElement !== "undefined" && el instanceof SVGElement) {
        const t = [...el.children].find((k) => k.localName === "title");
        const text = t ? t.textContent.trim() : "";
        if (text) return { el, text };
      }
      const titel = mitTitel ? (el.getAttribute("title") || "").trim() : "";
      return titel ? { el, text: titel } : null;
    }

    // Zettel mit den Werten (html: Text mit HTML der Karte, sonst { text }); behaelter: wohin (auch die Wurzel selbst)
    zeigen(inhaltWert, ereignis, el, behaelter) {
      this.zettelZu(false);
      const pfad = ereignis && ereignis.composedPath ? ereignis.composedPath() : [];
      // Kind ohne eigenes Schatten-DOM (dort würde der Zettel nicht gezeigt), sonst die Wurzel selbst
      const ohne = (x) => x && x.nodeType === 1 && !x.shadowRoot && !/^(style|link|script|template)$/.test(x.localName);
      behaelter = behaelter
        || pfad.find((x) => x && x.localName === "ha-card" && this.wurzel.contains(x))
        || (el && el.closest && el.closest("ha-card"))
        || this.wurzel.querySelector("ha-card")
        || [...this.wurzel.children].find(ohne)
        || this.wurzel;
      const mass = behaelter.host || behaelter; // an der Wurzel selbst: an der Karte messen
      const z = document.createElement("div");
      z.className = "pebs-mk-zettel";
      z.setAttribute("role", "dialog");
      z.setAttribute("aria-label", "Werte");
      z.innerHTML = '<div class="pebs-mk-inhalt"></div><div class="pebs-mk-leiste">'
        + '<button type="button" class="pebs-mk-kopieren">Kopieren</button>'
        + '<button type="button" class="pebs-mk-zu" title="Schließen" aria-label="Schließen">✕</button></div>';
      const inhalt = z.firstElementChild;
      if (typeof inhaltWert === "string") inhalt.innerHTML = inhaltWert;
      else {
        inhalt.textContent = (inhaltWert && inhaltWert.text) || "";
        inhalt.classList.add("pebs-mk-text");
      }
      z.querySelector(".pebs-mk-kopieren").addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const k = ev.currentTarget;
        const ok = await PebsMarkieren.kopieren(inhalt.innerText.trim());
        k.textContent = ok ? "✓ Kopiert" : "✗ Nicht kopiert";
        clearTimeout(k._uhr);
        k._uhr = setTimeout(() => { k.textContent = "Kopieren"; }, 1800);
      });
      z.querySelector(".pebs-mk-zu").addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.zettelZu();
      });
      if (getComputedStyle(mass).position === "static") mass.style.position = "relative";
      behaelter.appendChild(z);
      this.zettelEl = z;
      PebsMarkieren.offen.add(this);
      if (this.tippsBlatt) this.tippsBlatt.disabled = false;
      this._legen(z, mass, ereignis, el);
    }

    _legen(z, b, e, el) {
      const er = el && el.getBoundingClientRect ? el.getBoundingClientRect() : b.getBoundingClientRect();
      const x = e && e.clientX ? e.clientX : er.left + er.width / 2;
      const y = e && e.clientY ? e.clientY : er.top + er.height / 2;
      const br = b.getBoundingClientRect();
      const ox = br.left + b.clientLeft;
      const oy = br.top + b.clientTop;
      const zb = z.offsetWidth;
      const zh = z.offsetHeight;
      const bb = b.clientWidth;
      const bh = b.clientHeight;
      const links = Math.max(4, Math.min(x - ox - zb / 2, bb - zb - 4));
      let oben = y - oy + 16;
      if (oben + zh > bh - 4 && y - oy - zh - 16 >= 4) oben = y - oy - zh - 16;
      const st = getComputedStyle(b);
      const schneidet = st.overflowX !== "visible" || st.overflowY !== "visible";
      if (schneidet && (oben + zh > bh - 2 || oben < 2 || zb > bb - 8)) {
        // Karte zu klein und schneidet ab: über allem am Bildschirm festmachen
        z.style.position = "fixed";
        const fl = Math.max(4, Math.min(x - zb / 2, window.innerWidth - zb - 4));
        const fo = y + 16 + zh > window.innerHeight - 4 ? Math.max(4, y - zh - 16) : y + 16;
        z.style.left = `${fl}px`;
        z.style.top = `${fo}px`;
        const ist = z.getBoundingClientRect(); // ein Vorfahr mit transform verschiebt „fixed“ – ausgleichen
        z.style.left = `${2 * fl - ist.left}px`;
        z.style.top = `${2 * fo - ist.top}px`;
        return;
      }
      z.style.left = `${links}px`;
      z.style.top = `${oben}px`;
    }

    zettelZu(nachholen = true) {
      if (this.zettelEl) this.zettelEl.remove();
      this.zettelEl = null;
      PebsMarkieren.offen.delete(this);
      if (this.tippsBlatt) this.tippsBlatt.disabled = true;
      if (nachholen) PebsMarkieren.spaeter();
    }

    static async kopieren(text) {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (e) {
        /* weiter mit dem alten Weg */
      }
      const feld = document.createElement("textarea");
      feld.value = text;
      feld.setAttribute("readonly", "");
      feld.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
      document.body.appendChild(feld);
      feld.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (e) {
        ok = false;
      }
      feld.remove();
      return ok;
    }

    static spaeter(ms = 150) {
      clearTimeout(PebsMarkieren.uhr);
      PebsMarkieren.uhr = setTimeout(() => [...PebsMarkieren.wartende].forEach((m) => m.nachholen()), ms);
    }

    static global() {
      if (PebsMarkieren.bereit || typeof document === "undefined" || typeof document.addEventListener !== "function") return;
      PebsMarkieren.bereit = true;
      document.addEventListener("selectionchange", () => PebsMarkieren.spaeter());
      window.addEventListener("pointerdown", (e) => {
        PebsMarkieren.unten = true;
        const pfad = e.composedPath();
        [...PebsMarkieren.offen].forEach((m) => {
          if (!pfad.includes(m.zettelEl)) m.zettelZu();
        });
        // Tipp außerhalb einer wartenden Karte beendet deren Markierung – wo nichts markierbar ist, hebt der Browser
        // sie sonst nicht auf und die Karte bliebe angehalten
        if (!e.button) {
          [...PebsMarkieren.wartende].forEach((m) => {
            if (!pfad.includes(m.wurzel.host) && m.markiert()) {
              try {
                document.getSelection().removeAllRanges();
              } catch (e2) {
                /* nichts */
              }
            }
          });
        }
      }, true);
      const hoch = () => {
        PebsMarkieren.unten = false;
        PebsMarkieren.spaeter(300);
      };
      window.addEventListener("pointerup", hoch, true);
      window.addEventListener("pointercancel", hoch, true);
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") [...PebsMarkieren.offen].forEach((m) => m.zettelZu());
      }, true);
    }
  }
  PebsMarkieren.wartende = new Set();
  PebsMarkieren.offen = new Set();
  PebsMarkieren.unten = false;
  PebsMarkieren.LEER = { halten: () => false, zeigen() {}, zettelZu() {}, markiert: () => false };
  PebsMarkieren.STEUERUNG = "button, a[href], input, select, textarea, label, option, [role=tab], [role=link], [role=menuitem], "
    + "[role=option], [role=checkbox], [role=switch], [role=slider], [contenteditable]:not([contenteditable=false]), ha-icon-button, "
    + "ha-button, mwc-button, ha-switch, ha-checkbox, ha-radio, ha-select, ha-textfield, ha-slider, ha-formfield";
  PebsMarkieren.AKTION = `${PebsMarkieren.STEUERUNG}, summary, [role=button], [data-aktion], [data-action], [data-a], [data-tab], [data-pick], [onclick]`;
  PebsMarkieren.NICHT_MARKIERBAR = "button, label, select, option, [role=tab], [role=switch], [role=checkbox], [draggable=true], "
    + "ha-icon, ha-svg-icon, ha-state-icon, ha-icon-button, ha-button, mwc-button, ha-switch, ha-checkbox, ha-radio, ha-slider, ha-select";
  // ------------------------------------------------------------------ Ende „Markieren und kopieren“

  // ----- Kleines Fragezeichen am Kopf der Karte (wie _hilfeK in den anderen peBs-Karten) -----
  function pebsHilfeK(karte, key, titel, html) {
    if (!karte._hkOffen) {
      karte._hkOffen = new Set();
      const wurzel = karte.shadowRoot;
      if (wurzel && typeof wurzel.addEventListener === "function") wurzel.addEventListener("click", (ev) => {
        const b = ev.target && ev.target.closest ? ev.target.closest("[data-hk]") : null;
        if (!b) return;
        ev.preventDefault();
        ev.stopPropagation();
        const k = b.dataset.hk, auf = !karte._hkOffen.has(k);
        if (auf) karte._hkOffen.add(k); else karte._hkOffen.delete(k);
        wurzel.querySelectorAll(".hk-knopf").forEach((x) => {
          if (x.dataset.hk !== k) return;
          x.classList.toggle("an", auf);
          x.setAttribute("aria-expanded", String(auf));
          const i = x.querySelector("ha-icon");
          if (i) i.setAttribute("icon", auf ? "mdi:help-circle" : "mdi:help-circle-outline");
        });
        wurzel.querySelectorAll(".hk-text").forEach((x) => { if (x.dataset.hkText === k) x.hidden = !auf; });
      }, true);
    }
    const auf = karte._hkOffen.has(key);
    const knopf = `<button type="button" class="hk-knopf${auf ? " an" : ""}" data-hk="${key}" aria-expanded="${auf}" aria-label="Erklärung: ${titel}" title="Erklärung: ${titel}"><ha-icon icon="${auf ? "mdi:help-circle" : "mdi:help-circle-outline"}"></ha-icon></button>`;
    const text = `<div class="hk-text" data-hk-text="${key}"${auf ? "" : " hidden"}><div class="hk-inhalt">${html}</div><button type="button" class="hk-zu" data-hk="${key}"><ha-icon icon="mdi:chevron-up"></ha-icon>Zuklappen</button></div>`;
    return { knopf, text };
  }

  class HausverbrauchBalkenCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      PebsPosition.anbinden(this.shadowRoot);
      PebsKlappen.anbinden(this.shadowRoot); // Doppelpfeil und „Zuklappen“ an „Werte“
      this._mk = new PebsMarkieren(this.shadowRoot, { tips: ".tip" });
      this._active = -1;
      this._onVisible = () => {
        if (document.visibilityState === "visible" && this._connected && this._isStale()) this._refresh();
      };
      this._ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => this._layout());
    }

    setConfig(config) {
      const cfg = { ...(config || {}) };
      const range = parseRange(cfg.range === undefined ? DEFAULT_RANGE : cfg.range);
      if (!range) throw new Error("'range' muss z. B. 14d (1–90 Tage) oder 3m (1–36 Monate) sein.");
      const raw = cfg.ranges === undefined ? DEFAULT_RANGES : cfg.ranges;
      if (!Array.isArray(raw)) throw new Error("'ranges' muss eine Liste sein, z. B. [14d, 1m, 3m, 6m, 12m].");
      raw.forEach((r) => {
        if (!parseRange(r)) throw new Error(`Unbekannter Zeitraum '${r}' – erlaubt sind z. B. 14d oder 3m.`);
      });
      const ranges = cleanRanges(raw);
      if (ranges.length && !ranges.some((r) => r.key === range.key)) {
        ranges.push(range);
        ranges.sort((a, b) => spanDays(a) - spanDays(b));
      }
      const ids = (value, name) => {
        if (value === undefined || value === null || value === "") return [];
        const list = Array.isArray(value) ? value : [value];
        list.forEach((id) => {
          if (!isStatId(id)) throw new Error(`'${name}' braucht Statistik-IDs wie sensor.netzbezug – '${id}' passt nicht.`);
        });
        return [...new Set(list.map((id) => id.trim()))];
      };
      const plus = ids(cfg.plus, "plus");
      const minus = ids(cfg.minus, "minus");
      const netz = ids(cfg.netz, "netz");
      const akku = ids(cfg.akku, "akku");
      if (!plus.length && minus.length) throw new Error("Zu 'minus' gehört mindestens ein Zähler unter 'plus'.");
      if (!plus.length && (netz.length || akku.length)) throw new Error("'netz' und 'akku' gehen nur zusammen mit 'plus'.");
      if (cfg.colors !== undefined && (typeof cfg.colors !== "object" || cfg.colors === null || Array.isArray(cfg.colors))) {
        throw new Error("'colors' muss so aussehen: { netz: '#488fc2', pv: '#ff9800', akku: '#4db6ac' }.");
      }
      const colors = cfg.colors || {};
      if (cfg.geraete !== undefined && !Array.isArray(cfg.geraete)) {
        throw new Error("'geraete' muss eine Liste sein, z. B. - name: Auto laden / entity: sensor.wallbox_energie");
      }
      const geraete = [];
      (cfg.geraete || []).forEach((g, i) => {
        const name = g && typeof g.name === "string" ? g.name.trim() : "";
        if (!name) throw new Error(`Gerät ${i + 1} unter 'geraete' braucht einen 'name'.`);
        const devIds = ids(g.entity, `geraete → ${name} → entity`);
        if (!devIds.length) throw new Error(`Gerät „${name}“ braucht unter 'entity' mindestens einen Zähler.`);
        if (geraete.some((x) => x.name === name)) throw new Error(`Das Gerät „${name}“ steht doppelt unter 'geraete'.`);
        geraete.push({ name, ids: devIds });
      });
      const temperatur = typeof cfg.temperatur === "string" ? cfg.temperatur.trim() : "";
      if (cfg.temperatur !== undefined && cfg.temperatur !== null && typeof cfg.temperatur !== "string") {
        throw new Error("'temperatur' ist ein Sensor, z. B. sensor.aussentemperatur.");
      }
      if (temperatur && !isStatId(temperatur)) {
        throw new Error(`'temperatur' braucht eine Statistik-ID wie sensor.aussentemperatur – '${temperatur}' passt nicht.`);
      }
      this._config = {
        ...cfg,
        title: cfg.title === undefined ? "Hausverbrauch" : cfg.title,
        range,
        ranges,
        plus,
        minus,
        netz,
        akku,
        split: cfg.split !== false,
        color: typeof cfg.color === "string" && cfg.color.trim() ? cfg.color.trim() : null,
        geraete,
        vorjahr: cfg.vorjahr !== false,
        temperatur: temperatur || null,
      };
      if (this._config.color) this.style.setProperty("--hausverbrauch-balken-color", this._config.color);
      else this.style.removeProperty("--hausverbrauch-balken-color");
      [...PARTS.map(([k]) => k), "vorjahr", "temperatur"].forEach((k) => {
        const v = typeof colors[k] === "string" ? colors[k].trim() : "";
        if (v) this.style.setProperty(`--hausverbrauch-${k}-color`, v);
        else this.style.removeProperty(`--hausverbrauch-${k}-color`);
      });
      this._range = this._storedRange() || range;
      this._off = this._storedOff();
      this._vj = this._config.vorjahr && this._storedVj();
      this._temp = this._storedTemp();
      this._built = false;
      this._active = -1;
      this._store = { cur: null, prev: null };
      this._tempStore = { cur: null, prev: null };
      this._prevDay = null;
      this._sources = null;
      this._data = null;
      this._loadedAt = 0;
      if (this._hass) {
        this._render();
        this._kick();
      }
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      const dark = !!(hass && hass.themes && hass.themes.darkMode);
      if (dark !== this.hasAttribute("dark")) this.toggleAttribute("dark", dark);
      if (first && this._config) {
        this._render();
        this._kick();
      }
    }

    connectedCallback() {
      this._connected = true;
      document.addEventListener("visibilitychange", this._onVisible);
      if (this._ro && this._plotEl) this._ro.observe(this._plotEl);
      this._kick();
    }

    disconnectedCallback() {
      this._connected = false;
      document.removeEventListener("visibilitychange", this._onVisible);
      if (this._ro) this._ro.disconnect();
      clearTimeout(this._timer);
      this._timer = null;
    }

    getCardSize() {
      return this._config && this._config.temperatur ? 8 : 6;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    static getStubConfig() {
      return { title: "Hausverbrauch", range: DEFAULT_RANGE, ranges: DEFAULT_RANGES.slice() };
    }

    static async getConfigElement() {
      await loadHaForm();
      return document.createElement(EDITOR_TAG);
    }

    // ---------- Daten ----------

    // Die Auswahl im Umschalter gilt nur, solange der Start-Zeitraum derselbe ist
    _storedRange() {
      const opts = this._config.ranges;
      if (opts.length < 2) return null;
      try {
        const s = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
        return (s && s.base === this._config.range.key && opts.find((r) => r.key === s.range)) || null;
      } catch (e) {
        return null;
      }
    }

    // Ausgeklammerte Geräte (Namen), nur solche, die es in der Karte noch gibt
    _storedOff() {
      const names = this._config.geraete.map((g) => g.name);
      try {
        const s = JSON.parse(window.localStorage.getItem(STORE_OFF) || "[]");
        return new Set((Array.isArray(s) ? s : []).filter((n) => names.includes(n)));
      } catch (e) {
        return new Set();
      }
    }

    // Vorjahr an oder aus
    _storedVj() {
      try {
        return window.localStorage.getItem(STORE_VJ) === "1";
      } catch (e) {
        return false;
      }
    }

    // Temperatur-Streifen an oder aus (Standard: an)
    _storedTemp() {
      try {
        return window.localStorage.getItem(STORE_TEMP) !== "0";
      } catch (e) {
        return true;
      }
    }

    // Vorjahres-Säulen sichtbar: geladen und eingeschaltet
    _pair() {
      return !!(this._data && this._data.vj && this._vj);
    }

    // Temperatur-Streifen gewünscht (Sensor eingetragen, Schalter an) …
    _tempWanted() {
      return !!(this._config && this._config.temperatur && this._temp);
    }

    // … und sichtbar (geladen)
    _tempShown() {
      return !!(this._tempWanted() && this._data && this._data.temp);
    }

    // Einheit wie in Home Assistant eingestellt (°C oder °F)
    _tempUnit() {
      const u = this._hass && this._hass.config && this._hass.config.unit_system && this._hass.config.unit_system.temperature;
      return u === "°F" || u === "K" ? u : "°C";
    }

    _isStale() {
      return !this._loadedAt || Date.now() - this._loadedAt > 2 * 60 * 1000;
    }

    _kick() {
      if (!this._hass || !this._config || !this._connected || this._loading) return;
      if (this._isStale() || !this._data) this._refresh();
      else this._schedule();
    }

    _schedule() {
      clearTimeout(this._timer);
      this._timer = null;
      if (!this._connected) return;
      const now = Date.now();
      // kurz nach jedem 5-Minuten-Raster, dann sind die neuen Statistiken geschrieben
      const next = Math.floor(now / STEP_MS) * STEP_MS + STEP_MS + 20 * 1000;
      this._timer = setTimeout(() => {
        this._timer = null;
        this._refresh();
      }, Math.max(10 * 1000, next - now));
    }

    async _refresh() {
      if (this._loading) {
        this._again = true;
        return;
      }
      this._loading = true;
      clearTimeout(this._timer);
      try {
        await this._load();
        this._error = null;
      } catch (err) {
        this._error = (err && (err.message || err.code)) || String(err);
        console.warn(`${TAG}:`, err);
      }
      this._loading = false;
      this._loadedAt = Date.now();
      this._render();
      if (this._again) {
        this._again = false;
        this._refresh();
        return;
      }
      this._schedule();
    }

    _stats(start, end, ids, period) {
      if (!ids.length || end <= start) return Promise.resolve({});
      return this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        statistic_ids: ids,
        period,
        units: { energy: "kWh" },
        types: ["change"],
      });
    }

    // Ganze Tage [from, to) als Map „JJJJ-MM-TT“ → Verbrauch, auf Wunsch mit den Stundenwerten je Tag. Gemerkt,
    // bis sich das Ende oder die Zähler ändern; ein kürzerer Zeitraum nutzt dieselben Daten.
    async _days(slot, from, to, ids, src, devs, hourly, idKey) {
      const key = `${to.getTime()}|${idKey}`;
      let c = this._store[slot];
      if (!c || c.key !== key || c.from > from.getTime()) {
        // mit Vorlauf, damit der Anfang einer Datenlücke vor dem Zeitraum erkennbar ist
        const start = addDays(from, -LOOKBACK);
        const res = (await this._stats(start, to, ids, "day")) || {};
        const days = new Map();
        usage(res, src, "day", devs).forEach((v, s) => {
          if (s < to.getTime()) days.set(ymd(new Date(s)), v);
        });
        const { gaps, est } = repairGaps(days, start, to);
        c = { key, from: from.getTime(), days, gaps, est, hours: null, hoursFrom: Infinity };
        this._store[slot] = c;
      }
      if (hourly && c.hoursFrom > from.getTime()) {
        const res = (await this._stats(from, to, ids, "hour")) || {};
        const byDay = new Map();
        usage(res, src, "hour", devs).forEach((v, s) => {
          if (s >= to.getTime()) return;
          const k = ymd(new Date(s));
          if (!byDay.has(k)) byDay.set(k, []);
          byDay.get(k).push(v);
        });
        c.hours = byDay;
        c.hoursFrom = from.getTime();
      }
      return c;
    }

    // Ohne plus/minus: Netz, Solar und Akku aus den Energie-Einstellungen
    async _sourcesFor() {
      const cfg = this._config;
      if (cfg.plus.length) return { plus: cfg.plus, minus: cfg.minus, netz: cfg.netz, akku: cfg.akku };
      if (this._sources && Date.now() - this._sourcesAt < 30 * 60 * 1000) return this._sources;
      const prefs = await this._hass.callWS({ type: "energy/get_prefs" });
      const plus = [];
      const minus = [];
      const netz = [];
      const akku = [];
      const push = (list, id) => {
        if (id && !list.includes(id)) list.push(id);
      };
      ((prefs && prefs.energy_sources) || []).forEach((s) => {
        if (s.type === "grid") {
          [s.stat_energy_from, ...(s.flow_from || []).map((f) => f.stat_energy_from)].forEach((id) => {
            push(plus, id);
            push(netz, id);
          });
          [s.stat_energy_to, ...(s.flow_to || []).map((f) => f.stat_energy_to)].forEach((id) => push(minus, id));
        } else if (s.type === "solar") {
          push(plus, s.stat_energy_from);
        } else if (s.type === "battery") {
          push(plus, s.stat_energy_from);
          push(akku, s.stat_energy_from);
          push(minus, s.stat_energy_to);
        }
      });
      this._sources = { plus, minus, netz, akku };
      this._sourcesAt = Date.now();
      return this._sources;
    }

    async _load() {
      const src = await this._sourcesFor();
      if (!src.plus.length) {
        throw new Error("keine Zähler – bitte 'plus' angeben oder Netz und Solar in den Energie-Einstellungen eintragen");
      }
      const devs = this._config.geraete;
      const off = devs.map((g) => g.name).filter((n) => this._off.has(n));
      const ids = [...new Set([...src.plus, ...src.minus, ...src.netz, ...src.akku, ...devs.flatMap((g) => g.ids)])];
      const split = this._config.split && src.netz.length > 0;
      const range = this._range;
      const now = new Date();
      const today = startOfDay(now);
      const from = range.unit === "day" ? addDays(today, 1 - range.n) : addMonths(today, 1 - range.n);

      // Ganze Tage vor heute: einmal am Tag laden – kürzere Zeiträume nutzen dieselben Daten. Tagesansicht mit
      // ausgeklammerten Geräten: dazu Stundenwerte, damit das Gerät den Strommix seiner Stunde bekommt
      const idKey = [src.plus, src.minus, src.netz, src.akku, ids].map(String).join("|");
      const hourly = range.unit === "day" && off.length > 0;
      const cur = await this._days("cur", from, today, ids, src, devs, hourly, idKey);

      // Heute: volle Stunden aus der Langzeitstatistik, dazu die laufende Stunde aus der 5-Minuten-Statistik
      const todayHours = (await this._stats(today, now, ids, "hour")) || {};
      const covered = lastEnd(todayHours, today.getTime());
      const recent =
        covered < now.getTime() - 60 * 1000 ? (await this._stats(new Date(covered), now, ids, "5minute")) || {} : {};
      let todayUse = null;
      [usage(todayHours, src, "hour", devs), usage(recent, src, "5minute", devs)].forEach((m) =>
        m.forEach((v) => {
          todayUse = addUsage(todayUse, without(v, off));
        }),
      );
      const cutoff = new Date(Math.min(lastEnd(recent, covered), now.getTime()));

      // Ein Tag aus der Vergangenheit: stundengenau, wenn Stundenwerte da sind, sonst mit dem Mix des ganzen Tages
      const pastDay = (k, store = cur) => {
        const day = store.days.get(k);
        if (!day) return null;
        // nach einer Datenlücke verteilt: geschätzt, auch in der Stundenansicht
        if (day.est) return { ...without(day, off), approx: true, est: day.est };
        if (!off.length) return { ...without(day, off), approx: false };
        const hours = hourly && store.hours ? store.hours.get(k) : null;
        if (hours && hours.length) {
          let u = null;
          hours.forEach((h) => {
            u = addUsage(u, without(h, off));
          });
          return { ...u, approx: false };
        }
        const u = without(day, off);
        return { ...u, approx: u.ohne > 0 };
      };
      const bar = (date, u, current, note = {}) => ({
        date,
        current,
        value: u ? u.haus : null,
        parts: split && u ? { netz: u.netz, pv: u.pv, akku: u.akku } : null,
        ohne: u ? u.ohne || 0 : 0,
        approx: !!(u && u.approx),
        est: (u && u.est) || null,
        gap: !!note.gap,
        estDays: note.estDays || 0,
        gapDays: note.gapDays || 0,
      });
      // je Monat: wie viele Tage geschätzt bzw. ohne Daten sind (auf Wunsch nur bis einschließlich „until“)
      const monthNote = (store, month, until) => {
        const note = { estDays: 0, gapDays: 0 };
        const counts = (k) => k.slice(0, 7) === month && (!until || k <= until);
        store.est.forEach((_, k) => {
          if (counts(k)) note.estDays += 1;
        });
        store.gaps.forEach((k) => {
          if (counts(k)) note.gapDays += 1;
        });
        return note;
      };
      const bars = [];
      if (range.unit === "day") {
        for (let i = 0; i < range.n; i += 1) {
          const d = addDays(from, i);
          const k = ymd(d);
          const current = k === ymd(today);
          bars.push(bar(d, current ? todayUse : pastDay(k), current, { gap: !current && cur.gaps.has(k) }));
        }
      } else {
        const sums = new Map();
        cur.days.forEach((v, day) => {
          const m = day.slice(0, 7);
          const u = pastDay(day);
          const prev = sums.get(m);
          sums.set(m, { ...addUsage(prev, u), approx: !!((prev && prev.approx) || u.approx) });
        });
        for (let i = 0; i < range.n; i += 1) {
          const d = addMonths(from, i);
          const k = ym(d);
          const current = k === ym(today);
          let u = sums.get(k) || null;
          if (current && todayUse) u = { ...addUsage(u, todayUse), approx: !!(u && u.approx) };
          bars.push(bar(d, u, current, monthNote(cur, k)));
        }
      }
      // Vorjahr nur, wenn eingeschaltet; geht es schief, bleibt das Diagramm und das Vorjahr zeigt „keine Daten“
      const vj = !!(this._config.vorjahr && this._vj);
      if (vj) {
        try {
          await this._loadPrev({ bars, range, from, today, cutoff, src, devs, off, ids, idKey, hourly, pastDay, monthNote });
        } catch (err) {
          console.warn(`${TAG}: Vorjahr`, err);
          bars.forEach((b) => {
            b.prev = { value: null, approx: false, date: null, failed: true };
          });
        }
      }
      // Außentemperatur nur mit Sensor und eingeschaltetem Schalter; geht es schief, bleiben die Säulen und der
      // Streifen sagt es
      let temp = null;
      if (this._tempWanted()) {
        temp = { unit: this._tempUnit(), failed: false };
        try {
          await this._loadTemp({ bars, range, from, today, vj, unit: temp.unit });
        } catch (err) {
          console.warn(`${TAG}: Temperatur`, err);
          temp.failed = true;
          bars.forEach((b) => {
            b.temp = null;
            b.prevTemp = null;
          });
        }
      }
      this._data = { range, bars, from, today, cutoff, split, off, vj, temp };
    }

    // Außentemperatur je Säule: Mittel, Tiefst- und Höchstwert aus der Langzeitstatistik – Tageswerte bzw. Monatswerte,
    // der laufende Tag bzw. Monat bis zur letzten vollen Stunde. Neu geholt einmal je Stunde (dann kommt eine Stunde dazu)
    // oder bei anderem Zeitraum. Mit Vorjahr dazu derselbe Kalendertag bzw. Monat ein Jahr früher (ganzer Tag bzw. Monat).
    async _loadTemp({ bars, range, from, today, vj, unit }) {
      const id = this._config.temperatur;
      const day = range.unit === "day";
      const keyOf = (d) => (day ? ymd(d) : ym(d));
      const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
      const get = async (slot, start, end, live) => {
        const key = [id, unit, range.unit, start.getTime(), live ? "jetzt" : end.getTime()].join("|");
        const hour = Math.floor(Date.now() / 3600000);
        const c = this._tempStore[slot];
        if (c && c.key === key && (!live || c.hour === hour)) return c.map;
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          statistic_ids: [id],
          period: day ? "day" : "month",
          units: { temperature: unit },
          types: ["mean", "min", "max"],
        });
        const map = new Map();
        ((res && res[id]) || []).forEach((r) => {
          const mean = num(r.mean);
          if (mean !== null) map.set(keyOf(new Date(toMs(r.start))), { mean, min: num(r.min), max: num(r.max) });
        });
        this._tempStore[slot] = { key, hour, map };
        return map;
      };
      const cur = await get("cur", from, new Date(), true);
      bars.forEach((b) => {
        b.temp = cur.get(keyOf(b.date)) || null;
        b.prevTemp = null;
      });
      if (!vj) return;
      const pFrom = day ? new Date(from.getFullYear() - 1, from.getMonth(), from.getDate()) : addMonths(from, -12);
      const pEnd = day ? addDays(new Date(today.getFullYear() - 1, today.getMonth(), today.getDate()), 1) : addMonths(today, -11);
      const prev = await get("prev", pFrom, pEnd, false);
      bars.forEach((b) => {
        const d = day ? yearBack(b.date) : new Date(b.date.getFullYear() - 1, b.date.getMonth(), 1);
        b.prevTemp = (d && prev.get(keyOf(d))) || null;
      });
    }

    // Vorjahr: je Säule derselbe Kalendertag bzw. Monat ein Jahr früher. Der laufende Tag bzw. Monat zählt nur bis
    // zur gleichen Uhrzeit (Stundenwerte, die angebrochene Stunde anteilig); den ganzen Abschnitt hält „full“ fest.
    async _loadPrev({ bars, range, from, today, cutoff, src, devs, off, ids, idKey, hourly, pastDay, monthNote }) {
      const day = range.unit === "day";
      const pFrom = day ? new Date(from.getFullYear() - 1, from.getMonth(), from.getDate()) : addMonths(from, -12);
      const pEnd = day ? addDays(new Date(today.getFullYear() - 1, today.getMonth(), today.getDate()), 1) : addMonths(today, -11);
      const prev = await this._days("prev", pFrom, pEnd, ids, src, devs, hourly, idKey);
      // Der Vorjahrestag zu heute: bis zur gleichen Uhrzeit und ganz – stundengenau, nach einer Datenlücke geschätzt
      const pDay = yearBack(today);
      const pk = pDay ? ymd(pDay) : null;
      let until = null;
      let full = null;
      if (pDay) {
        const cut = new Date(pDay);
        cut.setHours(cutoff.getHours(), cutoff.getMinutes(), cutoff.getSeconds(), cutoff.getMilliseconds());
        if (prev.est.has(pk)) {
          full = pastDay(pk, prev);
          const f = Math.max(0, Math.min(1, (cut - pDay) / (addDays(pDay, 1) - pDay)));
          until = { ...scaleUsage(full, f), approx: true, est: full.est };
        } else if (!prev.gaps.has(pk)) {
          const key = `${pDay.getTime()}|${idKey}`;
          if (!this._prevDay || this._prevDay.key !== key) {
            const res = (await this._stats(pDay, addDays(pDay, 1), ids, "hour")) || {};
            this._prevDay = { key, hours: usage(res, src, "hour", devs) };
          }
          this._prevDay.hours.forEach((v, s) => {
            const u = without(v, off);
            full = addUsage(full, u);
            until = addUsage(until, scaleUsage(u, Math.max(0, Math.min(1, (cut.getTime() - s) / 3600000))));
          });
        }
      }
      const entry = (u, date, extra) => ({
        value: u ? u.haus : null,
        approx: !!(u && u.approx),
        est: (u && u.est) || null,
        date,
        ...extra,
      });
      const plus = (a, u) => ({ ...addUsage(a, u), approx: !!((a && a.approx) || u.approx) });
      bars.forEach((b) => {
        if (day) {
          const d = yearBack(b.date);
          const gap = !!d && prev.gaps.has(ymd(d));
          if (!d) b.prev = entry(null, null);
          else if (b.current) b.prev = entry(until, d, { partial: true, full: full ? full.haus : null, gap });
          else b.prev = entry(pastDay(ymd(d), prev), d, { gap });
          return;
        }
        const m = new Date(b.date.getFullYear() - 1, b.date.getMonth(), 1);
        const month = ym(m);
        let sum = null;
        let before = null;
        prev.days.forEach((v, k) => {
          if (k.slice(0, 7) !== month) return;
          const u = pastDay(k, prev);
          sum = plus(sum, u);
          if (b.current && pDay && k < ymd(pDay)) before = plus(before, u);
        });
        const note = monthNote(prev, month, b.current && pDay ? pk : null);
        if (!b.current) b.prev = entry(sum, m, note);
        else if (!pDay) b.prev = entry(sum, m, note); // 29. Februar: der ganze Vorjahres-Februar
        else b.prev = entry(until ? plus(before, until) : before, m, { partial: true, full: sum ? sum.haus : null, ...note });
      });
    }

    // ---------- Darstellung ----------

    _numberLocale() {
      const loc = (this._hass && this._hass.locale) || {};
      switch (loc.number_format) {
        case "comma_decimal":
          return ["en-US", "en"];
        case "decimal_comma":
          return ["de", "es", "it"];
        case "space_comma":
          return ["fr", "sv", "cs"];
        case "system":
          return undefined;
        default:
          return loc.language || (this._hass && this._hass.language) || "de";
      }
    }

    _fmt(value, decimals) {
      try {
        return new Intl.NumberFormat(this._numberLocale(), {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }).format(value);
      } catch (e) {
        return value.toFixed(decimals);
      }
    }

    _kwh(v) {
      return this._fmt(v, Math.abs(v) >= 100 ? 0 : 1);
    }

    // Temperatur mit echtem Minuszeichen: „−1,9“; mit Einheit „−1,9 °C“
    _tfmt(v, decimals = 1) {
      const s = this._fmt(Math.abs(v) < 0.05 && decimals === 1 ? 0 : v, decimals);
      return s.replace(/^-/, "−");
    }

    _tempText(v) {
      return `${this._tfmt(v)}${NBSP}${(this._data && this._data.temp && this._data.temp.unit) || this._tempUnit()}`;
    }

    // Tooltip und Vorlesen: „Außen Ø 3,9 °C“ und „tiefst −0,2 · höchst 7,5 °C“
    _tempLines(t, current) {
      if (!t) return { main: "Außen: keine Daten", sub: "" };
      const unit = (this._data && this._data.temp && this._data.temp.unit) || this._tempUnit();
      const span = t.min !== null && t.max !== null ? `tiefst ${this._tfmt(t.min)} · höchst ${this._tfmt(t.max)}${NBSP}${unit}` : "";
      return { main: `Außen Ø ${this._tempText(t.mean)}`, sub: [span, current ? "bis zur letzten vollen Stunde" : ""].filter(Boolean).join(NL) };
    }

    _time(date) {
      try {
        const lang = (this._hass.locale && this._hass.locale.language) || this._hass.language || "de";
        return new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }).format(date);
      } catch (e) {
        return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
      }
    }

    // Tooltip: „Sa, 21.11.2026“, „Heute bis 10:25“, „Oktober 2026“
    _barTitle(b) {
      const d = b.date;
      if (this._data.range.unit === "day") {
        if (b.current) return `Heute bis ${this._time(this._data.cutoff)}`;
        return `${WEEKDAYS[d.getDay()]}, ${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
      }
      const name = `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      return b.current ? `${name} bis heute ${this._time(this._data.cutoff)}` : name;
    }

    // Tabelle: „Sa 21.11.“, „Heute“, „Okt 2026“
    _barName(b) {
      const d = b.date;
      if (this._data.range.unit === "day") {
        return b.current ? "Heute" : `${WEEKDAYS[d.getDay()]} ${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.`;
      }
      return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    }

    // „Netz 54,9 · PV 8,4 · Akku 3,3 kWh“
    _partsText(parts) {
      return `${PARTS.map(([k, name]) => `${name} ${this._kwh(parts[k])}`).join(" · ")} kWh`;
    }

    // Änderung zum Vorjahr: „+7 %“, „−12 %“, „±0 %“ – leer, wenn es im Vorjahr nichts zu vergleichen gibt
    _delta(cur, prev) {
      if (!(prev > 0)) return "";
      const r = Math.round(((cur - prev) / prev) * 100);
      if (r === 0) return `±0${NBSP}%`;
      return `${r > 0 ? "+" : "−"}${this._fmt(Math.abs(r), 0)}${NBSP}%`;
    }

    // Vergleichszeitraum: „Di, 25.11.2025“ bzw. „November 2025“, beim laufenden Abschnitt mit Uhrzeit und ganzem Wert
    _prevTitle(b) {
      const p = b.prev;
      if (p.failed) return "konnte nicht geladen werden";
      const d = p.date;
      if (!d) return "kein gleicher Tag im Vorjahr";
      const day = this._data.range.unit === "day";
      let t = day
        ? `${WEEKDAYS[d.getDay()]}, ${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`
        : `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      if (p.partial) {
        const c = this._data.cutoff;
        t += day ? ` bis ${this._time(c)}` : ` bis ${pad2(c.getDate())}.${pad2(c.getMonth() + 1)}., ${this._time(c)}`;
        if (p.full !== null && p.full !== undefined) t += `${NL}ganzer ${day ? "Tag" : "Monat"} ${this._kwh(p.full)} kWh`;
      }
      const notes = this._dataNotes(p);
      if (notes.length) t += `${NL}${notes.join(NL)}`;
      return t;
    }

    // Hinweise zu Datenlücken und gekürzten Säulen (Tooltip)
    _dataNotes(x) {
      const out = [];
      const days = (n) => `${n} ${n === 1 ? "Tag" : "Tage"}`;
      if (x.est) out.push(`≈ geschätzt: Datenlücke ${spanText(x.est)}, Nachholwert verteilt`);
      if (x.estDays) out.push(`≈ ${days(x.estDays)} geschätzt (Datenlücke, Nachholwert verteilt)`);
      if (x.gapDays) out.push(`${days(x.gapDays)} ohne Daten`);
      if (x.value !== null && x.value !== undefined && this._scale && x.value > this._scale.max) out.push("Säule gekürzt (Ausreißer)");
      return out;
    }

    _rangeText() {
      const { from, today, range } = this._data;
      if (range.unit === "day") {
        const a = `${pad2(from.getDate())}.${pad2(from.getMonth() + 1)}.`;
        const b = `${pad2(today.getDate())}.${pad2(today.getMonth() + 1)}.${today.getFullYear()}`;
        return from.getFullYear() === today.getFullYear() ? `${a} – ${b}` : `${a}${from.getFullYear()} – ${b}`;
      }
      const a = MONTHS[from.getMonth()];
      const b = `${MONTHS[today.getMonth()]} ${today.getFullYear()}`;
      if (range.n === 1) return b;
      return from.getFullYear() === today.getFullYear() ? `${a} – ${b}` : `${a} ${from.getFullYear()} – ${b}`;
    }

    _textW(text, strong) {
      if (this._ctx === undefined) {
        try {
          this._ctx = document.createElement("canvas").getContext("2d");
        } catch (e) {
          this._ctx = null;
        }
      }
      if (!this._ctx) return String(text).length * 6.4;
      const family = getComputedStyle(this).fontFamily || "Roboto, sans-serif";
      this._ctx.font = `${strong ? 500 : 400} 11px ${family}`;
      return this._ctx.measureText(String(text)).width;
    }

    // Zugeklappte Erklärung unter der Karte – was die Karte zeigt und wie sie rechnet
    _helpHtml() {
      const cfg = this._config;
      const st = cfg.temperatur && this._hass && this._hass.states ? this._hass.states[cfg.temperatur] : null;
      const sensor = esc((st && st.attributes && st.attributes.friendly_name) || cfg.temperatur || "");
      const items = [
        "<b>Säulen:</b> Hausverbrauch je Tag (bis 2 Monate) bzw. je Monat (ab 3 Monaten), nach Herkunft aufgeteilt: Netz unten, PV, Akku. Der laufende Tag bzw. Monat ist heller und zählt bis „Stand …“. Über der höchsten und der neuesten Säule steht ihr Wert.",
        "<b>Zeitraum</b> oben rechts umschalten – die Auswahl merkt sich der Browser, ebenso alle Schalter.",
      ];
      if (cfg.geraete.length) {
        items.push("<b>„ohne …“</b> klammert ein Gerät aus (z. B. Auto laden). Es bekommt den Strommix des Hauses in derselben Stunde, in der Monatsansicht am selben Tag (deshalb dort „≈“).");
      }
      if (cfg.vorjahr) {
        items.push("<b>„Vorjahr“</b> zeigt links neben jeder Säule grau den gleichen Kalendertag bzw. Monat ein Jahr früher; beim laufenden Tag bzw. Monat nur bis zur gleichen Uhrzeit. Unter „Werte“ stehen dann Vorjahr und Änderung.");
      }
      if (cfg.temperatur) {
        items.push(
          `<b>Außentemperatur (neu in 1.7):</b> Der Streifen unter den Säulen zeigt genau unter jeder Säule das Tagesmittel (Monatsansicht: Monatsmittel) von „${sensor}“ – mit eigener Achse in Grad. So siehst du, ob ein hoher Verbrauch auf kalte Tage fiel (Heizung, Wärmepumpe). `
            + "Beschriftet sind der neueste und der kälteste Wert, die Legende nennt das Mittel des Zeitraums (ohne den laufenden Tag bzw. Monat). "
            + "Antippen einer Säule oder des Streifens zeigt Mittel, Tiefst- und Höchstwert; unter „Werte“ steht das Mittel in der Spalte „°C“. "
            + "Mit „Vorjahr“ zeigt eine graue Linie die Temperatur am selben Tag bzw. im selben Monat ein Jahr früher (der Tooltip nennt sie beim Vorjahr). "
            + "Der laufende Tag bzw. Monat zählt bis zur letzten vollen Stunde. Der Schalter „Temperatur“ blendet den Streifen aus.",
        );
      }
      items.push("<b>Kleines Fragezeichen (neu in 1.8):</b> Diese Erklärung steht hinter dem kleinen grünen Fragezeichen rechts neben der Überschrift – Tippen öffnet sie, ein zweiter Tipp oder „Zuklappen“ schließt sie. Die Zeile „So liest du die Karte“ unten in der Karte gibt es nicht mehr.");
      items.push(
        "<b>Datenlücken:</b> Tage ohne Werte bleiben leer. Holen die Zähler danach alles auf einmal nach, wird das gleichmäßig auf die Lücke verteilt (schraffiert, „≈“). Einzelne Ausreißer werden gekürzt gezeichnet und tragen ihren Wert.",
        "<b>Antippen</b> einer Säule zeigt ihre Werte als Zettel zum Markieren und Kopieren; er bleibt stehen, bis du daneben tippst. Mit der Maus reicht Darüberfahren.",
        "<b>„Werte“ auf- und zuklappen (neu in 1.8.1):</b> Die Zeile „Werte“ unter den Säulen zeigt rechts einen Doppelpfeil und reagiert auf ganzer Breite. Ist sie offen, steht an ihrem Ende die Zeile „Zuklappen“.",
        "<b>Markieren und kopieren:</b> Texte und Zahlen lange antippen (Handy, Tablet) oder mit der Maus ziehen bzw. doppelt klicken – dann wie gewohnt kopieren. Solange etwas markiert ist, zeichnet sich die Karte nicht neu, damit die Markierung bleibt; danach holt sie es nach.",
        "<b>Ansicht bleibt stehen:</b> Was du antippst, bleibt an seiner Stelle auf dem Bildschirm – auch wenn die Karte neu zeichnet oder kurz lädt. Aufgeklapptes rollt nur so weit ins Bild, dass sein Anfang zu sehen ist.",
        "<b>Volle Breite:</b> Die Karte nutzt immer die ganze Breite des Fensters – am Handy, am Tablet und am Rechner.",
      );
      return `<ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul><p>peBs Hausverbrauch-Balken ${VERSION}</p>`;
    }

    _build() {
      const cfg = this._config;
      const toggle =
        cfg.ranges.length > 1
          ? `<div class="toggle" role="group" aria-label="Zeitraum">${cfg.ranges
              .map((r) => `<button type="button" data-range="${r.key}" aria-label="${r.long}" title="${r.long}">${r.short}</button>`)
              .join("")}</div>`
          : "";
      const chips = cfg.geraete
        .map(
          (g, i) =>
            `<button type="button" class="chip" data-dev="${i}" aria-pressed="false" title="${esc(`Verbrauch ohne ${g.name} zeigen`)}">ohne ${esc(g.name)}</button>`,
        )
        .join("");
      const vjHtml = cfg.vorjahr
        ? `<button type="button" class="chip" data-vj aria-pressed="false" title="Verbrauch im gleichen Zeitraum ein Jahr früher neben jeder Säule zeigen">Vorjahr</button>`
        : "";
      const tempHtml = cfg.temperatur
        ? `<button type="button" class="chip" data-temp aria-pressed="false" title="Außentemperatur je Tag bzw. Monat unter den Säulen zeigen">Temperatur</button>`
        : "";
      const controls =
        toggle || chips || vjHtml || tempHtml ? `<div class="controls">${vjHtml}${tempHtml}${chips}${toggle}</div>` : "";
      const hk = pebsHilfeK(this, "karte", "So liest du die Karte", this._helpHtml());
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <ha-card>
          <div class="head">
            <div class="titles">
              <div class="trow">${cfg.title ? `<div class="title">${esc(cfg.title)}</div>` : ""}${hk.knopf}</div>
              <div class="sub"></div>
            </div>
            ${controls}
          </div>
          <div class="content">
            ${hk.text}
            <div class="msg"></div>
            <div class="chart" hidden>
              <div class="plotwrap">
                <div class="yaxis"><span class="unit">kWh</span><div class="yticks"></div></div>
                <div class="plot" tabindex="0" role="group">
                  <div class="inner"><div class="grid"></div><div class="bars"></div></div>
                  <div class="tip" hidden><div class="tv"></div><div class="tl"></div><div class="tp"></div><div class="tx"></div><div class="tt" hidden><div class="tyl"><i class="key temp"></i><span></span></div><div class="tyd"></div></div><div class="ty" hidden><div class="tyl"><i class="key vj"></i><span></span></div><div class="tyd"></div></div></div>
                </div>
              </div>
              <div class="twrap" hidden>
                <div class="tyaxis"><div class="tticks"></div></div>
                <div class="tplot">
                  <div class="tcols"></div>
                  <div class="tinner"><div class="tgrid"></div><svg class="tsvg" aria-hidden="true" focusable="false"></svg><span class="tlbl" data-k="ende" hidden></span><span class="tlbl" data-k="kalt" hidden></span></div>
                  <div class="tmsg" hidden></div>
                </div>
              </div>
              <div class="xaxis"></div>
              <div class="foot">
                <div class="legend"></div>
                <span class="stamp"></span>
              </div>
              <details class="values"><summary>Werte</summary><div class="tscroll"><table><thead></thead><tbody></tbody></table></div></details>
              <div class="live" aria-live="polite"></div>
            </div>
          </div>
        </ha-card>`;
      const root = this.shadowRoot;
      root.querySelectorAll(".toggle button").forEach((b) => {
        b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const r = this._config.ranges.find((x) => x.key === b.dataset.range);
          if (!r || r.key === this._range.key) return;
          this._range = r;
          this._active = -1;
          try {
            window.localStorage.setItem(STORE_KEY, JSON.stringify({ range: r.key, base: this._config.range.key }));
          } catch (e) {
            /* ohne Speicher gilt die Auswahl bis zum Neuladen */
          }
          this._render();
          this._refresh();
        });
      });

      root.querySelectorAll(".chip[data-dev]").forEach((chip) => {
        chip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const name = this._config.geraete[Number(chip.dataset.dev)].name;
          if (this._off.has(name)) this._off.delete(name);
          else this._off.add(name);
          try {
            window.localStorage.setItem(STORE_OFF, JSON.stringify([...this._off]));
          } catch (e) {
            /* ohne Speicher gilt die Auswahl bis zum Neuladen */
          }
          this._render();
          this._refresh();
        });
      });

      const vjChip = root.querySelector(".chip[data-vj]");
      if (vjChip) {
        vjChip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._vj = !this._vj;
          try {
            window.localStorage.setItem(STORE_VJ, this._vj ? "1" : "0");
          } catch (e) {
            /* ohne Speicher gilt die Auswahl bis zum Neuladen */
          }
          this._render();
          // Ausschalten wirkt sofort; zum Einschalten fehlen eventuell noch die Vorjahreswerte
          if (this._vj && !(this._data && this._data.vj)) this._refresh();
        });
      }

      const tChip = root.querySelector(".chip[data-temp]");
      if (tChip) {
        tChip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._temp = !this._temp;
          try {
            window.localStorage.setItem(STORE_TEMP, this._temp ? "1" : "0");
          } catch (e) {
            /* ohne Speicher gilt die Auswahl bis zum Neuladen */
          }
          this._render();
          // Ausschalten wirkt sofort; zum Einschalten fehlen eventuell noch die Temperaturen
          if (this._temp && !(this._data && this._data.temp)) this._refresh();
        });
      }

      // Temperatur-Streifen: Antippen wählt die Säule darüber (wie ein Tipp auf die Säule)
      const tcols = root.querySelector(".tcols");
      tcols.addEventListener("pointerdown", (ev) => {
        this._pointer = ev.pointerType;
      });
      tcols.addEventListener("pointermove", (ev) => {
        if (ev.pointerType !== "mouse") return;
        const col = ev.target.closest(".tslot");
        if (col && !col.classList.contains("none")) this._setActive(Number(col.dataset.i));
      });
      tcols.addEventListener("pointerleave", (ev) => {
        if (ev.pointerType === "mouse") this._setActive(-1);
      });
      tcols.addEventListener("click", (ev) => {
        const col = ev.target.closest(".tslot");
        if (!col) return;
        const i = Number(col.dataset.i);
        if (this._pointer !== "mouse") this._setActive(this._active === i || col.classList.contains("none") ? -1 : i);
        const tip = this.shadowRoot.querySelector(".tip");
        if (tip && !tip.hidden && this._active === i) this._mk.zeigen({ text: tip.innerText.trim() }, ev, col);
      });

      const plot = root.querySelector(".plot");
      const bars = root.querySelector(".bars");
      bars.addEventListener("pointerdown", (ev) => {
        this._pointer = ev.pointerType;
      });
      bars.addEventListener("pointermove", (ev) => {
        if (ev.pointerType !== "mouse") return;
        const slot = ev.target.closest(".slot");
        if (slot && !slot.classList.contains("none")) this._setActive(Number(slot.dataset.i));
      });
      bars.addEventListener("pointerleave", (ev) => {
        if (ev.pointerType === "mouse") this._setActive(-1);
      });
      bars.addEventListener("click", (ev) => {
        const slot = ev.target.closest(".slot");
        if (!slot) return;
        const i = Number(slot.dataset.i);
        if (this._pointer !== "mouse") this._setActive(this._active === i || slot.classList.contains("none") ? -1 : i);
        // Werte der Säule als Zettel, der stehen bleibt – zum Markieren und Kopieren
        const tip = this.shadowRoot.querySelector(".tip");
        if (tip && !tip.hidden && this._active === i) this._mk.zeigen({ text: tip.innerText.trim() }, ev, slot);
      });
      plot.addEventListener("keydown", (ev) => {
        if (!this._data) return;
        const n = this._data.bars.length;
        let i = this._active;
        if (ev.key === "ArrowLeft") i = i < 0 ? n - 1 : Math.max(0, i - 1);
        else if (ev.key === "ArrowRight") i = i < 0 ? n - 1 : Math.min(n - 1, i + 1);
        else if (ev.key === "Home") i = 0;
        else if (ev.key === "End") i = n - 1;
        else if (ev.key === "Escape") i = -1;
        else return;
        ev.preventDefault();
        this._setActive(i);
      });
      plot.addEventListener("focus", () => {
        if (plot.matches(":focus-visible") && this._active < 0 && this._data) this._setActive(this._data.bars.length - 1);
      });
      plot.addEventListener("blur", () => this._setActive(-1));

      this._plotEl = plot;
      if (this._ro) {
        this._ro.disconnect();
        if (this._connected) this._ro.observe(plot);
      }
      this._built = true;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (this._mk.halten(() => this._render())) return;
      if (!this._built) this._build();
      const root = this.shadowRoot;
      root.querySelectorAll(".toggle button").forEach((b) => b.classList.toggle("on", b.dataset.range === this._range.key));
      root.querySelectorAll(".chip[data-dev]").forEach((chip) => {
        const on = this._off.has(this._config.geraete[Number(chip.dataset.dev)].name);
        chip.classList.toggle("on", on);
        chip.setAttribute("aria-pressed", String(on));
      });
      const vjChip = root.querySelector(".chip[data-vj]");
      if (vjChip) {
        vjChip.classList.toggle("on", this._vj);
        vjChip.setAttribute("aria-pressed", String(this._vj));
      }
      const tChip = root.querySelector(".chip[data-temp]");
      if (tChip) {
        tChip.classList.toggle("on", this._temp);
        tChip.setAttribute("aria-pressed", String(this._temp));
      }

      const msg = root.querySelector(".msg");
      const chart = root.querySelector(".chart");
      const sub = root.querySelector(".sub");
      const data = this._data;
      if (!data) {
        msg.hidden = false;
        msg.classList.toggle("error", !!this._error);
        msg.textContent = this._error ? `Daten konnten nicht geladen werden: ${this._error}` : "Lade Verbrauchsdaten …";
        chart.hidden = true;
        sub.textContent = "";
        return;
      }
      msg.hidden = true;
      chart.hidden = false;
      // beim Umschalten bleibt das alte Diagramm blass stehen, bis die neuen Werte da sind
      const offNow = this._config.geraete.map((g) => g.name).filter((n) => this._off.has(n));
      chart.classList.toggle(
        "loading",
        data.range.key !== this._range.key ||
          data.off.join("|") !== offNow.join("|") ||
          (this._vj && !data.vj) ||
          (this._tempWanted() && !data.temp),
      );
      // Vorjahr: geladen und eingeschaltet – beim Ausschalten verschwindet es sofort
      const pair = this._pair();
      chart.classList.toggle("pair", pair);

      const bars = data.bars;
      const n = bars.length;
      const day = data.range.unit === "day";
      const withData = bars.filter((b) => b.value !== null);
      const done = withData.filter((b) => !b.current);
      const total = withData.reduce((a, b) => a + b.value, 0);
      const avg = done.length ? done.reduce((a, b) => a + b.value, 0) / done.length : null;
      let peak = 0;
      this._maxIdx = -1;
      bars.forEach((b, i) => {
        if (b.value !== null && b.value > 0 && b.value >= peak) {
          peak = b.value;
          this._maxIdx = i;
        }
      });
      // Achse: einzelne Ausreißer (über dem Vierfachen des Medians, höchstens jeder zehnte Wert) bestimmen sie nicht –
      // ihre Säulen werden gekürzt gezeichnet und tragen ihren Wert
      const vals = [];
      bars.forEach((b) => {
        if (b.value !== null && b.value > 0) vals.push(b.value);
        if (pair && b.prev && b.prev.value !== null && b.prev.value > 0) vals.push(b.prev.value);
      });
      vals.sort((a, b) => a - b);
      const median = vals.length >= 4 ? vals[Math.floor(vals.length / 2)] : 0;
      const wild = median > 0 ? vals.filter((v) => v > OUTLIER * median).length : 0;
      const few = wild > 0 && wild <= Math.max(1, Math.floor(vals.length / 10));
      this._scale = niceScale(few ? Math.max(...vals.filter((v) => v <= OUTLIER * median)) : vals[vals.length - 1] || 0);

      const parts = [this._rangeText()];
      if (data.off.length) parts.push(`ohne ${data.off.join(", ")}`);
      if (withData.length) {
        parts.push(`Σ ${withData.some((b) => b.est || b.estDays) ? "≈" : ""}${this._kwh(total)} kWh`);
        if (avg !== null) parts.push(`Ø ${this._kwh(avg)} kWh/${day ? "Tag" : "Monat"}`);
      } else {
        parts.push("keine Daten");
      }
      // Vergleich mit dem Vorjahr über die Säulen, für die es beide Werte gibt
      if (pair && withData.length) {
        const both = withData.filter((b) => b.prev && b.prev.value !== null);
        const prevSum = both.reduce((a, b) => a + b.prev.value, 0);
        const delta = this._delta(both.reduce((a, b) => a + b.value, 0), prevSum);
        const pre = both.some((b) => b.prev.est || b.prev.estDays) ? "≈" : "";
        if (!both.length) parts.push("Vorjahr: keine Daten");
        else if (both.length < withData.length) parts.push(`Vorjahr ${pre}${this._kwh(prevSum)} kWh (lückenhaft)`);
        else parts.push(delta ? `${delta} zum Vorjahr (${pre}${this._kwh(prevSum)} kWh)` : `Vorjahr ${pre}${this._kwh(prevSum)} kWh`);
      }
      sub.textContent = parts.map((p) => p.split(" ").join(NBSP)).join(NBSP + "· "); // umbrechen nur nach dem Punkt

      // Gitter und y-Achse
      const steps = Math.max(1, Math.round(this._scale.max / this._scale.step));
      const dec = decimalsOf(this._scale.step);
      const ticks = Array.from({ length: steps + 1 }, (_, k) => this._fmt(k * this._scale.step, dec));
      root.querySelector(".grid").innerHTML = ticks
        .map((_, k) => `<div class="gl${k === 0 ? " base" : ""}" style="bottom:${(k / steps) * 100}%"></div>`)
        .join("");
      root.querySelector(".yticks").innerHTML = ticks
        .map((t, k) => `<span style="bottom:${(k / steps) * 100}%">${t}</span>`)
        .join("");

      // Außentemperatur: eigener Streifen mit eigener Achse in Grad (keine zweite Achse im Säulendiagramm)
      const tShow = this._tempShown();
      root.querySelector(".twrap").hidden = !tShow;
      this._tscale = null;
      let tLabels = [];
      if (tShow) {
        const tv = [];
        bars.forEach((b) => {
          if (b.temp) tv.push(b.temp.mean);
          if (pair && b.prevTemp) tv.push(b.prevTemp.mean);
        });
        const tmsg = root.querySelector(".tmsg");
        tmsg.hidden = tv.length > 0;
        tmsg.textContent = data.temp.failed ? "Temperatur konnte nicht geladen werden" : "keine Temperaturdaten im Zeitraum";
        let tTicks = [];
        if (tv.length) {
          const ts = tempScale(Math.min(...tv), Math.max(...tv));
          this._tscale = ts;
          const tSteps = Math.max(1, Math.round((ts.max - ts.min) / ts.step));
          const tDec = decimalsOf(ts.step);
          // bei mehr als drei Abschnitten nur jede zweite Zahl (sonst stoßen sie im schmalen Streifen an)
          const every = tSteps > 3 ? 2 : 1;
          tTicks = Array.from({ length: tSteps + 1 }, (_, k) => {
            const v = ts.min + k * ts.step;
            const label = Math.round(v / ts.step) % every === 0 ? `${this._tfmt(v, tDec)}°` : "";
            return { v, pct: (k / tSteps) * 100, label };
          });
          tLabels = tTicks.map((t) => t.label).filter(Boolean);
        }
        root.querySelector(".tgrid").innerHTML = tTicks
          .map((t) => `<div class="gl${Math.abs(t.v) < 1e-9 ? " base" : ""}" style="bottom:${t.pct}%"></div>`)
          .join("");
        root.querySelector(".tticks").innerHTML = tTicks
          .filter((t) => t.label)
          .map((t) => `<span style="bottom:${t.pct}%">${t.label}</span>`)
          .join("");
      }

      this._gutter = Math.ceil(
        Math.max(this._textW("kWh"), ...ticks.map((t) => this._textW(t)), ...tLabels.map((t) => this._textW(t))) + 10,
      );
      chart.style.setProperty("--gutter", `${this._gutter}px`);

      // Säulen – neue Säulen wachsen beim ersten Zeichnen aus 0 heraus
      const barsEl = root.querySelector(".bars");
      const xEl = root.querySelector(".xaxis");
      chart.style.setProperty("--n", String(n));
      if (barsEl.children.length !== n) {
        const segs = PARTS.map(([k]) => `<i class="seg ${k}"></i>`).join("");
        barsEl.innerHTML = bars
          .map((_, i) => `<div class="slot" data-i="${i}"><div class="vbar"></div><div class="bar">${segs}</div><span class="lbl" hidden></span></div>`)
          .join("");
        xEl.innerHTML = bars.map(() => `<div class="xl"><span class="t"></span><span class="b"></span></div>`).join("");
        void barsEl.offsetWidth;
      }
      const tcolsEl = root.querySelector(".tcols");
      if (tcolsEl.children.length !== n) {
        tcolsEl.innerHTML = bars.map((_, i) => `<div class="tslot" data-i="${i}"></div>`).join("");
      }
      [...tcolsEl.children].forEach((col, i) => {
        col.classList.toggle("none", bars[i].value === null && !(tShow && bars[i].temp));
      });
      if (this._active >= n) this._active = -1;
      [...barsEl.children].forEach((slot, i) => {
        const b = bars[i];
        const pct = b.value === null ? 0 : Math.min(100, (b.value / this._scale.max) * 100);
        const barEl = slot.querySelector(".bar");
        barEl.style.height = `${pct}%`;
        barEl.classList.toggle("split", !!b.parts);
        barEl.classList.toggle("clip", b.value !== null && b.value > this._scale.max);
        barEl.classList.toggle("est", !!b.est);
        barEl.querySelectorAll(".seg").forEach((seg, k) => {
          seg.style.flexGrow = b.parts ? String(b.parts[PARTS[k][0]]) : "0";
        });
        const p = pair && b.prev ? b.prev : null;
        const vbar = slot.querySelector(".vbar");
        vbar.style.height = p && p.value !== null ? `${Math.min(100, (p.value / this._scale.max) * 100)}%` : "0%";
        vbar.classList.toggle("clip", !!(p && p.value !== null && p.value > this._scale.max));
        vbar.classList.toggle("est", !!(p && p.est));
        slot.classList.toggle("cur", b.current);
        slot.classList.toggle("none", b.value === null);
        slot.classList.toggle("on", i === this._active);
        let label = `${this._barTitle(b)}: ${b.value === null ? (b.gap ? "Datenlücke" : "keine Daten") : `${this._kwh(b.value)} kWh`}`;
        if (b.parts && b.value > 0) label += ` (${b.approx ? "ungefähr " : ""}${this._partsText(b.parts)})`;
        if (data.off.length && b.value !== null) label += `, ohne ${data.off.join(", ")}: ${this._kwh(b.ohne)} kWh`;
        if (p) label += `, Vorjahr ${p.value === null ? (p.gap ? "Datenlücke" : "keine Daten") : `${this._kwh(p.value)} kWh`}`;
        if (tShow) label += b.temp ? `, Außen Ø ${this._tempText(b.temp.mean)}` : ", Außentemperatur keine Daten";
        slot.setAttribute("aria-label", label);
      });
      root.querySelector(".plot").setAttribute(
        "aria-label",
        `Hausverbrauch je ${day ? "Tag" : "Monat"}, ${sub.textContent}. Mit den Pfeiltasten durch die Säulen gehen.`,
      );

      // Legende mit den Anteilen im ganzen Zeitraum (nur bei Aufteilung – eine Farbe braucht keine Legende)
      const legend = root.querySelector(".legend");
      legend.textContent = "";
      const approx = withData.some((b) => b.approx);
      if (data.split) {
        const sums = PARTS.map(([k]) => withData.reduce((a, b) => a + (b.parts ? b.parts[k] : 0), 0));
        const pc = percents(sums);
        PARTS.forEach(([k, name], j) => {
          const item = document.createElement("span");
          item.className = "lg";
          const sw = document.createElement("i");
          sw.className = `sw ${k}`;
          item.append(sw, document.createTextNode(withData.length ? `${name} ${approx ? "≈" : ""}${pc[j]}${NBSP}%` : name));
          item.title = `${name}: ${approx ? "≈ " : ""}${this._kwh(sums[j])} kWh im Zeitraum${
            approx ? " (Aufteilung ohne Gerät aus dem Strommix des Tages geschätzt)" : ""
          }`;
          legend.appendChild(item);
        });
      }
      const swatch = (cls, text, title) => {
        const item = document.createElement("span");
        item.className = "lg";
        const sw = document.createElement("i");
        sw.className = `sw ${cls}`;
        item.append(sw, document.createTextNode(text));
        item.title = title;
        legend.appendChild(item);
      };
      // Außentemperatur: Mittel der abgeschlossenen Tage bzw. Monate – wie das Ø beim Verbrauch
      if (tShow) {
        const tDone = bars.filter((b) => b.temp && !b.current);
        const tUse = tDone.length ? tDone : bars.filter((b) => b.temp);
        if (tUse.length) {
          const tAvg = tUse.reduce((a, b) => a + b.temp.mean, 0) / tUse.length;
          swatch(
            "ln temp",
            `Außen Ø ${this._tempText(tAvg)}`,
            `Außentemperatur: Mittel der ${tDone.length ? "abgeschlossenen " : ""}${day ? "Tage" : "Monate"} im Zeitraum`,
          );
        }
      }
      if (pair) {
        if (!data.split) swatch("haus", "Verbrauch", "Verbrauch im Zeitraum");
        const unit = day ? "Tag" : "Monat";
        swatch("vj", "Vorjahr", `Gleicher ${unit} ein Jahr früher, beim laufenden ${unit} bis zur gleichen Uhrzeit`);
      }
      // schraffiert: nach einer Datenlücke geschätzt
      if (bars.some((b) => b.est || (pair && b.prev && b.prev.est))) {
        swatch("est", "geschätzt", "Datenlücke: der nachgeholte Verbrauch ist gleichmäßig auf die Tage verteilt");
      }

      // Tabelle, neueste zuerst
      const cell = (tag, text, cls) => {
        const el = document.createElement(tag);
        el.textContent = text;
        if (cls) el.className = cls;
        return el;
      };
      const thead = root.querySelector(".values thead");
      const tbody = root.querySelector(".values tbody");
      thead.textContent = "";
      tbody.textContent = "";
      const vjHead = (tr) => {
        if (!pair) return;
        const th = cell("th", "Vorjahr");
        const key = document.createElement("i");
        key.className = "key vj";
        th.prepend(key);
        tr.append(th, cell("th", "±"));
      };
      // Spalte Außentemperatur (Mittel) ganz rechts – kurz „°C“ mit der roten Linie davor, damit sie aufs Handy passt
      const tHead = (tr) => {
        if (!tShow) return;
        const th = cell("th", data.temp.unit);
        const key = document.createElement("i");
        key.className = "key temp";
        th.prepend(key);
        th.title = "Außentemperatur, Mittel";
        tr.appendChild(th);
      };
      if (data.split && !pair) {
        const tr = document.createElement("tr");
        tr.appendChild(cell("th", ""));
        PARTS.forEach(([k, name]) => {
          const th = cell("th", name);
          const key = document.createElement("i");
          key.className = `key ${k}`;
          th.prepend(key);
          tr.appendChild(th);
        });
        tr.appendChild(cell("th", "Σ kWh"));
        if (data.off.length) tr.appendChild(cell("th", data.off.length === 1 ? data.off[0] : "Geräte"));
        tHead(tr);
        thead.appendChild(tr);
      } else if (data.off.length || pair || tShow) {
        // Mit Vorjahr ohne Aufteilung, damit die Tabelle auch auf dem Handy in die Karte passt
        const tr = document.createElement("tr");
        tr.append(cell("th", ""), cell("th", "kWh"));
        if (data.off.length) tr.appendChild(cell("th", data.off.length === 1 ? data.off[0] : "Geräte"));
        vjHead(tr);
        tHead(tr);
        thead.appendChild(tr);
      }
      bars
        .slice()
        .reverse()
        .forEach((b) => {
          const tr = document.createElement("tr");
          if (b.current) tr.className = "cur";
          tr.appendChild(cell("td", b.current ? `${this._barName(b)} (bisher)` : this._barName(b)));
          const pre = b.approx ? "≈" : "";
          const sumPre = b.est || b.estDays ? "≈" : "";
          if (data.split && !pair) {
            PARTS.forEach(([k]) => tr.appendChild(cell("td", b.parts ? `${pre}${this._kwh(b.parts[k])}` : "–")));
            tr.appendChild(cell("td", b.value === null ? "–" : `${sumPre}${this._kwh(b.value)}`, "sum"));
          } else if (pair) {
            tr.appendChild(cell("td", b.value === null ? "–" : `${sumPre}${this._kwh(b.value)}`, "sum"));
          } else {
            tr.appendChild(cell("td", b.value === null ? "–" : `${this._kwh(b.value)}${data.off.length || tShow ? "" : " kWh"}`));
          }
          if (data.off.length) tr.appendChild(cell("td", b.value === null ? "–" : this._kwh(b.ohne)));
          if (pair) {
            const p = b.prev;
            const has = !!(p && p.value !== null);
            tr.appendChild(cell("td", has ? `${p.approx ? "≈" : ""}${this._kwh(p.value)}` : "–"));
            tr.appendChild(cell("td", has && b.value !== null ? this._delta(b.value, p.value) || "–" : "–"));
          }
          if (tShow) tr.appendChild(cell("td", b.temp ? this._tfmt(b.temp.mean) : "–"));
          tbody.appendChild(tr);
        });

      const stamp = root.querySelector(".stamp");
      stamp.textContent = [`Stand ${this._time(data.cutoff)}`, this._error ? "Aktualisierung fehlgeschlagen" : ""]
        .filter(Boolean)
        .join(" · ");
      stamp.classList.toggle("error", !!this._error);

      this._layout();
      this._paintActive();
      requestAnimationFrame(() => this._layout());
    }

    // Beschriftungen nach der Breite: Tage dicht (Tag + Wochentag) oder licht (TT.MM. jede k-te Säule)
    _layout() {
      if (!this._data || !this._plotEl) return;
      const W = this._plotEl.clientWidth;
      const H = this._plotEl.clientHeight;
      if (!W || !H) return;
      const root = this.shadowRoot;
      const bars = this._data.bars;
      const n = bars.length;
      const slot = W / n;
      const day = this._data.range.unit === "day";

      // x-Achse
      const dense = day
        ? slot >= Math.max(this._textW("30"), this._textW("Mi")) + 6
        : slot >= Math.max(...MONTHS.map((m) => this._textW(m))) + 6;
      const wide = day ? this._textW("30.12.") : Math.max(...MONTHS.map((m) => this._textW(m)));
      const k = dense ? 1 : Math.max(1, Math.ceil((wide + 10) / slot));
      let lastYear = null;
      root.querySelectorAll(".xaxis .xl").forEach((cell, i) => {
        const b = bars[i];
        const show = (n - 1 - i) % k === 0;
        let t = "";
        let s = "";
        if (show && day) {
          t = dense ? String(b.date.getDate()) : `${pad2(b.date.getDate())}.${pad2(b.date.getMonth() + 1)}.`;
          s = dense ? WEEKDAYS[b.date.getDay()] : "";
        } else if (show) {
          // Jahr unter der ersten beschrifteten Säule und bei jedem Jahreswechsel
          t = MONTHS[b.date.getMonth()];
          s = b.date.getFullYear() !== lastYear ? String(b.date.getFullYear()) : "";
          lastYear = b.date.getFullYear();
        }
        cell.querySelector(".t").textContent = t;
        cell.querySelector(".b").textContent = s;
      });

      // Werte über der höchsten und der neuesten Säule – nur wenn sie nirgends anstoßen. Mit Vorjahr steht die
      // Säule rechts im Paar, die Vorjahres-Säule links daneben (je höchstens 14 px, 2 px Abstand).
      const innerH = H - PAD_TOP;
      const pair = this._pair();
      const half = Math.min(14, Math.max(0, slot / 2 - 2));
      const bw = pair ? half : Math.min(24, Math.max(0, slot - 2));
      const heights = bars.map((b) => (b.value === null ? 0 : Math.min(1, b.value / this._scale.max) * innerH));
      const prevHeights = bars.map((b) =>
        pair && b.prev && b.prev.value !== null ? Math.min(1, b.prev.value / this._scale.max) * innerH : 0,
      );
      const barLeft = (j) => (pair ? j * slot + slot / 2 + 1 : j * slot + (slot - bw) / 2);
      const prevLeft = (j) => j * slot + slot / 2 - 1 - half;
      // Anteile, die keine 3 px hoch wären, bleiben weg (stehen aber im Tooltip und in der Tabelle)
      root.querySelectorAll(".bars .slot").forEach((el, i) => {
        const b = bars[i];
        el.querySelectorAll(".seg").forEach((seg, k) => {
          const v = b.parts ? b.parts[PARTS[k][0]] : 0;
          seg.classList.toggle("show", !!b.parts && b.value > 0 && (v / b.value) * heights[i] >= 3);
        });
      });
      root.querySelectorAll(".bars .slot").forEach((el, i) => {
        const lbl = el.querySelector(".lbl");
        const b = bars[i];
        const want = b.value !== null && n > 1 && (i === this._maxIdx || i === n - 1 || b.value > this._scale.max);
        if (!want) {
          lbl.hidden = true;
          return;
        }
        const text = this._kwh(b.value);
        const w = this._textW(text) + 4;
        const cx = barLeft(i) + bw / 2;
        let align = "c";
        let left = cx - w / 2;
        if (left < 0) {
          align = "l";
          left = i * slot;
        } else if (left + w > W) {
          align = "r";
          left = (i + 1) * slot - w;
        }
        const bottom = heights[i] + 3;
        let clash = bottom + 14 > H;
        const hits = (a, h) => a + bw > left && a < left + w && h > bottom - 1;
        for (let j = 0; j < n && !clash; j += 1) {
          if (j !== i && hits(barLeft(j), heights[j])) clash = true;
          if (pair && hits(prevLeft(j), prevHeights[j])) clash = true;
        }
        lbl.textContent = text;
        lbl.dataset.align = align;
        lbl.style.left = pair && align === "c" ? `${cx - i * slot}px` : "";
        lbl.style.bottom = `${bottom}px`;
        lbl.hidden = clash;
      });

      this._drawTemp();
      this._placeTip();
    }

    // Temperatur-Linie in Pixeln, Spalten wie bei den Säulen: ein Punkt je Säule in ihrer Mitte, Lücken unterbrechen die
    // Linie. Punkte nur, wo Platz ist (sonst nur der gewählte und einzelne ohne Nachbarn). Beschriftet werden der neueste
    // und der kälteste Wert – nur wo die Zahl weder die Linie noch die andere Zahl trifft (die neueste notfalls trotzdem).
    _drawTemp() {
      const root = this.shadowRoot;
      const svg = root.querySelector(".tsvg");
      const inner = root.querySelector(".tinner");
      const lbls = {};
      root.querySelectorAll(".tlbl").forEach((l) => {
        lbls[l.dataset.k] = l;
      });
      const hideLabels = () => Object.values(lbls).forEach((l) => {
        l.hidden = true;
      });
      if (!svg || !inner) return;
      if (!this._tempShown() || !this._tscale) {
        svg.innerHTML = "";
        hideLabels();
        return;
      }
      const W = inner.clientWidth;
      const H = inner.clientHeight;
      if (!W || !H) return;
      const bars = this._data.bars;
      const n = bars.length;
      const slot = W / n;
      const { min, max } = this._tscale;
      const yOf = (v) => H - ((v - min) / (max - min || 1)) * H;
      const xOf = (i) => (i + 0.5) * slot;
      const pair = this._pair();
      const getT = (b) => b.temp;
      const getP = (b) => b.prevTemp;
      const line = (get) => {
        let d = "";
        let open = false;
        bars.forEach((b, i) => {
          const t = get(b);
          if (!t) {
            open = false;
            return;
          }
          d += `${open ? "L" : "M"}${xOf(i).toFixed(1)} ${yOf(t.mean).toFixed(1)}`;
          open = true;
        });
        return d;
      };
      const solo = (get, i) => !(i > 0 && get(bars[i - 1])) && !(i < n - 1 && get(bars[i + 1]));
      const dots = (get, vj) =>
        bars
          .map((b, i) => {
            const t = get(b);
            if (!t) return "";
            const on = i === this._active;
            const cls = [vj ? "vj" : "t", !vj && b.current ? "cur" : "", solo(get, i) ? "solo" : "", on ? "on" : ""];
            const r = vj ? (on ? 4 : 3) : on ? 5.5 : 4;
            return `<circle class="${cls.filter(Boolean).join(" ")}" data-i="${i}" cx="${xOf(i).toFixed(1)}" cy="${yOf(t.mean).toFixed(1)}" r="${r}"/>`;
          })
          .join("");
      svg.classList.toggle("dense", slot < 16);
      svg.innerHTML =
        (pair ? `<path class="tvj" d="${line(getP)}"/>` : "") +
        `<path class="tln" d="${line(getT)}"/>` +
        (pair ? dots(getP, true) : "") +
        dots(getT, false);

      // Beschriftung: Stellen, an denen die Zahl Platz hat und keine Linie trifft
      const segs = [];
      const addSegs = (get) =>
        bars.forEach((b, i) => {
          const a = get(b);
          const c = i < n - 1 ? get(bars[i + 1]) : null;
          if (a && c) segs.push([xOf(i), yOf(a.mean), xOf(i + 1), yOf(c.mean)]);
        });
      addSegs(getT);
      if (pair) addSegs(getP);
      const hitsLine = (r) =>
        segs.some(([x1, y1, x2, y2]) => {
          if (Math.max(x1, x2) < r.l || Math.min(x1, x2) > r.r || Math.max(y1, y2) < r.t || Math.min(y1, y2) > r.b) return false;
          const k = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2));
          for (let s = 0; s <= k; s += 1) {
            const x = x1 + ((x2 - x1) * s) / k;
            const y = y1 + ((y2 - y1) * s) / k;
            if (x >= r.l && x <= r.r && y >= r.t && y <= r.b) return true;
          }
          return false;
        });
      const LH = 14;
      const spots = (i, w, order) => {
        const x = xOf(i);
        const y = yOf(bars[i].temp.mean);
        const mid = Math.max(0, Math.min(W - w, x - w / 2));
        const at = { oben: [mid, y - 7 - LH], unten: [mid, y + 7], rechts: [x + 8, y - LH / 2], links: [x - 8 - w, y - LH / 2] };
        return order
          .map((k) => ({ l: at[k][0], t: at[k][1], r: at[k][0] + w, b: at[k][1] + LH }))
          .filter((p) => p.l >= 0 && p.r <= W && p.t >= -TEMP_PAD && p.b <= H + TEMP_PAD);
      };
      const meet = (a, b) => !!(a && b && a.l < b.r + 3 && b.l < a.r + 3 && a.t < b.b + 1 && b.t < a.b + 1);
      const put = (lbl, p, text) => {
        lbl.textContent = text;
        lbl.style.left = `${p.l}px`;
        lbl.style.top = `${p.t}px`;
        lbl.hidden = false;
      };
      hideLabels();
      const idx = bars.map((b, i) => (b.temp ? i : -1)).filter((i) => i >= 0);
      if (!idx.length || n < 2) return;
      const last = idx[idx.length - 1];
      let cold = idx[0];
      idx.forEach((i) => {
        if (bars[i].temp.mean <= bars[cold].temp.mean) cold = i;
      });
      const label = (i) => `${this._tfmt(bars[i].temp.mean)}°`;
      // neueste Zahl: am liebsten über dem Punkt, sonst darunter oder links davon – wo sie keine Linie trifft
      const endText = label(last);
      const endSpots = spots(last, this._textW(endText) + 4, ["oben", "unten", "links"]);
      const endAt = endSpots.find((p) => !hitsLine(p)) || endSpots[0];
      if (endAt) put(lbls.ende, endAt, endText);
      if (cold !== last) {
        const coldText = label(cold);
        const coldAt = spots(cold, this._textW(coldText) + 4, ["unten", "rechts", "links", "oben"]).find(
          (p) => !hitsLine(p) && !meet(p, endAt),
        );
        if (coldAt) put(lbls.kalt, coldAt, coldText);
      }
    }

    _setActive(i) {
      if (!this._data) return;
      const next = i >= 0 && i < this._data.bars.length ? i : -1;
      if (next === this._active) return;
      this._active = next;
      this._paintActive();
    }

    _paintActive() {
      const root = this.shadowRoot;
      if (!this._data) return;
      root.querySelectorAll(".bars .slot").forEach((s, i) => s.classList.toggle("on", i === this._active));
      root.querySelectorAll(".tcols .tslot").forEach((s, i) => s.classList.toggle("on", i === this._active));
      root.querySelectorAll(".tsvg circle").forEach((c) => {
        const on = Number(c.dataset.i) === this._active;
        c.classList.toggle("on", on);
        c.setAttribute("r", c.classList.contains("vj") ? (on ? "4" : "3") : on ? "5.5" : "4");
      });
      const tip = root.querySelector(".tip");
      if (this._active < 0) {
        tip.hidden = true;
        return;
      }
      const b = this._data.bars[this._active];
      const value = b.value === null ? (b.gap ? "Datenlücke" : "keine Daten") : `${b.est || b.estDays ? "≈ " : ""}${this._kwh(b.value)} kWh`;
      tip.querySelector(".tv").textContent = value;
      tip.querySelector(".tl").textContent = b.current ? `${this._barTitle(b)} · läuft noch` : this._barTitle(b);
      const tp = tip.querySelector(".tp");
      tp.textContent = "";
      tp.hidden = !(b.parts && b.value > 0);
      if (!tp.hidden) {
        const pc = percents(PARTS.map(([k]) => b.parts[k]));
        PARTS.forEach(([k, name], j) => {
          const key = document.createElement("i");
          key.className = `key ${k}`;
          const pre = b.approx ? `≈${NBSP}` : "";
          const parts = [
            ["tn", name],
            ["tk", `${pre}${this._kwh(b.parts[k])} kWh`],
            ["tq", `${pc[j]}${NBSP}%`],
          ].map(([cls, text]) => {
            const el = document.createElement("span");
            el.className = cls;
            el.textContent = text;
            return el;
          });
          tp.append(key, ...parts);
        });
      }
      const tx = tip.querySelector(".tx");
      const off = this._data.off;
      const notes = [];
      if (off.length && b.value !== null) {
        const mix = b.approx && !b.est && !b.estDays ? `${NL}Aufteilung geschätzt` : "";
        notes.push(`ohne ${off.join(", ")}: ${this._kwh(b.ohne)} kWh${mix}`);
      }
      notes.push(...this._dataNotes(b));
      tx.hidden = !notes.length;
      tx.textContent = notes.join(NL);
      // Außentemperatur: Mittel, darunter Tiefst- und Höchstwert
      const tt = tip.querySelector(".tt");
      const tShow = this._tempShown();
      let tText = "";
      if (tShow) {
        const tl = this._tempLines(b.temp, b.current);
        tText = tl.main;
        tt.querySelector(".tyl span").textContent = tl.main;
        const tyd = tt.querySelector(".tyd");
        tyd.textContent = tl.sub;
        tyd.hidden = !tl.sub;
      }
      tt.hidden = !tShow;
      // Vorjahr: Wert und Änderung, darunter der Vergleichszeitraum (und seine Außentemperatur)
      const ty = tip.querySelector(".ty");
      const p = this._pair() ? b.prev : null;
      let vjText = "";
      if (p) {
        const delta = p.value !== null && b.value !== null ? this._delta(b.value, p.value) : "";
        vjText =
          p.value === null
            ? `Vorjahr: ${p.gap ? "Datenlücke" : "keine Daten"}`
            : `Vorjahr ${p.approx ? `≈${NBSP}` : ""}${this._kwh(p.value)} kWh${delta ? ` · ${delta}` : ""}`;
        ty.querySelector(".tyl span").textContent = vjText;
        let pt = this._prevTitle(b);
        if (tShow) {
          const whole = b.current && b.prevTemp ? ` (ganzer ${this._data.range.unit === "day" ? "Tag" : "Monat"})` : "";
          pt += `${NL}${this._tempLines(b.prevTemp, false).main}${whole}`;
        }
        ty.querySelector(".tyd").textContent = pt;
      }
      ty.hidden = !p;
      tip.hidden = false;
      root.querySelector(".live").textContent =
        `${this._barTitle(b)}: ${value}${tp.hidden ? "" : ` (${this._partsText(b.parts)})`}${tText ? `, ${tText}` : ""}${vjText ? `, ${vjText}` : ""}`;
      this._placeTip();
    }

    // Tooltip über der Säule; passt er dort nicht hin, neben die Säule
    _placeTip() {
      const tip = this.shadowRoot.querySelector(".tip");
      const plot = this._plotEl;
      if (!plot || tip.hidden || this._active < 0 || !this._data) return;
      const W = plot.clientWidth;
      const H = plot.clientHeight;
      const n = this._data.bars.length;
      const b = this._data.bars[this._active];
      const slot = W / n;
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      const pair = this._pair();
      const pv = pair && b.prev && b.prev.value !== null ? b.prev.value : 0;
      const frac = Math.min(1, Math.max(b.value === null ? 0 : b.value, pv) / this._scale.max);
      const barTop = PAD_TOP + (H - PAD_TOP) * (1 - frac);
      const cx = (this._active + 0.5) * slot;
      const minLeft = -(this._gutter || 0);
      let left = Math.max(minLeft, Math.min(W - tw, cx - tw / 2));
      let top = barTop - th - 6;
      if (top < 0) {
        top = 2;
        const half = (pair ? Math.min(14, Math.max(0, slot / 2 - 2)) + 1 : Math.min(24, slot - 2) / 2) + 6;
        left = cx + half + tw <= W ? cx + half : Math.max(minLeft, cx - half - tw);
      }
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    }
  }

  // ---------- Bearbeiten-Dialog ----------

  // ha-form lädt Home Assistant erst bei Bedarf – notfalls über den Editor einer eingebauten Karte nachladen
  const loadHaForm = async () => {
    if (customElements.get("ha-form")) return;
    try {
      const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
      const card = helpers ? await helpers.createCardElement({ type: "button" }) : null;
      if (card && card.constructor.getConfigElement) await card.constructor.getConfigElement();
    } catch (e) {
      /* dann bleibt der Code-Editor */
    }
  };

  const rangeOptions = () => RANGE_CHOICES.map((k) => ({ value: k, label: parseRange(k).long }));
  const energyFilter = { domain: "sensor", device_class: "energy" };
  const EDITOR_SCHEMA = [
    { name: "title", selector: { text: {} } },
    { name: "range", required: true, selector: { select: { mode: "dropdown", custom_value: true, options: rangeOptions() } } },
    { name: "ranges", selector: { select: { multiple: true, custom_value: true, options: rangeOptions() } } },
    { name: "plus", selector: { entity: { multiple: true, filter: energyFilter } } },
    { name: "minus", selector: { entity: { multiple: true, filter: energyFilter } } },
    { name: "netz", selector: { entity: { multiple: true, filter: energyFilter } } },
    { name: "akku", selector: { entity: { multiple: true, filter: energyFilter } } },
    { name: "split", selector: { boolean: {} } },
    { name: "geraete", selector: { object: {} } },
    { name: "vorjahr", selector: { boolean: {} } },
    { name: "temperatur", selector: { entity: { filter: { domain: "sensor", device_class: "temperature" } } } },
    { name: "color", selector: { text: {} } },
  ];
  const EDITOR_LABELS = {
    title: "Überschrift",
    range: "Start-Zeitraum",
    ranges: "Zeiträume im Umschalter",
    plus: "Zähler, die addiert werden",
    minus: "Zähler, die abgezogen werden",
    netz: "Netzbezug (für die Aufteilung)",
    akku: "Akku-Entladung (für die Aufteilung)",
    split: "Nach Netz, PV und Akku aufteilen",
    geraete: "Geräte zum Ausklammern",
    vorjahr: "Schalter „Vorjahr“ zeigen",
    temperatur: "Außentemperatur (Sensor)",
    color: "Säulenfarbe ohne Aufteilung",
  };
  const EDITOR_HELPERS = {
    range: "Bis 2 Monate Tagessäulen, ab 3 Monaten Monatssäulen. Eigene Werte z. B. 21d oder 24m.",
    ranges: "Eigenen Zeitraum eintippen und mit Enter hinzufügen; ein leerer Umschalter wird ausgeblendet.",
    plus: "Leer lassen = aus den Energie-Einstellungen (Netzbezug, Solar, Akku-Entladung).",
    minus: "Zum Beispiel Einspeisung und Akku-Ladung.",
    netz: "Ohne Netzbezug zeigt die Karte eine Farbe. Bei leerem „addiert“ kommt er aus den Energie-Einstellungen.",
    akku: "Zum Beispiel der Zähler der Akku-Entladung; leer = nur Netz und PV.",
    geraete: "Liste mit name und entity, z. B. „- name: Auto laden“ und darunter „entity: sensor.wallbox_energie“. Je Gerät gibt es einen Schalter „ohne …“.",
    vorjahr: "Zeigt auf Wunsch neben jeder Säule grau den Verbrauch im gleichen Zeitraum ein Jahr früher.",
    temperatur: "Optional, z. B. der Außenfühler der Wärmepumpe. Zeigt unter den Säulen das Tages- bzw. Monatsmittel (mit Schalter „Temperatur“); der Sensor braucht Langzeitstatistik.",
    color: "Zum Beispiel #6250d6 – leer lassen für die Standardfarbe.",
  };

  class HausverbrauchBalkenCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = { ...(config || {}) };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      if (this._form) this._form.hass = hass;
    }

    _render() {
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => EDITOR_LABELS[s.name] || s.name;
        this._form.computeHelper = (s) => EDITOR_HELPERS[s.name] || "";
        this._form.addEventListener("value-changed", (ev) => this._changed(ev));
        this.appendChild(this._form);
      }
      const c = this._config;
      this._form.hass = this._hass;
      this._form.schema = EDITOR_SCHEMA;
      this._form.data = {
        title: c.title === undefined ? "Hausverbrauch" : c.title,
        range: c.range === undefined ? DEFAULT_RANGE : String(c.range),
        ranges: (Array.isArray(c.ranges) ? c.ranges : DEFAULT_RANGES).map(String),
        plus: Array.isArray(c.plus) ? c.plus : c.plus ? [c.plus] : [],
        minus: Array.isArray(c.minus) ? c.minus : c.minus ? [c.minus] : [],
        netz: Array.isArray(c.netz) ? c.netz : c.netz ? [c.netz] : [],
        akku: Array.isArray(c.akku) ? c.akku : c.akku ? [c.akku] : [],
        split: c.split !== false,
        geraete: Array.isArray(c.geraete) ? c.geraete : [],
        vorjahr: c.vorjahr !== false,
        temperatur: typeof c.temperatur === "string" ? c.temperatur : "",
        color: c.color || "",
      };
    }

    _changed(ev) {
      ev.stopPropagation();
      const v = (ev.detail && ev.detail.value) || {};
      const config = { ...this._config, ...v };
      config.ranges = cleanRanges(v.ranges).map((r) => r.key);
      if (!parseRange(config.range)) config.range = DEFAULT_RANGE;
      ["plus", "minus", "netz", "akku"].forEach((key) => {
        if (!Array.isArray(config[key]) || !config[key].length) delete config[key];
      });
      if (config.split !== false) delete config.split;
      if (!Array.isArray(config.geraete) || !config.geraete.length) delete config.geraete;
      if (config.vorjahr !== false) delete config.vorjahr;
      if (!config.temperatur) delete config.temperatur;
      if (!config.color) delete config.color;
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
    }
  }

  customElements.define(EDITOR_TAG, HausverbrauchBalkenCardEditor);
  customElements.define(TAG, HausverbrauchBalkenCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: TAG,
    name: "peBs Hausverbrauch als Säulen",
    description: "Gesamter Stromverbrauch je Tag oder Monat, aufgeteilt nach Netz, PV und Akku – umschaltbar von 14 Tagen bis 12 Monate, einzelne Geräte (z. B. Auto laden) abschaltbar, auf Wunsch mit dem Vorjahr daneben und der Außentemperatur darunter.",
  });
  console.info(`%c HAUSVERBRAUCH-BALKEN-CARD %c ${VERSION} `, "color:#fff;background:#6250d6;font-weight:600", "color:#6250d6");
})();
