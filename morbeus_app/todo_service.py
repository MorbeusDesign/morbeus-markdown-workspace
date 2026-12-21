from __future__ import annotations

import hashlib
import html
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from .safety import load_yaml, read_document, split_frontmatter, write_document
from .storage import MetaStore, atomic_write_text, iso_now, resolve_unique_path, sanitize_filename, sha256_text


_TASK_RE = re.compile(r"^(\s*)([-*+])\s+\[([ xX])\]\s+(.+)$")
_NOTE_RE = re.compile(r"^\s{2,}>\s*(.+)$")
_PRIO_RE = re.compile(r"\s+\[(high|alta|low|bassa|normal)\]$", re.IGNORECASE)
_FENCE_RE = re.compile(r"^\s*(```|~~~)")


def _scan_body(body: str, file_path: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int | None]:
    """Split a checklist body into items and their exact source lines.

    Returns (items, blocks, h1_line). blocks[n] describes where items[n] lives, so
    a save can touch only checklist lines and leave every other line untouched.
    """
    lines = body.split("\n")
    items: list[dict[str, Any]] = []
    blocks: list[dict[str, Any]] = []
    h1_line: int | None = None
    in_fence = False
    i = 0
    while i < len(lines):
        ln = lines[i]
        if _FENCE_RE.match(ln):
            in_fence = not in_fence
        elif not in_fence:
            if h1_line is None and not items and re.match(r"^#\s+\S", ln):
                h1_line = i
            tm = _TASK_RE.match(ln)
            if tm:
                start = i
                text = tm.group(4).strip()
                priority = "normal"
                pm = _PRIO_RE.search(text)
                if pm:
                    p = pm.group(1).lower()
                    priority = "high" if p in ("high", "alta") else "low" if p in ("low", "bassa") else "normal"
                    text = text[: pm.start()].strip()
                note = ""
                nm = _NOTE_RE.match(lines[i + 1]) if i + 1 < len(lines) else None
                if nm:
                    note = nm.group(1).strip()
                    i += 1
                items.append(
                    {
                        "id": hashlib.sha1(f"{file_path}:{start}:{text}".encode("utf-8")).hexdigest()[:12],
                        "text": text,
                        "completed": tm.group(3).lower() == "x",
                        "priority": priority,
                        "note": note,
                    }
                )
                blocks.append(
                    {"start": start, "lines": lines[start : i + 1], "indent": tm.group(1), "bullet": tm.group(2)}
                )
        i += 1
    return items, blocks, h1_line


def _load_meta(raw_yaml: str | None) -> dict[str, Any]:
    if raw_yaml is None:
        return {}
    try:
        parsed = load_yaml(raw_yaml)
    except Exception:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def parse_todo_markdown(file_path: Path, raw: str, updated_iso: str) -> dict[str, Any]:
    raw_yaml, body = split_frontmatter(raw)
    meta = _load_meta(raw_yaml)
    items, _blocks, h1_line = _scan_body(body, file_path)

    title = file_path.stem
    if isinstance(meta.get("title"), str) and meta["title"].strip():
        title = meta["title"].strip()
    elif h1_line is not None:
        title = re.sub(r"^#\s+", "", body.split("\n")[h1_line]).strip()

    norm_path = str(file_path.resolve())
    return {
        "id": hashlib.sha1(norm_path.lower().encode("utf-8")).hexdigest()[:16],
        "filePath": norm_path,
        "title": title,
        "description": meta["description"].strip() if isinstance(meta.get("description"), str) else "",
        "archived": meta.get("archived") is True,
        "updatedAt": updated_iso,
        "items": items,
        "rev": sha256_text(raw),
    }


def _item_lines(item: dict[str, Any], indent: str = "", bullet: str = "-") -> list[str]:
    prio = item.get("priority") or "normal"
    text = " ".join(str(item.get("text", "")).split())
    out = [f"{indent}{bullet} [{'x' if item.get('completed') else ' '}] {text}{f' [{prio}]' if prio != 'normal' else ''}"]
    note = " ".join(str(item.get("note") or "").split())
    if note:
        out.append(f"{indent}  > {note}")
    return out


def update_todo_markdown(file_path: Path, raw: str, wanted: dict[str, Any]) -> str:
    """Apply checklist edits to an existing file, preserving everything that is not a checklist item."""
    raw_yaml, body = split_frontmatter(raw)
    before = parse_todo_markdown(file_path, raw, "")
    items, blocks, h1_line = _scan_body(body, file_path)
    known = {it["id"]: (it, blk) for it, blk in zip(items, blocks)}
    lines = body.split("\n")

    title = " ".join(str(wanted.get("title") or before["title"]).split())
    description = str(wanted.get("description") or "").strip()
    archived = bool(wanted.get("archived"))

    # Existing items keep the slots of the surviving ones, in the requested order.
    wanted_items = wanted.get("items", [])
    kept_ids = {it["id"] for it in wanted_items if it["id"] in known}
    slots = [blk for it, blk in zip(items, blocks) if it["id"] in kept_ids]
    chunks: list[list[str]] = [[] for _ in slots]
    leading: list[str] = []
    cursor = -1
    for it in wanted_items:
        if it["id"] in known:
            old, blk = known[it["id"]]
            cursor += 1
            same = all(old[k] == it.get(k, old[k]) for k in ("text", "completed", "priority", "note"))
            chunks[cursor].extend(blk["lines"] if same else _item_lines(it, blk["indent"], blk["bullet"]))
        elif cursor >= 0:
            chunks[cursor].extend(_item_lines(it, blocks[0]["indent"], blocks[0]["bullet"]))
        else:
            leading.extend(_item_lines(it))
    if slots and leading:
        chunks[0] = leading + chunks[0]

    slot_at = {blk["start"]: chunk for blk, chunk in zip(slots, chunks)}
    length_at = {blk["start"]: len(blk["lines"]) for blk in blocks}
    out: list[str] = []
    i = 0
    while i < len(lines):
        if i in length_at:
            out.extend(slot_at.get(i, []))
            i += length_at[i]
            continue
        line = lines[i]
        if i == h1_line and title != before["title"] and line.lstrip("# ").strip() == before["title"]:
            line = f"# {title}"
        elif before["description"] and description != before["description"] and line.strip() == before["description"]:
            line = description.replace("\n", " ")
        out.append(line)
        i += 1
    if not slots and leading:
        while out and not out[-1].strip():
            out.pop()
        out.extend(["", *leading, ""] if out else [*leading, ""])
    new_body = "\n".join(out)

    meta_changed = (title, description, archived) != (before["title"], before["description"], before["archived"])
    if not meta_changed:
        head = raw[: len(raw) - len(body)]
        return head + new_body
    meta = _load_meta(raw_yaml)
    if raw_yaml is not None and raw_yaml.strip() and not meta:
        raise ValueError("Invalid YAML frontmatter: fix it in the editor before changing the list details.")
    meta["title"] = title
    for key, value in (("description", description), ("archived", archived)):
        if value:
            meta[key] = value
        else:
            meta.pop(key, None)
    yaml_str = yaml.safe_dump(meta, sort_keys=False, allow_unicode=True).strip()
    return f"---\n{yaml_str}\n---\n{'' if raw_yaml is not None else chr(10)}{new_body}"


def serialize_todo_markdown(todo_list: dict[str, Any]) -> str:
    fm: dict[str, Any] = {"title": todo_list["title"]}
    if todo_list.get("description", "").strip():
        fm["description"] = todo_list["description"].strip()
    if todo_list.get("archived"):
        fm["archived"] = True

    lines = [
        "---",
        yaml.safe_dump(fm, sort_keys=False, allow_unicode=True).strip(),
        "---",
        "",
        f"# {todo_list['title']}",
        "",
    ]
    if todo_list.get("description", "").strip():
        lines.extend([todo_list["description"].strip(), ""])

    for item in todo_list.get("items", []):
        lines.extend(_item_lines(item))

    lines.append("")
    return "\n".join(lines)


class TodoService:
    def __init__(self, meta: MetaStore) -> None:
        self.meta = meta

    def get_todo_dir(self) -> Path:
        custom = self.meta.get_settings().get("todoDirectory")
        d = Path(custom) if custom else self.meta.get_default_todo_dir()
        d.mkdir(parents=True, exist_ok=True)
        return d

    def list_all(self) -> list[dict[str, Any]]:
        d = self.get_todo_dir()
        lists: list[dict[str, Any]] = []
        for entry in d.iterdir():
            if entry.is_file() and entry.suffix.lower() == ".md":
                try:
                    raw = read_document(entry)
                    mtime = datetime.fromtimestamp(entry.stat().st_mtime, tz=timezone.utc).isoformat()
                    lists.append(parse_todo_markdown(entry, raw, mtime))
                except OSError:
                    pass
        lists.sort(key=lambda item: (1 if item["archived"] else 0, item["updatedAt"]), reverse=False)
        lists.sort(key=lambda item: item["updatedAt"], reverse=True)
        lists.sort(key=lambda item: 1 if item["archived"] else 0)
        return lists

    def create_list(self, title: str, description: str = "") -> dict[str, Any]:
        d = self.get_todo_dir()
        clean_title = title.strip() or "Nuova lista"
        file_path = resolve_unique_path(d, f"{sanitize_filename(clean_title, 'lista-todo')}.md")
        doc = {"title": clean_title, "description": description.strip(), "items": []}
        raw = serialize_todo_markdown(doc)
        atomic_write_text(file_path, raw)
        return parse_todo_markdown(file_path, raw, iso_now())

    def owned_path(self, file_path: str) -> Path:
        """Only .md files directly inside the To-do folder can be written or deleted from this view."""
        p = Path(file_path).resolve()
        if p.parent != self.get_todo_dir().resolve() or p.suffix.lower() != ".md":
            raise PermissionError("File outside the To-do folder.")
        return p

    def save_list(self, todo_list: dict[str, Any]) -> dict[str, Any]:
        path = self.owned_path(todo_list["filePath"])
        raw = read_document(path)
        if todo_list.get("rev") != sha256_text(raw):
            raise RuntimeError("todo-changed-on-disk")
        updated = update_todo_markdown(path, raw, todo_list)
        write_document(path, updated)
        return parse_todo_markdown(path, updated, iso_now())

    @staticmethod
    def export_lists_markdown(lists: list[dict[str, Any]]) -> str:
        blocks = []
        for lst in lists:
            lines = [f"# {lst['title']}"]
            if lst.get("description", "").strip():
                lines.extend(["", lst["description"].strip()])
            lines.append("")
            for it in lst.get("items", []):
                mark = "x" if it.get("completed") else " "
                prio = f" [{it['priority']}]" if it.get("priority", "normal") != "normal" else ""
                lines.append(f"- [{mark}] {it['text']}{prio}")
                if it.get("note"):
                    lines.append(f"  > {it['note']}")
            blocks.append("\n".join(lines))
        return "\n\n---\n\n".join(blocks) + "\n"

    @staticmethod
    def export_lists_txt(lists: list[dict[str, Any]], lang: str = "en") -> str:
        note_label = {"en": "Note", "de": "Notiz", "it": "Nota"}.get(lang, "Note")
        blocks = []
        for lst in lists:
            lines = [lst["title"].upper(), "=" * min(48, len(lst["title"]))]
            if lst.get("description", "").strip():
                lines.append(lst["description"].strip())
            lines.append("")
            for it in lst.get("items", []):
                mark = "[x]" if it.get("completed") else "[ ]"
                prio = f" ({it['priority']})" if it.get("priority", "normal") != "normal" else ""
                lines.append(f"{mark} {it['text']}{prio}")
                if it.get("note"):
                    lines.append(f"    {note_label}: {it['note']}")
            blocks.append("\n".join(lines))
        return "\n\n----------------------------------------\n\n".join(blocks) + "\n"

    @staticmethod
    def export_lists_pdf_html(lists: list[dict[str, Any]], lang: str = "en") -> str:
        progress = {"en": "Progress", "de": "Fortschritt", "it": "Avanzamento"}.get(lang, "Progress")
        empty = {"en": "No tasks.", "de": "Keine Aufgaben.", "it": "Nessuna voce presente."}.get(lang, "No tasks.")
        sections = []
        for lst in lists:
            done = sum(1 for i in lst.get("items", []) if i.get("completed"))
            total = len(lst.get("items", []))
            items_html = []
            for it in lst.get("items", []):
                chk = "checked" if it.get("completed") else ""
                tick = "✓" if it.get("completed") else ""
                strike = "text-decoration:line-through;opacity:.68;" if it.get("completed") else ""
                badge = (
                    f' <span class="todo-badge">{html.escape(it["priority"])}</span>'
                    if it.get("priority", "normal") != "normal"
                    else ""
                )
                note = (
                    f'<div class="todo-note">{html.escape(it["note"])}</div>'
                    if it.get("note")
                    else ""
                )
                items_html.append(
                    f'<li class="todo-print-li"><div class="todo-print-item">'
                    f'<span class="todo-checkbox {chk}">{tick}</span>'
                    f'<span style="{strike}">{html.escape(it["text"])}</span>{badge}'
                    f"</div>{note}</li>"
                )
            desc_html = f"<p>{html.escape(lst['description'])}</p>" if lst.get("description") else ""
            sections.append(
                f"<section style=\"margin-bottom:24px;\">"
                f"<h1>{html.escape(lst['title'])}</h1>{desc_html}"
                f"<p class=\"todo-meta\">{progress}: {done}/{total}</p>"
                f"<ul class=\"todo-print-list\">{''.join(items_html) or f'<li>{empty}</li>'}</ul>"
                f"</section>"
            )
        return "<hr />".join(sections)
