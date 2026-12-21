from __future__ import annotations

import difflib
import json
import secrets
import shutil
import time
from pathlib import Path
from typing import Any

from .storage import MetaStore, atomic_write_text, iso_now, sha256_text


class HistoryService:
    def __init__(self, meta: MetaStore) -> None:
        self.meta = meta
        self._last_auto: dict[str, float] = {}

    def _workspace_root_for(self, file_path: str) -> str | None:
        norm = str(Path(file_path).resolve()).lower()
        for ws in self.meta.get_workspaces():
            ws_norm = str(Path(ws["path"]).resolve()).lower()
            if norm == ws_norm or norm.startswith(ws_norm + "\\") or norm.startswith(ws_norm + "/"):
                return ws["path"]
        return None

    def _bucket_dir(self, file_path: str) -> Path:
        ws_root = self._workspace_root_for(file_path)
        root = self.meta.get_history_root(ws_root)
        key = sha256_text(str(Path(file_path).resolve()).lower())[:24]
        bucket = root / key
        if not bucket.exists():
            # The storage location is a user setting: bring existing history along when it changes.
            candidates = [self.meta.meta_dir / "history" / key]
            if ws_root:
                candidates.append(Path(ws_root) / ".morbeus" / "history" / key)
            for old in candidates:
                if old != bucket and old.exists():
                    root.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(old), str(bucket))
                    break
        bucket.mkdir(parents=True, exist_ok=True)
        return bucket

    def rename(self, old_path: str, new_path: str) -> None:
        """Keep the version history attached to a document that was renamed or moved."""
        old_bucket, new_bucket = self._bucket_dir(old_path), self._bucket_dir(new_path)
        if old_bucket == new_bucket:
            return
        merged = self._read_index(new_bucket) + self._read_index(old_bucket)
        merged.sort(key=lambda e: e.get("createdAt", ""), reverse=True)
        for snap in old_bucket.glob("*.md"):
            shutil.move(str(snap), str(new_bucket / snap.name))
        if merged:
            atomic_write_text(new_bucket / "index.json", json.dumps(merged, indent=2, ensure_ascii=False))
        shutil.rmtree(old_bucket, ignore_errors=True)

    def _read_index(self, bucket: Path) -> list[dict[str, Any]]:
        idx = bucket / "index.json"
        if not idx.exists():
            return []
        try:
            data = json.loads(idx.read_text(encoding="utf-8"))
            return data if isinstance(data, list) else []
        except Exception:
            return []

    def list_snapshots(self, file_path: str) -> list[dict[str, Any]]:
        bucket = self._bucket_dir(file_path)
        entries = self._read_index(bucket)
        entries.sort(key=lambda e: e.get("createdAt", ""), reverse=True)
        return entries

    def get_snapshot(self, file_path: str, snapshot_id: str) -> dict[str, Any] | None:
        bucket = self._bucket_dir(file_path)
        entries = self._read_index(bucket)
        meta = next((e for e in entries if e["id"] == snapshot_id), None)
        if not meta:
            return None
        snap_file = bucket / f"{snapshot_id}.md"
        if not snap_file.exists():
            return None
        return {**meta, "content": snap_file.read_text(encoding="utf-8", errors="replace")}

    def create_snapshot(
        self, file_path: str, content: str, reason: str, label: str | None = None
    ) -> dict[str, Any] | None:
        settings = self.meta.get_settings()
        norm_key = str(Path(file_path).resolve()).lower()

        if reason == "autosave":
            throttle = int(settings.get("historyThrottleSec", 180))
            last = self._last_auto.get(norm_key, 0.0)
            if time.monotonic() - last < throttle:
                return None

        bucket = self._bucket_dir(file_path)
        entries = self._read_index(bucket)
        content_hash = sha256_text(content)

        if entries and entries[0].get("hash") == content_hash and reason not in ("manual", "pre-restore"):
            return None

        snap_id = f"{int(time.time() * 1000)}-{secrets.token_hex(4)}"
        meta = {
            "id": snap_id,
            "filePath": str(Path(file_path).resolve()),
            "createdAt": iso_now(),
            "reason": reason,
            "label": label.strip() if label and label.strip() else None,
            "hash": content_hash,
            "size": len(content.encode("utf-8")),
            "words": len(content.split()) if content.strip() else 0,
        }

        atomic_write_text(bucket / f"{snap_id}.md", content)

        retention = max(5, int(settings.get("historyRetentionCount", 50)))
        updated = [meta, *entries]
        kept = updated[:retention]
        pruned = updated[retention:]
        atomic_write_text(bucket / "index.json", json.dumps(kept, indent=2, ensure_ascii=False))

        for old in pruned:
            (bucket / f"{old['id']}.md").unlink(missing_ok=True)

        if reason == "autosave":
            self._last_auto[norm_key] = time.monotonic()

        return meta

    @staticmethod
    def compute_diff(old_text: str, new_text: str) -> dict[str, Any]:
        old_lines = old_text.splitlines()
        new_lines = new_text.splitlines()
        matcher = difflib.SequenceMatcher(None, old_lines, new_lines)

        unified: list[dict[str, str]] = []
        side_by_side: list[dict[str, str]] = []

        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            if tag == "equal":
                for ln in old_lines[i1:i2]:
                    unified.append({"kind": "ctx", "text": f"  {ln}"})
                    side_by_side.append({"left": ln, "right": ln, "leftKind": "ctx", "rightKind": "ctx"})
            elif tag == "delete":
                for ln in old_lines[i1:i2]:
                    unified.append({"kind": "del", "text": f"- {ln}"})
                    side_by_side.append({"left": ln, "right": "", "leftKind": "del", "rightKind": "empty"})
            elif tag == "insert":
                for ln in new_lines[j1:j2]:
                    unified.append({"kind": "add", "text": f"+ {ln}"})
                    side_by_side.append({"left": "", "right": ln, "leftKind": "empty", "rightKind": "add"})
            elif tag == "replace":
                left_chunk = old_lines[i1:i2]
                right_chunk = new_lines[j1:j2]
                for ln in left_chunk:
                    unified.append({"kind": "del", "text": f"- {ln}"})
                for ln in right_chunk:
                    unified.append({"kind": "add", "text": f"+ {ln}"})
                max_len = max(len(left_chunk), len(right_chunk))
                for k in range(max_len):
                    side_by_side.append(
                        {
                            "left": left_chunk[k] if k < len(left_chunk) else "",
                            "right": right_chunk[k] if k < len(right_chunk) else "",
                            "leftKind": "del" if k < len(left_chunk) else "empty",
                            "rightKind": "add" if k < len(right_chunk) else "empty",
                        }
                    )

        return {"unified": unified, "sideBySide": side_by_side}
