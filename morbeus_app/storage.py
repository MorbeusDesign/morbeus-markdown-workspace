from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import shutil
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .safety import copy_mode, load_yaml, read_document, split_frontmatter

IGNORED_DIRS = {".git", "node_modules", ".morbeus", ".obsidian", ".vscode", ".venv", "__pycache__"}
MD_EXTENSIONS = {".md", ".markdown"}

DEFAULT_SETTINGS: dict[str, Any] = {
    "language": "en",                # en (default) | de | it
    "theme": "dark",
    "fontFamily": "inter",           # inter | serif | jakarta | mono
    "widthMode": "full",             # reading | wide | full
    "editorLayout": "split",         # editor | split | preview | focus
    "uiScale": 100,                  # 90..150 global interface scale
    "editorZoom": 100,               # 75..220
    "previewZoom": 100,              # 75..220
    "zoomLinked": True,
    "splitRatio": 50,                # 20..80
    "outlineOpen": False,
    "brandName": "Morbeus Markdown Workspace",
    "customLogoPath": None,
    "reopenFiles": False,            # False: start from the example document
    "openFiles": [],                 # tabs open at the last close, used when reopenFiles is on
    "activeFile": None,
    "autosaveEnabled": True,
    "autosaveDelayMs": 1000,
    "scrollSyncEnabled": True,
    "lineNumbers": False,
    "metadataMode": "appData",       # appData | workspaceDotDir
    "historyRetentionCount": 50,
    "historyThrottleSec": 180,
    "todoDirectory": None,
}


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_filename(raw: str, fallback: str = "nuovo-documento") -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", raw.strip())
    cleaned = re.sub(r"\s+", " ", cleaned).rstrip(".").strip()
    return cleaned or fallback


def resolve_unique_path(dest_dir: Path, filename: str) -> Path:
    stem = Path(filename).stem
    suffix = Path(filename).suffix
    candidate = dest_dir / filename
    counter = 1
    while candidate.exists():
        candidate = dest_dir / f"{stem}-{counter}{suffix}"
        counter += 1
    return candidate


def atomic_write_text(target: Path, content: str) -> None:
    atomic_write_bytes(target, content.encode("utf-8"))


def atomic_write_bytes(target: Path, data: bytes) -> None:
    """Atomic temp-file + fsync + os.replace write with Windows lock retry."""
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_name = f".{target.name}.{os.getpid()}.{secrets.token_hex(6)}.tmp"
    tmp_path = target.parent / tmp_name

    try:
        with open(tmp_path, "wb") as fh:
            fh.write(data)
            fh.flush()
            os.fsync(fh.fileno())
        if target.exists():
            copy_mode(target, tmp_path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise

    for attempt in range(1, 6):
        try:
            os.replace(tmp_path, target)
            return
        except PermissionError:
            if attempt == 5:
                tmp_path.unlink(missing_ok=True)
                raise
            time.sleep(0.04 * attempt)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise


def get_app_data_dir() -> Path:
    appdata = os.environ.get("APPDATA")
    if appdata:
        base = Path(appdata) / "MorbeusMarkdownWorkspace"
    else:
        base = Path.home() / ".morbeus-markdown-workspace"
    base.mkdir(parents=True, exist_ok=True)
    return base


def extract_frontmatter_and_body(raw: str) -> tuple[dict[str, Any] | None, str]:
    raw_yaml, body = split_frontmatter(raw)
    if raw_yaml is None:
        return None, raw
    try:
        parsed = load_yaml(raw_yaml)
        if isinstance(parsed, dict):
            return parsed, body
    except Exception:
        pass
    return None, body


def derive_doc_summary(
    ws: dict[str, Any],
    file_path: Path,
    in_archive: bool,
    fav_set: set[str],
) -> dict[str, Any] | None:
    try:
        raw = read_document(file_path)
        stat = file_path.stat()
    except OSError:
        return None

    fm, body = extract_frontmatter_and_body(raw)

    title = file_path.stem
    if fm and isinstance(fm.get("title"), str) and fm["title"].strip():
        title = fm["title"].strip()
    else:
        m = re.search(r"^\s*#\s+(.+)$", body, flags=re.MULTILINE)
        if m:
            title = re.sub(r"[#*`_~]", "", m.group(1)).strip()

    tags_set: list[str] = []
    seen: set[str] = set()
    if fm:
        fm_tags = fm.get("tags", fm.get("tag"))
        if isinstance(fm_tags, list):
            for t in fm_tags:
                s = str(t).strip().lower()
                if s and s not in seen:
                    seen.add(s)
                    tags_set.append(s)
        elif isinstance(fm_tags, str):
            for part in fm_tags.split(","):
                s = part.strip().lower()
                if s and s not in seen:
                    seen.add(s)
                    tags_set.append(s)

    cleaned_body = re.sub(r"```[\s\S]*?```", "", body)
    for m in re.finditer(r"(?:^|\s)#([a-zA-Z0-9][a-zA-Z0-9_-]{1,28})\b", cleaned_body):
        s = m.group(1).lower()
        if s not in seen:
            seen.add(s)
            tags_set.append(s)
            if len(tags_set) >= 12:
                break

    excerpt = ""
    if fm and isinstance(fm.get("excerpt"), str) and fm["excerpt"].strip():
        excerpt = fm["excerpt"].strip()[:180]
    else:
        plain = re.sub(r"```[\s\S]*?```", " ", body)
        plain = re.sub(r"^#{1,6}\s+.*$", "", plain, flags=re.MULTILINE)
        plain = re.sub(r"!\[.*?\]\(.*?\)", "", plain)
        plain = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", plain)
        plain = re.sub(r"[*_`>~-]", " ", plain)
        plain = re.sub(r"\s+", " ", plain).strip()
        excerpt = plain[:160]

    words = len(body.split()) if body.strip() else 0
    norm_path = str(file_path.resolve())
    rel_path = os.path.relpath(norm_path, ws["path"])

    return {
        "path": norm_path,
        "relativePath": rel_path,
        "workspaceId": ws["id"],
        "workspaceName": ws["name"],
        "name": file_path.name,
        "title": title,
        "excerpt": excerpt,
        "tags": tags_set,
        "words": words,
        "size": stat.st_size,
        "mtimeMs": int(stat.st_mtime * 1000),
        "isArchived": in_archive,
        "isFavorite": norm_path.lower() in fav_set,
        "hasFrontmatter": fm is not None,
    }


@dataclass
class MetaStore:
    meta_dir: Path
    state_file: Path

    @classmethod
    def create(cls) -> "MetaStore":
        meta_dir = get_app_data_dir() / "meta"
        meta_dir.mkdir(parents=True, exist_ok=True)
        return cls(meta_dir=meta_dir, state_file=meta_dir / "state.json")

    def load(self) -> dict[str, Any]:
        if self.state_file.exists():
            # An unreadable (locked) file raises: it must never be mistaken for an empty state.
            raw = self.state_file.read_text(encoding="utf-8", errors="replace")
            state = self._parse_state(raw)
            if state is not None:
                return state
            shutil.copy2(self.state_file, self.meta_dir / f"state.corrupt-{int(time.time())}.json")
            if self.backup_file.exists():
                state = self._parse_state(self.backup_file.read_text(encoding="utf-8", errors="replace"))
                if state is not None:
                    atomic_write_text(self.state_file, json.dumps(state, indent=2, ensure_ascii=False))
                    return state
        fresh = {
            "settings": dict(DEFAULT_SETTINGS),
            "workspaces": [],
            "favorites": [],
            "recentFiles": [],
            "looseFiles": [],
            "hiddenFiles": [],
        }
        self.save(fresh)
        return fresh

    @property
    def backup_file(self) -> Path:
        return self.meta_dir / "state.backup.json"

    @staticmethod
    def _parse_state(raw: str) -> dict[str, Any] | None:
        try:
            data = json.loads(raw)
            return {
                "settings": {**DEFAULT_SETTINGS, **(data.get("settings") or {})},
                "workspaces": list(data.get("workspaces") or []),
                "favorites": list(data.get("favorites") or []),
                "recentFiles": list(data.get("recentFiles") or []),
                "looseFiles": list(data.get("looseFiles") or []),  # opened on their own, outside any workspace
                "hiddenFiles": list(data.get("hiddenFiles") or []),  # workspace files left out of the sidebar
            }
        except (ValueError, TypeError, AttributeError):
            return None

    def save(self, state: dict[str, Any]) -> None:
        if self.state_file.exists():
            current = self.state_file.read_text(encoding="utf-8", errors="replace")
            if self._parse_state(current) is not None:
                atomic_write_text(self.backup_file, current)
        atomic_write_text(self.state_file, json.dumps(state, indent=2, ensure_ascii=False))

    def get_settings(self) -> dict[str, Any]:
        return self.load()["settings"]

    def update_settings(self, patch: dict[str, Any]) -> dict[str, Any]:
        state = self.load()
        state["settings"] = {**state["settings"], **patch}
        self.save(state)
        return state["settings"]

    def get_workspaces(self) -> list[dict[str, Any]]:
        return self.load()["workspaces"]

    def add_workspace(self, folder_path: str) -> dict[str, Any]:
        norm = str(Path(folder_path).resolve())
        state = self.load()
        for ws in state["workspaces"]:
            if ws["path"].lower() == norm.lower():
                ws["lastOpenedAt"] = iso_now()
                self.save(state)
                return ws

        ws = {
            "id": str(uuid.uuid4()),
            "name": Path(norm).name or norm,
            "path": norm,
            "addedAt": iso_now(),
            "lastOpenedAt": iso_now(),
        }
        state["workspaces"].append(ws)
        self.save(state)
        return ws

    def relink_workspace(self, workspace_id: str, new_path: str) -> dict[str, Any] | None:
        norm = str(Path(new_path).resolve())
        state = self.load()
        for ws in state["workspaces"]:
            if ws["id"] == workspace_id:
                ws["path"] = norm
                ws["name"] = Path(norm).name or norm
                ws["lastOpenedAt"] = iso_now()
                self.save(state)
                return ws
        return None

    def remove_workspace(self, workspace_id: str) -> list[dict[str, Any]]:
        state = self.load()
        state["workspaces"] = [w for w in state["workspaces"] if w["id"] != workspace_id]
        self.save(state)
        return state["workspaces"]

    def toggle_favorite(self, file_path: str) -> list[str]:
        norm = str(Path(file_path).resolve())
        state = self.load()
        favs: list[str] = state["favorites"]
        if any(f.lower() == norm.lower() for f in favs):
            state["favorites"] = [f for f in favs if f.lower() != norm.lower()]
        else:
            state["favorites"] = [norm, *favs]
        self.save(state)
        return state["favorites"]

    def record_recent(self, file_path: str) -> list[str]:
        norm = str(Path(file_path).resolve())
        state = self.load()
        recents = [r for r in state["recentFiles"] if r.lower() != norm.lower()]
        state["recentFiles"] = [norm, *recents][:25]
        self.save(state)
        return state["recentFiles"]

    def update_path_refs(self, old_path: str, new_path: str) -> None:
        old_low = str(Path(old_path).resolve()).lower()
        new_norm = str(Path(new_path).resolve())
        state = self.load()
        state["favorites"] = [new_norm if f.lower() == old_low else f for f in state["favorites"]]
        for key in ("recentFiles", "looseFiles", "hiddenFiles"):
            state[key] = [new_norm if r.lower() == old_low else r for r in state[key]]
        # A single file moved into a workspace now belongs to it.
        moved_in = any(Path(ws["path"]) in Path(new_norm).parents for ws in state["workspaces"])
        state["looseFiles"] = [f for f in state["looseFiles"] if not (moved_in and f == new_norm)]
        self.save(state)

    def link_file(self, file_path: str) -> None:
        """Show a file in the sidebar: on its own, or back in the workspace that contains it."""
        p = Path(file_path).resolve()
        low = str(p).lower()
        state = self.load()
        state["hiddenFiles"] = [f for f in state["hiddenFiles"] if f.lower() != low]
        in_workspace = any(Path(ws["path"]) in p.parents for ws in state["workspaces"])
        if not in_workspace and all(f.lower() != low for f in state["looseFiles"]):
            state["looseFiles"].append(str(p))
        self.save(state)

    def unlink_file(self, file_path: str) -> None:
        """Take a file out of the sidebar. The file on disk is not touched."""
        p = Path(file_path).resolve()
        low = str(p).lower()
        state = self.load()
        for key in ("looseFiles", "hiddenFiles", "recentFiles", "favorites"):
            state[key] = [f for f in state[key] if f.lower() != low]
        if any(Path(ws["path"]) in p.parents for ws in state["workspaces"]):
            state["hiddenFiles"].append(str(p))
        self.save(state)

    def show_hidden_files(self, workspace_id: str) -> None:
        state = self.load()
        root = next((Path(ws["path"]) for ws in state["workspaces"] if ws["id"] == workspace_id), None)
        if root:
            state["hiddenFiles"] = [f for f in state["hiddenFiles"] if root not in Path(f).parents]
            self.save(state)

    def get_history_root(self, workspace_root: str | None) -> Path:
        settings = self.get_settings()
        if settings.get("metadataMode") == "workspaceDotDir" and workspace_root:
            dot_dir = Path(workspace_root) / ".morbeus"
            dot_dir.mkdir(parents=True, exist_ok=True)
            gi = dot_dir / ".gitignore"
            if not gi.exists():
                atomic_write_text(gi, "*\n")
            return dot_dir / "history"
        return self.meta_dir / "history"

    def get_default_todo_dir(self) -> Path:
        d = self.meta_dir / "todos"
        d.mkdir(parents=True, exist_ok=True)
        return d


def is_real_dir(entry: Path) -> bool:
    """Directories only: symlinks and junctions are skipped, they can loop or leave the workspace."""
    if entry.is_symlink() or (hasattr(entry, "is_junction") and entry.is_junction()):
        return False
    return entry.is_dir()


def count_workspace_md(root_dir: Path, in_archive: bool = False) -> tuple[int, int]:
    active = 0
    archived = 0
    try:
        for entry in root_dir.iterdir():
            if entry.name in IGNORED_DIRS:
                continue
            if is_real_dir(entry):
                a, ar = count_workspace_md(entry, in_archive or entry.name == "_archive")
                active += a
                archived += ar
            elif entry.is_file() and entry.suffix.lower() in MD_EXTENSIONS:
                if in_archive:
                    archived += 1
                else:
                    active += 1
    except OSError:
        pass
    return active, archived


def build_workspace_tree(
    workspace_id: str, root_dir: Path, current_dir: Path | None = None, in_archive: bool = False
) -> list[dict[str, Any]]:
    curr = current_dir or root_dir
    nodes: list[dict[str, Any]] = []
    try:
        entries = list(curr.iterdir())
    except OSError:
        return nodes

    entries.sort(
        key=lambda e: (
            1 if e.name == "_archive" else 0,
            0 if e.is_dir() else 1,
            e.name.lower(),
        )
    )

    for entry in entries:
        if entry.name in IGNORED_DIRS:
            continue
        rel = os.path.relpath(str(entry), str(root_dir))
        if is_real_dir(entry):
            child_arch = in_archive or entry.name == "_archive"
            children = build_workspace_tree(workspace_id, root_dir, entry, child_arch)
            nodes.append(
                {
                    "name": entry.name,
                    "path": str(entry.resolve()),
                    "relativePath": rel,
                    "workspaceId": workspace_id,
                    "type": "folder",
                    "isArchived": child_arch,
                    "children": children,
                }
            )
        elif entry.is_file() and entry.suffix.lower() in MD_EXTENSIONS:
            try:
                st = entry.stat()
                mtime_ms = int(st.st_mtime * 1000)
                size = st.st_size
            except OSError:
                mtime_ms, size = 0, 0
            nodes.append(
                {
                    "name": entry.name,
                    "path": str(entry.resolve()),
                    "relativePath": rel,
                    "workspaceId": workspace_id,
                    "type": "file",
                    "extension": entry.suffix.lower(),
                    "isArchived": in_archive,
                    "mtimeMs": mtime_ms,
                    "size": size,
                }
            )
    return nodes


def standalone_files(state: dict[str, Any]) -> list[Path]:
    """Files opened on their own, minus those a connected workspace already shows."""
    roots = [Path(ws["path"]) for ws in state["workspaces"]]
    return [p for p in map(Path, state["looseFiles"]) if not any(root in p.parents for root in roots)]


def list_all_documents(meta: MetaStore) -> list[dict[str, Any]]:
    state = meta.load()
    fav_set = {f.lower() for f in state["favorites"]}
    docs: list[dict[str, Any]] = []

    def walk(ws: dict[str, Any], directory: Path, in_archive: bool) -> None:
        try:
            for entry in directory.iterdir():
                if entry.name in IGNORED_DIRS:
                    continue
                if is_real_dir(entry):
                    walk(ws, entry, in_archive or entry.name == "_archive")
                elif entry.is_file() and entry.suffix.lower() in MD_EXTENSIONS:
                    summary = derive_doc_summary(ws, entry, in_archive, fav_set)
                    if summary:
                        docs.append(summary)
        except OSError:
            pass

    for ws in state["workspaces"]:
        root = Path(ws["path"])
        if root.exists():
            walk(ws, root, False)

    for file in standalone_files(state):
        # An empty workspaceId marks a file that was opened on its own.
        if file.is_file():
            summary = derive_doc_summary({"id": "", "name": "", "path": str(file.parent)}, file, False, fav_set)
            if summary:
                docs.append(summary)

    docs.sort(key=lambda d: d["mtimeMs"], reverse=True)
    return docs


def search_documents(meta: MetaStore, query: str) -> list[dict[str, Any]]:
    docs = list_all_documents(meta)
    trimmed = query.strip().lower()
    if not trimmed:
        return [{**d, "snippet": d["excerpt"], "matchCount": 0} for d in docs]

    terms = [t for t in trimmed.split() if t]
    results: list[dict[str, Any]] = []

    for doc in docs:
        try:
            raw = read_document(Path(doc["path"]))
        except OSError:
            continue

        haystack = f"{doc['title']}\n{doc['name']}\n{' '.join(doc['tags'])}\n{raw}".lower()
        if not all(t in haystack for t in terms):
            continue

        lower_raw = raw.lower()
        match_count = 0
        first_idx = -1
        for t in terms:
            pos = 0
            while True:
                idx = lower_raw.find(t, pos)
                if idx == -1:
                    break
                if first_idx == -1:
                    first_idx = idx
                match_count += 1
                pos = idx + len(t)

        snippet = doc["excerpt"]
        if first_idx != -1:
            start = max(0, first_idx - 60)
            end = min(len(raw), first_idx + 145)
            prefix = "…" if start > 0 else ""
            suffix = "…" if end < len(raw) else ""
            snippet = prefix + re.sub(r"\s+", " ", raw[start:end]).strip() + suffix

        results.append({**doc, "snippet": snippet, "matchCount": max(1, match_count)})

    results.sort(key=lambda r: (r["matchCount"], r["mtimeMs"]), reverse=True)
    return results


def move_file_safe(source: Path, dest_dir: Path) -> Path:
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = resolve_unique_path(dest_dir, source.name)
    try:
        shutil.move(str(source), str(target))
    except OSError:
        atomic_write_bytes(target, source.read_bytes())
        source.unlink(missing_ok=True)
    return target
