"""End-to-end regression tests against the real WebEngine window.

    python tests/test_ui.py            all groups, a few in parallel
    python tests/test_ui.py saving     one group

Every group runs in its own process with a temporary profile: user data is never touched.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
GROUPS: dict[str, Callable[["Env"], None]] = {}


def group(fn: Callable[["Env"], None]) -> Callable[["Env"], None]:
    GROUPS[fn.__name__] = fn
    return fn


class Env:
    def __init__(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="morbeus-test-", dir=os.environ.get("MORBEUS_TEST_TMP"))).resolve()
        self.ws = self.tmp / "ws"
        self.ws.mkdir()
        for var in ("APPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "HOME"):
            os.environ[var] = str(self.tmp / "profile")
        (self.tmp / "profile").mkdir()
        os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
        os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] = "--disable-gpu --log-level=3"
        if sys.argv[-1].endswith("_reduced_motion"):  # as with Windows animations turned off
            os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] += " --force-prefers-reduced-motion"

        from PySide6.QtWidgets import QApplication

        from morbeus_app import bridge, main_window, offline
        from morbeus_app.storage import MetaStore

        self.app = QApplication.instance() or QApplication(["test"])
        self.mw, self.meta = main_window, MetaStore.create()
        profile = main_window.QWebEngineProfile
        main_window.QWebEngineProfile = lambda _name, parent: profile(parent)  # off-the-record

        self.requests: list[str] = []
        self.opened: list[str] = []
        original = offline.OfflineRequestInterceptor.interceptRequest

        def spy(this: Any, info: Any) -> None:
            url = info.requestUrl()
            if url.host():
                self.requests.append(url.toString())
            original(this, info)

        offline.OfflineRequestInterceptor.interceptRequest = spy

        class NoDesktop:
            openUrl = staticmethod(lambda url: self.opened.append(url.toString()) or True)

        main_window.QDesktopServices = NoDesktop
        bridge.QDesktopServices = NoDesktop
        self.failures = 0

    def check(self, label: str, ok: Any) -> None:
        self.failures += not ok
        print(f"  [{'PASS' if ok else 'FAIL'}] {label}", flush=True)

    def put(self, files: dict[str, str | bytes]) -> None:
        for name, data in files.items():
            path = self.ws / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data if isinstance(data, bytes) else data.encode("utf-8"))

    def read(self, name: str) -> str:
        return (self.ws / name).read_text(encoding="utf-8")

    def start(self, files: dict[str, str | bytes], first: str | None = None, **settings: Any) -> None:
        self.put(files)
        self.meta.add_workspace(str(self.ws))
        if settings:
            self.meta.update_settings(settings)
        if first:
            self.meta.record_recent(str(self.ws / first))
            path = str((self.ws / first).resolve())
            self.meta.update_settings({"reopenFiles": True, "openFiles": [path], "activeFile": path})
        self.window = self.mw.MorbeusMainWindow(ROOT)
        self.window.show()
        assert self.until("!!document.querySelector('#editorial-doc')", 15), "the window did not start"

    def wait(self, seconds: float) -> None:
        from PySide6.QtCore import QEventLoop, QTimer

        loop = QEventLoop()
        QTimer.singleShot(int(seconds * 1000), loop.quit)
        loop.exec()

    def js(self, code: str) -> Any:
        from PySide6.QtCore import QEventLoop, QTimer

        out: list[Any] = []
        loop = QEventLoop()
        self.window.page.runJavaScript(code, 0, lambda v: (out.append(v), loop.quit()))
        QTimer.singleShot(8000, loop.quit)
        loop.exec()
        return out[0] if out else None

    def ajs(self, body: str) -> Any:
        self.js("window.__r=null;(async()=>{%s})().then(v=>window.__r=JSON.stringify({v:v===undefined?null:v}))"
                ".catch(e=>window.__r=JSON.stringify({error:String(e)}))" % body)
        self.until("window.__r!==null", 12)
        return json.loads(self.js("window.__r") or '{"error":"timeout"}')

    def until(self, cond: str | Callable[[], Any], seconds: float = 4) -> bool:
        end = time.time() + seconds
        while time.time() < end:
            if (cond() if callable(cond) else self.js(cond) is True):
                return True
            self.wait(0.05)
        return False

    def open(self, name: str) -> bool:
        self.js("MorbeusApp.openFile(%s)" % json.dumps(str(self.ws / name)))
        return self.until("(document.querySelector('.doc-tab.active')||{dataset:{}}).dataset.tabPath===%s"
                          % json.dumps(str(self.ws / name)))

    def type(self, text: str) -> None:
        self.js("(()=>{const t=document.getElementById('md-textarea');t.value+=%s;t.dispatchEvent(new Event('input'))})()"
                % json.dumps(text))

    def text(self) -> str:
        return self.js("document.getElementById('md-textarea').value")

    def click(self, selector: str) -> None:
        assert self.js("(()=>{const b=document.querySelector(%s);if(!b)return false;b.click();return true})()" % json.dumps(selector)), f"no {selector}"

    def view(self, name: str, ready: str) -> None:
        self.click(f"#main-nav [data-view={name}]")
        assert self.until(f"!!document.querySelector({json.dumps(ready)})"), name


@group
def untrusted_documents(e: Env) -> None:
    target = e.tmp / "pwned.md"
    code = "MorbeusAPI.writeFile(String.fromCharCode(%s),String(1))" % ",".join(str(ord(c)) for c in str(target))
    e.start({
        "seq.md": "```mermaid\nsequenceDiagram\n participant A as Alice<img src=x onerror=\"%s\">$$\\\\text{A}$$\n A->>B: hi\n```\n" % code,
        "click.md": "```mermaid\nflowchart LR\n A-->B\n click A href \"javascript:%s\"\n```\n" % code,
        "unc.md": "![l](//evil.example/share/x.png)\n\n![r](https://evil.example/x.png)\n",
        "js.md": "[x](javascript:alert(1))\n",
    }, "unc.md")
    e.wait(0.5)
    e.check("network images are never requested", not e.requests)
    for name in ("seq.md", "click.md"):
        e.open(name)
        e.check(f"{name}: the diagram still renders", e.until("!!document.querySelector('#editorial-doc svg')", 8))
        e.js("document.querySelectorAll('#editorial-doc svg a').forEach(a=>a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})))")
        e.wait(0.8)
        e.check(f"{name}: its script does not run", not target.exists())
    e.js("window.__x=0;const s=document.createElement('div');s.innerHTML='<img src=x onerror=\"window.__x=1\">';document.body.appendChild(s)")
    e.wait(0.3)
    e.check("CSP blocks inline handlers", e.js("window.__x") == 0)
    e.check("the bridge refuses non-Markdown files",
            "error" in e.ajs("return MorbeusAPI.writeFile(%s,'x','')" % json.dumps(str(e.tmp / "x.bat"))))
    e.check("the bridge refuses unknown network hosts",
            "error" in e.ajs("return MorbeusAPI.readFile('//evil.example/s/x.md')"))
    e.ajs("return MorbeusAPI.updateSettings({todoDirectory:'C:/x',theme:'light'})")
    e.check("paths cannot be changed through settings", e.meta.load()["settings"]["todoDirectory"] != "C:/x")


@group
def links(e: Env) -> None:
    page = e.tmp / "page.html"
    page.write_text("<h1>other</h1>", encoding="utf-8")
    e.start({"a.md": "# A\n\n[due](sub/due.md) [html](%s) [web](https://example.com/) [top](#a) [no](manca.md)\n"
             % page.as_posix(), "sub/due.md": "# Due\n"}, "a.md")
    e.js("window.__shown=null;MorbeusAPI.showInFolder=async(p)=>{window.__shown=p}")
    e.click("#editorial-doc a[href*='page.html']")
    e.check("a local HTML file is only shown in its folder", e.until("(window.__shown||'').endsWith('page.html')"))
    e.click("#editorial-doc a[href*='example.com']")
    e.check("web links open in the system browser", e.until(lambda: e.opened == ["https://example.com/"]))
    e.click("#editorial-doc a[href='manca.md']")
    e.wait(0.3)
    e.window.page.runJavaScript("location.href=%s" % json.dumps(page.as_uri()))
    e.wait(0.5)
    e.check("the window never leaves the bundled UI", e.js("!!document.getElementById('shell')") is True)
    e.click("#editorial-doc a[href*='due.md']")
    e.check("relative .md links open in the editor", e.until(lambda: e.text() == "# Due\n"))


@group
def saving(e: Env) -> None:
    e.start({"a.md": "# A\n", "b.md": "# B\n", "date.md": "---\nupdated: 2024-01-01\n---\nciao\n",
             "old.md": "perché\r\n".encode("cp1252")}, "a.md")
    e.type("SWITCH")
    e.open("b.md")
    e.check("edits survive an immediate tab switch", e.until(lambda: "SWITCH" in e.read("a.md")))
    e.open("a.md")
    e.type("TAB")
    e.click(".doc-tab.active .doc-tab-close")
    e.check("edits survive closing the tab", e.until(lambda: "TAB" in e.read("a.md")))
    e.open("b.md")
    e.js("(()=>{const o=MorbeusAPI.writeFile;MorbeusAPI.writeFile=async(...x)=>{const r=await o(...x);await new Promise(s=>setTimeout(s,400));return r}})()")
    e.type("UNO")
    e.wait(1.15)
    e.type("DUE")
    e.check("text typed while saving is saved too", e.until(lambda: "UNODUE" in e.read("b.md"), 5))
    e.check("YAML dates do not prevent opening", e.open("date.md"))
    e.open("old.md")
    e.type("x")
    e.until(lambda: (e.ws / "old.md").read_bytes().endswith(b"x"))
    e.check("legacy encoding and CRLF are kept", (e.ws / "old.md").read_bytes() == "perché\r\nx".encode("cp1252"))
    e.open("a.md")
    e.type("CLOSE")
    e.window.close()
    e.check("edits survive closing the app", e.until(lambda: "CLOSE" in e.read("a.md")))
    e.check("the window then closes", e.until(lambda: not e.window.isVisible()))


@group
def closing_unsaved(e: Env) -> None:
    e.start({"a.md": "# A\n"}, "a.md", autosaveEnabled=False)
    e.type("bozza")
    e.window.close()
    e.check("closing with unsaved text asks first", e.until("document.getElementById('action-dialog').open"))
    e.click("#action-dialog-cancel")
    e.wait(0.4)
    e.check("cancel keeps the window open", e.window.isVisible() and "bozza" in e.text())
    e.window.close()
    e.until("document.getElementById('action-dialog').open")
    e.click("#action-dialog-submit")
    e.check("confirming closes it", e.until(lambda: not e.window.isVisible()))
    e.check("the file is untouched", e.read("a.md") == "# A\n")


@group
def external_changes(e: Env) -> None:
    e.start({"a.md": "# A\n", "bg.md": "# BG\n", "ren.md": "# R\n"}, "a.md")
    e.wait(0.5)
    (e.ws / "t.tmp").write_text("# FUORI\n", encoding="utf-8")
    os.replace(e.ws / "t.tmp", e.ws / "a.md")
    e.check("an atomic replace is detected", e.until(lambda: "FUORI" in e.text()))
    e.open("bg.md")
    e.open("a.md")
    (e.ws / "bg.md").write_text("# BG2\n", encoding="utf-8")
    e.wait(1)
    e.open("bg.md")
    e.check("background tabs are refreshed", e.until(lambda: e.text() == "# BG2\n"))
    e.js("MorbeusApp.state.settings.autosaveDelayMs=60000")
    e.type("mio")
    (e.ws / "bg.md").write_text("# BG3\n", encoding="utf-8")
    e.check("a conflict is raised", e.until("!!(MorbeusApp.activeDoc().conflict)"))
    e.ajs("await MorbeusApp.saveActiveDocument()")
    e.check("a conflict never overwrites the disk", e.read("bg.md") == "# BG3\n")
    e.ajs("await MorbeusApp.resolveConflictKeep()")
    e.check("keeping mine writes it", e.read("bg.md") == "# BG2\nmio")
    e.check("the other version is in the history", any("BG3" in (e.window.bridge.history.get_snapshot(str(e.ws / "bg.md"), s["id"]) or {}).get("content", "")
                                                       for s in e.window.bridge.history.list_snapshots(str(e.ws / "bg.md"))))
    e.js("MorbeusApp.state.settings.autosaveDelayMs=300")
    e.open("ren.md")
    ren = json.dumps(str(e.ws / "ren.md"))
    e.ajs("await MorbeusApp.relocateDoc(%s,()=>MorbeusAPI.renamePath(%s,'nuovo'))" % (ren, ren))
    e.js("MorbeusApp.renderCurrentView()")
    e.type("x")
    e.check("a renamed document keeps saving to the new file", e.until(lambda: e.read("nuovo.md") == "# R\nx"))
    e.wait(0.5)
    e.check("the old file does not come back", not (e.ws / "ren.md").exists())


@group
def sidebar_files(e: Env) -> None:
    single = e.tmp / "singolo.md"
    single.write_text("# Singolo\n", encoding="utf-8")
    e.start({})
    from morbeus_app import bridge

    class Dialog:
        getOpenFileNames = staticmethod(lambda *_a: ([str(single)], ""))

    bridge.QFileDialog = Dialog
    e.meta.remove_workspace(e.meta.get_workspaces()[0]["id"])
    e.ajs("await MorbeusApp.refreshBootstrap()")
    e.click("#btn-import-files")
    e.check("a file opens without connecting a folder", e.until(lambda: e.text() == "# Singolo\n"))
    e.check("it is listed on its own", e.until("document.querySelectorAll('[data-loose-unlink]').length===1"))
    e.view("library", "[data-del-doc]")
    e.check("it is in the library, without folder-only actions",
            e.js("document.querySelectorAll('[data-del-doc]').length===1&&!document.querySelector('[data-arch-doc],[data-move-doc]')"))
    found = e.ajs("return (await MorbeusAPI.searchDocuments('singolo')).map(d=>d.name)")
    e.check("it is found by the search", found == {"v": ["singolo.md"]})
    e.view("editor", "#md-textarea")
    e.type("nuovo")
    e.click("[data-loose-unlink]")
    e.check("it can be unlinked", e.until("!document.querySelector('[data-loose-unlink]')&&!MorbeusApp.state.openTabs.some(d=>d.name==='singolo.md')"))
    e.check("the file stays on disk with the last edit", single.read_text(encoding="utf-8") == "# Singolo\nnuovo")
    e.check("it does not come back at the next start", str(single) not in e.meta.load()["recentFiles"])

    e.put({"a.md": "# A\n", "b.md": "# B\n"})
    e.meta.add_workspace(str(e.ws))
    e.ajs("await MorbeusApp.refreshBootstrap()")
    rows = "[...document.querySelectorAll('[data-file-remove]')].map(b=>b.dataset.fileRemove.slice(-4)).join()"
    e.open("a.md")
    e.click("[data-file-remove$='a.md']")
    e.until("document.getElementById('action-dialog').open")
    e.click("#action-dialog-submit")
    e.check("a workspace file can leave the list", e.until(rows + "==='b.md'") and (e.ws / "a.md").exists())
    e.click("[data-show-hidden]")
    e.check("and can be shown again", e.until(rows + "==='a.md,b.md'"))
    trashed: list[str] = []
    e.window.bridge._move_to_trash = lambda p: (trashed.append(p.name), p.unlink())
    e.click("[data-file-remove$='b.md']")
    e.until("document.getElementById('action-dialog').open")
    e.js("document.getElementById('af-mode').value='trash'")
    e.click("#action-dialog-submit")
    e.check("or be moved to the trash", e.until(rows + "==='a.md'") and trashed == ["b.md"])
    answer = e.ajs("""const d=document.getElementById('action-dialog');
        const asked=MorbeusApp.confirm({title:'x',text:'y',okLabel:'z'});
        d.dispatchEvent(new Event('close')); await new Promise(r=>setTimeout(r,50));
        document.getElementById('action-dialog-submit').click(); return await asked""")
    e.check("a late close event of an earlier dialog does not answer the next question", answer == {"v": True})
    e.view("library", "[data-del-doc]")
    e.click("[data-del-doc]")
    e.check("the library asks before deleting", e.until("document.getElementById('action-dialog').open") and trashed == ["b.md"])
    e.click("#action-dialog-submit")
    e.check("then moves the file to the trash", e.until("!document.querySelector('[data-del-doc]')") and trashed == ["b.md", "a.md"])
    e.check("without leaving the library", e.js("MorbeusApp.state.view") == "library")


@group
def startup(e: Env) -> None:
    e.put({"a.md": "# A\n", "b.md": "# B\n"})
    paths = [str((e.ws / name).resolve()) for name in ("a.md", "sparito.md", "b.md")]
    for path in paths:
        e.meta.record_recent(path)
    e.start({})
    e.wait(0.5)
    e.check("it starts from the example, not from recent files",
            e.js("MorbeusApp.state.openTabs.length===1 && MorbeusApp.activeDoc().isScratchpad"))
    # Task lists: the text must flow as one paragraph, not as columns.
    e.window.resize(1150, 800)
    e.wait(0.5)
    e.check("task list text is not split into columns", e.js("""[...document.querySelectorAll('#editorial-doc li.task-list-item')].every(li=>{
      const r=document.createRange();r.selectNodeContents(li);const box=li.getBoundingClientRect(),pad=parseFloat(getComputedStyle(li).paddingLeft);
      const rows={};[...r.getClientRects()].filter(c=>c.width>2).forEach(c=>{const k=Math.round(c.bottom/12);rows[k]=Math.min(rows[k]??1e9,c.left)});
      return getComputedStyle(li).display==='list-item' && Object.values(rows).some(x=>x<box.left+pad)})"""))
    e.ajs("await MorbeusApp.updateSettings({outlineOpen:true})")
    e.wait(0.5)
    e.check("a wide table scrolls by itself, not the whole preview", e.js("(p=>p.scrollWidth<=p.clientWidth)(document.getElementById('preview-scroll'))"))
    e.ajs("await MorbeusApp.updateSettings({reopenFiles:true})")
    for name in ("a.md", "b.md"):
        e.ajs("await MorbeusApp.openFile(%s)" % json.dumps(str(e.ws / name)))
    e.js("MorbeusApp.switchTab(%s)" % json.dumps(paths[0]))
    e.window.close()
    e.until(lambda: not e.window.isVisible())
    saved = e.meta.load()["settings"]
    e.check("closing remembers the open tabs", saved["openFiles"] == [paths[0], paths[2]] and saved["activeFile"] == paths[0])
    e.meta.update_settings({"openFiles": paths})
    e.start({})
    e.check("with the option on they come back, skipping missing ones",
            e.until("MorbeusApp.state.openTabs.length===2") and e.until(lambda: e.text() == "# A\n"))


@group
def todo(e: Env) -> None:
    folder = e.tmp / "td"
    folder.mkdir()
    note = folder / "note.md"
    note.write_text("---\nowner: Anna\n---\n# Note\n\nParagrafo prezioso\n\n- [ ] uno\n- [ ] due\n", encoding="utf-8")
    e.start({"b.md": "# B\n"}, "b.md", todoDirectory=str(folder))
    e.view("todo", "[data-td-chk]")
    e.click("[data-td-chk]")
    e.check("ticking a box changes only that box", e.until(lambda: note.read_text(encoding="utf-8") ==
            "---\nowner: Anna\n---\n# Note\n\nParagrafo prezioso\n\n- [x] uno\n- [ ] due\n"))
    e.until("document.querySelector('[data-td-chk]').checked")
    e.click("#td-down-0")
    e.check("items can be reordered from the keyboard", e.until(lambda: "- [ ] due\n- [x] uno" in note.read_text(encoding="utf-8")))
    e.wait(0.4)
    e.click("#td-del")
    e.check("delete asks for confirmation", e.until("document.getElementById('action-dialog').open") and note.exists())
    e.click("#action-dialog-cancel")
    e.wait(0.3)
    e.check("cancel keeps the list", note.exists())


@group
def export(e: Env) -> None:
    import http.server
    import threading

    from PySide6.QtCore import QSize
    from PySide6.QtGui import QImage
    from PySide6.QtPdf import QPdfDocument

    hits: list[str] = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            hits.append(self.path)
            self.send_response(404)
            self.end_headers()

        def log_message(self, *_a: Any) -> None:
            pass

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    red = QImage(300, 300, QImage.Format.Format_RGB32)
    red.fill(0xFF0000)
    red.save(str(e.ws / "una foto.png"))
    e.start({"d.md": "# Doc\n\n![p](una%%20foto.png)\n\n![r](http://127.0.0.1:%d/p.png)\n\n> [!NOTE]\n> nota\n\n$$E=mc^2$$\n\n```mermaid\nflowchart LR\n A[Inizio]-->B[Fine]\n```\n" % server.server_port}, "d.md")
    e.check("local images are visible in the preview", e.until("(document.querySelector('#editorial-doc img')||{}).naturalWidth===300"))
    e.check("math is typeset in the preview", e.until("!!document.querySelector('#editorial-doc .katex')"))

    body = e.ajs("const r=await MorbeusAPI.renderMarkdown(MorbeusApp.activeDoc().content,MorbeusApp.activeDoc().path);"
                 "return MorbeusEditor.renderForPdf(r.rendered.html+'<img src=\"http://127.0.0.1:%d/direct.png\">','light')" % server.server_port)["v"]

    def pdf(name: str, html: str) -> QPdfDocument:
        done: list[Any] = []
        e.window.bridge.pdf.export_html_to_pdf(str(e.tmp / name), {"htmlBody": html, "title": "T"}, lambda ok, info: done.append((ok, info)))
        e.until(lambda: done, 40)
        e.check(f"{name} is written", done and done[0][0])
        doc = QPdfDocument(e.app)
        doc.load(str(e.tmp / name))
        return doc

    doc = pdf("doc.pdf", body)
    text = "".join(doc.getAllText(i).text() for i in range(doc.pageCount()))
    e.check("the PDF contains the diagram, not its source", "Inizio" in text and "flowchart" not in text)
    e.check("the PDF contains typeset math", "$$" not in text and "mc" in text)
    pages = [doc.render(i, QSize(600, 850)) for i in range(doc.pageCount())]
    reds = sum(im.pixelColor(x, y).red() > 240 and im.pixelColor(x, y).green() < 20 for im in pages for x in range(0, 600, 6) for y in range(0, 850, 6))
    e.check("the PDF contains the local image", reds > 50)
    e.check("nothing was requested from the network", not hits)
    e.check("documents above 2 MB can be exported", pdf("big.pdf", "<p>" + "parola " * 320000 + "</p>").pageCount() > 5)

    out = e.ajs("const d=MorbeusApp.activeDoc();const h=await MorbeusAPI.generateExportPreview(d.content,{kind:'html',mode:'standalone',style:'morbeus-light',title:'T'});"
                "return MorbeusEditor.enrichExportHtml(h,'light')").get("v") or ""
    for part in ("<svg", "<math", "callout-note"):
        e.check(f"HTML export contains {part}", part in out)


@group
def line_numbers(e: Env) -> None:
    long = "parola lunga " * 30
    text = "# Titolo\n\n" + "".join(f"riga {i} {long if i % 3 == 0 else ''}\n\n\t- voce **{i}**\n" for i in range(60)) + "fine"
    e.start({"a.md": text}, "a.md", lineNumbers=True)
    # Ground truth: the height of the textarea content when it is cut right before a given line.
    probe = """(()=>{const t=document.getElementById('md-textarea'),g=document.getElementById('line-gutter'),L=t.value.split('\\n');
      const c=t.cloneNode();c.removeAttribute('id');c.style.cssText='position:absolute;visibility:hidden;min-height:0;height:0;max-width:none;width:'+t.offsetWidth+'px;overflow-y:scroll';
      t.parentElement.appendChild(c);const cs=getComputedStyle(t),lh=parseFloat(cs.lineHeight),pad=parseFloat(cs.paddingBottom);let worst=0;
      if(g.children.length!==L.length)worst=9999;
      for(let n=1;n<L.length&&worst<9999;n+=7){c.value=L.slice(0,n+1).map((x,i)=>i===n?'':x).join('\\n');
        const want=c.scrollHeight-pad-lh,got=g.children[n].getBoundingClientRect().top-g.getBoundingClientRect().top+g.scrollTop;worst=Math.max(worst,Math.abs(want-got));}
      c.remove();return Math.round(worst*10)/10})()"""

    def aligned(label: str) -> None:
        e.wait(0.4)
        off = e.js(probe)
        e.check(f"{label}: numbers match their lines (off by {off}px)", isinstance(off, (int, float)) and off <= 2)

    aligned("wrapped text")
    e.check("every wrapped row has its mark, single rows have none", e.js("""(()=>{const g=document.getElementById('line-gutter'),h=parseFloat(getComputedStyle(g).lineHeight);
      const n=[...g.children].map(c=>[Math.round(c.getBoundingClientRect().height/h)-1,c.querySelectorAll('.wrap-mark').length]);
      return n.some(x=>x[0]>0)&&n.every(x=>x[0]===x[1])})()"""))
    e.ajs("await MorbeusApp.updateSettings({editorZoom:140})")
    aligned("zoom")
    e.ajs("await MorbeusApp.updateSettings({splitRatio:30})")
    aligned("narrow split")
    e.js("(()=>{const t=document.getElementById('md-textarea');t.value=t.value.replace('riga 5','nuova\\n\\nriga '+'lunga '.repeat(80));t.dispatchEvent(new Event('input'))})()")
    aligned("after typing")
    e.js("document.getElementById('md-textarea').scrollTop=1e6")
    e.wait(0.2)
    e.check("they stay together at the end of the document",
            e.js("Math.abs(document.getElementById('line-gutter').scrollTop-document.getElementById('md-textarea').scrollTop)<1"))


@group
def outline(e: Env) -> None:
    long = "parola lunga " * 25
    text = "".join(f"## Titolo {i}\n\n{long if i % 2 else 'breve'}\n\n- voce {i}\n\n" for i in range(40))
    e.start({"a.md": text}, "a.md", lineNumbers=True, outlineOpen=False)
    e.window.resize(1500, 800)
    e.wait(0.6)
    # Number of the line shown at the top edge of the editor, read from the (tested) gutter.
    top = """(()=>{const g=document.getElementById('line-gutter'),y=g.getBoundingClientRect().top+36;
      return [...g.children].findIndex(c=>c.getBoundingClientRect().bottom>y+2)+1})()"""
    width = "document.getElementById('md-textarea').clientWidth"

    def settled() -> tuple[Any, Any]:
        """Position once it stops changing: slow machines need longer than a fixed wait."""
        seen: list[tuple[Any, Any]] = []
        for _ in range(40):
            seen.append((e.js(top), e.js(width)))
            if len(seen) > 5 and len(set(seen[-6:])) == 1:
                break
            e.wait(0.1)
        return seen[-1]

    e.ajs("await document.fonts.ready; await MorbeusApp.updateSettings({splitRatio:40})")
    settled()
    e.js("document.getElementById('md-textarea').scrollTop=2000")
    before = settled()
    # Records who moves the editor, so that a failure on another machine explains itself.
    e.js("""(()=>{const d=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');window.__moves=[];
      Object.defineProperty(Element.prototype,'scrollTop',{configurable:true,get(){return d.get.call(this)},set(v){const from=d.get.call(this);d.set.call(this,v);
        if(this.id==='md-textarea'||this.id==='line-gutter')__moves.push([this.id,from,v,this.clientWidth,new Error().stack.split('\\n').slice(2,5).map(x=>x.trim().split(' ')[1]).join('<')])}});
      document.addEventListener('scroll',(ev)=>__moves.push(['scroll '+ev.target.id,ev.target.scrollTop]),true)})()""")
    place = "(t=>[t.scrollTop,t.scrollHeight,t.clientHeight,document.getElementById('line-gutter').scrollTop,document.getElementById('line-gutter').scrollHeight].join())(document.getElementById('md-textarea'))"
    start = e.js(place)
    for state in ("opening", "closing"):
        e.click("#btn-outline")
        e.wait(0.3)
        after = settled()
        e.check(f"split: {state} it does not rewrap or move the text (line, width: {before} -> {after})", after == before)
        if after != before:
            print("  [FAIL] details", start, "->", e.js(place), e.js("JSON.stringify(__moves)"), flush=True)
    # Scroll events that do not come from the user must not drag the editor (they arrive late on slow machines).
    drag = """const t=document.getElementById('md-textarea'),p=document.getElementById('preview-scroll'),wait=(ms)=>new Promise(r=>setTimeout(r,ms));
      let worst=0;for(const y of [700,1500,2000,2700,3300]){t.scrollTop=y;await wait(250);const from=t.scrollTop;%s;await wait(120);worst=Math.max(worst,Math.abs(t.scrollTop-from));%s;await wait(250)}return worst"""
    moved = e.ajs(drag % ("p.dispatchEvent(new Event('scroll'))", ""))["v"]
    e.check(f"a late echo of the sync does not move the editor ({moved}px)", moved <= 1)
    moved = e.ajs(drag % ("p.style.flex='0 0 70%';p.dispatchEvent(new Event('scroll'))", "p.style.flex=''"))["v"]
    e.check(f"a resize of the preview does not move the editor ({moved}px)", moved <= 1)
    moved = e.ajs(drag % ("p.scrollTop+=60", ""))["v"]
    e.check(f"nor does a correction made by the browser ({moved}px)", moved <= 1)
    e.js("(p=>{p.dispatchEvent(new WheelEvent('wheel'));p.scrollTop=0})(document.getElementById('preview-scroll'))")
    e.check("scrolling the preview still leads the editor", e.until("document.getElementById('md-textarea').scrollTop<2"))
    e.ajs("await MorbeusApp.updateSettings({splitRatio:50})")
    e.ajs("await MorbeusApp.updateSettings({editorLayout:'editor'})")
    settled()
    e.js("document.getElementById('md-textarea').scrollTop=2000")
    line = settled()[0]
    for state in ("opening", "closing"):
        e.click("#btn-outline")
        e.wait(0.5)
        e.check(f"editor only: {state} it keeps the reading position ({line} -> {e.js(top)})", abs(e.js(top) - line) <= 1)
    e.ajs("await MorbeusApp.updateSettings({editorLayout:'split',outlineOpen:true})")
    e.wait(0.4)
    e.js("[...document.querySelectorAll('[data-toc-line]')].find(b=>b.innerText.trim()==='Titolo 21').click()")
    e.wait(1.2)
    want = text[: text.index("## Titolo 21\n")].count("\n") + 1
    e.check(f"clicking a heading shows it at the top (line {want}, got {e.js(top)})", 0 <= want - e.js(top) <= 1)
    offset = "Math.round([...document.querySelectorAll('#editorial-doc h2')].find(h=>h.innerText==='Titolo 21').getBoundingClientRect().top-document.getElementById('preview-scroll').getBoundingClientRect().top)"
    e.check(f"and in the preview ({e.js(offset)}px)", abs(e.js(offset)) < 80)
    e.check("the narrowed preview does not overflow sideways", e.js("(p=>p.scrollWidth<=p.clientWidth)(document.getElementById('preview-scroll'))"))
    # Scroll sync: the same line must be at the same relative height in both panes.
    e.js("document.getElementById('md-textarea').scrollTop=0")
    e.wait(0.3)
    drift = """(()=>{const t=document.getElementById('md-textarea'),g=document.getElementById('line-gutter'),p=document.getElementById('preview-scroll');
      const f=t.scrollTop/(t.scrollHeight-t.clientHeight),pr=p.getBoundingClientRect(),gr=g.getBoundingClientRect();
      const y=gr.top+f*gr.height,ln=[...g.children].findIndex(c=>c.getBoundingClientRect().bottom>=y)+1;
      const q=pr.top+(p.scrollTop/(p.scrollHeight-p.clientHeight))*pr.height;let best=1;
      p.querySelectorAll('[data-line]').forEach(n=>{if(n.getBoundingClientRect().top<=q+4)best=Math.max(best,+n.dataset.line)});return Math.abs(ln-best)})()"""
    worst = 0
    for y in (900, 2500, 4200):
        e.js(f"document.getElementById('md-textarea').scrollTop={y}")
        e.wait(0.3)
        worst = max(worst, e.js(drift))
    e.check(f"scrolling keeps both panes on the same block (off by {worst} lines)", worst <= 3)
    e.js("document.getElementById('md-textarea').scrollTop=1e6")
    e.wait(0.3)
    e.check("and both reach the end", e.js("(p=>p.scrollHeight-p.clientHeight-p.scrollTop<3)(document.getElementById('preview-scroll'))"))


@group
def outline_reduced_motion(e: Env) -> None:
    outline(e)


@group
def layout(e: Env) -> None:
    e.start({"a.md": "# A\n\nciao\n"}, "a.md", outlineOpen=True)
    probe = ("(()=>{const w=innerWidth;return [...document.querySelectorAll('.topbar button,.editor-toolbar button')].filter(b=>b.offsetParent)"
             ".filter(b=>{const r=b.getBoundingClientRect();return r.right>w+1||r.left<-1}).map(b=>b.id||b.innerText).join()})()")
    for lang in ("en", "de", "it"):
        e.ajs("await MorbeusApp.updateSettings({language:'%s'})" % lang)
        for width in (1460, 1024):
            e.window.resize(width, 760)
            e.until(f"Math.abs(innerWidth-{width})<4", 3)
            e.wait(0.15)
            hidden = e.js(probe)
            e.check(f"{lang} at {width}px: every control is on screen {hidden or ''}", hidden == "")
    e.window.resize(1460, 900)
    audit = """(()=>{const vis=e=>e.offsetParent!==null;const inp=[...document.querySelectorAll('input,select,textarea')].filter(vis);
      const btn=[...document.querySelectorAll('button')].filter(vis);
      return [...inp.filter(x=>!x.getAttribute('aria-label')&&!(x.labels&&x.labels.length)).map(x=>'field '+(x.id||x.outerHTML.slice(0,60))),
        ...btn.filter(b=>!(b.getAttribute('aria-label')||b.textContent.trim()||b.title)).map(b=>'button '+(b.id||b.outerHTML.slice(0,60))),
        ...btn.filter(b=>{const r=b.getBoundingClientRect();return r.width&&(r.width<23.5||r.height<23.5)}).map(b=>'small '+(b.id||b.className||b.outerHTML.slice(0,90)))].join(' | ')})()"""
    ready = {"editor": "#md-textarea", "library": "#lib-search", "converter": "#cv-raw", "todo": ".page-view", "export": "[data-exp-tab]", "history": "#h-snap-lbl"}
    for name, selector in ready.items():
        e.view(name, selector)
        if name == "todo":
            e.ajs("await MorbeusAPI.createTodoList('Lancio','x')")
            e.click("#main-nav [data-view=todo]")
            e.until("!!document.querySelector('#td-new-text')")
        e.wait(0.3)
        issues = e.js(audit)
        e.check(f"{name}: names, labels and target sizes {issues or ''}", issues == "")
    e.click("#btn-settings")
    e.wait(0.4)
    issues = e.js(audit)
    e.check(f"settings: names and labels {issues or ''}", issues == "")


def main() -> int:
    if len(sys.argv) > 1:
        env = Env()
        try:
            GROUPS[sys.argv[1]](env)
        except Exception as exc:  # report and exit: a pending Qt loop must not hang the run
            env.check(f"completed ({type(exc).__name__}: {exc})", False)
        sys.stdout.flush()
        os._exit(1 if env.failures else 0)  # skips Chromium's slow teardown

    def run(name: str) -> tuple[str, int, str]:
        try:
            res = subprocess.run([sys.executable, __file__, name], capture_output=True, text=True, encoding="utf-8",
                                 errors="replace", timeout=150, env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        except subprocess.TimeoutExpired:
            return name, 1, "  [FAIL] timed out"
        lines = [ln for ln in res.stdout.splitlines() if ln.startswith("  [")]
        return name, res.returncode, "\n".join(lines) or res.stderr[-1500:]

    failed = 0
    with (
        tempfile.TemporaryDirectory(prefix="morbeus-test-", ignore_cleanup_errors=True) as shared,
        ThreadPoolExecutor(max_workers=3) as pool,
    ):
        os.environ["MORBEUS_TEST_TMP"] = shared
        for name, code, output in pool.map(run, GROUPS):
            failed += code != 0
            print(f"{name}\n{output}", flush=True)
            if code and os.environ.get("GITHUB_ACTIONS"):  # readable on the run page without opening the log
                for line in output.splitlines():
                    if "[PASS]" not in line:
                        print(f"::error title={name}::{line.strip()}", flush=True)
    print("=== UI: ALL PASSED ===" if not failed else f"=== UI: {failed} GROUP(S) FAILED ===")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
