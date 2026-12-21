from __future__ import annotations

from pathlib import Path

from PySide6.QtCore import QUrl
from PySide6.QtGui import QDesktopServices, QIcon
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import (
    QWebEnginePage,
    QWebEngineProfile,
    QWebEngineSettings,
    QWebEngineUrlRequestInfo,
    QWebEngineUrlRequestInterceptor,
)
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QMainWindow

from .bridge import MorbeusBridge


class OfflineRequestInterceptor(QWebEngineUrlRequestInterceptor):
    """Strictly blocks all external network requests at runtime (100% offline, zero telemetry)."""

    def interceptRequest(self, info: QWebEngineUrlRequestInfo) -> None:
        try:
            scheme = info.requestUrl().scheme().lower()
            if scheme not in ("file", "qrc", "data", "blob", "about"):
                info.block(True)
        except Exception:
            pass


class OfflineWebPage(QWebEnginePage):
    def acceptNavigationRequest(
        self, url: QUrl, nav_type: QWebEnginePage.NavigationType, is_main_frame: bool
    ) -> bool:
        scheme = url.scheme().lower()
        if scheme in ("file", "qrc", "about", "data"):
            return True
        if nav_type == QWebEnginePage.NavigationType.NavigationTypeLinkClicked and scheme in (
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
        self.interceptor = OfflineRequestInterceptor(self)
        self.profile.setUrlRequestInterceptor(self.interceptor)

        self.view = QWebEngineView(self)
        self.page = OfflineWebPage(self.profile, self.view)
        self.view.setPage(self.page)

        settings = self.page.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls, True)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptEnabled, True)
        settings.setAttribute(QWebEngineSettings.WebAttribute.ScrollAnimatorEnabled, True)

        self.bridge = MorbeusBridge(self, project_root, fonts_dir)
        self.channel = QWebChannel(self.page)
        self.channel.registerObject("morbeusBridge", self.bridge)
        self.page.setWebChannel(self.channel)

        # Apply persisted custom logo icon and global UI scale immediately
        saved_settings = self.bridge.meta.get_settings()
        custom_logo = saved_settings.get("customLogoPath")
        if custom_logo and Path(custom_logo).exists():
            self.setWindowIcon(QIcon(str(custom_logo)))
        self.apply_ui_scale(int(saved_settings.get("uiScale", 108)))

        index_html = ui_dir / "index.html"
        self.view.load(QUrl.fromLocalFile(str(index_html.resolve())))
        self.setCentralWidget(self.view)

    def apply_ui_scale(self, percent: int) -> None:
        clamped = max(90, min(150, percent))
        self.view.setZoomFactor(clamped / 100.0)

    def closeEvent(self, event) -> None:  # type: ignore[override]
        self.profile.setUrlRequestInterceptor(None)
        self.bridge.shutdown()
        super().closeEvent(event)
