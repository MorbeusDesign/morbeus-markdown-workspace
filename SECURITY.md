# Security Policy

## Reporting a vulnerability

Please do not open a public issue. Use **Security > Report a vulnerability** on the GitHub page of this repository: the report stays private until a fix is available.

## Threat model

A Markdown file received from someone else is untrusted. Opening, previewing or exporting it must not:

- run code: a Content-Security-Policy allows bundled scripts only, Mermaid runs in `strict` mode and its SVG is sanitized, and the PDF renderer has JavaScript disabled;
- contact the network, including Windows network shares (`//host/share`): requests are blocked, and paths found in documents are checked before the disk is touched;
- replace the application window: only the bundled UI can be loaded, and links open in the app, in the system browser, or in the file manager;
- read or write files other than Markdown/text documents through the UI bridge.

Workspaces and network shares that you connect yourself are trusted locations.
