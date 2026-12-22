# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller specification for Morbeus Markdown Workspace (--onedir, LGPL-friendly)."""

from pathlib import Path
import sys
from PyInstaller.utils.hooks import collect_submodules

ROOT = Path(SPECPATH).resolve()
ICON_ICO = ROOT / "morbeus_app" / "ui" / "assets" / "brand" / "morbeus.ico"

datas = [
    (str(ROOT / "morbeus_app" / "ui"), "morbeus_app/ui"),
    (str(ROOT / "LICENSE"), "."),
    (str(ROOT / "THIRD_PARTY_LICENSES.md"), "."),
    (str(ROOT / "licenses"), "licenses"),
]

hiddenimports = (
    collect_submodules("mdit_py_plugins")
    + collect_submodules("pygments.lexers")
    + collect_submodules("pygments.formatters")
    + [
        "PySide6.QtWebEngineWidgets",
        "PySide6.QtWebEngineCore",
        "PySide6.QtWebChannel",
        "PySide6.QtPrintSupport",
    ]
)

a = Analysis(
    [str(ROOT / "run.py")],
    pathex=[str(ROOT)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter", "unittest", "test"],
    noarchive=False,
)

if sys.platform == "darwin":
    # The PySide6 wheel has a stray "Versions/Resources" folder in QtWebEngineCore.framework. PyInstaller takes it
    # for the framework version and puts QtWebEngineProcess there, where the app cannot find it.
    WRONG = "QtWebEngineCore.framework/Versions/Resources/"
    RIGHT = "QtWebEngineCore.framework/Versions/A/"
    a.binaries = [(dest.replace(WRONG, RIGHT), src, kind) for dest, src, kind in a.binaries]
    a.datas = [(dest.replace(WRONG, RIGHT), src, kind) for dest, src, kind in a.datas]

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="MorbeusMarkdownWorkspace",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    icon=str(ICON_ICO) if sys.platform == "win32" and ICON_ICO.exists() else None,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="MorbeusMarkdownWorkspace",
)
