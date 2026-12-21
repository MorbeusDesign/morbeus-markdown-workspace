from __future__ import annotations

import threading
import time
from pathlib import Path
from typing import Callable

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from .safety import read_document
from .storage import IGNORED_DIRS, MD_EXTENSIONS, sha256_text


class _WorkspaceHandler(FileSystemEventHandler):
    def __init__(self, workspace_id: str, service: "WatcherService") -> None:
        self.workspace_id = workspace_id
        self.service = service

    def _should_ignore(self, raw_path: str) -> bool:
        p = Path(raw_path)
        if p.name.endswith(".tmp"):
            return True
        for part in p.parts:
            if part in IGNORED_DIRS:
                return True
        return False

    def _emit_file(self, kind: str, raw_path: str) -> None:
        if self._should_ignore(raw_path):
            return
        p = Path(raw_path)
        if p.suffix.lower() not in MD_EXTENSIONS:
            return
        norm = str(p.resolve()) if p.exists() else str(p)

        if kind == "unlink":
            if self.service.is_self_write(norm, None):
                return
            self.service.dispatch({"workspaceId": self.workspace_id, "path": norm, "kind": "unlink"})
            return

        # Small settle delay for atomic renames / external editors
        time.sleep(0.15)
        if not p.exists():
            return
        try:
            content = read_document(p)
            stat = p.stat()
            content_hash = sha256_text(content)
        except OSError:
            return

        if self.service.is_self_write(norm, content_hash):
            return

        self.service.dispatch(
            {
                "workspaceId": self.workspace_id,
                "path": norm,
                "kind": kind,
                "mtimeMs": int(stat.st_mtime * 1000),
                "hash": content_hash,
            }
        )

    def on_modified(self, event: FileSystemEvent) -> None:
        if not event.is_directory:
            self._emit_file("change", str(event.src_path))

    def on_created(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            if not self._should_ignore(str(event.src_path)):
                self.service.dispatch(
                    {"workspaceId": self.workspace_id, "path": str(event.src_path), "kind": "dir-change"}
                )
        else:
            self._emit_file("add", str(event.src_path))

    def on_deleted(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            if not self._should_ignore(str(event.src_path)):
                self.service.dispatch(
                    {"workspaceId": self.workspace_id, "path": str(event.src_path), "kind": "dir-change"}
                )
        else:
            self._emit_file("unlink", str(event.src_path))

    def on_moved(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            self.service.dispatch(
                {"workspaceId": self.workspace_id, "path": str(event.dest_path), "kind": "dir-change"}
            )
        else:
            self._emit_file("unlink", str(event.src_path))
            self._emit_file("add", str(event.dest_path))


class WatcherService:
    def __init__(self, on_event: Callable[[dict], None]) -> None:
        self._on_event = on_event
        self._lock = threading.Lock()
        self._observers: dict[str, Observer] = {}
        self._self_writes: dict[str, tuple[str, float]] = {}

    def dispatch(self, payload: dict) -> None:
        self._on_event(payload)

    def mark_self_write(self, file_path: str, content_hash: str) -> None:
        key = str(Path(file_path).resolve()).lower()
        with self._lock:
            self._self_writes[key] = (content_hash, time.monotonic() + 1.8)

    def is_self_write(self, file_path: str, content_hash: str | None) -> bool:
        key = str(Path(file_path).resolve()).lower()
        with self._lock:
            mark = self._self_writes.get(key)
            if not mark:
                return False
            saved_hash, expires = mark
            if time.monotonic() > expires:
                self._self_writes.pop(key, None)
                return False
            if content_hash and saved_hash and content_hash != saved_hash:
                return False
            return True

    def is_watching(self, workspace_id: str) -> bool:
        with self._lock:
            obs = self._observers.get(workspace_id)
            return bool(obs and obs.is_alive())

    def watch_workspace(self, workspace_id: str, root_path: str) -> None:
        self.unwatch_workspace(workspace_id)
        p = Path(root_path)
        if not p.exists():
            return
        obs = Observer()
        obs.daemon = True
        obs.schedule(_WorkspaceHandler(workspace_id, self), str(p), recursive=True)
        obs.start()
        with self._lock:
            self._observers[workspace_id] = obs

    def unwatch_workspace(self, workspace_id: str) -> None:
        with self._lock:
            obs = self._observers.pop(workspace_id, None)
        if obs:
            try:
                obs.stop()
                obs.join(timeout=1.5)
            except Exception:
                pass

    def close_all(self) -> None:
        with self._lock:
            ids = list(self._observers.keys())
        for wid in ids:
            self.unwatch_workspace(wid)
