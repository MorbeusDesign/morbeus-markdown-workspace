"""Request filter shared by the main window and the PDF renderer."""
from __future__ import annotations

from typing import Callable

from PySide6.QtCore import QObject
from PySide6.QtWebEngineCore import QWebEngineUrlRequestInfo, QWebEngineUrlRequestInterceptor

LOCAL_SCHEMES = frozenset({"file", "qrc", "data", "blob", "about"})


class OfflineRequestInterceptor(QWebEngineUrlRequestInterceptor):
    """Blocks every request that would leave the machine.

    file:// URLs with a host are SMB requests: they are allowed only for the
    network shares the user connected explicitly.
    """

    def __init__(self, parent: QObject | None = None, trusted_hosts: Callable[[], set[str]] | None = None) -> None:
        super().__init__(parent)
        self._trusted_hosts = trusted_hosts or (lambda: set())

    def interceptRequest(self, info: QWebEngineUrlRequestInfo) -> None:
        try:
            url = info.requestUrl()
            host = url.host().lower()
            allowed = url.scheme().lower() in LOCAL_SCHEMES
            if allowed and url.scheme().lower() == "file" and host:
                allowed = host in self._trusted_hosts()
        except Exception:
            allowed = False
        if not allowed:
            info.block(True)
