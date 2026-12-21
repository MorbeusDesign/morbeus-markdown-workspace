# Contributing to Morbeus Markdown Workspace

Thank you for your interest in contributing to **Morbeus Markdown Workspace**!

## Core Principles

Before opening a pull request, please make sure your changes preserve these non-negotiable guarantees:

1. **100% Offline & Zero Telemetry:** No external CDNs, remote fonts, update checks, or outbound HTTP requests at runtime.
2. **Real `.md` Files on Disk:** User documents and to-do lists remain plain `.md` files editable by any external tool (VS Code, Obsidian, Git).
3. **Untrusted Documents:** A `.md` file is untrusted input. Resolve every path found in it with `safety.resolve_local_ref`, and never widen the page's Content-Security-Policy.
4. **WCAG 2.1 AA/AAA Contrast:** Both Light and Dark themes must pass the automated contrast audit in `tests/verify_app.py`.
5. **Clean Cross-Platform Paths:** Avoid hardcoded OS-specific or user-specific paths.

## Local Development Setup

```bash
git clone https://github.com/<your-username>/morbeus-markdown-workspace.git
cd morbeus-markdown-workspace

python -m venv .venv
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
python run.py
```

## Running Automated Checks

Always run the verification suites before submitting a PR:

```bash
python tests/verify_app.py
python -m unittest tests.test_core
python tests/test_ui.py
```

This verifies:
- All 30 WCAG 2.1 AA/AAA contrast pairs (15 Light + 15 Dark)
- Markdown rendering (AST `data-line` sync anchors, Mermaid, Callouts, syntax highlighting)
- TXT → Markdown converter, HTML export (standalone & clean fragment), quality linter, diff engine, atomic writes, and To-do `.md` round-trip
- Strict zero-CDN check across UI assets
