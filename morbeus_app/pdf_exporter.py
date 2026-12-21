from __future__ import annotations

import base64
import html
import os
import tempfile
from pathlib import Path
from typing import Any, Callable

from PySide6.QtCore import QMarginsF, QObject, QUrl
from PySide6.QtGui import QPageLayout, QPageSize
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings

from .offline import OfflineRequestInterceptor


def _font_data_uri(font_path: Path) -> str | None:
    if not font_path.exists():
        return None
    raw = font_path.read_bytes()
    return "data:font/woff2;base64," + base64.b64encode(raw).decode("ascii")


def _build_embedded_fonts(fonts_dir: Path) -> str:
    entries = [
        ("Inter", "inter-variable.woff2", "100 900", "normal"),
        ("Source Serif 4", "source-serif-4-variable.woff2", "200 900", "normal"),
        ("Source Serif 4", "source-serif-4-italic.woff2", "200 900", "italic"),
        ("Plus Jakarta Sans", "plus-jakarta-sans-variable.woff2", "200 800", "normal"),
        ("JetBrains Mono", "jetbrains-mono-variable.woff2", "100 800", "normal"),
    ]
    rules: list[str] = []
    for fam, fname, weight, style in entries:
        uri = _font_data_uri(fonts_dir / fname)
        if uri:
            rules.append(
                f'@font-face{{font-family:"{fam}";src:url("{uri}") format("woff2");font-weight:{weight};font-style:{style};}}'
            )
    return "\n".join(rules)


FONT_MAP = {
    "inter": '"Inter", "Segoe UI", system-ui, sans-serif',
    "serif": '"Source Serif 4", Georgia, Cambria, serif',
    "jakarta": '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif',
    "mono": '"JetBrains Mono", Consolas, monospace',
}


class PdfExporter(QObject):
    """Offline high-fidelity PDF generator using Qt6 Chromium WebEngine printToPdf."""

    def __init__(
        self,
        fonts_dir: Path,
        parent: QObject | None = None,
        trusted_hosts: Callable[[], set[str]] | None = None,
    ) -> None:
        super().__init__(parent)
        self._interceptor = OfflineRequestInterceptor(self, trusted_hosts)
        self._profile = QWebEngineProfile(self)  # off-the-record: nothing is written to disk
        self._profile.setUrlRequestInterceptor(self._interceptor)
        self.fonts_dir = fonts_dir
        self._active_pages: list[QWebEnginePage] = []

    def export_html_to_pdf(
        self,
        out_path: str,
        options: dict[str, Any],
        on_done: Callable[[bool, str], None],
    ) -> None:
        theme = options.get("theme", "light")
        is_dark = theme == "dark"
        margin_mm = max(8.0, min(35.0, float(options.get("marginMm", 16))))
        title = str(options.get("title") or "Documento Morbeus")
        html_body = str(options.get("htmlBody") or "")
        font_key = str(options.get("fontFamily") or "inter")
        body_font = FONT_MAP.get(font_key, FONT_MAP["inter"])
        show_header = bool(options.get("showHeader", True))
        show_footer = bool(options.get("showFooter", True))
        header_text = str(options.get("headerText") or title)
        footer_text = str(options.get("footerText") or "Morbeus Markdown Workspace")

        bg = "#0B0F17" if is_dark else "#FFFFFF"
        text = "#E5ECF6" if is_dark else "#1E293B"
        heading = "#F8FAFC" if is_dark else "#0F172A"
        meta = "#C8D4E6" if is_dark else "#475569"
        border = "#334155" if is_dark else "#CBD5E1"
        code_bg = "#182130" if is_dark else "#F1F5F9"
        accent = "#5EEAD4" if is_dark else "#0F766E"

        font_css = _build_embedded_fonts(self.fonts_dir)
        katex_css = QUrl.fromLocalFile(str((self.fonts_dir.parent / "vendor" / "katex.min.css").resolve())).toString()
        syntax = (
            {"kw": "#5EEAD4", "str": "#86EFAC", "num": "#7DD3FC", "fn": "#FDE68A", "cm": "#B0C0D6"}
            if is_dark
            else {"kw": "#0F766E", "str": "#166534", "num": "#0369A1", "fn": "#7C2D12", "cm": "#475569"}
        )
        warn = ("#3D2807", "#FDE68A") if is_dark else ("#FEF3C7", "#92400E")
        err = ("#45101F", "#FECDD3") if is_dark else ("#FFE4E6", "#9F1239")
        tip = ("#0D3326", "#86EFAC") if is_dark else ("#DCFCE7", "#166534")

        header_html = (
            f'<div class="pdf-hdr"><span>{html.escape(header_text)}</span>'
            f"<span>MORBEUS MARKDOWN WORKSPACE</span></div>"
            if show_header
            else ""
        )
        lang = str(options.get("language") or "en")
        footer_offline = {
            "en": "Offline local export",
            "de": "Lokaler Offline-Export",
            "it": "Esportazione locale offline",
        }.get(lang, "Offline local export")
        footer_html = (
            f'<div class="pdf-ftr"><span>{html.escape(footer_text)}</span>'
            f"<span>{footer_offline}</span></div>"
            if show_footer
            else ""
        )

        full_html = f"""<!doctype html>
<html lang="{html.escape(lang)}">
<head>
<meta charset="UTF-8" />
<title>{html.escape(title)}</title>
<link rel="stylesheet" href="{katex_css}" />
<style>
{font_css}
* {{ box-sizing: border-box; }}
html, body {{
  margin: 0; padding: 0;
  background: {bg}; color: {text};
  font-family: {body_font};
  font-size: 10.75pt; line-height: 1.72;
  -webkit-print-color-adjust: exact; print-color-adjust: exact;
}}
.pdf-hdr {{
  display: flex; justify-content: space-between;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 8pt; color: {meta};
  padding-bottom: 8px; margin-bottom: 18px;
  border-bottom: 1px solid {border};
}}
.pdf-ftr {{
  display: flex; justify-content: space-between;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 8pt; color: {meta};
  padding-top: 8px; margin-top: 24px;
  border-top: 1px solid {border};
}}
h1, h2, h3, h4, h5, h6 {{
  color: {heading}; font-weight: 700; letter-spacing: -0.02em; line-height: 1.22;
  margin-top: 1.45em; margin-bottom: 0.55em;
  break-after: avoid; page-break-after: avoid;
}}
h1 {{ font-size: 22pt; margin-top: 0; }}
h2 {{ font-size: 16.5pt; }}
h3 {{ font-size: 13pt; }}
p, ul, ol {{ margin: 0 0 0.9em; orphans: 3; widows: 3; }}
a {{ color: {accent}; text-decoration: underline; }}
blockquote {{
  margin: 1.2em 0; padding: 0.35em 0 0.35em 1.15em;
  border-left: 3px solid {accent}; color: {heading}; font-style: italic;
  break-inside: avoid; page-break-inside: avoid;
}}
pre {{
  background: {code_bg}; border: 1px solid {border}; border-radius: 7px;
  padding: 12px 14px; white-space: pre-wrap; word-break: break-word;
  font-family: "JetBrains Mono", Consolas, monospace; font-size: 8.8pt; line-height: 1.58;
  color: {heading}; break-inside: avoid; page-break-inside: avoid;
}}
code {{
  font-family: "JetBrains Mono", Consolas, monospace; font-size: 0.88em;
  background: {code_bg}; color: {heading}; padding: 0.1em 0.35em; border-radius: 4px;
}}
pre code {{ background: transparent; padding: 0; font-size: inherit; }}
.tok-k, .tok-kc, .tok-kd, .tok-kn, .tok-kr, .tok-kt, .tok-nt {{ color: {syntax["kw"]}; font-weight: 600; }}
.tok-s, .tok-s1, .tok-s2, .tok-sb, .tok-sd, .tok-se, .tok-si {{ color: {syntax["str"]}; }}
.tok-m, .tok-mi, .tok-mf, .tok-mh, .tok-nb, .tok-bp {{ color: {syntax["num"]}; }}
.tok-nf, .tok-nc, .tok-nd, .tok-na {{ color: {syntax["fn"]}; }}
.tok-c, .tok-c1, .tok-cm, .tok-cp {{ color: {syntax["cm"]}; font-style: italic; }}
blockquote.callout {{ font-style: normal; background: {code_bg}; padding: 0.7em 1.15em; }}
.callout-title {{ font-family: "JetBrains Mono", Consolas, monospace; font-size: 8pt; font-weight: 700; text-transform: uppercase; color: {accent}; margin-bottom: 0.3em; }}
blockquote p:last-child {{ margin-bottom: 0; }}
blockquote.callout-warning, .callout-warning .callout-title {{ background: {warn[0]}; color: {warn[1]}; border-color: {warn[1]}; }}
blockquote.callout-caution, .callout-caution .callout-title {{ background: {err[0]}; color: {err[1]}; border-color: {err[1]}; }}
blockquote.callout-tip, .callout-tip .callout-title {{ background: {tip[0]}; color: {tip[1]}; border-color: {tip[1]}; }}
.mermaid-wrap {{ margin: 1.2em 0; text-align: center; break-inside: avoid; page-break-inside: avoid; }}
.mermaid-wrap svg {{ max-width: 100%; height: auto; }}
.math.block {{ margin: 1.1em 0; text-align: center; break-inside: avoid; }}
.img-placeholder {{ color: {meta}; font-size: 9pt; font-style: italic; }}
table {{
  width: 100%; border-collapse: collapse; margin: 1.2em 0; font-size: 9.8pt;
  break-inside: avoid; page-break-inside: avoid;
}}
th, td {{ border: 1px solid {border}; padding: 7px 10px; text-align: left; vertical-align: top; }}
th {{ background: {code_bg}; color: {heading}; font-weight: 700; }}
tr {{ break-inside: avoid; page-break-inside: avoid; }}
hr {{ border: none; border-top: 1px solid {border}; margin: 1.6em 0; }}
img {{ max-width: 100%; height: auto; border-radius: 6px; break-inside: avoid; }}
ul.contains-task-list, ul.todo-print-list {{ list-style: none; padding-left: 0; }}
.todo-print-li {{ margin-bottom: 8px; break-inside: avoid; }}
.todo-print-item {{ display: flex; align-items: baseline; gap: 8px; }}
.todo-checkbox {{
  display: inline-flex; align-items: center; justify-content: center;
  width: 13px; height: 13px; border: 1.5px solid {accent}; border-radius: 3px;
  font-size: 9pt; line-height: 1; flex: none;
  color: {"#042F2E" if is_dark else "#FFFFFF"};
}}
.todo-checkbox.checked {{ background: {accent}; }}
.todo-note {{ color: {meta}; font-size: 9pt; margin-left: 21px; margin-top: 2px; }}
.todo-meta {{ font-family: "JetBrains Mono", Consolas, monospace; font-size: 8.5pt; color: {meta}; }}
.todo-badge {{
  font-family: "JetBrains Mono", Consolas, monospace; font-size: 7.5pt;
  text-transform: uppercase; padding: 1px 6px; border-radius: 999px;
  border: 1px solid {border}; color: {meta};
}}
</style>
</head>
<body>
  {header_html}
  <main>{html_body}</main>
  {footer_html}
</body>
</html>"""

        page = QWebEnginePage(self._profile, self)
        page.settings().setAttribute(QWebEngineSettings.WebAttribute.JavascriptEnabled, False)
        page.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls, True)
        page.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        self._active_pages.append(page)

        # A real file, because setHtml() refuses documents above 2 MB and cannot load local images.
        fd, tmp_name = tempfile.mkstemp(prefix="morbeus-pdf-", suffix=".html")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(full_html)

        layout = QPageLayout(
            QPageSize(QPageSize.PageSizeId.A4),
            QPageLayout.Orientation.Portrait,
            QMarginsF(margin_mm, margin_mm, margin_mm, margin_mm),
            QPageLayout.Unit.Millimeter,
        )

        def _cleanup() -> None:
            if page in self._active_pages:
                self._active_pages.remove(page)
            page.deleteLater()
            Path(tmp_name).unlink(missing_ok=True)

        def _on_pdf_finished(path: str, success: bool) -> None:
            _cleanup()
            on_done(success, path if success else f"could not write {path}")

        def _on_load_finished(ok: bool) -> None:
            if not ok:
                _cleanup()
                on_done(False, "PDF page could not be loaded")
                return
            page.pdfPrintingFinished.connect(_on_pdf_finished)
            page.printToPdf(out_path, layout)

        page.loadFinished.connect(_on_load_finished)
        page.load(QUrl.fromLocalFile(tmp_name))
