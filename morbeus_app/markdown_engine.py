from __future__ import annotations

import html
import re
import unicodedata
from pathlib import Path
from typing import Any

import yaml
from markdown_it import MarkdownIt
from mdit_py_plugins.dollarmath import dollarmath_plugin
from mdit_py_plugins.footnote import footnote_plugin
from mdit_py_plugins.front_matter import front_matter_plugin
from mdit_py_plugins.tasklists import tasklists_plugin
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import TextLexer, get_lexer_by_name, guess_lexer

from .safety import load_yaml, resolve_local_ref, split_frontmatter, to_json_safe


def _slugify(text: str) -> str:
    norm = unicodedata.normalize("NFD", text.lower())
    no_accents = "".join(ch for ch in norm if unicodedata.category(ch) != "Mn")
    slug = re.sub(r"[^a-z0-9\s-]", "", no_accents).strip()
    slug = re.sub(r"\s+", "-", slug)
    return slug or "section"


def _highlight_code(code: str, lang: str, _attrs: str) -> str:
    clean_lang = lang.strip().lower()
    if clean_lang == "mermaid":
        escaped = html.escape(code.strip())
        return f'<div class="mermaid-wrap"><div class="mermaid">{escaped}</div></div>'

    try:
        lexer = get_lexer_by_name(clean_lang) if clean_lang else guess_lexer(code)
    except Exception:
        lexer = TextLexer()

    formatter = HtmlFormatter(nowrap=True, classprefix="tok-")
    highlighted = highlight(code, lexer, formatter)
    label = html.escape(clean_lang or getattr(lexer, "name", "text").lower())
    return f'<pre data-lang="{label}"><code class="language-{label} pygments">{highlighted}</code></pre>'


IMAGE_MSGS = {
    "en": {"remote": "Remote image not loaded (offline)", "missing": "Image not found"},
    "de": {"remote": "Externes Bild nicht geladen (offline)", "missing": "Bild nicht gefunden"},
    "it": {"remote": "Immagine remota non caricata (offline)", "missing": "Immagine non trovata"},
}


def _render_preview_image(self: Any, tokens: Any, idx: int, options: Any, env: Any) -> str:
    """Resolve local images against the document folder; never emit a URL that leaves the machine."""
    token = tokens[idx]
    src = str(token.attrGet("src") or "")
    alt = self.renderInlineAsText(token.children or [], options, env)
    title = token.attrGet("title")
    title_attr = f' title="{html.escape(str(title))}"' if title else ""
    if src.lower().startswith("data:image/"):
        return f'<img src="{html.escape(src)}" alt="{html.escape(alt)}"{title_attr} />'
    target = resolve_local_ref(src, env.get("base_dir"))
    if target is not None and target.is_absolute() and target.is_file():
        return f'<img src="{html.escape(target.as_uri())}" alt="{html.escape(alt)}"{title_attr} />'
    msgs = IMAGE_MSGS.get(env.get("lang", "en"), IMAGE_MSGS["en"])
    reason = msgs["missing"] if target is not None or env.get("base_dir") is None and "//" not in src else msgs["remote"]
    return (
        f'<span class="img-placeholder" role="img" aria-label="{html.escape(alt or src)}">'
        f"{html.escape(reason)}: {html.escape(alt or src)}</span>"
    )


def _render_preview_fence(self: Any, tokens: Any, idx: int, options: Any, env: Any) -> str:
    token = tokens[idx]
    lang = token.info.strip().split(maxsplit=1)[0] if token.info.strip() else ""
    rendered = _highlight_code(token.content, lang, "")
    return re.sub(r"^<(\w+)", lambda m: f"<{m.group(1)}{self.renderAttrs(token)}", rendered, count=1) + "\n"


def _render_preview_math_block(self: Any, tokens: Any, idx: int, options: Any, env: Any) -> str:
    token = tokens[idx]
    return f'<div class="math block"{self.renderAttrs(token)}>{html.escape(token.content.strip())}</div>\n'


def _create_preview_md() -> MarkdownIt:
    md = (
        MarkdownIt("gfm-like", {"html": False, "linkify": True, "typographer": True, "highlight": _highlight_code})
        .use(front_matter_plugin)
        .use(tasklists_plugin, enabled=True)
        .use(footnote_plugin)
        .use(dollarmath_plugin, allow_labels=False, allow_space=False, allow_digits=False, double_inline=True)
    )
    md.enable(["table", "strikethrough"])
    md.add_render_rule("image", _render_preview_image)
    md.add_render_rule("fence", _render_preview_fence)
    md.add_render_rule("math_block", _render_preview_math_block)
    return md


def _create_clean_md() -> MarkdownIt:
    md = (
        MarkdownIt("gfm-like", {"html": False, "linkify": True, "typographer": False})
        .use(front_matter_plugin)
        .use(tasklists_plugin, enabled=False)
        .use(footnote_plugin)
        .use(dollarmath_plugin, allow_labels=False, allow_space=False, allow_digits=False, double_inline=True)
    )
    md.enable(["table", "strikethrough"])
    return md


_PREVIEW_MD = _create_preview_md()
_CLEAN_MD = _create_clean_md()

BLOCK_OPEN_TOKENS = {
    "heading_open",
    "paragraph_open",
    "blockquote_open",
    "bullet_list_open",
    "ordered_list_open",
    "list_item_open",
    "table_open",
    "tr_open",
    "hr",
    "fence",
    "code_block",
    "math_block",
}


CALLOUT_LABELS: dict[str, dict[str, str]] = {
    "en": {"NOTE": "Note", "TIP": "Tip", "IMPORTANT": "Important", "WARNING": "Warning", "CAUTION": "Caution"},
    "de": {"NOTE": "Hinweis", "TIP": "Tipp", "IMPORTANT": "Wichtig", "WARNING": "Warnung", "CAUTION": "Achtung"},
    "it": {"NOTE": "Nota", "TIP": "Suggerimento", "IMPORTANT": "Importante", "WARNING": "Attenzione", "CAUTION": "Avviso"},
}

LINT_MSGS: dict[str, dict[str, str]] = {
    "en": {
        "missing_fm": "No YAML frontmatter (you can add it from the Inspector).",
        "invalid_yaml": "Invalid YAML frontmatter: {err}",
        "heading_jump": "Heading hierarchy jump: H{prev} → H{lvl} (\"{title}\").",
        "missing_alt": "Image missing alt text: {src}",
        "missing_img": "Local image not found on disk: {src}",
        "missing_link": "Local link not found on disk: {href}",
    },
    "de": {
        "missing_fm": "Kein YAML-Frontmatter vorhanden (über den Inspector hinzufügbar).",
        "invalid_yaml": "Ungültiges YAML-Frontmatter: {err}",
        "heading_jump": "Überschriftensprung: H{prev} → H{lvl} („{title}“).",
        "missing_alt": "Bild ohne Alternativtext (alt): {src}",
        "missing_img": "Lokales Bild nicht auf Festplatte gefunden: {src}",
        "missing_link": "Lokaler Link nicht auf Festplatte gefunden: {href}",
    },
    "it": {
        "missing_fm": "Nessun frontmatter YAML (puoi aggiungerlo dall'Inspector).",
        "invalid_yaml": "Frontmatter YAML non valido: {err}",
        "heading_jump": "Salto gerarchia heading: H{prev} → H{lvl} («{title}»).",
        "missing_alt": "Immagine priva di testo alternativo (alt): {src}",
        "missing_img": "Immagine locale mancante su disco: {src}",
        "missing_link": "Link locale non trovato su disco: {href}",
    },
}


def _apply_callouts(rendered_html: str, lang: str) -> str:
    """Transform GitHub-style callout blockquotes: > [!NOTE], [!TIP], [!WARNING], [!IMPORTANT], [!CAUTION]."""
    labels = CALLOUT_LABELS.get(lang, CALLOUT_LABELS["en"])

    def _callout_sub(match: re.Match[str]) -> str:
        kind = match.group(3).upper()
        return (
            f'<blockquote{match.group(1) or ""} class="callout callout-{kind.lower()}">'
            f'<div class="callout-title">{labels.get(kind, kind)}</div><p{match.group(2) or ""}>'
        )

    return re.sub(
        r"<blockquote([^>]*)>\s*<p([^>]*)>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*/?>|\n)?",
        _callout_sub,
        rendered_html,
        flags=re.IGNORECASE,
    )


def render_markdown_preview(markdown_text: str, lang: str = "en", file_path: str | None = None) -> dict[str, Any]:
    tokens = _PREVIEW_MD.parse(markdown_text)
    headings: list[dict[str, Any]] = []
    slug_counts: dict[str, int] = {}

    for idx, tok in enumerate(tokens):
        if tok.map and tok.type in BLOCK_OPEN_TOKENS:
            start_line = tok.map[0] + 1
            end_line = max(start_line, tok.map[1])
            tok.attrSet("data-line", str(start_line))
            tok.attrSet("data-line-end", str(end_line))

        if tok.type == "heading_open" and idx + 1 < len(tokens):
            level = int(tok.tag[1]) if tok.tag.startswith("h") and tok.tag[1:].isdigit() else 1
            inline_tok = tokens[idx + 1]
            text = inline_tok.content.strip()
            base_slug = _slugify(text)
            count = slug_counts.get(base_slug, 0)
            slug_counts[base_slug] = count + 1
            hid = base_slug if count == 0 else f"{base_slug}-{count}"
            tok.attrSet("id", hid)
            line_num = (tok.map[0] + 1) if tok.map else 1
            headings.append({"level": level, "text": text, "line": line_num, "id": hid})

    env = {"base_dir": Path(file_path).parent if file_path else None, "lang": lang}
    rendered_html = _apply_callouts(_PREVIEW_MD.renderer.render(tokens, _PREVIEW_MD.options, env), lang)
    return {"html": rendered_html, "headings": headings}


def parse_frontmatter(markdown_text: str) -> dict[str, Any]:
    empty = {"title": "", "slug": "", "date": "", "tags": [], "excerpt": "", "extra": {}}
    raw_yaml, body = split_frontmatter(markdown_text)
    if raw_yaml is None:
        return {
            "hasFrontmatter": False,
            "valid": True,
            "error": None,
            "body": markdown_text,
            "fields": empty,
        }

    try:
        parsed = load_yaml(raw_yaml)
        if parsed is not None and not isinstance(parsed, dict):
            return {
                "hasFrontmatter": True,
                "valid": False,
                "error": "key/value map expected",
                "body": body,
                "fields": empty,
            }
        obj = parsed or {}
        known = {"title", "slug", "date", "tags", "excerpt"}
        extra = to_json_safe({k: v for k, v in obj.items() if k not in known})
        raw_tags = obj.get("tags", [])
        if isinstance(raw_tags, list):
            tags = [str(t).strip() for t in raw_tags if str(t).strip()]
        elif isinstance(raw_tags, str):
            tags = [t.strip() for t in raw_tags.split(",") if t.strip()]
        else:
            tags = []

        date_val = obj.get("date", "")
        date_str = date_val.isoformat()[:10] if hasattr(date_val, "isoformat") else str(date_val or "")

        return {
            "hasFrontmatter": True,
            "valid": True,
            "error": None,
            "body": body,
            "fields": {
                "title": str(obj.get("title") or ""),
                "slug": str(obj.get("slug") or ""),
                "date": date_str,
                "tags": tags,
                "excerpt": str(obj.get("excerpt") or ""),
                "extra": extra,
            },
        }
    except Exception as exc:
        return {
            "hasFrontmatter": True,
            "valid": False,
            "error": str(exc),
            "body": body,
            "fields": empty,
        }


def apply_frontmatter(markdown_text: str, fields: dict[str, Any]) -> str:
    """Update the inspector fields only: other keys keep their order, type and value."""
    parsed = parse_frontmatter(markdown_text)
    if not parsed["valid"]:
        raise ValueError(f"Invalid YAML frontmatter: {parsed['error']}")
    raw_yaml, _ = split_frontmatter(markdown_text)
    meta: dict[Any, Any] = dict(load_yaml(raw_yaml) or {}) if raw_yaml is not None else {}

    values: dict[str, Any] = {k: str(fields.get(k) or "").strip() for k in ("title", "slug", "date", "excerpt")}
    values["tags"] = [str(t).strip() for t in (fields.get("tags") or []) if str(t).strip()]
    for key in ("title", "slug", "date", "tags", "excerpt"):
        if values[key] == parsed["fields"][key]:
            continue
        if values[key]:
            meta[key] = values[key]
        else:
            meta.pop(key, None)

    body = parsed["body"].lstrip("\r\n")
    if not meta:
        return body
    yaml_str = yaml.safe_dump(meta, sort_keys=False, allow_unicode=True).strip()
    return f"---\n{yaml_str}\n---\n\n{body}"


def strip_frontmatter(markdown_text: str) -> str:
    raw_yaml, body = split_frontmatter(markdown_text)
    return markdown_text if raw_yaml is None else body.lstrip("\r\n")


def lint_markdown_document(markdown_text: str, file_path: str | None, lang: str = "en") -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    msgs = LINT_MSGS.get(lang, LINT_MSGS["en"])
    fm = parse_frontmatter(markdown_text)
    if not fm["hasFrontmatter"]:
        issues.append(
            {
                "id": "missing-fm",
                "code": "missing-frontmatter",
                "severity": "info",
                "line": 1,
                "message": msgs["missing_fm"],
            }
        )
    elif not fm["valid"]:
        issues.append(
            {
                "id": "invalid-yaml",
                "code": "invalid-yaml",
                "severity": "error",
                "line": 1,
                "message": msgs["invalid_yaml"].format(err=fm["error"]),
            }
        )

    lines = markdown_text.splitlines()
    in_fence = False
    in_fm = False
    prev_level = 0
    base_dir = Path(file_path).parent if file_path else None

    for idx, line in enumerate(lines, start=1):
        if idx == 1 and line.strip() == "---":
            in_fm = True
            continue
        if in_fm:
            if line.strip() == "---":
                in_fm = False
            continue

        if re.match(r"^\s*(```|~~~)", line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue

        hm = re.match(r"^(#{1,6})\s+(.+)$", line)
        if hm:
            lvl = len(hm.group(1))
            if prev_level > 0 and lvl > prev_level + 1:
                issues.append(
                    {
                        "id": f"hjump-{idx}",
                        "code": "heading-jump",
                        "severity": "warning",
                        "line": idx,
                        "message": msgs["heading_jump"].format(prev=prev_level, lvl=lvl, title=hm.group(2).strip()[:42]),
                    }
                )
            prev_level = lvl

        for im in re.finditer(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)", line):
            alt = im.group(1).strip()
            src = im.group(2).strip()
            if not alt:
                issues.append(
                    {
                        "id": f"alt-{idx}-{src}",
                        "code": "missing-alt",
                        "severity": "warning",
                        "line": idx,
                        "message": msgs["missing_alt"].format(src=src),
                    }
                )
            if base_dir:
                target = resolve_local_ref(src, base_dir)
                if target is not None and not target.exists():
                    issues.append(
                        {
                            "id": f"img-{idx}-{src}",
                            "code": "broken-local-ref",
                            "severity": "error",
                            "line": idx,
                            "message": msgs["missing_img"].format(src=src),
                        }
                    )

        for lm in re.finditer(r"(?<!!)\[([^\]]+)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)", line):
            href = lm.group(2).strip()
            if base_dir:
                target = resolve_local_ref(href, base_dir)
                if target is not None and not target.exists():
                    issues.append(
                        {
                            "id": f"lnk-{idx}-{href}",
                            "code": "broken-local-ref",
                            "severity": "error",
                            "line": idx,
                            "message": msgs["missing_link"].format(href=href),
                        }
                    )

    return issues


def convert_txt_to_markdown(raw_text: str, opts: dict[str, bool]) -> str:
    if not raw_text.strip():
        return ""

    normalized = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t]+$", "", ln) for ln in normalized.split("\n")]
    out: list[str] = []
    has_h1 = False
    i = 0

    def autolink(s: str) -> str:
        if not opts.get("autoLinkUrls", True):
            return s
        return re.sub(r"(^|[\s(])((https?://[^\s)<>]+))", r"\1[\2](\2)", s)

    def table_cells(ln: str) -> list[str] | None:
        if "\t" in ln:
            cells = [c.strip() for c in re.split(r"\t+", ln) if c.strip()]
            if len(cells) >= 2:
                return cells
        if "|" in ln:
            cells = [c.strip() for c in ln.strip("|").split("|")]
            if len(cells) >= 2 and any(cells):
                return cells
        ms = [c.strip() for c in re.split(r"\s{3,}", ln.strip()) if c.strip()]
        if 2 <= len(ms) <= 6 and len(ln) < 140:
            return ms
        return None

    def is_code_line(ln: str) -> bool:
        if re.match(r"^( {4}|\t)\S", ln):
            return True
        if re.match(
            r"^\s*(\$|>\s*npm|>\s*pip|def |class |import |from |const |let |function |SELECT |</?[a-z]+[^>]*>)",
            ln,
            re.IGNORECASE,
        ):
            return True
        return False

    while i < len(lines):
        ln = lines[i]
        trimmed = ln.strip()
        if not trimmed:
            if out and out[-1] != "":
                out.append("")
            i += 1
            continue

        if opts.get("detectSeparators", True) and re.match(r"^([-*_=—])\1{2,}$", trimmed):
            out.extend(["---", ""])
            i += 1
            continue

        if opts.get("detectHeadings", True) and i + 1 < len(lines):
            nxt = lines[i + 1].strip()
            if re.match(r"^={3,}$", nxt):
                out.extend([f"# {trimmed}", ""])
                has_h1 = True
                i += 2
                continue
            if re.match(r"^-{3,}$", nxt):
                out.extend([f"## {trimmed}", ""])
                i += 2
                continue

        if opts.get("detectCodeBlocks", True) and is_code_line(ln):
            code_lines: list[str] = []
            j = i
            while j < len(lines) and (is_code_line(lines[j]) or not lines[j].strip()):
                code_lines.append(lines[j])
                j += 1
            while code_lines and not code_lines[-1].strip():
                code_lines.pop()
                j -= 1
            if len(code_lines) >= 2 or re.match(r"^( {4}|\t)", ln):
                indents = [len(re.match(r"^[ \t]*", cl).group(0)) for cl in code_lines if cl.strip()]  # type: ignore[union-attr]
                min_ind = min(indents) if indents else 0
                dedented = [cl[min_ind:] if len(cl) >= min_ind else cl for cl in code_lines]
                out.extend(["```", *dedented, "```", ""])
                i = j
                continue

        if opts.get("detectTables", True):
            first = table_cells(ln)
            if first and i + 1 < len(lines):
                rows = [first]
                j = i + 1
                while j < len(lines) and lines[j].strip():
                    c = table_cells(lines[j])
                    if not c or abs(len(c) - len(first)) > 1:
                        break
                    rows.append(c)
                    j += 1
                if len(rows) >= 2:
                    cols = len(first)
                    def fmt(r: list[str]) -> str:
                        padded = (r + [""] * cols)[:cols]
                        return "| " + " | ".join(padded) + " |"
                    out.append(fmt(rows[0]))
                    out.append("| " + " | ".join(["---"] * cols) + " |")
                    for r in rows[1:]:
                        out.append(fmt(r))
                    out.append("")
                    i = j
                    continue

        if opts.get("detectLists", True):
            bm = re.match(r"^(\s*)([-*•▪◦‣–—])\s+(.+)$", ln)
            if bm:
                ind = "  " if len(bm.group(1)) >= 2 else ""
                out.append(f"{ind}- {autolink(bm.group(3).strip())}")
                i += 1
                continue
            nm = re.match(r"^(\s*)(\d+)[.)]\s+(.+)$", ln)
            if nm:
                ind = "  " if len(nm.group(1)) >= 2 else ""
                out.append(f"{ind}{nm.group(2)}. {autolink(nm.group(3).strip())}")
                i += 1
                continue

        if opts.get("detectQuotes", True):
            if trimmed.startswith(">"):
                out.append(f"> {autolink(trimmed.lstrip('>').strip())}")
                i += 1
                continue
            if trimmed.startswith("«") and trimmed.endswith("»"):
                out.append(f"> {autolink(trimmed[1:-1].strip())}")
                i += 1
                continue

        if opts.get("detectHeadings", True):
            prev_blank = i == 0 or not lines[i - 1].strip()
            next_blank = i + 1 >= len(lines) or not lines[i + 1].strip()
            is_caps = (
                3 <= len(trimmed) <= 72
                and any(ch.isalpha() for ch in trimmed)
                and trimmed == trimmed.upper()
            )
            if is_caps and prev_blank:
                tc = trimmed[0] + trimmed[1:].lower()
                out.extend([f"{'#' if not has_h1 else '##'} {tc}", ""])
                has_h1 = True
                i += 1
                continue
            if prev_blank and next_blank and len(trimmed) <= 70 and not re.search(r"[.,;:!?]$", trimmed):
                if not has_h1 and i <= 2:
                    out.extend([f"# {trimmed}", ""])
                    has_h1 = True
                elif re.match(r"^\d+\.\d+\s+", trimmed):
                    out.extend([f"### {trimmed}", ""])
                else:
                    out.extend([f"## {trimmed}", ""])
                i += 1
                continue

        para = [trimmed]
        j = i + 1
        while j < len(lines) and lines[j].strip():
            nxt = lines[j]
            if (
                (opts.get("detectLists", True) and re.match(r"^(\s*)([-*•▪◦‣–—]|\d+[.)])\s+", nxt))
                or (opts.get("detectSeparators", True) and re.match(r"^([-*_=—])\1{2,}$", nxt.strip()))
                or (opts.get("detectQuotes", True) and nxt.strip().startswith(">"))
            ):
                break
            para.append(nxt.strip())
            j += 1

        joined = re.sub(r"\s{2,}", " ", " ".join(para)) if opts.get("unwrapHardLines", True) else "  \n".join(para)
        out.extend([autolink(joined), ""])
        i = j

    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip() + "\n"


def export_markdown_text(markdown_text: str, include_frontmatter: bool, normalize_spacing: bool) -> str:
    out = markdown_text if include_frontmatter else strip_frontmatter(markdown_text)
    if normalize_spacing:
        out = out.replace("\r\n", "\n")
        out = re.sub(r"[ \t]+$", "", out, flags=re.MULTILINE)
        out = re.sub(r"\n{3,}", "\n\n", out).strip() + "\n"
    return out


def export_html_document(
    markdown_text: str,
    mode: str,
    style: str,
    external_noopener: bool,
    title: str = "Morbeus Markdown Document",
    lang: str = "en",
) -> str:
    fragment = _apply_callouts(_CLEAN_MD.render(markdown_text), lang).strip()
    if external_noopener:
        fragment = re.sub(
            r'<a\s+href="(https?://[^"]+)"(?![^>]*rel=)',
            r'<a href="\1" rel="noopener noreferrer"',
            fragment,
        )

    if mode == "fragment":
        return fragment

    if style == "minimal":
        css = (
            ":root{color-scheme:light dark}"
            "body{max-width:820px;margin:2.5rem auto;padding:0 1.25rem;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;line-height:1.72}"
            "h1,h2,h3,h4{line-height:1.22;margin-top:1.5em}"
            "pre{padding:1rem;overflow-x:auto;border-radius:8px;background:rgba(127,127,127,.12)}"
            "code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.9em}"
            "blockquote{margin:1.25rem 0;padding-left:1rem;border-left:3px solid currentColor}"
            "table{width:100%;border-collapse:collapse;margin:1.25rem 0}"
            "th,td{border:1px solid rgba(127,127,127,.35);padding:.55rem .8rem;text-align:left}"
            "img,svg{max-width:100%;height:auto}"
            ".callout-title{font-weight:700}.math.block{overflow-x:auto;text-align:center;margin:1.25rem 0}"
        )
    else:
        is_dark = style == "morbeus-dark"
        bg = "#0b0f17" if is_dark else "#f8fafc"
        surf = "#111722" if is_dark else "#ffffff"
        code_bg = "#182130" if is_dark else "#f1f5f9"
        border = "#334155" if is_dark else "#e2e8f0"
        heading = "#f8fafc" if is_dark else "#0f172a"
        body_c = "#e5ecf6" if is_dark else "#334155"
        accent = "#5eead4" if is_dark else "#0f766e"
        css = (
            f":root{{color-scheme:{'dark' if is_dark else 'light'}}}"
            "*{box-sizing:border-box}"
            f"body{{margin:0;padding:clamp(1.5rem,4vw,3rem) clamp(1rem,3vw,2rem);background:{bg};color:{body_c};font-family:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;font-size:1.0625rem;line-height:1.72}}"
            f"article{{max-width:860px;margin:0 auto;background:{surf};border:1px solid {border};border-radius:14px;padding:clamp(1.5rem,4vw,3rem)}}"
            f"h1,h2,h3,h4,h5,h6{{color:{heading};font-weight:650;letter-spacing:-0.02em;line-height:1.22;margin:1.5em 0 .55em}}"
            "h1{font-size:2.25rem;margin-top:0}h2{font-size:1.65rem}h3{font-size:1.3rem}"
            f"a{{color:{accent};text-decoration:underline;text-underline-offset:.22em}}"
            f"blockquote{{margin:1.4rem 0;padding:.25rem 0 .25rem 1.25rem;border-left:3px solid {accent};color:{heading};font-style:italic}}"
            f"pre{{background:{code_bg};border:1px solid {border};border-radius:10px;padding:1.1rem 1.25rem;overflow-x:auto;color:{heading};font-family:'JetBrains Mono',Consolas,monospace;font-size:.9rem;line-height:1.6}}"
            f"code{{background:{code_bg};color:{heading};padding:.12em .38em;border-radius:4px;font-family:'JetBrains Mono',Consolas,monospace;font-size:.88em}}"
            "pre code{background:transparent;padding:0;font-size:inherit}"
            f"table{{width:100%;border-collapse:collapse;margin:1.4rem 0}}th,td{{border:1px solid {border};padding:.65rem .85rem;text-align:left}}th{{background:{code_bg};color:{heading}}}"
            f"hr{{border:none;border-top:1px solid {border};margin:2rem 0}}img,svg{{max-width:100%;height:auto}}img{{border-radius:8px}}"
            f".callout{{font-style:normal;background:{code_bg};border-radius:0 10px 10px 0;padding:.8rem 1.25rem}}.callout-title{{font-weight:700;color:{accent};font-size:.85em}}"
            ".math.block{overflow-x:auto;text-align:center;margin:1.4rem 0}"
        )

    safe_title = html.escape(title)
    return (
        f"<!DOCTYPE html>\n<html lang=\"{html.escape(lang)}\">\n<head>\n  <meta charset=\"UTF-8\" />\n"
        f"  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n"
        f"  <title>{safe_title}</title>\n  <style>{css}</style>\n</head>\n<body>\n"
        f"  <article>\n{fragment}\n  </article>\n</body>\n</html>\n"
    )
