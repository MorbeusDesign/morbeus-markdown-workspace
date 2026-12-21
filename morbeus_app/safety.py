"""Path, YAML and document I/O guards shared by every service.

Documents are untrusted input: a .md file received from someone else must never
be able to make the app contact a network host or touch files on its own.
"""
from __future__ import annotations

import math
import os
import re
import shutil
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import unquote

import yaml

_SCHEME_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]+:")  # 2+ letters, so "C:" is not a scheme
_DRIVE_RE = re.compile(r"^/?[a-zA-Z]:[\\/]")
_FRONTMATTER_RE = re.compile(r"^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)")


# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
def network_host(raw: str | Path) -> str | None:
    """Return the host of a UNC path (also for \\\\?\\UNC\\ and device paths), or None for local paths."""
    s = str(raw).replace("/", "\\")
    if not s.startswith("\\\\"):
        return None
    parts = [p for p in s.split("\\") if p]
    if parts and parts[0] in ("?", "."):
        if len(parts) > 2 and parts[1].upper() == "UNC":
            return parts[2].lower()
        if len(parts) > 1 and re.match(r"^[a-zA-Z]:$", parts[1]):
            return None
        return parts[0]
    return parts[0].lower() if parts else "?"


def resolve_local_ref(ref: str, base_dir: Path | None) -> Path | None:
    """Resolve a link/image target found in a document, without touching the disk or the network.

    Returns None for URLs, anchors, and network hosts other than the one the
    document itself lives on.
    """
    clean = unquote(ref.split("#")[0].split("?")[0]).strip()
    if not clean or "\x00" in clean or _SCHEME_RE.match(clean):
        return None
    if _DRIVE_RE.match(clean):
        combined = clean.lstrip("/")
    elif network_host(clean):
        combined = clean
    elif base_dir is None:
        return None
    else:
        combined = os.path.join(str(base_dir), clean)
    combined = os.path.normpath(combined)
    host = network_host(combined)
    if host and (base_dir is None or host != network_host(base_dir)):
        return None
    return Path(combined)


# ---------------------------------------------------------------------------
# YAML
# ---------------------------------------------------------------------------
def load_yaml(text: str) -> Any:
    """safe_load without aliases, which would allow exponential-expansion documents."""
    for event in yaml.parse(text, Loader=yaml.SafeLoader):
        if isinstance(event, yaml.AliasEvent):
            raise ValueError("YAML aliases (*name) are not supported in frontmatter.")
    return yaml.safe_load(text)


def split_frontmatter(raw: str) -> tuple[str | None, str]:
    match = _FRONTMATTER_RE.match(raw)
    return (match.group(1), raw[match.end():]) if match else (None, raw)


def to_json_safe(value: Any) -> Any:
    if value is None or isinstance(value, (bool, int, str)):
        return value
    if isinstance(value, float):
        return value if math.isfinite(value) else str(value)
    if isinstance(value, dict):
        return {str(k): to_json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_json_safe(v) for v in value]
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


# ---------------------------------------------------------------------------
# Documents: preserve the encoding, BOM and line endings already on disk
# ---------------------------------------------------------------------------
def _decode(raw: bytes) -> tuple[str, str]:
    if raw.startswith(b"\xef\xbb\xbf"):
        candidates: Iterable[str] = ("utf-8-sig",)
    elif raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        candidates = ("utf-16",)
    else:
        candidates = ("utf-8", "cp1252")
    for enc in candidates:
        try:
            return raw.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return raw.decode("latin-1"), "latin-1"


def _normalize(text: str) -> str:
    return text.replace("\r\n", "\n").replace("\r", "\n")


def read_document(path: Path) -> str:
    """Decode a text file (UTF-8, UTF-16, or legacy Windows-1252) with LF line endings."""
    return _normalize(_decode(path.read_bytes())[0])


def encode_like(existing: bytes | None, text: str) -> bytes:
    text = _normalize(text)
    if not existing:
        return text.encode("utf-8")
    old_text, enc = _decode(existing)
    crlf = old_text.count("\r\n")
    if crlf > old_text.count("\n") - crlf:
        text = text.replace("\n", "\r\n")
    if enc == "utf-16":
        big = existing.startswith(b"\xfe\xff")
        return (b"\xfe\xff" if big else b"\xff\xfe") + text.encode("utf-16-be" if big else "utf-16-le")
    try:
        return text.encode(enc)
    except UnicodeEncodeError:
        return text.encode("utf-8")


def write_document(path: Path, text: str) -> None:
    from .storage import atomic_write_bytes

    existing = path.read_bytes() if path.exists() else None
    atomic_write_bytes(path, encode_like(existing, text))


def copy_mode(source: Path, target: Path) -> None:
    try:
        shutil.copymode(source, target)
    except OSError:
        pass
