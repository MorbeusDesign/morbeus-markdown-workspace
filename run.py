from __future__ import annotations

import os
import sys
from pathlib import Path

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QApplication

from morbeus_app.main_window import MorbeusMainWindow


def main() -> int:
    # Disable any Chromium remote telemetry or background pings
    os.environ.setdefault(
        "QTWEBENGINE_CHROMIUM_FLAGS",
        "--disable-background-networking --disable-component-update --disable-domain-reliability",
    )

    QApplication.setHighDpiScaleFactorRoundingPolicy(
        Qt.HighDpiScaleFactorRoundingPolicy.PassThrough
    )
    app = QApplication(sys.argv)
    app.setApplicationName("Morbeus Markdown Workspace")
    app.setOrganizationName("Morbeus Dev")

    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        project_root = Path(sys._MEIPASS)  # type: ignore[attr-defined]
    else:
        project_root = Path(__file__).resolve().parent
    window = MorbeusMainWindow(project_root)
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
