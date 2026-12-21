from __future__ import annotations

import base64
import json
import mimetypes
import os
import shutil
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any

from PySide6.QtCore import QObject, QUrl, Signal, Slot
from PySide6.QtGui import QDesktopServices, QGuiApplication, QIcon
from PySide6.QtWidgets import QFileDialog, QWidget

from .history_service import HistoryService
from .markdown_engine import (
    apply_frontmatter,
    convert_txt_to_markdown,
    export_html_document,
    export_markdown_text,
    lint_markdown_document,
    parse_frontmatter,
    render_markdown_preview,
)
from .pdf_exporter import PdfExporter
from .storage import (
    MetaStore,
    atomic_write_text,
    build_workspace_tree,
    count_workspace_md,
    list_all_documents,
    move_file_safe,
    resolve_unique_path,
    sanitize_filename,
    search_documents,
    sha256_text,
)
from .todo_service import TodoService
from .watcher import WatcherService


class MorbeusBridge(QObject):
    """Typed QWebChannel bridge exposing all Python local/offline capabilities to the UI."""

    externalFileEvent = Signal(str)
    pdfExportCompleted = Signal(str)

    def __init__(self, parent_widget: QWidget, project_root: Path, fonts_dir: Path) -> None:
        super().__init__(parent_widget)
        self._window = parent_widget
        self._project_root = project_root
        self.meta = MetaStore.create()
        self.history = HistoryService(self.meta)
        self.todo = TodoService(self.meta)
        self.pdf = PdfExporter(fonts_dir, self)
        self.watcher = WatcherService(self._on_fs_event)
        self._init_watchers()

    def _on_fs_event(self, payload: dict[str, Any]) -> None:
        self.externalFileEvent.emit(json.dumps(payload, ensure_ascii=False))

    def _init_watchers(self) -> None:
        for ws in self.meta.get_workspaces():
            if Path(ws["path"]).exists():
                self.watcher.watch_workspace(ws["id"], ws["path"])

    def shutdown(self) -> None:
        self.watcher.close_all()

    def _workspace_health_list(self) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for ws in self.meta.get_workspaces():
            p = Path(ws["path"])
            exists = p.exists()
            active, archived = count_workspace_md(p) if exists else (0, 0)
            out.append(
                {
                    **ws,
                    "exists": exists,
                    "fileCount": active,
                    "archivedCount": archived,
                    "watching": exists and self.watcher.is_watching(ws["id"]),
                }
            )
        return out

    def _lang(self) -> str:
        return str(self.meta.get_settings().get("language") or "en")

    def _dlg_str(self, key: str) -> str:
        lang = self._lang()
        table = {
            "pick_logo": {
                "en": "Choose a new application logo",
                "de": "Neues App-Logo wählen",
                "it": "Scegli un nuovo logo per l'applicazione",
            },
            "save_md": {
                "en": "Save Markdown document",
                "de": "Markdown-Dokument speichern",
                "it": "Salva documento Markdown",
            },
            "pick_img": {
                "en": "Insert local image",
                "de": "Lokales Bild einfügen",
                "it": "Inserisci immagine locale",
            },
            "add_ws": {
                "en": "Connect a local folder to Workspace",
                "de": "Lokalen Ordner mit Workspace verbinden",
                "it": "Collega una cartella locale al Workspace",
            },
            "relink_ws": {
                "en": "Relink moved folder",
                "de": "Verschobenen Ordner neu verknüpfen",
                "it": "Ricollega la cartella spostata",
            },
            "import_files": {
                "en": "Import Markdown or Text files (.md, .txt)",
                "de": "Markdown- oder Textdateien importieren (.md, .txt)",
                "it": "Importa file Markdown o Testo (.md, .txt)",
            },
            "pick_txt": {
                "en": "Load text file (.txt)",
                "de": "Textdatei laden (.txt)",
                "it": "Carica file di testo (.txt)",
            },
            "pick_todo_dir": {
                "en": "Choose folder for To-do lists (.md)",
                "de": "Ordner für To-do-Listen wählen (.md)",
                "it": "Scegli cartella per le liste To-do (.md)",
            },
            "export_file": {
                "en": "Export file",
                "de": "Datei exportieren",
                "it": "Esporta file",
            },
            "export_pdf": {
                "en": "Export Offline PDF",
                "de": "Offline-PDF exportieren",
                "it": "Esporta PDF Offline",
            },
        }
        return table.get(key, {}).get(lang, table.get(key, {}).get("en", key))

    @staticmethod
    def _ok(data: Any) -> str:
        return json.dumps({"ok": True, "data": data}, ensure_ascii=False)

    @staticmethod
    def _err(message: str) -> str:
        return json.dumps({"ok": False, "error": message}, ensure_ascii=False)

    def _resolve_logo_data_uri(self) -> str | None:
        settings = self.meta.get_settings()
        custom = settings.get("customLogoPath")
        if custom and Path(custom).exists():
            p = Path(custom)
            mime, _ = mimetypes.guess_type(str(p))
            if not mime:
                mime = "image/svg+xml" if p.suffix.lower() == ".svg" else "image/png"
            b64 = base64.b64encode(p.read_bytes()).decode("ascii")
            return f"data:{mime};base64,{b64}"
        return None

    # ------------------------------------------------------------------
    # Bootstrap & Settings
    # ------------------------------------------------------------------
    @Slot(result=str)
    def getBootstrap(self) -> str:
        try:
            state = self.meta.load()
            workspaces = self._workspace_health_list()
            trees = {
                ws["id"]: build_workspace_tree(ws["id"], Path(ws["path"])) if ws["exists"] else []
                for ws in workspaces
            }
            docs = list_all_documents(self.meta)
            return self._ok(
                {
                    "workspaces": workspaces,
                    "trees": trees,
                    "documents": docs,
                    "favorites": state["favorites"],
                    "recentFiles": state["recentFiles"],
                    "settings": state["settings"],
                    "customLogoUri": self._resolve_logo_data_uri(),
                    "appDataPath": str(self.meta.meta_dir),
                    "todoDir": str(self.todo.get_todo_dir()),
                    "pythonVersion": f"Python {os.sys.version_info.major}.{os.sys.version_info.minor}.{os.sys.version_info.micro}",
                }
            )
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, result=str)
    def updateSettings(self, patch_json: str) -> str:
        try:
            patch = json.loads(patch_json)
            updated = self.meta.update_settings(patch)
            if "uiScale" in patch and hasattr(self._window, "apply_ui_scale"):
                self._window.apply_ui_scale(int(updated.get("uiScale", 108)))
            return self._ok(updated)
        except Exception as exc:
            return self._err(str(exc))

    @Slot(result=str)
    def pickCustomLogo(self) -> str:
        try:
            fp, _ = QFileDialog.getOpenFileName(
                self._window,
                self._dlg_str("pick_logo"),
                str(Path.home()),
                "Images & SVG (*.svg *.png *.jpg *.jpeg *.webp *.ico);;All files (*.*)",
            )
            if not fp:
                return self._ok(None)
            src = Path(fp)
            dest = self.meta.meta_dir / f"custom_logo{src.suffix.lower()}"
            shutil.copy2(src, dest)
            self.meta.update_settings({"customLogoPath": str(dest)})
            self._window.setWindowIcon(QIcon(str(dest)))
            return self._ok({"uri": self._resolve_logo_data_uri(), "path": str(dest)})
        except Exception as exc:
            return self._err(str(exc))

    @Slot(result=str)
    def resetCustomLogo(self) -> str:
        try:
            self.meta.update_settings({"customLogoPath": None})
            default_svg = self._project_root / "morbeus_app" / "ui" / "assets" / "brand" / "logo.svg"
            if default_svg.exists():
                self._window.setWindowIcon(QIcon(str(default_svg)))
            return self._ok(True)
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def saveScratchpadAs(self, content: str, suggested_name: str) -> str:
        try:
            clean = sanitize_filename(suggested_name.removesuffix(".md"), "nuovo-documento")
            out_path, _ = QFileDialog.getSaveFileName(
                self._window,
                self._dlg_str("save_md"),
                str(Path.home() / f"{clean}.md"),
                "Markdown (*.md)",
            )
            if not out_path:
                return self._ok(None)
            p = Path(out_path).resolve()
            self.watcher.mark_self_write(str(p), sha256_text(content))
            atomic_write_text(p, content)
            self.history.create_snapshot(str(p), content, "save", "Salvataggio iniziale")
            return self.readFile(str(p))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, result=str)
    def pickLocalImage(self, base_file_path: str) -> str:
        try:
            start_dir = str(Path(base_file_path).parent) if base_file_path else str(Path.home())
            fp, _ = QFileDialog.getOpenFileName(
                self._window,
                self._dlg_str("pick_img"),
                start_dir,
                "Images (*.png *.jpg *.jpeg *.webp *.gif *.svg);;All files (*.*)",
            )
            if not fp:
                return self._ok(None)
            p = Path(fp).resolve()
            ref = str(p)
            if base_file_path:
                try:
                    ref = os.path.relpath(str(p), str(Path(base_file_path).parent)).replace("\\", "/")
                except ValueError:
                    ref = p.as_uri()
            else:
                ref = p.as_uri()
            return self._ok({"alt": p.stem.replace("-", " ").replace("_", " "), "src": ref})
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, result=str)
    def toggleFavorite(self, file_path: str) -> str:
        try:
            return self._ok(self.meta.toggle_favorite(file_path))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, result=str)
    def copyToClipboard(self, text: str) -> str:
        QGuiApplication.clipboard().setText(text)
        return self._ok(True)

    @Slot(str, result=str)
    def openExternalUrl(self, url: str) -> str:
        if url.lower().startswith(("http://", "https://", "mailto:")):
            QDesktopServices.openUrl(QUrl(url))
        return self._ok(True)

    @Slot(str, result=str)
    def showInFolder(self, target_path: str) -> str:
        p = Path(target_path)
        if p.exists():
            if os.name == "nt":
                subprocess.Popen(["explorer", "/select,", str(p.resolve())])
            else:
                QDesktopServices.openUrl(QUrl.fromLocalFile(str(p.parent.resolve())))
        return self._ok(True)

    # ------------------------------------------------------------------
    # Workspaces
    # ------------------------------------------------------------------
    @Slot(result=str)
    def pickAndAddWorkspace(self) -> str:
        folder = QFileDialog.getExistingDirectory(
            self._window,
            self._dlg_str("add_ws"),
            str(Path.home()),
        )
        if not folder:
            return self._ok(None)
        ws = self.meta.add_workspace(folder)
        self.watcher.watch_workspace(ws["id"], ws["path"])
        return self._ok(ws)

    @Slot(str, result=str)
    def relinkWorkspace(self, workspace_id: str) -> str:
        folder = QFileDialog.getExistingDirectory(
            self._window, self._dlg_str("relink_ws"), str(Path.home())
        )
        if not folder:
            return self._ok(None)
        ws = self.meta.relink_workspace(workspace_id, folder)
        if ws:
            self.watcher.watch_workspace(ws["id"], ws["path"])
        return self._ok(ws)

    @Slot(str, result=str)
    def removeWorkspace(self, workspace_id: str) -> str:
        self.meta.remove_workspace(workspace_id)
        self.watcher.unwatch_workspace(workspace_id)
        return self._ok(self._workspace_health_list())

    @Slot(str, result=str)
    def searchDocuments(self, query: str) -> str:
        try:
            return self._ok(search_documents(self.meta, query))
        except Exception as exc:
            return self._err(str(exc))

    # ------------------------------------------------------------------
    # Files
    # ------------------------------------------------------------------
    @Slot(str, result=str)
    def readFile(self, file_path: str) -> str:
        try:
            p = Path(file_path).resolve()
            content = p.read_text(encoding="utf-8", errors="replace")
            st = p.stat()
            self.meta.record_recent(str(p))
            lang = self._lang()
            rendered = render_markdown_preview(content, lang)
            fm = parse_frontmatter(content)
            issues = lint_markdown_document(content, str(p), lang)
            return self._ok(
                {
                    "path": str(p),
                    "name": p.name,
                    "content": content,
                    "hash": sha256_text(content),
                    "mtimeMs": int(st.st_mtime * 1000),
                    "size": st.st_size,
                    "rendered": rendered,
                    "frontmatter": fm,
                    "issues": issues,
                }
            )
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, str, result=str)
    def writeFile(self, file_path: str, content: str, reason: str) -> str:
        try:
            p = Path(file_path).resolve()
            h = sha256_text(content)
            self.watcher.mark_self_write(str(p), h)
            atomic_write_text(p, content)
            st = p.stat()
            if reason:
                self.history.create_snapshot(str(p), content, reason)
            return self._ok(
                {
                    "path": str(p),
                    "hash": h,
                    "mtimeMs": int(st.st_mtime * 1000),
                    "size": st.st_size,
                }
            )
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, str, result=str)
    def createMarkdownFile(self, target_dir: str, file_name: str, initial_content: str) -> str:
        try:
            d = Path(target_dir).resolve()
            d.mkdir(parents=True, exist_ok=True)
            base = sanitize_filename(file_name.removesuffix(".md").removesuffix(".MD"), "nuovo-documento")
            target = resolve_unique_path(d, f"{base}.md")
            content = initial_content or (
                f'---\ntitle: "{base}"\ndate: "{datetime.now().strftime("%Y-%m-%d")}"\ntags: []\n---\n\n# {base}\n\n'
            )
            self.watcher.mark_self_write(str(target), sha256_text(content))
            atomic_write_text(target, content)
            self.history.create_snapshot(str(target), content, "save", "Creazione file")
            return self.readFile(str(target))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def createFolder(self, parent_dir: str, folder_name: str) -> str:
        try:
            clean = sanitize_filename(folder_name, "nuova-cartella")
            dest = Path(parent_dir).resolve() / clean
            dest.mkdir(parents=True, exist_ok=True)
            return self._ok(str(dest))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def renamePath(self, old_path: str, new_name: str) -> str:
        try:
            old_p = Path(old_path).resolve()
            clean = sanitize_filename(new_name, old_p.name)
            if old_p.is_file() and old_p.suffix.lower() == ".md" and not clean.lower().endswith(".md"):
                clean += ".md"
            target = old_p.parent / clean
            if str(target).lower() != str(old_p).lower():
                if target.exists():
                    target = resolve_unique_path(old_p.parent, clean)
                self.watcher.mark_self_write(str(old_p), "")
                self.watcher.mark_self_write(str(target), "")
                old_p.rename(target)
                self.meta.update_path_refs(str(old_p), str(target))
            return self._ok(str(target))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def moveFile(self, source_path: str, dest_dir: str) -> str:
        try:
            src = Path(source_path).resolve()
            self.watcher.mark_self_write(str(src), "")
            moved = move_file_safe(src, Path(dest_dir).resolve())
            self.watcher.mark_self_write(str(moved), "")
            self.meta.update_path_refs(str(src), str(moved))
            return self._ok(str(moved))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def archiveFile(self, workspace_id: str, file_path: str) -> str:
        try:
            ws = next((w for w in self.meta.get_workspaces() if w["id"] == workspace_id), None)
            if not ws:
                return self._err("Workspace non trovato.")
            src = Path(file_path).resolve()
            rel = os.path.relpath(str(src), ws["path"])
            dest_dir = Path(ws["path"]) / "_archive" / Path(rel).parent
            return self.moveFile(str(src), str(dest_dir))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def restoreArchivedFile(self, workspace_id: str, file_path: str) -> str:
        try:
            ws = next((w for w in self.meta.get_workspaces() if w["id"] == workspace_id), None)
            if not ws:
                return self._err("Workspace non trovato.")
            src = Path(file_path).resolve()
            arch_root = Path(ws["path"]) / "_archive"
            rel = os.path.relpath(str(src), str(arch_root))
            dest_dir = Path(ws["path"]) / Path(rel).parent
            return self.moveFile(str(src), str(dest_dir))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, result=str)
    def pickAndImportFiles(self, target_dir: str) -> str:
        files, _ = QFileDialog.getOpenFileNames(
            self._window,
            self._dlg_str("import_files"),
            str(Path.home()),
            "Markdown & Text (*.md *.markdown *.txt);;All files (*.*)",
        )
        if not files:
            return self._ok([])
        dest = Path(target_dir).resolve()
        dest.mkdir(parents=True, exist_ok=True)
        imported: list[str] = []
        for f in files:
            try:
                src = Path(f)
                text = src.read_text(encoding="utf-8", errors="replace")
                out_path = resolve_unique_path(dest, f"{sanitize_filename(src.stem, 'importato')}.md")
                self.watcher.mark_self_write(str(out_path), sha256_text(text))
                atomic_write_text(out_path, text)
                imported.append(str(out_path))
            except OSError:
                pass
        return self._ok(imported)

    # ------------------------------------------------------------------
    # Markdown Render, Frontmatter, Linter, Converter
    # ------------------------------------------------------------------
    @Slot(str, str, result=str)
    def renderMarkdown(self, content: str, file_path: str) -> str:
        try:
            lang = self._lang()
            rendered = render_markdown_preview(content, lang)
            fm = parse_frontmatter(content)
            issues = lint_markdown_document(content, file_path or None, lang)
            return self._ok({"rendered": rendered, "frontmatter": fm, "issues": issues})
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def applyFrontmatter(self, content: str, fields_json: str) -> str:
        try:
            fields = json.loads(fields_json)
            return self._ok(apply_frontmatter(content, fields))
        except Exception as exc:
            return self._err(str(exc))

    @Slot(str, str, result=str)
    def convertTxt(self, raw_txt: str, options_json: str) -> str:
        try:
            opts = json.loads(options_json)
            md = convert_txt_to_markdown(raw_txt, opts)
            preview = render_markdown_preview(md, self._lang())["html"]
            return self._ok({"markdown": md, "previewHtml": preview})
        except Exception as exc:
            return self._err(str(exc))

    @Slot(result=str)
    def pickTxtFile(self) -> str:
        fp, _ = QFileDialog.getOpenFileName(
            self._window,
            self._dlg_str("pick_txt"),
            str(Path.home()),
            "Text files (*.txt *.text *.log *.md);;All files (*.*)",
        )
        if not fp:
            return self._ok(None)
        p = Path(fp)
        return self._ok({"name": p.stem, "content": p.read_text(encoding="utf-8", errors="replace")})

    # ------------------------------------------------------------------
    # History & Diff
    # ------------------------------------------------------------------
    @Slot(str, result=str)
    def listHistory(self, file_path: str) -> str:
        return self._ok(self.history.list_snapshots(file_path))

    @Slot(str, str, str, result=str)
    def getHistoryDiff(self, file_path: str, snapshot_id: str, current_content: str) -> str:
        snap = self.history.get_snapshot(file_path, snapshot_id)
        if not snap:
            return self._err("Snapshot non trovato.")
        diff = self.history.compute_diff(snap["content"], current_content)
        return self._ok({"snapshot": snap, "diff": diff})

    @Slot(str, str, result=str)
    def computeTextDiff(self, old_text: str, new_text: str) -> str:
        return self._ok(self.history.compute_diff(old_text, new_text))

    @Slot(str, str, str, result=str)
    def createManualSnapshot(self, file_path: str, content: str, label: str) -> str:
        snap = self.history.create_snapshot(file_path, content, "manual", label or "Snapshot manuale")
        return self._ok(snap)

    @Slot(str, str, str, result=str)
    def restoreSnapshot(self, file_path: str, snapshot_id: str, current_content: str) -> str:
        snap = self.history.get_snapshot(file_path, snapshot_id)
        if not snap:
            return self._err("Snapshot non trovato.")
        self.history.create_snapshot(
            file_path, current_content, "pre-restore", "Backup automatico pre-ripristino"
        )
        p = Path(file_path).resolve()
        self.watcher.mark_self_write(str(p), sha256_text(snap["content"]))
        atomic_write_text(p, snap["content"])
        return self.readFile(str(p))

    # ------------------------------------------------------------------
    # To-do Lists
    # ------------------------------------------------------------------
    @Slot(result=str)
    def pickTodoDirectory(self) -> str:
        folder = QFileDialog.getExistingDirectory(
            self._window, self._dlg_str("pick_todo_dir"), str(self.todo.get_todo_dir())
        )
        if not folder:
            return self._ok(None)
        self.meta.update_settings({"todoDirectory": str(Path(folder).resolve())})
        return self._ok(str(Path(folder).resolve()))

    @Slot(result=str)
    def listTodoLists(self) -> str:
        return self._ok(self.todo.list_all())

    @Slot(str, str, result=str)
    def createTodoList(self, title: str, description: str) -> str:
        return self._ok(self.todo.create_list(title, description))

    @Slot(str, result=str)
    def saveTodoList(self, list_json: str) -> str:
        return self._ok(self.todo.save_list(json.loads(list_json)))

    @Slot(str, result=str)
    def deleteTodoList(self, file_path: str) -> str:
        self.todo.delete_list(file_path)
        return self._ok(True)

    @Slot(str, str, result=str)
    def exportTodos(self, lists_json: str, fmt: str) -> str:
        lists = json.loads(lists_json)
        if not lists:
            return self._err("Nessuna lista da esportare.")
        base = sanitize_filename(lists[0]["title"] if len(lists) == 1 else "morbeus-todo-raccolta")
        if fmt == "md":
            content = self.todo.export_lists_markdown(lists)
            return self._save_text_dialog(content, f"{base}.md", "Markdown (*.md)")
        if fmt == "txt":
            content = self.todo.export_lists_txt(lists)
            return self._save_text_dialog(content, f"{base}.txt", "Plain Text (*.txt)")
        if fmt == "pdf":
            html_body = self.todo.export_lists_pdf_html(lists)
            settings = self.meta.get_settings()
            return self._start_pdf_export(
                {
                    "htmlBody": html_body,
                    "title": lists[0]["title"] if len(lists) == 1 else "Raccolta Liste To-do",
                    "theme": settings.get("theme", "light"),
                    "fontFamily": settings.get("fontFamily", "inter"),
                    "marginMm": 16,
                    "showHeader": True,
                    "showFooter": True,
                    "defaultFileName": f"{base}.pdf",
                    "language": self._lang(),
                }
            )
        return self._err("Formato non supportato.")

    # ------------------------------------------------------------------
    # Export (Markdown, HTML, PDF)
    # ------------------------------------------------------------------
    @Slot(str, str, result=str)
    def generateExportPreview(self, markdown_text: str, options_json: str) -> str:
        opts = json.loads(options_json)
        kind = opts.get("kind", "html")
        if kind == "markdown":
            out = export_markdown_text(
                markdown_text,
                bool(opts.get("includeFrontmatter", True)),
                bool(opts.get("normalizeSpacing", True)),
            )
            return self._ok(out)
        if kind == "html":
            out = export_html_document(
                markdown_text,
                str(opts.get("mode", "standalone")),
                str(opts.get("style", "morbeus-light")),
                bool(opts.get("externalNoopener", True)),
                str(opts.get("title") or "Morbeus Markdown Document"),
            )
            return self._ok(out)
        return self._err("Tipo export non valido.")

    def _save_text_dialog(self, content: str, default_name: str, file_filter: str) -> str:
        out_path, _ = QFileDialog.getSaveFileName(
            self._window,
            self._dlg_str("export_file"),
            str(Path.home() / default_name),
            file_filter,
        )
        if not out_path:
            return self._ok({"canceled": True})
        atomic_write_text(Path(out_path), content)
        return self._ok({"canceled": False, "savedPath": out_path})

    @Slot(str, str, str, result=str)
    def saveTextExport(self, content: str, default_name: str, file_filter: str) -> str:
        try:
            return self._save_text_dialog(content, default_name, file_filter)
        except Exception as exc:
            return self._err(str(exc))

    def _start_pdf_export(self, options: dict[str, Any]) -> str:
        default_name = str(options.get("defaultFileName") or "documento.pdf")
        if not default_name.lower().endswith(".pdf"):
            default_name += ".pdf"
        out_path, _ = QFileDialog.getSaveFileName(
            self._window,
            self._dlg_str("export_pdf"),
            str(Path.home() / default_name),
            "PDF Document (*.pdf)",
        )
        if not out_path:
            return self._ok({"canceled": True})
        options.setdefault("language", self._lang())

        def _done(success: bool, result_path: str) -> None:
            self.pdfExportCompleted.emit(
                json.dumps(
                    {"ok": success, "savedPath": result_path if success else None, "error": None if success else result_path},
                    ensure_ascii=False,
                )
            )

        self.pdf.export_html_to_pdf(out_path, options, _done)
        return self._ok({"canceled": False, "pending": True, "savedPath": out_path})

    @Slot(str, result=str)
    def exportPdf(self, options_json: str) -> str:
        try:
            options = json.loads(options_json)
            return self._start_pdf_export(options)
        except Exception as exc:
            return self._err(str(exc))
