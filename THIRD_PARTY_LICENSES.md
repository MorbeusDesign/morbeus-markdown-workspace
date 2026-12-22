# Third-Party Licenses & Notices

**Morbeus Markdown Workspace** is licensed under the [MIT License](LICENSE).
To guarantee 100% offline operation with zero CDN calls, this repository bundles open-source fonts and front-end libraries and depends on open-source Python packages listed below.

---

## Bundled Fonts (`morbeus_app/ui/assets/fonts/`)

| Font Family | License | Upstream |
| :--- | :--- | :--- |
| **Inter** | SIL Open Font License 1.1 (OFL-1.1) | https://rsms.me/inter/ |
| **Source Serif 4** | SIL Open Font License 1.1 (OFL-1.1) | https://github.com/adobe-fonts/source-serif |
| **Plus Jakarta Sans** | SIL Open Font License 1.1 (OFL-1.1) | https://github.com/tokotype/PlusJakartaSans |
| **JetBrains Mono** | SIL Open Font License 1.1 (OFL-1.1) | https://www.jetbrains.com/lp/mono/ |

---

## Bundled Offline Libraries (`morbeus_app/ui/assets/vendor/`)

| Library | License | Upstream |
| :--- | :--- | :--- |
| **Mermaid** (`mermaid.min.js`) | MIT License | https://github.com/mermaid-js/mermaid |
| **elkjs** (Eclipse Layout Kernel, included in `mermaid.min.js`) | EPL-2.0 | https://github.com/kieler/elkjs |
| **KaTeX** (`katex.min.js`, `katex.min.css`, `KaTeX_*.woff2`) | MIT License | https://github.com/KaTeX/KaTeX |

---

Mermaid 12.4.1: Copyright (c) 2014 - 2022 Knut Sveidqvist. KaTeX 0.19.1: Copyright (c) 2013-2020 Khan Academy and other contributors.

Full license texts: [licenses/OFL-1.1.txt](licenses/OFL-1.1.txt) (fonts) and [licenses/MIT.txt](licenses/MIT.txt) (Mermaid, KaTeX).

elkjs is distributed under the [Eclipse Public License 2.0](https://www.eclipse.org/legal/epl-2.0/), unmodified, as part of the official Mermaid build. Its source code is available under that license at https://github.com/kieler/elkjs.

---

## Python Runtime Dependencies (`requirements.txt`)

| Package | License | Notes |
| :--- | :--- | :--- |
| **PySide6** / **Qt 6** | LGPL-3.0-only | Dynamically linked. Packaged desktop releases use `--onedir` layout so Qt shared libraries remain replaceable in accordance with LGPLv3. |
| **watchdog** | Apache-2.0 | Local filesystem watcher |
| **markdown-it-py** | MIT | CommonMark / GFM parser |
| **mdit-py-plugins** | MIT | Task lists, footnotes, frontmatter, math |
| **linkify-it-py** | MIT | Auto-link detection |
| **Pygments** | BSD-2-Clause | Offline syntax highlighting |
| **PyYAML** | MIT | YAML frontmatter parsing |
