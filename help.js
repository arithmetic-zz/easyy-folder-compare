// The help route leaves the comparison, filters and selection in memory.
const helpTopics = [
  [
    "chart",
    "Datei-Dashboard",
    "File dashboard",
    "Über „Quelle analysieren“ oder „Ziel analysieren“ liest du nur einen Ordner ein. Nach einem Vergleich öffnet „Dashboard“ die Auswertung beider Seiten. „Nur Filtertreffer“ beschränkt die Auswertung auf die Treffer der Dateiliste.",
    "Analyze source or Analyze destination scans just that folder. After a comparison, Dashboard includes both sides. Use Filtered results only to analyze matches from the file list.",
    "Das Ringdiagramm zeigt die häufigsten Endungen nach Anzahl oder Datenvolumen. Die Tabelle darunter enthält alle Endungen. Der Anteil bezieht sich auf die Anzahl aller ausgewählten Dateien. Bei „Beide“ zählen beide Kopien. Ebene 5+ umfasst alle tieferen Ordner ab Ebene fünf. Die größten 10 % enthalten auch die größten 1 %. Die Größen sind logische Dateigrößen, keine Angaben zum freien Speicherplatz.",
    "The ring chart ranks extensions by file count or total size. The table below includes all extensions. Share is based on the total file count in the selection. Selecting Both counts both copies. Level 5+ includes all levels from five down. The top 10% includes the top 1%. Sizes are logical file sizes, not free disk space.",
  ],
  [
    "open",
    "Ordner vergleichen",
    "Compare folders",
    "Wähle die Quelle und das Ziel oder gib vollständige Pfade ein. Der Doppelpfeil tauscht beide Ordner. Mit „Weiter“ wählst du die Vergleichsmethode. Erst „Vergleich starten“ liest die Dateien. „Überspringen“ führt direkt zur Hauptansicht.",
    "Choose a source and destination or enter absolute paths. The two arrows swap the folders. Select Continue to choose a method. Compare folders starts the scan. Skip setup takes you straight to the main view.",
    "Dateigröße ist die schnelle Variante. Dateien mit gleichem relativem Pfad und gleicher Größe gelten als identisch. SHA-256 vergleicht bei gleicher Größe zusätzlich die Inhalte. Das kann Cloud-Dateien herunterladen. ZIP-Archive werden als Dateien gelesen und bleiben gepackt.",
    "File size is the quick option. Files with the same relative path and size count as identical. SHA-256 also checks the contents of equal-size files and may download cloud files. ZIP archives are read as files and stay compressed.",
  ],
  [
    "tree",
    "Ergebnisse verstehen",
    "Read the results",
    "Klicke auf eine Statuskarte, um die Tabelle zu filtern. Ein zweiter Klick hebt den Filter auf. „Alle Unterschiede“ bündelt fehlende, abweichende und zusätzliche Dateien.",
    "Select a status to filter the table. Select it again to remove the filter. All differences combines missing, different and extra files.",
    "In der Baumansicht öffnest du Ordner mit einem Klick. Die Zahl am Namen zählt passende Dateien. Größen und Status umfassen stets den gesamten einbezogenen Teilbaum. Ein Strich bedeutet, dass es auf dieser Seite keine erfasste Datei gibt.",
    "In tree view, click a folder to expand it. The count beside its name shows matching files. Sizes and status cover the entire included subtree. A dash means no file was found on that side.",
  ],
  [
    "search",
    "Suche und Filter",
    "Search and filters",
    "Kombiniere Dateityp, Suchmodus und Status. Die Suche ignoriert Groß- und Kleinschreibung. Sie durchsucht Dateinamen und relative Pfade, keine Dateiinhalte. „Zurücksetzen“ entfernt alle Anzeigefilter.",
    "Combine file type, search mode and status. Search is case-insensitive and checks file names and relative paths, not file contents. Reset clears all display filters.",
    "Der CSV-Export enthält alle gefilterten Dateien über sämtliche Seiten hinweg, auch in zugeklappten Ordnern. Die Auswahlkästchen gelten nur fürs Kopieren.",
    "Export CSV includes filtered files on every page, even in collapsed folders. Checkboxes only affect copying.",
  ],
  [
    "ignore",
    "Ordner ausschließen",
    "Exclude folders",
    "Öffne die Baumansicht und klicke mit der rechten Maustaste auf einen Ordner. „Ausschließen“ überspringt diesen Pfad auf beiden Seiten und startet den Vergleich neu. Das durchgestrichene Auge hat dieselbe Funktion.",
    "In tree view, right-click a folder. Exclude skips that path on both sides and restarts the comparison. The crossed-out eye does the same.",
    "Unter „Ausschlüsse“ kannst du Ordner wieder einbeziehen und Regeln für Metadaten ändern. .Trash und .Trashes werden immer übersprungen. Symbolische Links und leere Ordner erscheinen nicht in der Liste.",
    "Use Exclusions to restore folders or change metadata rules. .Trash and .Trashes are always skipped. Symbolic links and empty folders are omitted.",
  ],
  [
    "copy",
    "Sicher ins Ziel kopieren",
    "Copy to the destination",
    "Der Vergleich selbst liest nur. Zum Kopieren nutze das Kopiersymbol oder markiere mehrere Dateien und wähle „Auswahl ins Ziel kopieren“. Prüfe die Vorschau. Die Auswahl bleibt auch bei einem Filterwechsel erhalten.",
    "Comparison is read-only. Use the copy icon or tick multiple files and choose Copy selection to destination. Check the preview. Changing filters keeps your selection.",
    "Bei ganzen Ordnern gilt die Vorschau für alle einbezogenen Unterordner, unabhängig von der Suche. Standardmäßig werden nur fehlende Dateien kopiert. „Vorhandene Dateien ersetzen“ überschreibt abweichende Dateien dauerhaft. Zusätzliche Dateien bleiben erhalten. Jede Kopie wird lokal mit SHA-256 geprüft.",
    "Folder copying includes all eligible subfolders regardless of search filters. By default only missing files are copied. Replace existing files permanently overwrites different files. Extra files remain untouched. Every copy is verified locally with SHA-256.",
  ],
  [
    "shield",
    "macOS und Nextcloud",
    "macOS and Nextcloud",
    "Bei Zugriffsfehlern prüfe unter Systemeinstellungen › Datenschutz & Sicherheit › Dateien und Ordner die startende App, meist Terminal. Beide Ordner brauchen Lesezugriff. Zum Kopieren muss das Ziel beschreibbar sein.",
    "For access errors, open System Settings › Privacy & Security › Files and Folders and check the app that launched the server, usually Terminal. Both folders require read access. Copying also requires write access to the destination.",
    "Ändert sich eine Datei beim Lesen, versucht die App die Prüfung bis zu dreimal. Bei „Nicht geprüft“ warte auf die Synchronisierung, stelle die Datei lokal bereit und vergleiche erneut. Die lokale Prüfung bestätigt keinen Upload zum Server.",
    "If a file changes while being read, the app tries up to three times. For Not verified, wait for sync, make the file available locally and compare again. Local verification does not confirm upload to the server.",
  ],
];

function renderHelp() {
  const en = language === "en";
  const page = $("#help");
  page.innerHTML = `<h2>${en ? "Help" : "Hilfe"}</h2><div class="help-layout"><aside></aside><article></article></div>`;
  for (const [
    key,
    deTitle,
    enTitle,
    deFirst,
    enFirst,
    deLast,
    enLast,
  ] of helpTopics) {
    const title = en ? enTitle : deTitle;
    const link = document.createElement("a");
    link.href = "#help-" + key;
    link.innerHTML = icon(key);
    link.append(title);
    page.querySelector("aside").append(link);
    const section = document.createElement("section");
    section.id = "help-" + key;
    section.tabIndex = -1;
    section.innerHTML = `<h3>${title}</h3><p>${en ? enFirst : deFirst}</p>`;
    if (key === "tree") {
      for (const type of Object.keys(labels)) {
        const line = document.createElement("div");
        line.className = "help-state";
        const badge = document.createElement("span");
        badge.className = "badge " + type;
        badge.textContent = labels[type];
        line.append(badge, tips[type]);
        section.append(line);
      }
    }
    if (key === "search") {
      for (const [mode, pattern, de, eng] of [
        [
          "Text",
          "Reise",
          "Enthält „Reise“ im Pfad",
          "Contains “Reise” in the path",
        ],
        [
          t("Platzhalter"),
          "Foto-??.jpg",
          "Genau zwei Zeichen nach „Foto-“",
          "Exactly two characters after “Foto-”",
        ],
        [
          t("Platzhalter"),
          "Archiv/*.pdf",
          "PDF-Dateien im Ordner Archiv und seinen Unterordnern",
          "PDF files in Archiv and its subfolders",
        ],
        [
          "Regex",
          String.raw`\.(pdf|docx)$`,
          "PDF- oder DOCX-Dateien",
          "PDF or DOCX files",
        ],
      ]) {
        const line = document.createElement("div");
        line.className = "help-example";
        line.innerHTML = `<b>${mode}</b><code>${pattern}</code><span>${en ? eng : de}</span>`;
        section.append(line);
      }
    }
    const last = document.createElement("p");
    last.textContent = en ? enLast : deLast;
    section.append(last);
    page.querySelector("article").append(section);
  }
}
let previousScroll = 0;
function routeHelp() {
  const page = $("#help");
  const open = location.hash === "#help" || location.hash.startsWith("#help-");
  if (open && page.hidden) previousScroll = window.scrollY;
  const returning = !open && !page.hidden;
  page.hidden = !open;
  $("#compare").hidden = open;
  const link = $("#helpLink");
  const caption = open
    ? language === "en"
      ? "Back to comparison"
      : "Zurück zum Vergleich"
    : t("Hilfe");
  link.href = open ? "#compare" : "#help";
  link.setAttribute("aria-label", caption);
  link.title = caption;
  link.querySelector("span").textContent = caption;
  link.querySelector("i").innerHTML = icon(open ? "arrow" : "help");
  link.classList.toggle("go-back", open);
  document.title = (open ? t("Hilfe") + " · " : "") + "Easyy Folder Compare";
  if (open) {
    renderHelp();
    const target = document.getElementById(location.hash.slice(1));
    const section = target && page.contains(target) ? target : page;
    section.focus({ preventScroll: true });
    section.scrollIntoView();
  } else if (returning) {
    $("#helpLink").focus({ preventScroll: true });
    window.scrollTo(0, previousScroll);
  }
}
window.addEventListener("hashchange", routeHelp);
$("#language").addEventListener("change", () => {
  if (!$("#help").hidden) routeHelp();
});
routeHelp();
