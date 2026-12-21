from __future__ import annotations

from pathlib import Path

from PySide6.QtCore import QTimer, QUrl
from PySide6.QtGui import QDesktopServices, QIcon
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import (
    QWebEnginePage,
    QWebEngineProfile,
    QWebEngineSettings,
)
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QMainWindow

from .bridge import MorbeusBridge
from .offline import OfflineRequestInterceptor


class OfflineWebPage(QWebEnginePage):
    """Only ever shows the bundled UI: any other page would inherit the Python bridge."""

    def __init__(self, profile: QWebEngineProfile, parent, index_url: QUrl) -> None:  # type: ignore[no-untyped-def]
        super().__init__(profile, parent)
        self._index_url = index_url

    def acceptNavigationRequest(
        self, url: QUrl, nav_type: QWebEnginePage.NavigationType, is_main_frame: bool
    ) -> bool:
        index = self._index_url
        if is_main_frame and (url.scheme(), url.host(), url.path()) == (index.scheme(), index.host(), index.path()):
            return True
        if nav_type == QWebEnginePage.NavigationType.NavigationTypeLinkClicked and url.scheme().lower() in (
            "http",
            "https",
            "mailto",
        ):
            QDesktopServices.openUrl(url)
        return False


class MorbeusMainWindow(QMainWindow):
    def __init__(self, project_root: Path) -> None:
        super().__init__()
        self.project_root = project_root
        ui_dir = project_root / "morbeus_app" / "ui"
        fonts_dir = ui_dir / "assets" / "fonts"
        logo_svg = ui_dir / "assets" / "brand" / "logo.svg"

        self.setWindowTitle("Morbeus Markdown Workspace")
        self.resize(1460, 920)
        self.setMinimumSize(1024, 660)

        if logo_svg.exists():
            self.setWindowIcon(QIcon(str(logo_svg)))

        self.profile = QWebEngineProfile("MorbeusOfflineProfile", self)
        self.bridge = MorbeusBridge(self, project_root, fonts_dir)
        self.interceptor = OfflineRequestInterceptor(self, self.bridge.trusted_hosts)
        self.profile.setUrlRequestInterceptor(self.interceptor)

        self.view = QWebEngineView(self)
        index_url = QUrl.fromLocalFile(str((ui_dir / "index.html").resolve()))
        self.page = OfflineWebPage(self.profile, self.view, index_url)
        self.view.setPage(self.page)

        settings = self.page.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls, True)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptEnabled, True)
        settings.setAttribute(QWebEngineSettings.WebAttribute.ScrollAnimatorEnabled, True)
        settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptCanOpenWindows, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.PluginsEnabled, False)

        self.channel = QWebChannel(self.page)
        self.channel.registerObject("morbeusBridge", self.bridge)
        self.page.setWebChannel(self.channel)

        # Apply persisted custom logo icon and global UI scale immediately
        saved_settings = self.bridge.meta.get_settings()
        custom_logo = saved_settings.get("customLogoPath")
        if custom_logo and Path(custom_logo).exists():
            self.setWindowIcon(QIcon(str(custom_logo)))
        self._ui_scale = int(saved_settings.get("uiScale", 100))
        self.apply_ui_scale(self._ui_scale)
        self.page.loadFinished.connect(lambda _ok: self.apply_ui_scale(self._ui_scale))

        self._close_approved = False
        self._close_watchdog = QTimer(self)
        self._close_watchdog.setSingleShot(True)
        self._close_watchdog.timeout.connect(self.approve_close)

        self.view.load(index_url)
        self.setCentralWidget(self.view)

    def apply_ui_scale(self, percent: int) -> None:
        clamped = max(90, min(150, percent))
        self._ui_scale = clamped
        self.view.setZoomFactor(clamped / 100.0)

    def acknowledge_close(self) -> None:
        """The UI is alive and is saving (or asking the user): wait for it as long as needed."""
        self._close_watchdog.stop()

    def approve_close(self) -> None:
        self._close_approved = True
        self.close()

    def closeEvent(self, event) -> None:  # type: ignore[override]
        if not self._close_approved:
            event.ignore()
            self._close_watchdog.start(3000)  # only fires when the UI cannot answer at all
            self.page.runJavaScript("window.MorbeusApp && window.MorbeusApp.requestClose()")
            return
        self.profile.setUrlRequestInterceptor(None)
        self.bridge.shutdown()
        super().closeEvent(event)
