from __future__ import annotations

import hashlib
import html
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from .storage import MetaStore, atomic_write_text, iso_now, resolve_unique_path, sanitize_filename


def parse_todo_markdown(file_path: Path, raw: str, updated_iso: str) -> dict[str, Any]:
    title = file_path.stem
    description = ""
    archived = False
    body = raw

    fm_match = re.match(r"^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)", raw)
    if fm_match:
        try:
            parsed = yaml.safe_load(fm_match.group(1))
            if isinstance(parsed, dict):
                if isinstance(parsed.get("title"), str) and parsed["title"].strip():
                    title = parsed["title"].strip()
                if isinstance(parsed.get("description"), str):
                    description = parsed["description"].strip()
                if isinstance(parsed.get("archived"), bool):
                    archived = parsed["archived"]
        except Exception:
            pass
        body = raw[fm_match.end():]

    lines = body.splitlines()
    items: list[dict[str, Any]] = []
    i = 0
    while i < len(lines):
        ln = lines[i]
        if not fm_match and re.match(r"^#\s+(.+)$", ln) and not items:
            title = re.sub(r"^#\s+", "", ln).strip()
            i += 1
            continue

        tm = re.match(r"^\s*[-*]\s+\[([ xX])\]\s+(.+)$", ln)
        if tm:
            completed = tm.group(1).lower() == "x"
            text = tm.group(2).strip()
            priority = "normal"

            pm = re.search(r"\s+\[(high|alta|low|bassa|normal)\]$", text, re.IGNORECASE)
            if pm:
                p = pm.group(1).lower()
                priority = "high" if p in ("high", "alta") else "low" if p in ("low", "bassa") else "normal"
                text = text[: pm.start()].strip()

            note = ""
            if i + 1 < len(lines):
                nm = re.match(r"^\s{2,}>\s*(.+)$", lines[i + 1])
                if nm:
                    note = nm.group(1).strip()
                    i += 1

            item_id = hashlib.sha1(f"{file_path}:{i}:{text}".encode("utf-8")).hexdigest()[:12]
            items.append(
                {
                    "id": item_id,
                    "text": text,
                    "completed": completed,
                    "priority": priority,
                    "note": note,
                }
            )
        i += 1

    norm_path = str(file_path.resolve())
    list_id = hashlib.sha1(norm_path.lower().encode("utf-8")).hexdigest()[:16]
    return {
        "id": list_id,
        "filePath": norm_path,
        "title": title,
        "description": description,
        "archived": archived,
        "updatedAt": updated_iso,
        "items": items,
    }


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
        mark = "x" if item.get("completed") else " "
        prio = item.get("priority", "normal")
        prio_tag = f" [{prio}]" if prio != "normal" else ""
        lines.append(f"- [{mark}] {str(item.get('text', '')).strip()}{prio_tag}")
        note = str(item.get("note") or "").strip()
        if note:
            lines.append(f"  > {note.replace(chr(10), ' ')}")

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
                    raw = entry.read_text(encoding="utf-8", errors="replace")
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
        doc = {
            "id": hashlib.sha1(str(file_path.resolve()).lower().encode("utf-8")).hexdigest()[:16],
            "filePath": str(file_path.resolve()),
            "title": clean_title,
            "description": description.strip(),
            "archived": False,
            "updatedAt": iso_now(),
            "items": [],
        }
        atomic_write_text(file_path, serialize_todo_markdown(doc))
        return doc

    def save_list(self, todo_list: dict[str, Any]) -> dict[str, Any]:
        updated = {**todo_list, "updatedAt": iso_now()}
        atomic_write_text(Path(updated["filePath"]), serialize_todo_markdown(updated))
        return updated

    def delete_list(self, file_path: str) -> None:
        Path(file_path).unlink(missing_ok=True)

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
    def export_lists_txt(lists: list[dict[str, Any]]) -> str:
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
                    lines.append(f"    Nota: {it['note']}")
            blocks.append("\n".join(lines))
        return "\n\n----------------------------------------\n\n".join(blocks) + "\n"

    @staticmethod
    def export_lists_pdf_html(lists: list[dict[str, Any]]) -> str:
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
                f"<p class=\"todo-meta\">Avanzamento: {done}/{total}</p>"
                f"<ul class=\"todo-print-list\">{''.join(items_html) or '<li>Nessuna voce presente.</li>'}</ul>"
                f"</section>"
            )
        return "<hr />".join(sections)
