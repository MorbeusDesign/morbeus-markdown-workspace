"""WCAG 2.1 AA/AAA Contrast Audit + Core Python Functional Verification."""
from __future__ import annotations

import re
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


def hex_to_rgb(h: str) -> tuple[float, float, float]:
    h = h.strip().lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def rel_lum(rgb: tuple[float, float, float]) -> float:
    def ch(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(fg: str, bg: str) -> float:
    l1, l2 = rel_lum(hex_to_rgb(fg)), rel_lum(hex_to_rgb(bg))
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def parse_theme_vars(css: str, selector: str) -> dict[str, str]:
    idx = css.index(selector)
    start = css.index("{", idx) + 1
    end = css.index("}", start)
    block = css[start:end]
    return dict(re.findall(r"(--[a-z0-9-]+)\s*:\s*(#[0-9A-Fa-f]{6})", block))


def verify_wcag() -> None:
    css = (ROOT / "morbeus_app" / "ui" / "styles" / "tokens.css").read_text(encoding="utf-8")
    light = parse_theme_vars(css, '[data-theme="light"]')
    dark = parse_theme_vars(css, '[data-theme="dark"]')

    checks = [
        ("text-primary on bg-canvas", "--text-primary", "--bg-canvas", 7.0),
        ("text-body on bg-canvas", "--text-body", "--bg-canvas", 7.0),
        ("text-secondary on bg-panel", "--text-secondary", "--bg-panel", 7.0),
        ("text-muted on bg-subtle", "--text-muted", "--bg-subtle", 4.5),
        ("accent on bg-canvas", "--accent", "--bg-canvas", 4.5),
        ("accent-soft-text on accent-soft", "--accent-soft-text", "--accent-soft", 4.5),
        ("accent-btn-text on accent-btn-bg", "--accent-btn-text", "--accent-btn-bg", 4.5),
        ("status-ok-text on status-ok-bg", "--status-ok-text", "--status-ok-bg", 4.5),
        ("status-warn-text on status-warn-bg", "--status-warn-text", "--status-warn-bg", 4.5),
        ("status-err-text on status-err-bg", "--status-err-text", "--status-err-bg", 4.5),
        ("diff-add-text on diff-add-bg", "--diff-add-text", "--diff-add-bg", 4.5),
        ("diff-del-text on diff-del-bg", "--diff-del-text", "--diff-del-bg", 4.5),
        ("code-kw on code-bg", "--code-kw", "--code-bg", 4.5),
        ("code-str on code-bg", "--code-str", "--code-bg", 4.5),
        ("code-cm on code-bg", "--code-cm", "--code-bg", 4.5),
    ]

    for theme_name, palette in [("LIGHT", light), ("DARK", dark)]:
        print(f"=== WCAG 2.1 Audit: {theme_name} ===")
        for label, fg_key, bg_key, min_ratio in checks:
            ratio = contrast_ratio(palette[fg_key], palette[bg_key])
            grade = "AAA" if ratio >= 7.0 else "AA" if ratio >= 4.5 else "FAIL"
            print(f"  [{grade:4}] {ratio:5.2f}:1  {label} ({palette[fg_key]} on {palette[bg_key]})")
            assert ratio >= min_ratio, f"WCAG FAIL in {theme_name} for {label}: {ratio:.2f}:1 < {min_ratio}:1"


def verify_python_modules() -> None:
    from morbeus_app.history_service import HistoryService
    from morbeus_app.markdown_engine import (
        convert_txt_to_markdown,
        export_html_document,
        lint_markdown_document,
        render_markdown_preview,
    )
    from morbeus_app.storage import atomic_write_text
    from morbeus_app.todo_service import parse_todo_markdown, serialize_todo_markdown

    # 1. Markdown AST data-line + syntax highlight + Mermaid + Callout
    md = "# Titolo\n\n> [!TIP]\n> Consiglio utile\n\n```python\nprint(42)\n```\n\n```mermaid\nflowchart LR\n  A-->B\n```\n\n- [ ] Task uno\n"
    res = render_markdown_preview(md)
    assert 'data-line="1"' in res["html"], "Missing AST data-line!"
    assert 'class="mermaid"' in res["html"], "Missing Mermaid container!"
    assert 'callout-tip' in res["html"], "Missing Callout styling!"
    assert len(res["headings"]) == 1 and res["headings"][0]["text"] == "Titolo"

    # 2. TXT -> MD converter
    converted = convert_txt_to_markdown("TITOLO\n======\n\n• Punto uno\n• Punto due\n", {"detectHeadings": True, "detectLists": True})
    assert "# TITOLO" in converted and "- Punto uno" in converted

    # 3. HTML export (standalone & clean fragment)
    standalone = export_html_document(md, "standalone", "morbeus-dark", True, "Test")
    fragment = export_html_document(md, "fragment", "morbeus-dark", True, "Test")
    assert standalone.startswith("<!DOCTYPE html>") and "<article>" in standalone
    assert "<!DOCTYPE" not in fragment and "<h1>Titolo</h1>" in fragment

    # 4. Quality linter
    issues = lint_markdown_document("# H1\n\n### Salto\n\n![](img.png)\n", None)
    codes = {i["code"] for i in issues}
    assert "heading-jump" in codes and "missing-alt" in codes

    # 5. Diff engine
    diff = HistoryService.compute_diff("riga 1\nriga 2\n", "riga 1\nriga 2 mod\nriga 3\n")
    assert any(r["kind"] == "add" for r in diff["unified"])
    assert any(r["leftKind"] == "del" for r in diff["sideBySide"])

    # 6. Atomic write + Todo round-trip
    with tempfile.TemporaryDirectory() as tmp:
        p = Path(tmp) / "todo test.md"
        doc = {
            "id": "1",
            "filePath": str(p),
            "title": "Lista Test",
            "description": "Note",
            "archived": False,
            "updatedAt": "2026-12-21T00:00:00Z",
            "items": [{"id": "a", "text": "Verifica WCAG", "completed": True, "priority": "high", "note": "Ok"}],
        }
        atomic_write_text(p, serialize_todo_markdown(doc))
        parsed = parse_todo_markdown(p, p.read_text(encoding="utf-8"), "2026-12-21T00:00:00Z")
        assert parsed["title"] == "Lista Test" and parsed["items"][0]["completed"] is True

    # 7. Offline check: zero CDN URLs in our UI files + local Mermaid/KaTeX vendor present
    ui_dir = ROOT / "morbeus_app" / "ui"
    for f in ui_dir.rglob("*"):
        if "vendor" in f.parts:
            continue
        if f.is_file() and f.suffix in (".html", ".css", ".js"):
            txt = f.read_text(encoding="utf-8")
            assert not re.search(r"https?://(fonts\.|cdn\.|unpkg\.|jsdelivr)", txt, re.I), f"External CDN found in {f}"

    vendor_dir = ui_dir / "assets" / "vendor"
    for vf in ("mermaid.min.js", "katex.min.js", "katex.min.css", "auto-render.min.js"):
        assert (vendor_dir / vf).exists(), f"Missing offline vendor file: {vf}"

    brand_svg = ui_dir / "assets" / "brand" / "logo.svg"
    assert brand_svg.exists() and brand_svg.stat().st_size > 100, "logo.svg missing!"

    # 8. Qt6 PySide6 + WebEngine import check
    from morbeus_app.main_window import MorbeusMainWindow  # noqa: F401
    print("=== PYTHON & OFFLINE CHECKS: ALL PASSED ===")


if __name__ == "__main__":
    verify_wcag()
    verify_python_modules()
