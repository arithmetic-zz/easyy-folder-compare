# Easyy Folder Compare

Auf macOS per Doppelklick auf `Start.command` starten. Der Starter wählt die neueste gefundene stabile Python-Version ab 3.11. Mit `./Start.command --version` lässt sie sich prüfen. Empfohlen wird das aktuelle Wartungsrelease von Python 3.15. Alternativ im Projektordner `python3.15 -E -B -S server.py` ausführen. Die App öffnet http://127.0.0.1:8765/ im Browser. Das Terminal offen lassen und zum Beenden Ctrl+C drücken.

Beim Öffnen führt der Startassistent zuerst durch die Ordnerauswahl und dann durch die Vergleichsmethode. „Vergleich starten“ führt den Vergleich aus. „Überspringen“ öffnet die Hauptansicht direkt. Die Hilfe oben in der App enthält Beispiele für Suche, Ausschlüsse und Kopieren. Beim Zurückkehren bleiben die bisherigen Ergebnisse erhalten.

Bei einer neuen Installation zuerst mit `cp -n .env.example .env.local` die lokale Konfiguration anlegen. Die Vorgaben stehen in `.env.local` unter SRC und DST. Pfade lassen sich direkt eingeben oder über das Ordnersymbol wählen. Wenn macOS nach dem Zugriff auf Dokumente oder Cloud-Ordner fragt, benötigt der ausführende Prozess Leserechte.

Der Vergleich erfasst reguläre Dateien nach relativem Pfad einschließlich Groß- und Kleinschreibung. Er überspringt symbolische Links, Spezialdateien und leere Ordner. Die Papierkörbe .Trash und .Trashes werden immer übersprungen. Der Vergleich liest die Ordner ausschließlich. Die App arbeitet lokal und hält die letzten vier Vergleiche für Kopieraktionen im Arbeitsspeicher. Der Browser merkt sich das Farbschema, die Ansicht und ausgeschlossene Ordner.

- **Identisch** bedeutet gleiche Größe. Im SHA-256-Modus müssen zusätzlich die Prüfsummen übereinstimmen. Das Lesen kann Cloud-Dateien lokal verfügbar machen.
- **Fehlend** bedeutet, dass die Datei nur in der Quelle liegt.
- **Abweichend** bedeutet unterschiedliche Größe oder Prüfsumme.
- **Zusätzlich** bedeutet, dass die Datei nur im Ziel liegt.

Die Statusfelder filtern die Tabelle. Erneutes Anklicken entfernt den Filter. Der CSV-Export enthält alle Treffer der aktuellen Filter über sämtliche Seiten hinweg. Prüfsummen werden nur für gleich große Dateipaare im SHA-256-Modus berechnet. Zum Schutz vor Tabellenformeln erhalten potenziell ausführbare Pfade im Export ein vorangestelltes Apostroph.

Die App verwendet ausschließlich Python-Standardbibliothek, Browser-APIs und macOS-Systemwerkzeuge. Sie benötigt keine Pakete aus PyPI oder npm. Das Startskript installiert und aktualisiert keine Laufzeiten. Tests mit temporären Verzeichnissen starten über `python3.15 -B -S -m unittest`. Nur für die Such- und Dashboard-Tests wird eine aktuelle Node.js-LTS-Version benötigt (`node --test *.test.cjs`).

## Datei-Dashboard

„Quelle analysieren“ oder „Ziel analysieren“ erfasst nur die gewählte Seite mit den aktuellen Ausschlüssen. Die Analyse liest Dateigrößen und Pfade ohne Prüfsummen. Nach einem Vergleich zeigt „Dashboard“ wahlweise Quelle, Ziel oder beide Seiten. „Nur Filtertreffer“ übernimmt die aktuellen Filter über alle Ergebnisseiten hinweg.

Die gemeinsame Ansicht zählt beide Dateikopien, gemeinsame Ordnerpfade einmal. Die Häufigkeit je Endung bezieht sich auf die Dateianzahl. Die Ordnertiefe beginnt im gewählten Ordner und fasst alle Ebenen ab fünf zusammen. Die Speicheranteile der größten Dateien sind kumulativ. Beispielsweise enthalten die größten 10 % bei 23 Dateien die drei größten Dateien. Die Größen geben das logische Datenvolumen an.

## Baumansicht und Filter

„Baumansicht“ wechselt zwischen der flachen Liste und aufklappbaren Ordnern. Sie startet zugeklappt. Der Browser merkt sich die Ansicht. Die Zahl am Ordner zählt alle passenden Dateien einschließlich der Unterordner. Ordner ohne Treffer und leere Ordner erscheinen nicht.

Ein Klick auf „Fehlend“, „Abweichend“ oder „Zusätzlich“ zeigt nur diese Kategorie. „Alle Unterschiede“ bündelt die drei Kategorien. Ein erneuter Klick auf den aktiven Filter hebt ihn auf. Die Suche lässt sich mit jedem Filter kombinieren. Das Zuklappen von Ordnern ändert den CSV-Export nicht.

Die Statusspalte zeigt für jeden sichtbaren Ordner einen grünen Haken oder die Gesamtzahl der Unterschiede mit einem violetten ≠. Jede fehlende, zusätzliche oder abweichende Datei zählt pro übergeordnetem Ordner einmal. Suche und Filter ändern nur die Trefferzahl neben dem Ordnernamen.

Die Spalten Quelle und Ziel summieren die Dateigrößen aller einbezogenen Unterordner. Die Werte zeigen die logische Größe, nicht die lokale Speicherbelegung von Cloud-Dateien. Der Strich bedeutet, dass es auf dieser Seite keine erfassten Dateien gibt.

## Ordner ausschließen

Per Rechtsklick auf eine Ordnerzeile erscheinen die Aktionen direkt in der Zeile. „Ausschließen“ überspringt den relativen Ordnerpfad auf beiden Seiten und startet den Vergleich erneut. Unter „Ausschlüsse“ lässt sich der Ordner für das aktuelle Ordnerpaar wieder einbeziehen.

## Kopieren

Das Kopiersymbol öffnet eine Vorschau unter der Zeile. Für Ordner berücksichtigt sie alle fehlenden und abweichenden Dateien im Teilbaum, auch bei aktiver Suche oder Statusfiltern. Als identisch eingestufte Dateien bleiben unberührt. Für gleich große Dateien mit möglicherweise abweichendem Inhalt vorab SHA-256 auswählen. Leere Verzeichnisse, Links und ausgeschlossene Einträge werden nicht übertragen.

Nach Bestätigung kopiert die App fehlende Dateien. Das Ersetzen abweichender Dateien erfordert ein zusätzliches Häkchen und ist nicht rückgängig zu machen. Dateien, die ausschließlich im Ziel liegen, bleiben erhalten. Die App legt benötigte Unterordner an und übernimmt Dateiinhalte und Änderungszeiten. Sie bietet keine vollständige Sicherung von macOS-Metadaten, ACLs oder Finder-Tags.

Jede fertige Zieldatei wird erneut geöffnet und per SHA-256 mit dem gelesenen Quellinhalt verglichen. Anschließend aktualisieren sich Tabelle, Ordnersummen und Statuszähler. Die Prüfung gilt für den lokalen Nextcloud-Ordner. Den Stand der Synchronisierung zeigt der Nextcloud-Client. Bei einem Fehler bleiben bereits kopierte Dateien bestehen. Erneut vergleichen, bevor weitere Dateien übertragen werden.

Falls macOS den Zugriff verweigert, unter „Systemeinstellungen › Datenschutz & Sicherheit › Dateien und Ordner“ die startende App (meist Terminal) prüfen. Die Quelle benötigt Lesezugriff, das Ziel zum Kopieren zusätzlich Schreibzugriff. Auch Nextcloud-Freigaben können schreibgeschützt sein.

## Mehrere Dateien auswählen

Die Kästchen neben fehlenden und abweichenden Dateien markieren einzelne Dateien in der Liste oder im Baum. Das Kästchen in der Kopfzeile markiert alle sichtbaren kopierbaren Dateien der aktuellen Seite. Die Auswahl bleibt bei Suche, Filtern, Seitenwechseln und zugeklappten Ordnern erhalten. „Auswahl ins Ziel kopieren“ zeigt alle markierten Pfade zur Prüfung. Ohne die Option „Vorhandene Dateien ersetzen“ bleiben abweichende Dateien im Ziel unverändert und in der Auswahl. Ein neuer Vergleich setzt die Auswahl zurück.

## SHA-256 bei Cloud-Dateien

ZIP-Archive und PDFs werden als unveränderte Bytefolgen gelesen. Archive werden nicht entpackt. Wenn sich eine Datei zwischen Erfassung und Prüfung ändert, liest Easyy Folder Compare die Metadaten neu und versucht den Vergleich insgesamt bis zu dreimal. Bei anhaltenden Änderungen oder Lesefehlern zeigt „Nicht geprüft“ die betroffenen Dateien und Gründe. Sie werden weder als identisch noch als abweichend gezählt und sind von Kopieraktionen ausgeschlossen. Nach abgeschlossener Synchronisierung den Vergleich erneut starten.

## Dateityp, Suche und Sprache

Der Dateitypfilter zählt die Endungen beider Ordner nach dem letzten Punkt. Groß- und Kleinschreibung spielen keine Rolle. Dateinamen wie `.gitignore` zählen als „Ohne Endung“. Dateityp, Suche und Status können gleichzeitig aktiv sein. „Zurücksetzen“ neben der Suche setzt alle drei Filter zurück.

| Modus | Beispiel | Ergebnis |
| --- | --- | --- |
| Text | `Reise` | Der relative Pfad oder Dateiname enthält „Reise“. |
| Platzhalter | `Foto-??.jpg` | Nach „Foto-“ folgen genau zwei Zeichen. Ein Stern steht für beliebig viele Zeichen. Mit einem Schrägstrich wie bei `Archiv/*.pdf` wird der relative Pfad geprüft. |
| Regex | `\.(pdf\|docx)$` | Dateinamen mit der Endung PDF oder DOCX. Die Eingabe erfolgt ohne umschließende Schrägstriche. |

Die Suche ignoriert Groß- und Kleinschreibung und prüft keine Dateiinhalte. Aufwendige Muster werden nach 2,5 Sekunden angehalten. Der Sprachschalter rechts oben wechselt zwischen Deutsch und Englisch. Die Auswahl bleibt in diesem Browser gespeichert.
