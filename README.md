# Morbeus Markdown Workspace

<p align="center">
  <img src="docs/images/readme-cover.webp" width="640" alt="Morbeus Markdown Workspace: a local, offline-first desktop app for writing, organizing, converting, versioning and exporting Markdown files and to-do lists">
</p>

![Python](https://img.shields.io/badge/Python-3.11%2B-0f766e?logo=python&logoColor=white)
![UI](https://img.shields.io/badge/Desktop-PySide6%20%2F%20Qt6-1e293b)
![Privacy](https://img.shields.io/badge/Offline-100%25%20Local%20%E2%80%A2%20Zero%20Telemetry-166534)
![WCAG](https://img.shields.io/badge/Text%20contrast-WCAG%202.1%20AA%2FAAA-0369a1)
![License](https://img.shields.io/badge/License-MIT-334155)

A fast, **100% offline-first Python desktop Markdown workspace** built by **Morbeus Dev** — designed for distraction-free writing, multi-folder knowledge management, live previewing, local versioning, and clean publishing without accounts, subscriptions, or cloud lock-in.

---

## Screenshots

<img src="docs/images/screenshot-editor.webp" alt="Split view in the light theme: Markdown source on the left, live preview with a Mermaid diagram, a formula and a table on the right">

<img src="docs/images/screenshot-todo.webp" alt="To-do lists in the dark theme: a list with progress bar, priorities and completed tasks">

---

## Key Features

- **100% Offline & Zero Telemetry:** All fonts, icons, parsers, KaTeX math, Mermaid diagrams, and syntax highlighters are bundled locally. `OfflineRequestInterceptor` blocks every outbound HTTP/HTTPS and network-share request at runtime, for the preview and the PDF renderer alike (external links open in your system browser only on explicit click).
- **Real `.md` Files & External Change Watcher:** Documents stay as plain `.md` files in your chosen local folders — fully compatible with Git, VS Code, or Obsidian. Powered by `watchdog` with SHA-256 self-write guards, atomic saves (`tmp + fsync + replace`), and safe conflict resolution (**Reload**, **Keep Mine**, **Compare Diff**).
- **Your Text Is Never Lost Silently:** Edits are saved when you switch tab, close a tab, or quit; anything that cannot be saved is asked about first. File encoding (UTF-8, UTF-16, Windows-1252) and line endings are preserved.
- **Untrusted Documents Stay Inert:** Opening a Markdown file from someone else cannot run scripts, contact the network, or replace the app window. See [SECURITY.md](SECURITY.md).
- **Single Files or Whole Folders:** Open any `.md` / `.txt` file where it is, without connecting a folder, or connect folders as workspaces. Files can be removed from the sidebar without deleting them.
- **Split-Screen Editor & Live Editorial Preview:**
  - **Editor / Split / Preview / Focus** layouts with draggable split divider (`20%–80%`).
  - **Full Width (100%)**, **Wide**, and **Reading** measure modes plus linked or independent zoom (`75%–220%`).
  - **Bidirectional AST Scroll Sync** (`data-line` anchors) that stays aligned across long code blocks, tables, and diagrams.
  - **Rich Offline Rendering:** GFM tables, task lists, footnotes, GitHub Callouts (`[!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!IMPORTANT]`, `[!CAUTION]`), Pygments syntax highlighting, **Mermaid** diagrams, and **KaTeX** math.
  - **Writing Ergonomics:** Slash Commands (`/`), floating selection formatting bar, live Table of Contents Outline, Find & Replace (`Ctrl+F`), and YAML Frontmatter Inspector.
- **Dual Theme With Verified Contrast:** Carefully engineered **Morbeus Light** and **Morbeus Dark** themes (all Dark pairs pass WCAG AAA `7.77:1–17.77:1`), continuously verified by `tests/verify_app.py`. Controls have accessible names and at least 24 px targets, and lists can be reordered from the keyboard.
- **Multilingual UI (EN / DE / IT):** Instant language switcher with crisp SVG flags in the topbar (**English** default, **Deutsch**, **Italiano**).
- **Local Modern Typography:** Switchable offline variable fonts (`Inter`, `Source Serif 4`, `Plus Jakarta Sans`, `JetBrains Mono`).
- **Full-Text Library & Safe Archiving:** Instant full-text search across titles, content, tags, and frontmatter; rename, move across workspaces, import `.md`/`.txt`, and non-destructive archiving in `_archive/`.
- **TXT → Markdown Converter:** Heuristic rule engine with live side-by-side preview and toggleable rules for headings, lists, quotes, links, and code blocks.
- **Dedicated Multi-List To-do Section:** Manage multiple titled to-do lists stored as standard `.md` checklists (`- [ ]` / `- [x]`), with priorities, drag-and-drop or keyboard reordering, filters, and export to `.md`, `.pdf`, or `.txt`.
- **Professional Offline Export:**
  - **Markdown (`.md`)** with optional frontmatter stripping/normalization.
  - **High-Fidelity Offline PDF** via Qt6 WebEngine with embedded local `.woff2` fonts, rendered Mermaid diagrams and KaTeX math, local images, Light/Dark themes, clean pagination, and optional headers/footers.
  - **Standard HTML** — either a self-contained responsive standalone `.html` page or a clean semantic HTML fragment, with diagrams as inline SVG and math as MathML.
- **Local Version History & Diff:** SHA-256 deduplicated snapshots, side-by-side and unified diffs, and safe pre-restore backups.
- **Command Palette (`Ctrl+K`) & Document Quality Linter:** Jump to files, headings, workspaces, themes, and actions; detect heading hierarchy jumps, missing image `alt` text, broken local links, or invalid YAML frontmatter.
- **Custom Branding:** Upload your own `.svg` / `.png` app logo and custom workspace title from Settings.

---

## Download (Ready-to-Run Releases)

Pre-built desktop packages (no Python installation required) are on the **[GitHub Releases](../../releases)** page:

- **Windows:** Download `MorbeusMarkdownWorkspace-windows.zip`, extract it, and run `MorbeusMarkdownWorkspace.exe`.
- **macOS (Intel):** Download `MorbeusMarkdownWorkspace-macos-intel.zip`, extract it, and launch `MorbeusMarkdownWorkspace`. A native Apple silicon package is planned for a later release. Until then, the Intel package may run on Apple silicon through Rosetta 2, but this is not tested; you can also [run from source](#run-from-source).
- **Linux:** Download `MorbeusMarkdownWorkspace-linux.tar.gz`, extract it, and launch `MorbeusMarkdownWorkspace`.

The builds are not code-signed, so Windows SmartScreen or macOS Gatekeeper may warn you at the first start. Each release includes `SHA256SUMS.txt` to check that your download is intact.

---

## Run from Source

### Requirements
- **Python 3.11+** (tested up to Python 3.14)
- Windows 10/11, macOS, or Linux with desktop Qt6 libraries

### Installation

```bash
git clone https://github.com/MorbeusDesign/morbeus-markdown-workspace.git
cd morbeus-markdown-workspace

python -m venv .venv
```

Activate the virtual environment and install dependencies:

**Windows (PowerShell):**
```powershell
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python run.py
```

*(Tip on Windows: double-click `Avvia Morbeus Workspace.vbs` after creating `.venv` to launch without a console window.)*

**macOS / Linux:**
```bash
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

---

## Building a Standalone Executable Locally

```bash
pip install pyinstaller
pyinstaller --clean --noconfirm morbeus.spec
```

The portable build will be generated in `dist/MorbeusMarkdownWorkspace/`.

---

## Automated Verification

```bash
python tests/verify_app.py
python -m unittest tests.test_core
python tests/test_ui.py
```

This runs:
- Full mathematical **WCAG 2.1 AA/AAA** contrast verification for all 30 color pairs (Light + Dark)
- Markdown engine, TXT → MD converter, HTML exporter, linter, diff engine, atomic writes, and To-do tests
- Strict zero-CDN verification across all bundled UI assets
- Regression tests for paths, encodings, frontmatter, history and To-do files (`test_core.py`)
- End-to-end tests in the real WebEngine window: hostile documents, links, saving, conflicts, export and layout (`test_ui.py`)

---

## Project Structure

```text
.
├── run.py                          # Application entry point (source & PyInstaller compatible)
├── morbeus.spec                    # PyInstaller packaging spec (--onedir)
├── requirements.txt                # Python dependencies
├── Avvia Morbeus Workspace.vbs     # Optional silent launcher for Windows
├── morbeus_app/
│   ├── main_window.py              # Qt6 WebEngine window and safe close handshake
│   ├── bridge.py                   # QWebChannel IPC bridge
│   ├── safety.py                   # Path, YAML and encoding guards for untrusted documents
│   ├── offline.py                  # Network request blocker (window + PDF renderer)
│   ├── storage.py                  # Multi-workspace FS, atomic writes, metadata store
│   ├── watcher.py                  # Watchdog file observer + self-write guard
│   ├── markdown_engine.py          # markdown-it-py, Pygments, Callouts, TXT->MD, HTML export
│   ├── pdf_exporter.py             # Offline PDF generator with embedded local fonts
│   ├── history_service.py          # Local snapshots & unified/side-by-side diffs
│   ├── todo_service.py             # Multi-list Markdown checklist persistence & export
│   └── ui/                         # Zero-CDN HTML/CSS/JS UI + local fonts, Mermaid, KaTeX, SVG logo
├── tests/
│   ├── verify_app.py               # Contrast, offline & core functional test suite
│   ├── test_core.py                # Service regression tests
│   ├── test_ui.py                  # End-to-end WebEngine tests
│   └── smoke_packaged.py           # Starts a packaged build and checks it
└── .github/workflows/
    ├── ci.yml                      # Automated CI checks on push & pull requests
    └── release.yml                 # Automated Windows/macOS/Linux builds on version tags
```

---

## License

Released under the **[MIT License](LICENSE)**.
Bundled fonts and offline libraries remain under their respective open-source licenses — see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for full details.
