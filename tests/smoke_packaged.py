"""Start a packaged build and check that it really works: python tests/smoke_packaged.py <executable>

Uses a temporary profile, so the settings and documents of the current user are not touched.
"""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from PySide6.QtCore import QCoreApplication, QUrl
from PySide6.QtWebSockets import QWebSocket

START_TIMEOUT = 90
CHECK_TIMEOUT = 45
CLOSE_TIMEOUT = 30

CHECKS = {
    "example document is shown": "!!document.querySelector('#editorial-doc h1')",
    "Mermaid diagram is drawn": "!!document.querySelector('#editorial-doc .mermaid svg')",
    "KaTeX formula is drawn": "!!document.querySelector('#editorial-doc .katex')",
    "code is highlighted": "!!document.querySelector('#editorial-doc [class^=tok-]')",
}


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_for_page(proc: subprocess.Popen, port: int) -> str:
    end = time.monotonic() + START_TIMEOUT
    while time.monotonic() < end:
        if proc.poll() is not None:
            raise SystemExit(f"FAIL: the app stopped at startup (exit code {proc.returncode})")
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=2) as reply:
                for target in json.load(reply):
                    if target.get("type") == "page":
                        return target["webSocketDebuggerUrl"]
        except (OSError, ValueError):
            pass
        time.sleep(0.3)
    raise SystemExit("FAIL: the app window did not open")


class Page:
    def __init__(self, url: str) -> None:
        self.app = QCoreApplication.instance() or QCoreApplication([])
        self.replies: dict[int, dict] = {}
        self.last_id = 0
        self.connected = False
        self.ws = QWebSocket()
        self.ws.connected.connect(lambda: setattr(self, "connected", True))
        self.ws.textMessageReceived.connect(self._on_message)
        self.ws.open(QUrl(url))
        if not self._wait(lambda: self.connected, 15):
            raise SystemExit("FAIL: cannot inspect the app window")

    def _on_message(self, text: str) -> None:
        data = json.loads(text)
        if "id" in data:
            self.replies[data["id"]] = data

    def _wait(self, done, seconds: float) -> bool:
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            self.app.processEvents()
            if done():
                return True
            time.sleep(0.02)
        return False

    def send(self, expression: str) -> int:
        self.last_id += 1
        self.ws.sendTextMessage(json.dumps({
            "id": self.last_id,
            "method": "Runtime.evaluate",
            "params": {"expression": expression, "returnByValue": True},
        }))
        self.app.processEvents()
        return self.last_id

    def evaluate(self, expression: str):
        n = self.send(expression)
        self._wait(lambda: n in self.replies, 10)
        return self.replies.get(n, {}).get("result", {}).get("result", {}).get("value")


def main() -> int:
    exe = Path(sys.argv[1]).resolve()
    port = free_port()
    failed = 0
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        env = dict(os.environ, APPDATA=profile, LOCALAPPDATA=profile, HOME=profile, USERPROFILE=profile,
                   QTWEBENGINE_REMOTE_DEBUGGING=f"127.0.0.1:{port}")
        proc = subprocess.Popen([str(exe)], env=env, cwd=profile)
        try:
            page = Page(wait_for_page(proc, port))
            end = time.monotonic() + CHECK_TIMEOUT
            results = {}
            while time.monotonic() < end:
                results = {name: page.evaluate(js) is True for name, js in CHECKS.items()}
                if all(results.values()):
                    break
                time.sleep(0.3)
            page.send("MorbeusApp.requestClose()")
            page._wait(lambda: proc.poll() is not None, CLOSE_TIMEOUT)
            results["app closes cleanly"] = proc.poll() == 0
            for name, ok in results.items():
                print(f"{'PASS' if ok else 'FAIL'}: {name}")
                failed += not ok
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(10)
    print("SMOKE TEST PASSED" if not failed else f"{failed} CHECK(S) FAILED")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
