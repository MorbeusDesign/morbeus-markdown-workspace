/* Morbeus Markdown Workspace — Built-in Offline i18n (EN default, DE, IT) */
window.MorbeusI18n = (function () {
  const DICTS = {
    en: {
      navEditor: 'Editor',
      navLibrary: 'Library',
      navConverter: 'TXT → MD',
      navTodo: 'To-do',
      navExport: 'Export',
      navHistory: 'History',
      modeSource: 'Source',
      modeSplit: 'Split',
      modePreview: 'Preview',
      modeFocus: 'Focus',
      cmdPalette: 'Ctrl+K',
      themeToLight: 'Switch to Light Theme',
      themeToDark: 'Switch to Dark Theme',
      settingsTitle: 'Settings & Appearance',
      done: 'Done',
      cancel: 'Cancel',
      create: 'Create',
      close: 'Close',
      documents: 'Documents',
      newMd: 'New .md',
      newFolder: 'New folder',
      importFiles: 'Import .md / .txt',
      localFolders: 'Local folders',
      connectFolderHint: 'Connect a local folder on your PC to manage all your .md files here.',
      connectFolder: 'Connect folder',
      noMdFiles: 'No .md files',
      favorites: 'Favorites',
      insert: 'Insert',
      insTable: 'Table',
      insImage: 'Local image…',
      insMermaid: 'Mermaid diagram',
      insMath: 'LaTeX / KaTeX math',
      insCallout: 'Note / Callout box',
      widthFull: 'Full 100%',
      widthWide: 'Wide',
      widthReading: 'Reading',
      save: 'Save',
      saved: 'Saved',
      saveMd: 'Save .md',
      modified: 'Modified',
      draft: 'Draft',
      conflict: 'Conflict',
      offline: 'Offline',
      localDraft: 'Local draft',
      foldersCount: '{n} folders',
      words: 'words',
      outline: 'Outline',
      outlineEmpty: 'Add headings with # or ## to navigate.',
      findPlaceholder: 'Find in document…',
      replacePlaceholder: 'Replace with…',
      findNext: 'Find next',
      replaceOne: 'Replace',
      replaceAll: 'Replace all',
      matchesFound: '{n} matches',
      conflictUnlink: 'This file was removed or moved outside the app.',
      conflictChange: 'External file modification detected on disk while you have unsaved edits.',
      reloadDisk: 'Reload from disk',
      compareDiff: 'Compare diff',
      keepMine: 'Keep my version',
      fmTitle: 'YAML Frontmatter',
      fmActive: 'active',
      fmInvalid: 'invalid',
      fmAbsent: 'none',
      fmFieldTitle: 'Title',
      fmFieldSlug: 'Slug',
      fmFieldDate: 'Date',
      fmFieldTags: 'Tags (comma-separated)',
      fmFieldExcerpt: 'Excerpt',
      fmApply: 'Apply YAML',
      qaTitle: 'Document quality check',
      qaItems: '{n} items',
      qaClean: 'No issues detected.',
      // Settings
      setBrandLabel: 'Application name & Logo',
      setUploadLogo: 'Upload new logo…',
      setResetLogo: 'Reset logo',
      setLanguage: 'Interface language',
      setUiScale: 'Interface scale',
      setTheme: 'Theme (WCAG AA/AAA)',
      setThemeDark: 'Dark Theme (WCAG AAA)',
      setThemeLight: 'Light Theme (WCAG AA/AAA)',
      setFont: 'Document typeface',
      setWidth: 'Workspace width',
      setAutosave: 'Automatic atomic save to disk',
      setLineNumbers: 'Show editor line numbers',
      setScrollSync: 'Bidirectional scroll sync (AST)',
      // Library
      libTitle: 'Document Library',
      libSub: 'Local full-text search across titles, body, tags, and YAML ({n} files).',
      libSearchPh: 'Search text, titles, tags, or frontmatter…',
      libCompact: 'Compact view',
      libExtended: 'Extended view',
      libAll: 'Active',
      libRecent: 'Recent',
      libFavs: 'Favorites',
      libArch: 'Archive',
      libAllTags: 'All tags',
      libTemplates: 'Create from Markdown Template',
      libUseTemplate: 'Use template',
      libEmpty: 'No documents match these filters.',
      // Converter
      convTitle: 'TXT → Markdown Converter',
      convSub: 'Local Python heuristic engine with live preview and toggleable rules.',
      convLoad: 'Load .txt',
      convCopy: 'Copy Markdown',
      convInsert: 'Insert into doc',
      convSave: 'Save as new .md',
      convRules: 'Heuristic conversion options',
      convSource: 'Source plain text (.txt)',
      convOutput: 'Converted output',
      // To-do
      todoTitle: 'To-do Lists',
      todoSub: 'Stored as standard .md files with - [ ] / - [x] checklists.',
      todoFolder: 'To-do folder',
      todoExportAllMd: 'Export all .md',
      todoExportAllPdf: 'Collection PDF',
      todoNewList: 'New list',
      todoActiveLists: 'Active lists',
      todoArchivedLists: 'Archived',
      todoViewActive: 'View active',
      todoViewArchive: 'Archive',
      todoAddPh: 'Add a task and press Enter…',
      todoAddBtn: 'Add',
      todoPrioLow: 'Priority: Low',
      todoPrioNormal: 'Priority: Normal',
      todoPrioHigh: 'Priority: High',
      todoProgress: 'Progress',
      todoShowDisk: 'Show .md on disk',
      todoFilterAll: 'All',
      todoFilterActive: 'Active',
      todoFilterDone: 'Completed',
      todoEmpty: 'Select or create a list to get started.',
      // Export
      expTitle: 'Export',
      expSub: '100% local offline export: Markdown, Qt WebEngine PDF, and standard HTML.',
      expOpenFirst: 'Open a Markdown document first to export.',
      expIncludeFm: 'Include YAML frontmatter',
      expNormSpace: 'Normalize whitespace',
      expSaveMd: 'Save .md',
      expPdfTheme: 'PDF Theme',
      expPdfMargins: 'Margins',
      expPdfHeader: 'Show header',
      expPdfFooter: 'Show footer',
      expPdfBtn: 'Export Offline PDF',
      expHtmlMode: 'HTML Mode',
      expHtmlStandalone: 'Standalone HTML page (.html)',
      expHtmlFragment: 'Clean semantic HTML fragment',
      expHtmlCss: 'Inline CSS preset',
      expHtmlRel: 'Add rel="noopener noreferrer" to external links',
      expSaveHtml: 'Save .html',
      expCopyHtml: 'Copy HTML code',
      expCodePreview: 'Exported code preview ({n} chars)',
      // History
      histTitle: 'History',
      histSub: 'Local SHA-256 deduplicated snapshots with safe pre-restore backup.',
      histOpenFirst: 'Open a document to inspect its local version history.',
      histLabelPh: 'Snapshot label…',
      histSaveSnap: 'Save snapshot',
      histTimeline: 'Timeline',
      histNone: 'No snapshots recorded yet.',
      histSelect: 'Select a snapshot to view diff.',
      histRestore: 'Restore this version',
      histSnapCol: 'Selected snapshot',
      histCurrCol: 'Current editor version',
      // Palette & Toasts
      palettePh: 'search commands, .md files, headings, or theme…',
      paletteEmpty: 'No matching results',
      toastSaved: 'Document saved to disk.',
      toastCopied: 'Copied to clipboard.',
      toastLangChanged: 'Language: English',
      starterName: 'Quick Draft.md',
      starterDoc: `# Welcome to Morbeus Markdown Workspace

Start writing right here or connect a local folder from the left sidebar. Everything runs **100% locally and offline** on your machine.

> [!TIP]
> Type \`/\` at the start of a line for quick blocks, or click **+ Insert** to add tables, local images, Mermaid diagrams, or LaTeX math formulas.

## Ready-to-use features

- [x] **Full Width** editor & live preview with draggable split divider
- [x] Linked or independent **Zoom (A− / A+)** for Markdown & Preview
- [ ] Press **Ctrl+S** to save this draft as a real \`.md\` file
- [ ] Open **Settings** to customize theme, typeface, UI scale, language, or logo

## Live Flowchart (Offline Mermaid)

\`\`\`mermaid
flowchart LR
  A[Write Markdown] --> B[Live Preview]
  B --> C[Export PDF / HTML]
\`\`\`

## Mathematical Formula (Offline KaTeX)

Inline equation $E = mc^2$ and display block:

$$
\\sigma = \\sqrt{\\frac{1}{N} \\sum_{i=1}^{N} (x_i - \\mu)^2}
$$

## Table & Code

| Tool | Shortcut | Action |
| --- | --- | --- |
| Command Palette | \`Ctrl+K\` | Search commands, files, headings & themes |
| Text Zoom | \`Ctrl+\` / \`Ctrl-\` | Scale Markdown & Preview text |
| Find & Replace | \`Ctrl+F\` | Search and replace in active file |

\`\`\`python
def greet(name: str) -> str:
    return f"Welcome to {name}!"
\`\`\`
`,
    },

    de: {
      navEditor: 'Editor',
      navLibrary: 'Bibliothek',
      navConverter: 'TXT → MD',
      navTodo: 'To-do',
      navExport: 'Export',
      navHistory: 'Verlauf',
      modeSource: 'Quelltext',
      modeSplit: 'Geteilt',
      modePreview: 'Vorschau',
      modeFocus: 'Fokus',
      cmdPalette: 'Strg+K',
      themeToLight: 'Zum hellen Design wechseln',
      themeToDark: 'Zum dunklen Design wechseln',
      settingsTitle: 'Einstellungen & Darstellung',
      done: 'Fertig',
      cancel: 'Abbrechen',
      create: 'Erstellen',
      close: 'Schließen',
      documents: 'Dokumente',
      newMd: 'Neu .md',
      newFolder: 'Neuer Ordner',
      importFiles: '.md / .txt importieren',
      localFolders: 'Lokale Ordner',
      connectFolderHint: 'Verbinde einen lokalen Ordner auf deinem PC, um alle .md-Dateien hier zu verwalten.',
      connectFolder: 'Ordner verbinden',
      noMdFiles: 'Keine .md-Dateien',
      favorites: 'Favoriten',
      insert: 'Einfügen',
      insTable: 'Tabelle',
      insImage: 'Lokales Bild…',
      insMermaid: 'Mermaid-Diagramm',
      insMath: 'LaTeX / KaTeX-Formel',
      insCallout: 'Hinweis / Callout-Box',
      widthFull: 'Voll 100%',
      widthWide: 'Breit',
      widthReading: 'Lesen',
      save: 'Speichern',
      saved: 'Gespeichert',
      saveMd: 'Als .md sichern',
      modified: 'Geändert',
      draft: 'Entwurf',
      conflict: 'Konflikt',
      offline: 'Offline',
      localDraft: 'Lokaler Entwurf',
      foldersCount: '{n} Ordner',
      words: 'Wörter',
      outline: 'Gliederung',
      outlineEmpty: 'Überschriften mit # oder ## hinzufügen.',
      findPlaceholder: 'Im Dokument suchen…',
      replacePlaceholder: 'Ersetzen durch…',
      findNext: 'Weitersuchen',
      replaceOne: 'Ersetzen',
      replaceAll: 'Alle ersetzen',
      matchesFound: '{n} Treffer',
      conflictUnlink: 'Diese Datei wurde außerhalb der App gelöscht oder verschoben.',
      conflictChange: 'Externe Dateiänderung erkannt, während ungespeicherte Änderungen vorliegen.',
      reloadDisk: 'Von Festplatte laden',
      compareDiff: 'Diff vergleichen',
      keepMine: 'Meine Version behalten',
      fmTitle: 'YAML-Frontmatter',
      fmActive: 'aktiv',
      fmInvalid: 'ungültig',
      fmAbsent: 'nicht vorhanden',
      fmFieldTitle: 'Titel',
      fmFieldSlug: 'Slug',
      fmFieldDate: 'Datum',
      fmFieldTags: 'Tags (kommagetrennt)',
      fmFieldExcerpt: 'Kurzbeschreibung',
      fmApply: 'YAML anwenden',
      qaTitle: 'Qualitätsprüfung',
      qaItems: '{n} Hinweise',
      qaClean: 'Keine Probleme gefunden.',
      setBrandLabel: 'App-Name & Logo',
      setUploadLogo: 'Neues Logo laden…',
      setResetLogo: 'Logo zurücksetzen',
      setLanguage: 'Sprache der Oberfläche',
      setUiScale: 'Oberflächen-Skalierung',
      setTheme: 'Design (WCAG AA/AAA)',
      setThemeDark: 'Dunkles Design (WCAG AAA)',
      setThemeLight: 'Helles Design (WCAG AA/AAA)',
      setFont: 'Dokumentschriftart',
      setWidth: 'Arbeitsbereichsbreite',
      setAutosave: 'Automatisches atomares Speichern',
      setLineNumbers: 'Zeilennummern im Editor anzeigen',
      setScrollSync: 'Bidirektionaler Scroll-Sync (AST)',
      libTitle: 'Dokumentenbibliothek',
      libSub: 'Lokale Volltextsuche in Titeln, Text, Tags und YAML ({n} Dateien).',
      libSearchPh: 'Text, Titel, Tags oder Frontmatter suchen…',
      libCompact: 'Kompakt',
      libExtended: 'Erweitert',
      libAll: 'Aktiv',
      libRecent: 'Zuletzt',
      libFavs: 'Favoriten',
      libArch: 'Archiv',
      libAllTags: 'Alle Tags',
      libTemplates: 'Aus Markdown-Vorlage erstellen',
      libUseTemplate: 'Vorlage nutzen',
      libEmpty: 'Keine Dokumente für diese Filter gefunden.',
      convTitle: 'TXT → Markdown Konverter',
      convSub: 'Lokale Python-Heuristik mit Live-Vorschau und konfigurierbaren Regeln.',
      convLoad: '.txt laden',
      convCopy: 'Markdown kopieren',
      convInsert: 'In Dokument einfügen',
      convSave: 'Als neue .md sichern',
      convRules: 'Heuristische Konvertierungsregeln',
      convSource: 'Quelltext (.txt)',
      convOutput: 'Konvertierte Ausgabe',
      todoTitle: 'To-do-Listen',
      todoSub: 'Gespeichert als echte .md-Dateien mit - [ ] / - [x] Checklisten.',
      todoFolder: 'To-do-Ordner',
      todoExportAllMd: 'Alle als .md',
      todoExportAllPdf: 'Sammlung PDF',
      todoNewList: 'Neue Liste',
      todoActiveLists: 'Aktive Listen',
      todoArchivedLists: 'Archiviert',
      todoViewActive: 'Aktive zeigen',
      todoViewArchive: 'Archiv',
      todoAddPh: 'Aufgabe eingeben und Enter drücken…',
      todoAddBtn: 'Hinzufügen',
      todoPrioLow: 'Priorität: Niedrig',
      todoPrioNormal: 'Priorität: Normal',
      todoPrioHigh: 'Priorität: Hoch',
      todoProgress: 'Fortschritt',
      todoShowDisk: '.md im Ordner zeigen',
      todoFilterAll: 'Alle',
      todoFilterActive: 'Offen',
      todoFilterDone: 'Erledigt',
      todoEmpty: 'Wähle oder erstelle eine Liste.',
      expTitle: 'Export',
      expSub: '100% lokaler Offline-Export: Markdown, Qt WebEngine PDF und Standard-HTML.',
      expOpenFirst: 'Öffne zuerst ein Markdown-Dokument zum Exportieren.',
      expIncludeFm: 'YAML-Frontmatter einschließen',
      expNormSpace: 'Abstände normalisieren',
      expSaveMd: '.md speichern',
      expPdfTheme: 'PDF-Design',
      expPdfMargins: 'Seitenränder',
      expPdfHeader: 'Kopfzeile anzeigen',
      expPdfFooter: 'Fußzeile anzeigen',
      expPdfBtn: 'Offline-PDF exportieren',
      expHtmlMode: 'HTML-Modus',
      expHtmlStandalone: 'Eigenständige HTML-Seite (.html)',
      expHtmlFragment: 'Sauberes semantisches HTML-Fragment',
      expHtmlCss: 'Inline-CSS-Stil',
      expHtmlRel: 'rel="noopener noreferrer" bei externen Links',
      expSaveHtml: '.html speichern',
      expCopyHtml: 'HTML-Code kopieren',
      expCodePreview: 'Code-Vorschau ({n} Zeichen)',
      histTitle: 'Verlauf',
      histSub: 'Lokale SHA-256-Snapshots mit automatischem Backup vor jeder Wiederherstellung.',
      histOpenFirst: 'Öffne ein Dokument, um den lokalen Verlauf anzuzeigen.',
      histLabelPh: 'Snapshot-Bezeichnung…',
      histSaveSnap: 'Snapshot sichern',
      histTimeline: 'Zeitachse',
      histNone: 'Noch keine Snapshots vorhanden.',
      histSelect: 'Snapshot auswählen, um den Diff zu sehen.',
      histRestore: 'Diese Version wiederherstellen',
      histSnapCol: 'Ausgewählter Snapshot',
      histCurrCol: 'Aktuelle Editor-Version',
      palettePh: 'Befehle, .md-Dateien, Überschriften oder Design suchen…',
      paletteEmpty: 'Keine Treffer',
      toastSaved: 'Dokument auf Festplatte gespeichert.',
      toastCopied: 'In die Zwischenablage kopiert.',
      toastLangChanged: 'Sprache: Deutsch',
      starterName: 'Schnellentwurf.md',
      starterDoc: `# Willkommen im Morbeus Markdown Workspace

Schreibe direkt hier los oder verbinde links einen lokalen Ordner. Alles läuft **100 % lokal und offline** auf deinem Computer.

> [!TIP]
> Tippe \`/\` am Zeilenanfang für Schnellblöcke oder klicke auf **+ Einfügen** für Tabellen, lokale Bilder, Mermaid-Diagramme oder LaTeX-Formeln.

## Sofort einsatzbereite Funktionen

- [x] **Full Width** Editor & Live-Vorschau mit verschiebbarem Trenner
- [x] Gekoppelter oder getrennter **Zoom (A− / A+)** für Markdown & Vorschau
- [ ] Drücke **Strg+S**, um diesen Entwurf als echte \`.md\`-Datei zu speichern
- [ ] Öffne **Einstellungen**, um Design, Schriftart, Sprache, Skalierung oder Logo anzupassen

## Live-Flussdiagramm (Offline Mermaid)

\`\`\`mermaid
flowchart LR
  A[Markdown schreiben] --> B[Live-Vorschau]
  B --> C[Export PDF / HTML]
\`\`\`

## Mathematische Formel (Offline KaTeX)

Inline-Formel $E = mc^2$ und abgesetzter Block:

$$
\\sigma = \\sqrt{\\frac{1}{N} \\sum_{i=1}^{N} (x_i - \\mu)^2}
$$

## Tabelle & Code

| Werkzeug | Tastenkürzel | Funktion |
| --- | --- | --- |
| Befehlspalette | \`Strg+K\` | Befehle, Dateien, Überschriften & Designs |
| Text-Zoom | \`Strg+\` / \`Strg-\` | Markdown & Vorschau skalieren |
| Suchen & Ersetzen | \`Strg+F\` | Im aktuellen Dokument suchen |

\`\`\`python
def hallo(name: str) -> str:
    return f"Willkommen in {name}!"
\`\`\`
`,
    },

    it: {
      navEditor: 'Editor',
      navLibrary: 'Libreria',
      navConverter: 'TXT → MD',
      navTodo: 'To-do',
      navExport: 'Export',
      navHistory: 'History',
      modeSource: 'Sorgente',
      modeSplit: 'Split',
      modePreview: 'Anteprima',
      modeFocus: 'Focus',
      cmdPalette: 'Ctrl+K',
      themeToLight: 'Passa a Tema Chiaro',
      themeToDark: 'Passa a Tema Scuro',
      settingsTitle: 'Impostazioni e Aspetto',
      done: 'Fatto',
      cancel: 'Annulla',
      create: 'Crea',
      close: 'Chiudi',
      documents: 'Documenti',
      newMd: 'Nuovo .md',
      newFolder: 'Nuova cartella',
      importFiles: 'Importa .md / .txt',
      localFolders: 'Cartelle locali',
      connectFolderHint: 'Collega una cartella del tuo PC per gestire tutti i tuoi file .md qui.',
      connectFolder: 'Collega cartella',
      noMdFiles: 'Nessun file .md',
      favorites: 'Preferiti',
      insert: 'Inserisci',
      insTable: 'Tabella',
      insImage: 'Immagine locale…',
      insMermaid: 'Diagramma Mermaid',
      insMath: 'Formula LaTeX / KaTeX',
      insCallout: 'Box Nota / Callout',
      widthFull: 'Full 100%',
      widthWide: 'Ampia',
      widthReading: 'Lettura',
      save: 'Salva',
      saved: 'Salvato',
      saveMd: 'Salva .md',
      modified: 'Modificato',
      draft: 'Bozza',
      conflict: 'Conflitto',
      offline: 'Offline',
      localDraft: 'Bozza locale',
      foldersCount: '{n} cartelle',
      words: 'parole',
      outline: 'Indice',
      outlineEmpty: 'Aggiungi titoli con # o ##.',
      findPlaceholder: 'Cerca nel testo…',
      replacePlaceholder: 'Sostituisci con…',
      findNext: 'Trova succ.',
      replaceOne: 'Sostituisci',
      replaceAll: 'Sostituisci tutto',
      matchesFound: '{n} trovati',
      conflictUnlink: 'Il file è stato rimosso o spostato fuori dall’app.',
      conflictChange: 'Modifica esterna rilevata su disco mentre hai modifiche non salvate.',
      reloadDisk: 'Ricarica da disco',
      compareDiff: 'Confronta diff',
      keepMine: 'Mantieni la mia versione',
      fmTitle: 'Frontmatter YAML',
      fmActive: 'attivo',
      fmInvalid: 'non valido',
      fmAbsent: 'assente',
      fmFieldTitle: 'Titolo',
      fmFieldSlug: 'Slug',
      fmFieldDate: 'Data',
      fmFieldTags: 'Tag (virgola)',
      fmFieldExcerpt: 'Estratto',
      fmApply: 'Applica YAML',
      qaTitle: 'Controllo qualità documento',
      qaItems: '{n} voci',
      qaClean: 'Nessuna anomalia rilevata.',
      setBrandLabel: 'Nome applicazione e Logo',
      setUploadLogo: 'Carica nuovo logo…',
      setResetLogo: 'Ripristina logo',
      setLanguage: 'Lingua interfaccia',
      setUiScale: 'Scala interfaccia',
      setTheme: 'Tema (WCAG AA/AAA)',
      setThemeDark: 'Tema Scuro (WCAG AAA)',
      setThemeLight: 'Tema Chiaro (WCAG AA/AAA)',
      setFont: 'Font del documento',
      setWidth: 'Larghezza area lavoro',
      setAutosave: 'Salvataggio automatico su disco',
      setLineNumbers: 'Mostra numeri di riga nell’editor',
      setScrollSync: 'Scroll sincronizzato bidirezionale (AST)',
      libTitle: 'Libreria Documenti',
      libSub: 'Ricerca full-text locale su titoli, testo, tag e YAML ({n} file).',
      libSearchPh: 'Cerca testo, titoli, tag o frontmatter…',
      libCompact: 'Vista compatta',
      libExtended: 'Vista estesa',
      libAll: 'Attivi',
      libRecent: 'Recenti',
      libFavs: 'Preferiti',
      libArch: 'Archivio',
      libAllTags: 'Tutti i tag',
      libTemplates: 'Crea da Template Markdown',
      libUseTemplate: 'Usa template',
      libEmpty: 'Nessun documento trovato con questi filtri.',
      convTitle: 'Convertitore TXT → Markdown',
      convSub: 'Motore euristico Python locale con anteprima live e regole configurabili.',
      convLoad: 'Carica .txt',
      convCopy: 'Copia Markdown',
      convInsert: 'Inserisci nel doc',
      convSave: 'Salva come nuovo .md',
      convRules: 'Opzioni euristiche di conversione',
      convSource: 'Testo sorgente (.txt)',
      convOutput: 'Output convertito',
      todoTitle: 'Liste To-do',
      todoSub: 'Salvate come veri file .md con checklist standard - [ ] / - [x].',
      todoFolder: 'Cartella To-do',
      todoExportAllMd: 'Esporta tutto .md',
      todoExportAllPdf: 'PDF raccolta',
      todoNewList: 'Nuova lista',
      todoActiveLists: 'Liste attive',
      todoArchivedLists: 'Archiviate',
      todoViewActive: 'Vedi attive',
      todoViewArchive: 'Archivio',
      todoAddPh: 'Aggiungi una voce e premi Invio…',
      todoAddBtn: 'Aggiungi',
      todoPrioLow: 'Priorità: Bassa',
      todoPrioNormal: 'Priorità: Normale',
      todoPrioHigh: 'Priorità: Alta',
      todoProgress: 'Avanzamento',
      todoShowDisk: 'Mostra .md su disco',
      todoFilterAll: 'Tutte',
      todoFilterActive: 'Attive',
      todoFilterDone: 'Completate',
      todoEmpty: 'Seleziona o crea una lista per iniziare.',
      expTitle: 'Export',
      expSub: 'Esportazione locale offline: Markdown, PDF con Qt WebEngine e HTML standard.',
      expOpenFirst: 'Apri prima un documento Markdown da esportare.',
      expIncludeFm: 'Includi frontmatter YAML',
      expNormSpace: 'Normalizza spaziatura',
      expSaveMd: 'Salva .md',
      expPdfTheme: 'Tema PDF',
      expPdfMargins: 'Margini',
      expPdfHeader: 'Mostra intestazione',
      expPdfFooter: 'Mostra piè di pagina',
      expPdfBtn: 'Esporta PDF Offline',
      expHtmlMode: 'Modalità HTML',
      expHtmlStandalone: 'Pagina HTML standalone (.html)',
      expHtmlFragment: 'Frammento HTML semantico pulito',
      expHtmlCss: 'Stile CSS inline',
      expHtmlRel: 'Aggiungi rel="noopener noreferrer" ai link esterni',
      expSaveHtml: 'Salva .html',
      expCopyHtml: 'Copia codice HTML',
      expCodePreview: 'Anteprima codice ({n} caratteri)',
      histTitle: 'History',
      histSub: 'Snapshot locali deduplicati SHA-256 con backup automatico pre-ripristino.',
      histOpenFirst: 'Apri un documento per visualizzarne la cronologia versioni.',
      histLabelPh: 'Etichetta snapshot…',
      histSaveSnap: 'Salva snapshot',
      histTimeline: 'Timeline',
      histNone: 'Ancora nessuno snapshot registrato.',
      histSelect: 'Seleziona uno snapshot per visualizzare il diff.',
      histRestore: 'Ripristina questa versione',
      histSnapCol: 'Snapshot selezionato',
      histCurrCol: 'Versione attuale in editor',
      palettePh: 'cerca comandi, file .md, sezioni o tema…',
      paletteEmpty: 'Nessun risultato',
      toastSaved: 'Documento salvato su disco.',
      toastCopied: 'Copiato negli appunti.',
      toastLangChanged: 'Lingua: Italiano',
      starterName: 'Bozza rapida.md',
      starterDoc: `# Benvenuto in Morbeus Markdown Workspace

Scrivi liberamente qui oppure collega una cartella locale dalla barra a sinistra. Tutto resta **100% locale e offline** sul tuo computer.

> [!TIP]
> Digita \`/\` a inizio riga per il menu blocchi rapidi, oppure usa **+ Inserisci** per aggiungere tabelle, immagini locali, diagrammi Mermaid o formule matematiche.

## Funzionalità pronte all'uso

- [x] Editor e anteprima in **Full Width** con divisore trascinabile
- [x] Zoom testo (**A− / A+**) collegato o indipendente per Markdown e Anteprima
- [ ] Premi **Ctrl+S** per salvare questa bozza come file \`.md\`
- [ ] Apri **Impostazioni** per cambiare tema, font, lingua, scala UI o caricare il tuo logo

## Diagramma di flusso (Mermaid offline)

\`\`\`mermaid
flowchart LR
  A[Scrivi Markdown] --> B[Anteprima Live]
  B --> C[Esporta PDF / HTML]
\`\`\`

## Formula matematica (KaTeX offline)

Equazione in linea $E = mc^2$ e formula centrata:

$$
\\sigma = \\sqrt{\\frac{1}{N} \\sum_{i=1}^{N} (x_i - \\mu)^2}
$$

## Tabella e codice

| Strumento | Scorciatoia | Funzione |
| --- | --- | --- |
| Command Palette | \`Ctrl+K\` | Comandi, file, sezioni e temi |
| Zoom testo | \`Ctrl+\` / \`Ctrl-\` | Ingrandisci o riduci il testo |
| Cerca & Sostituisci | \`Ctrl+F\` | Trova e sostituisci nel file |

\`\`\`python
def saluta(nome: str) -> str:
    return f"Benvenuto in {nome}!"
\`\`\`
`,
    },
  };

  let currentLang = 'en';

  function setLang(lang) {
    currentLang = DICTS[lang] ? lang : 'en';
    document.documentElement.lang = currentLang;
  }

  function getLang() {
    return currentLang;
  }

  function t(key, vars) {
    const dict = DICTS[currentLang] || DICTS.en;
    let str = dict[key] ?? DICTS.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  return { setLang, getLang, t };
})();
