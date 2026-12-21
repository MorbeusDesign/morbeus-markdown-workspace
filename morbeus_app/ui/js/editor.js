/* Morbeus Split Editor — Zero-Flicker, Clean Single-Row SVG Toolbar,
   Fixed Vertical Gutter, Insert Dropdown, Live Mermaid & KaTeX, TOC Outline */
window.MorbeusEditor = (function () {
  const t = (k, v) => MorbeusI18n.t(k, v);

  function getSlashItems() {
    return [
      { label: t('fmtH1'), hint: '# ', insert: '# ' },
      { label: t('fmtH2'), hint: '## ', insert: '## ' },
      { label: t('fmtH3'), hint: '### ', insert: '### ' },
      { label: t('fmtTask'), hint: '- [ ] ', insert: '- [ ] ' },
      { label: t('insMermaid'), hint: 'mermaid', insert: '\n```mermaid\nflowchart LR\n  A[Start] --> B[Draft]\n  B --> C[Publish]\n```\n' },
      { label: t('insMath'), hint: '$$...$$', insert: '\n$$\nE = mc^2\n$$\n' },
      { label: t('insCallout'), hint: '[!TIP]', insert: '\n> [!TIP]\n> Highlighted note.\n' },
      { label: t('fmtCode'), hint: '```', insert: '\n```python\nprint("Hello!")\n```\n' },
      { label: t('insTable'), hint: '| | |', insert: '\n| Column A | Column B | Column C |\n| --- | --- | --- |\n| Value 1 | Value 2 | Value 3 |\n' },
      { label: t('insDivider'), hint: '---', insert: '\n---\n\n' },
    ];
  }

  let syncDriver = null;
  let syncTimer = null;
  let renderTimer = null;
  let slashEl = null;
  let selectionPillEl = null;
  let findOpen = false;
  let findQuery = '';
  let replaceQuery = '';
  let mermaidRunId = 0;

  function esc(s) {
    return String(s || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function closeFloatingMenus() {
    if (slashEl) { slashEl.remove(); slashEl = null; }
    if (selectionPillEl) { selectionPillEl.remove(); selectionPillEl = null; }
    document.querySelectorAll('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
  }

  function enhancePreviewRichMedia(editorialEl, theme) {
    if (!editorialEl) return;

    if (typeof window.renderMathInElement === 'function') {
      try {
        window.renderMathInElement(editorialEl, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
            { left: '\\[', right: '\\]', display: true },
          ],
          throwOnError: false,
          ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'],
        });
      } catch (_) {}
    }

    if (window.mermaid) {
      const blocks = editorialEl.querySelectorAll('.mermaid');
      if (blocks.length > 0) {
        try {
          window.mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'loose',
            suppressErrorRendering: true,
            theme: theme === 'dark' ? 'dark' : 'default',
            fontFamily: 'Inter, Segoe UI, sans-serif',
          });
          const runId = ++mermaidRunId;
          blocks.forEach((node, idx) => {
            const code = node.dataset.source || node.textContent || '';
            node.dataset.source = code;
            const svgId = `mmd-${runId}-${idx}`;
            window.mermaid
              .render(svgId, code)
              .then((res) => {
                if (runId === mermaidRunId && res && res.svg) {
                  node.innerHTML = res.svg;
                }
              })
              .catch(() => {
                // Keep clean code fallback without flashing Mermaid's red bomb SVG
              });
          });
        } catch (_) {}
      }
    }
  }

  function updateGutter(textarea, gutter) {
    if (!gutter) return;
    const count = Math.max(1, textarea.value.split('\n').length);
    const nums = [];
    for (let i = 1; i <= count; i++) nums.push(i);
    gutter.textContent = nums.join('\n');
    gutter.scrollTop = textarea.scrollTop;
  }

  function buildPreviewAnchors(previewEl) {
    const rect = previewEl.getBoundingClientRect();
    const scrollTop = previewEl.scrollTop;
    const nodes = previewEl.querySelectorAll('[data-line]');
    const map = new Map();
    nodes.forEach((el) => {
      const ln = parseInt(el.dataset.line || '', 10);
      if (!Number.isFinite(ln) || ln < 1) return;
      const top = Math.max(0, el.getBoundingClientRect().top - rect.top + scrollTop);
      if (!map.has(ln) || top < map.get(ln)) map.set(ln, top);
    });
    const anchors = [{ line: 1, top: 0 }];
    Array.from(map.keys()).sort((a, b) => a - b).forEach((ln) => {
      const top = map.get(ln);
      const last = anchors[anchors.length - 1];
      if (ln === last.line) last.top = Math.min(last.top, top);
      else if (top >= last.top) anchors.push({ line: ln, top });
    });
    return anchors;
  }

  function syncEditorToPreview(textarea, previewEl) {
    const maxE = textarea.scrollHeight - textarea.clientHeight;
    const maxP = previewEl.scrollHeight - previewEl.clientHeight;
    if (maxE <= 1 || maxP <= 1) return;
    const totalLines = Math.max(1, textarea.value.split('\n').length);
    const ratio = textarea.scrollTop / maxE;
    const currentLine = 1 + ratio * (totalLines - 1);
    const anchors = buildPreviewAnchors(previewEl);
    anchors.push({ line: totalLines + 1, top: maxP });

    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i], b = anchors[i + 1];
      if (currentLine >= a.line && currentLine <= b.line) {
        const t = (currentLine - a.line) / Math.max(0.0001, b.line - a.line);
        previewEl.scrollTop = Math.max(0, Math.min(maxP, a.top + t * (b.top - a.top)));
        return;
      }
    }
    previewEl.scrollTop = ratio * maxP;
  }

  function syncPreviewToEditor(previewEl, textarea) {
    const maxE = textarea.scrollHeight - textarea.clientHeight;
    const maxP = previewEl.scrollHeight - previewEl.clientHeight;
    if (maxE <= 1 || maxP <= 1) return;
    const totalLines = Math.max(1, textarea.value.split('\n').length);
    const anchors = buildPreviewAnchors(previewEl);
    anchors.push({ line: totalLines, top: maxP });

    const y = previewEl.scrollTop;
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i], b = anchors[i + 1];
      if (y >= a.top && y <= b.top) {
        const t = (y - a.top) / Math.max(0.0001, b.top - a.top);
        const targetLine = a.line + t * (b.line - a.line);
        textarea.scrollTop = Math.max(0, Math.min(maxE, ((targetLine - 1) / Math.max(1, totalLines - 1)) * maxE));
        return;
      }
    }
    textarea.scrollTop = (y / maxP) * maxE;
  }

  function wrapSelection(textarea, prefix, suffix, placeholder, onInput) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end) || placeholder;
    textarea.setRangeText(prefix + selected + suffix, start, end, 'select');
    textarea.selectionStart = start + prefix.length;
    textarea.selectionEnd = start + prefix.length + selected.length;
    textarea.focus();
    onInput(textarea.value);
  }

  function insertLinePrefix(textarea, prefix, onInput) {
    const pos = textarea.selectionStart;
    const lineStart = textarea.value.lastIndexOf('\n', pos - 1) + 1;
    textarea.setRangeText(prefix, lineStart, lineStart, 'end');
    textarea.selectionStart = textarea.selectionEnd = pos + prefix.length;
    textarea.focus();
    onInput(textarea.value);
  }

  function insertSnippet(textarea, text, onInput, replaceSlash = false) {
    const pos = textarea.selectionStart;
    const from = replaceSlash ? Math.max(0, pos - 1) : pos;
    textarea.setRangeText(text, from, textarea.selectionEnd, 'end');
    textarea.focus();
    onInput(textarea.value);
  }

  function openSlashMenu(textarea, onInput) {
    closeFloatingMenus();
    const rect = textarea.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'slash-menu';
    menu.style.left = `${Math.min(window.innerWidth - 290, rect.left + 48)}px`;
    menu.style.top = `${Math.min(window.innerHeight - 360, rect.top + 80)}px`;

    getSlashItems().forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'slash-item' + (idx === 0 ? ' active' : '');
      btn.innerHTML = `<span>${esc(item.label)}</span><span class="hint">${esc(item.hint)}</span>`;
      btn.onclick = () => { closeFloatingMenus(); insertSnippet(textarea, item.insert, onInput, true); };
      menu.appendChild(btn);
    });
    document.body.appendChild(menu);
    slashEl = menu;
  }

  function openSelectionPill(textarea, clientX, clientY, onInput) {
    closeFloatingMenus();
    const pill = document.createElement('div');
    pill.className = 'selection-pill';
    pill.style.left = `${Math.max(12, Math.min(window.innerWidth - 260, clientX - 90))}px`;
    pill.style.top = `${Math.max(64, clientY - 48)}px`;
    [
      { html: Icons.bold(), title: t('fmtBold'), fn: () => wrapSelection(textarea, '**', '**', t('phBold'), onInput) },
      { html: Icons.italic(), title: t('fmtItalic'), fn: () => wrapSelection(textarea, '*', '*', t('phItalic'), onInput) },
      { html: Icons.strike(), title: t('fmtStrike'), fn: () => wrapSelection(textarea, '~~', '~~', t('phStrike'), onInput) },
      { html: Icons.code(), title: t('fmtInlineCode'), fn: () => wrapSelection(textarea, '`', '`', t('phCode'), onInput) },
      { html: Icons.link(), title: t('fmtLink'), fn: () => wrapSelection(textarea, '[', '](https://)', t('phLink'), onInput) },
    ].forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-btn';
      b.title = a.title;
      b.innerHTML = a.html;
      b.onmousedown = (e) => { e.preventDefault(); closeFloatingMenus(); a.fn(); };
      pill.appendChild(b);
    });
    document.body.appendChild(pill);
    selectionPillEl = pill;
  }

  function drawOutline(outlineEl, headings, onJump) {
    if (!outlineEl) return;
    if (!headings || headings.length === 0) {
      outlineEl.innerHTML = `<div class="sidebar-label"><span>${t('outline')}</span></div>
        <div style="font-size:13px;color:var(--text-muted);padding:6px 4px;">${t('outlineEmpty')}</div>`;
      return;
    }
    outlineEl.innerHTML = `<div class="sidebar-label"><span>${t('outline')} (${headings.length})</span></div>` +
      headings.map((h) => `<button type="button" class="outline-item" data-toc-line="${h.line}" data-toc-id="${esc(h.id)}" style="padding-left:${8 + (h.level - 1) * 14}px;font-weight:${h.level <= 2 ? 600 : 400};">
        ${esc(h.text)}
      </button>`).join('');
    outlineEl.querySelectorAll('[data-toc-line]').forEach((b) => {
      b.onclick = () => onJump(parseInt(b.dataset.tocLine, 10), b.dataset.tocId);
    });
  }

  /**
   * Zero-flicker in-place updater: applies settings changes without destroying
   * the DOM, preserving cursor, scroll position, and open dialogs!
   */
  function syncInPlace(app) {
    const s = app.state.settings;
    const splitCont = document.getElementById('split-container');
    if (!splitCont) return false;

    splitCont.classList.remove('width-full', 'width-wide', 'width-reading');
    splitCont.classList.add(`width-${s.widthMode || 'full'}`);

    const gutter = document.getElementById('line-gutter');
    if (gutter) gutter.classList.toggle('hidden', !s.lineNumbers);

    const outlineEl = document.getElementById('outline-panel');
    const showOutline = Boolean(s.outlineOpen) && s.editorLayout !== 'focus';
    if (outlineEl) outlineEl.classList.toggle('hidden', !showOutline);

    const paneEd = document.getElementById('pane-editor');
    const panePr = document.getElementById('pane-preview');
    const resizer = document.getElementById('split-resizer');
    const layout = s.editorLayout || 'split';

    if (paneEd && panePr && resizer) {
      if (layout === 'editor' || layout === 'focus') {
        paneEd.classList.remove('hidden');
        paneEd.style.flex = '1 1 100%';
        panePr.classList.add('hidden');
        resizer.classList.add('hidden');
      } else if (layout === 'preview') {
        paneEd.classList.add('hidden');
        panePr.classList.remove('hidden');
        panePr.style.flex = '1 1 100%';
        resizer.classList.add('hidden');
      } else {
        paneEd.classList.remove('hidden');
        paneEd.style.flex = `0 0 ${s.splitRatio || 50}%`;
        panePr.classList.remove('hidden');
        panePr.style.flex = '1 1 0';
        resizer.classList.remove('hidden');
      }
    }

    const edHdr = document.getElementById('ed-mini-hdr');
    const prHdr = document.getElementById('pr-mini-hdr');
    if (edHdr) edHdr.classList.toggle('hidden', Boolean(s.zoomLinked));
    if (prHdr) prHdr.classList.toggle('hidden', Boolean(s.zoomLinked));

    const zRead = document.getElementById('zoom-readout');
    if (zRead) zRead.textContent = `${s.editorZoom || 100}%`;
    const edZ = document.getElementById('ed-z-val');
    if (edZ) edZ.textContent = `${s.editorZoom || 100}%`;
    const prZ = document.getElementById('pr-z-val');
    if (prZ) prZ.textContent = `${s.previewZoom || 100}%`;

    const zLink = document.getElementById('btn-zoom-link');
    if (zLink) {
      zLink.classList.toggle('active', !s.zoomLinked);
      zLink.innerHTML = s.zoomLinked ? Icons.linkChain() : Icons.unlinkChain();
    }

    const selFont = document.getElementById('sel-font');
    if (selFont) selFont.value = s.fontFamily || 'inter';
    const selWidth = document.getElementById('sel-width');
    if (selWidth) selWidth.value = s.widthMode || 'full';

    const btnOutline = document.getElementById('btn-outline');
    if (btnOutline) btnOutline.classList.toggle('active', showOutline);

    const editorialDoc = document.getElementById('editorial-doc');
    if (editorialDoc) enhancePreviewRichMedia(editorialDoc, s.theme);
    return true;
  }

  function render(container, app) {
    closeFloatingMenus();
    const doc = app.activeDoc();
    if (!doc) { app.ensureScratchpadOpen(); return; }
    const s = app.state.settings;

    const widthMode = s.widthMode || 'full';
    const isFav = !doc.isScratchpad && app.state.favorites.some((f) => f.toLowerCase() === doc.path.toLowerCase());
    const seriousIssues = (doc.issues || []).filter((i) => i.severity !== 'info').length;

    const tabsHtml = app.state.openTabs.map((tab) => {
      const active = tab.path.toLowerCase() === doc.path.toLowerCase();
      return `<div class="doc-tab ${active ? 'active' : ''}" data-tab-path="${esc(tab.path)}">
        <span class="doc-tab-name">${tab.dirty ? '● ' : ''}${esc(tab.name)}</span>
        <button type="button" class="doc-tab-close" data-close-tab="${esc(tab.path)}" title="${t('closeTab')}">${Icons.close()}</button>
      </div>`;
    }).join('');

    const conflict = app.state.conflict && app.state.conflict.filePath.toLowerCase() === doc.path.toLowerCase()
      ? app.state.conflict : null;
    const conflictHtml = conflict
      ? `<div class="conflict-bar" role="alert">
          <span>${conflict.kind === 'unlink' ? t('conflictUnlink') : t('conflictChange')}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${conflict.kind === 'change' ? `<button type="button" id="c-reload" class="btn-outline sm">${t('reloadDisk')}</button><button type="button" id="c-diff" class="btn-outline sm">${t('compareDiff')}</button>` : ''}
            <button type="button" id="c-keep" class="btn-primary sm">${t('keepMine')}</button>
          </div>
        </div>
        <div id="conflict-diff-slot" class="hidden" style="max-height:28vh;overflow:auto;padding:12px 20px;background:var(--bg-subtle);border-bottom:1px solid var(--border-subtle);"></div>`
      : '';

    container.innerHTML = `
      <div class="tabbar" id="doc-tabbar">
        ${tabsHtml}
        <button type="button" id="tab-new-btn" class="icon-btn" style="height:30px;min-width:30px;padding:0;" title="${t('newDraft')}">${Icons.plus()}</button>
      </div>
      ${conflictHtml}

      <!-- Clean Single-Row Editorial Formatting Bar -->
      <div class="editor-toolbar">
        <div class="toolbar-cluster">
          <button type="button" class="icon-btn" data-fmt="bold" title="${t('fmtBold')}">${Icons.bold()}</button>
          <button type="button" class="icon-btn" data-fmt="italic" title="${t('fmtItalic')}">${Icons.italic()}</button>
          <button type="button" class="icon-btn" data-fmt="strike" title="${t('fmtStrike')}">${Icons.strike()}</button>
          <span class="toolbar-sep"></span>
          <button type="button" class="icon-btn" data-fmt="h1" title="${t('fmtH1')}" style="font-weight:700;">H1</button>
          <button type="button" class="icon-btn" data-fmt="h2" title="${t('fmtH2')}" style="font-weight:700;">H2</button>
          <button type="button" class="icon-btn" data-fmt="h3" title="${t('fmtH3')}" style="font-weight:700;">H3</button>
          <span class="toolbar-sep"></span>
          <button type="button" class="icon-btn" data-fmt="ul" title="${t('fmtUl')}">${Icons.list()}</button>
          <button type="button" class="icon-btn" data-fmt="task" title="${t('fmtTask')}">${Icons.checkSquare()}</button>
          <button type="button" class="icon-btn" data-fmt="quote" title="${t('fmtQuote')}">${Icons.quote()}</button>
          <button type="button" class="icon-btn" data-fmt="code" title="${t('fmtCode')}">${Icons.code()}</button>
          <span class="toolbar-sep"></span>

          <div class="dropdown-wrap">
            <button type="button" id="btn-insert-menu" class="icon-btn bordered" title="${t('insert')}">
              ${Icons.plus()}<span>${t('insert')}</span>${Icons.chevronDown()}
            </button>
            <div id="insert-dropdown" class="dropdown-menu hidden">
              <button type="button" class="dropdown-item" data-fmt="table">${Icons.table()}<span>${t('insTable')}</span><span class="hint">| | |</span></button>
              <button type="button" class="dropdown-item" data-fmt="image">${Icons.image()}<span>${t('insImage')}</span><span class="hint">![]()</span></button>
              <button type="button" class="dropdown-item" data-fmt="mermaid">${Icons.mermaid()}<span>${t('insMermaid')}</span><span class="hint">SVG</span></button>
              <button type="button" class="dropdown-item" data-fmt="math">${Icons.math()}<span>${t('insMath')}</span><span class="hint">$$</span></button>
              <button type="button" class="dropdown-item" data-fmt="callout">${Icons.callout()}<span>${t('insCallout')}</span><span class="hint">[!TIP]</span></button>
            </div>
          </div>

          <button type="button" class="icon-btn ${findOpen ? 'active' : ''}" id="btn-find-toggle" title="${t('fmtFind')}">${Icons.search()}</button>
        </div>

        <div class="toolbar-cluster">
          <select id="sel-font" class="select-compact" aria-label="Font">
            <option value="inter">Inter</option>
            <option value="serif">Source Serif 4</option>
            <option value="jakarta">Plus Jakarta</option>
            <option value="mono">JetBrains Mono</option>
          </select>

          <select id="sel-width" class="select-compact" aria-label="Width">
            <option value="full">${t('widthFull')}</option>
            <option value="wide">${t('widthWide')}</option>
            <option value="reading">${t('widthReading')}</option>
          </select>

          <div class="zoom-control" title="Zoom (Ctrl+ / Ctrl- / Ctrl+0)">
            <button type="button" class="zoom-btn" id="btn-zoom-out">A−</button>
            <span class="zoom-readout" id="zoom-readout">${s.editorZoom || 100}%</span>
            <button type="button" class="zoom-btn" id="btn-zoom-in">A+</button>
            <button type="button" class="zoom-btn ${s.zoomLinked ? '' : 'active'}" id="btn-zoom-link">
              ${s.zoomLinked ? Icons.linkChain() : Icons.unlinkChain()}
            </button>
          </div>

          <button type="button" id="btn-outline" class="icon-btn" title="${t('outline')}" aria-label="${t('outline')}">${Icons.outline()}</button>
          <button type="button" id="btn-drawer" class="icon-btn ${app.state.drawerOpen ? 'active' : ''}" title="${t('qaTitle')}" aria-label="${t('qaTitle')}">${Icons.shield()}${seriousIssues > 0 ? `<span>${seriousIssues}</span>` : ''}</button>
          ${!doc.isScratchpad ? `<button type="button" id="btn-fav" class="icon-btn ${isFav ? 'active' : ''}" title="${t('favorites')}">${Icons.star(isFav)}</button>` : ''}
          <button type="button" id="btn-save" class="btn-primary sm">${Icons.save()}<span>${doc.isScratchpad ? t('saveMd') : doc.dirty ? t('save') : t('saved')}</span></button>
        </div>
      </div>

      ${findOpen ? `<div class="find-bar">
        <input id="find-in" class="input" style="max-width:240px;" placeholder="${t('findPlaceholder')}" value="${esc(findQuery)}" />
        <input id="repl-in" class="input" style="max-width:220px;" placeholder="${t('replacePlaceholder')}" value="${esc(replaceQuery)}" />
        <button type="button" id="find-next" class="btn-outline sm">${t('findNext')}</button>
        <button type="button" id="repl-one" class="btn-outline sm">${t('replaceOne')}</button>
        <button type="button" id="repl-all" class="btn-primary sm">${t('replaceAll')}</button>
        <span id="find-count" class="chip"></span>
        <button type="button" id="find-close" class="icon-btn" style="margin-left:auto;">${Icons.close()}</button>
      </div>` : ''}

      <div id="editor-drawer" class="${app.state.drawerOpen ? '' : 'hidden'}" style="padding:0 20px;background:var(--bg-panel);border-bottom:1px solid var(--border-subtle);max-height:36vh;overflow-y:auto;"></div>

      <div class="workspace-row">
        <div class="split-container width-${widthMode}" id="split-container">
          <div class="pane pane-editor" id="pane-editor">
            <div class="pane-mini-header ${s.zoomLinked ? 'hidden' : ''}" id="ed-mini-hdr">
              <span>${t('paneMarkdown')}</span>
              <span class="zoom-control" style="height:28px;">
                <button type="button" class="zoom-btn" id="ed-z-out">−</button>
                <span class="zoom-readout" id="ed-z-val">${s.editorZoom || 100}%</span>
                <button type="button" class="zoom-btn" id="ed-z-in">+</button>
              </span>
            </div>
            <div class="editor-scroll-wrap">
              <div class="line-gutter ${s.lineNumbers ? '' : 'hidden'}" id="line-gutter" aria-hidden="true">1</div>
              <div class="editor-column">
                <textarea id="md-textarea" class="md-textarea" spellcheck="true" aria-label="Markdown Editor"></textarea>
              </div>
            </div>
          </div>

          <div class="split-resizer" id="split-resizer" title="${t('resizerTip')}"></div>

          <div class="pane pane-preview" id="pane-preview">
            <div class="pane-mini-header ${s.zoomLinked ? 'hidden' : ''}" id="pr-mini-hdr">
              <span>${t('panePreview')}</span>
              <span class="zoom-control" style="height:28px;">
                <button type="button" class="zoom-btn" id="pr-z-out">−</button>
                <span class="zoom-readout" id="pr-z-val">${s.previewZoom || 100}%</span>
                <button type="button" class="zoom-btn" id="pr-z-in">+</button>
              </span>
            </div>
            <div class="preview-scroll" id="preview-scroll">
              <article class="editorial-doc" id="editorial-doc"></article>
            </div>
          </div>
        </div>

        <aside class="outline-panel ${s.outlineOpen ? '' : 'hidden'}" id="outline-panel" aria-label="${t('outline')}"></aside>
      </div>
    `;

    const textarea = container.querySelector('#md-textarea');
    const gutter = container.querySelector('#line-gutter');
    const previewScroll = container.querySelector('#preview-scroll');
    const editorialDoc = container.querySelector('#editorial-doc');
    const outlineEl = container.querySelector('#outline-panel');

    textarea.value = doc.content;
    updateGutter(textarea, gutter);
    editorialDoc.innerHTML = (doc.rendered && doc.rendered.html) || '';
    syncInPlace(app);

    const jumpToHeading = (line, hid) => {
      jumpTextareaToLine(textarea, line);
      if (previewScroll && hid) {
        const target = previewScroll.querySelector(`#${CSS.escape(hid)}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    drawOutline(outlineEl, (doc.rendered && doc.rendered.headings) || [], jumpToHeading);

    // Insert dropdown toggle (fixed positioned so it never clips)
    const insertBtn = container.querySelector('#btn-insert-menu');
    const insertDrop = container.querySelector('#insert-dropdown');
    insertBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = insertDrop.classList.contains('hidden');
      closeFloatingMenus();
      if (willOpen) {
        const r = insertBtn.getBoundingClientRect();
        insertDrop.style.position = 'fixed';
        insertDrop.style.left = `${Math.min(window.innerWidth - 260, r.left)}px`;
        insertDrop.style.top = `${r.bottom + 6}px`;
        insertDrop.classList.remove('hidden');
      }
    };
    const onDocClick = () => insertDrop.classList.add('hidden');
    document.addEventListener('click', onDocClick);

    // Tabs
    container.querySelectorAll('.doc-tab').forEach((el) => {
      el.onclick = (e) => { if (!e.target.closest('.doc-tab-close')) app.switchTab(el.dataset.tabPath); };
    });
    container.querySelectorAll('.doc-tab-close').forEach((btn) => {
      btn.onclick = (e) => { e.stopPropagation(); app.closeTab(btn.dataset.closeTab); };
    });
    container.querySelector('#tab-new-btn').onclick = () => app.openNewScratchpad();

    // Conflict actions
    if (conflict) {
      const btnReload = container.querySelector('#c-reload');
      if (btnReload) btnReload.onclick = () => app.resolveConflictReload();
      const btnKeep = container.querySelector('#c-keep');
      if (btnKeep) btnKeep.onclick = () => app.resolveConflictKeep();
      const btnDiff = container.querySelector('#c-diff');
      if (btnDiff) {
        btnDiff.onclick = async () => {
          const slot = container.querySelector('#conflict-diff-slot');
          if (!slot.classList.contains('hidden')) { slot.classList.add('hidden'); return; }
          const diff = await MorbeusAPI.computeTextDiff(conflict.diskContent || '', doc.content);
          slot.innerHTML = `<div class="field-lbl">${t('conflictDiffHead')}</div>
            <div class="diff-box">${diff.unified.map((r) => `<div class="diff-row ${r.kind}">${esc(r.text)}</div>`).join('')}</div>`;
          slot.classList.remove('hidden');
        };
      }
    }

    const drawerEl = container.querySelector('#editor-drawer');
    if (drawerEl && app.state.drawerOpen) {
      renderDrawer(drawerEl, doc, app, (ln) => jumpTextareaToLine(textarea, ln));
    }

    // Zero-flicker toolbar controls
    container.querySelector('#sel-font').onchange = (e) => app.updateSettings({ fontFamily: e.target.value });
    container.querySelector('#sel-width').onchange = (e) => app.updateSettings({ widthMode: e.target.value });
    container.querySelector('#btn-zoom-out').onclick = () => app.adjustZoom(-10, 'both');
    container.querySelector('#btn-zoom-in').onclick = () => app.adjustZoom(+10, 'both');
    container.querySelector('#zoom-readout').onclick = () => app.resetZoom();
    container.querySelector('#btn-zoom-link').onclick = () => {
      const next = !app.state.settings.zoomLinked;
      app.updateSettings({ zoomLinked: next, ...(next ? { previewZoom: app.state.settings.editorZoom } : {}) });
    };
    container.querySelector('#ed-z-out').onclick = () => app.adjustZoom(-10, 'editor');
    container.querySelector('#ed-z-in').onclick = () => app.adjustZoom(+10, 'editor');
    container.querySelector('#pr-z-out').onclick = () => app.adjustZoom(-10, 'preview');
    container.querySelector('#pr-z-in').onclick = () => app.adjustZoom(+10, 'preview');

    container.querySelector('#btn-outline').onclick = () => app.updateSettings({ outlineOpen: !app.state.settings.outlineOpen });
    container.querySelector('#btn-drawer').onclick = () => {
      app.state.drawerOpen = !app.state.drawerOpen;
      drawerEl.classList.toggle('hidden', !app.state.drawerOpen);
      container.querySelector('#btn-drawer').classList.toggle('active', app.state.drawerOpen);
      if (app.state.drawerOpen) renderDrawer(drawerEl, doc, app, (ln) => jumpTextareaToLine(textarea, ln));
    };
    const btnFav = container.querySelector('#btn-fav');
    if (btnFav) btnFav.onclick = () => app.toggleFavorite(doc.path);
    container.querySelector('#btn-save').onclick = () => app.saveActiveDocument('save');
    container.querySelector('#btn-find-toggle').onclick = () => { findOpen = !findOpen; app.renderCurrentView(); };

    const handleTextUpdate = (nextText) => {
      app.updateDraftContent(nextText);
      updateGutter(textarea, gutter);
      const saveSpan = container.querySelector('#btn-save span');
      if (saveSpan) saveSpan.textContent = doc.isScratchpad ? t('saveMd') : doc.dirty ? t('save') : t('saved');

      clearTimeout(renderTimer);
      renderTimer = setTimeout(async () => {
        try {
          const res = await MorbeusAPI.renderMarkdown(nextText, doc.isScratchpad ? '' : doc.path);
          doc.rendered = res.rendered;
          doc.frontmatter = res.frontmatter;
          doc.issues = res.issues;
          editorialDoc.innerHTML = res.rendered.html;
          enhancePreviewRichMedia(editorialDoc, app.state.settings.theme);
          drawOutline(outlineEl, res.rendered.headings, jumpToHeading);
          const qaSpan = container.querySelector('#btn-drawer span');
          if (qaSpan) {
            const cnt = res.issues.filter((i) => i.severity !== 'info').length;
            qaSpan.textContent = cnt > 0 ? String(cnt) : 'OK';
          }
        } catch (_) {}
      }, 120);
    };

    // Find & Replace wiring
    if (findOpen) {
      const fIn = container.querySelector('#find-in');
      const rIn = container.querySelector('#repl-in');
      const fCnt = container.querySelector('#find-count');
      const updateMatches = () => {
        findQuery = fIn.value;
        if (!findQuery) { fCnt.textContent = t('matchesFound', { n: 0 }); return; }
        const matches = textarea.value.toLowerCase().split(findQuery.toLowerCase()).length - 1;
        fCnt.textContent = t('matchesFound', { n: matches });
      };
      updateMatches();
      fIn.oninput = updateMatches;
      rIn.oninput = () => { replaceQuery = rIn.value; };
      container.querySelector('#find-close').onclick = () => { findOpen = false; app.renderCurrentView(); };
      container.querySelector('#find-next').onclick = () => {
        if (!findQuery) return;
        const low = textarea.value.toLowerCase();
        const q = findQuery.toLowerCase();
        let idx = low.indexOf(q, textarea.selectionEnd);
        if (idx === -1) idx = low.indexOf(q, 0);
        if (idx !== -1) { textarea.focus(); textarea.setSelectionRange(idx, idx + findQuery.length); }
      };
      container.querySelector('#repl-one').onclick = () => {
        if (!findQuery) return;
        const sel = textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
        if (sel.toLowerCase() === findQuery.toLowerCase()) {
          textarea.setRangeText(replaceQuery, textarea.selectionStart, textarea.selectionEnd, 'end');
          handleTextUpdate(textarea.value);
          updateMatches();
        } else {
          container.querySelector('#find-next').click();
        }
      };
      container.querySelector('#repl-all').onclick = () => {
        if (!findQuery) return;
        const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        textarea.value = textarea.value.replace(new RegExp(escaped, 'gi'), replaceQuery);
        handleTextUpdate(textarea.value);
        updateMatches();
        app.toast(t('toastReplacedAll'));
      };
    }

    // Formatting & Insert actions
    container.querySelectorAll('[data-fmt]').forEach((btn) => {
      btn.onclick = async () => {
        insertDrop.classList.add('hidden');
        const f = btn.dataset.fmt;
        if (f === 'bold') wrapSelection(textarea, '**', '**', t('phBold'), handleTextUpdate);
        else if (f === 'italic') wrapSelection(textarea, '*', '*', t('phItalic'), handleTextUpdate);
        else if (f === 'strike') wrapSelection(textarea, '~~', '~~', t('phStrike'), handleTextUpdate);
        else if (f === 'h1') insertLinePrefix(textarea, '# ', handleTextUpdate);
        else if (f === 'h2') insertLinePrefix(textarea, '## ', handleTextUpdate);
        else if (f === 'h3') insertLinePrefix(textarea, '### ', handleTextUpdate);
        else if (f === 'ul') insertLinePrefix(textarea, '- ', handleTextUpdate);
        else if (f === 'task') insertLinePrefix(textarea, '- [ ] ', handleTextUpdate);
        else if (f === 'quote') insertLinePrefix(textarea, '> ', handleTextUpdate);
        else if (f === 'code') insertSnippet(textarea, '\n```python\n# code\n```\n', handleTextUpdate);
        else if (f === 'table') insertSnippet(textarea, '\n| Column A | Column B | Column C |\n| --- | --- | --- |\n| Value 1 | Value 2 | Value 3 |\n', handleTextUpdate);
        else if (f === 'mermaid') insertSnippet(textarea, '\n```mermaid\nflowchart LR\n  A[Start] --> B[Review]\n  B --> C[Export]\n```\n', handleTextUpdate);
        else if (f === 'math') insertSnippet(textarea, '\n$$\nE = mc^2\n$$\n', handleTextUpdate);
        else if (f === 'callout') insertSnippet(textarea, '\n> [!TIP]\n> Highlighted note.\n', handleTextUpdate);
        else if (f === 'image') {
          const picked = await MorbeusAPI.pickLocalImage(doc.isScratchpad ? '' : doc.path);
          if (picked) insertSnippet(textarea, `![${picked.alt}](${picked.src})`, handleTextUpdate);
        }
      };
    });

    textarea.addEventListener('input', () => {
      handleTextUpdate(textarea.value);
      const pos = textarea.selectionStart;
      const lineStart = textarea.value.lastIndexOf('\n', pos - 1) + 1;
      if (textarea.value.slice(lineStart, pos) === '/') openSlashMenu(textarea, handleTextUpdate);
      else closeFloatingMenus();
    });

    textarea.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape') { closeFloatingMenus(); return; }
      if (e.key === 'Tab') { e.preventDefault(); insertSnippet(textarea, '  ', handleTextUpdate); return; }
      if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); wrapSelection(textarea, '**', '**', t('phBold'), handleTextUpdate); }
      else if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); wrapSelection(textarea, '*', '*', t('phItalic'), handleTextUpdate); }
      else if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); findOpen = true; app.renderCurrentView(); setTimeout(() => { const el = container.querySelector('#find-in'); if (el) el.focus(); }, 20); }
    });

    textarea.addEventListener('mouseup', (e) => {
      if (textarea.selectionEnd > textarea.selectionStart) openSelectionPill(textarea, e.clientX, e.clientY, handleTextUpdate);
      else if (selectionPillEl) { selectionPillEl.remove(); selectionPillEl = null; }
    });

    textarea.addEventListener('keyup', () => updateCursor(textarea, app));
    textarea.addEventListener('click', () => updateCursor(textarea, app));

    textarea.addEventListener('scroll', () => {
      gutter.scrollTop = textarea.scrollTop;
      if (!app.state.settings.scrollSyncEnabled || syncDriver === 'preview') return;
      syncDriver = 'editor';
      syncEditorToPreview(textarea, previewScroll);
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => { syncDriver = null; }, 90);
    });

    previewScroll.addEventListener('scroll', () => {
      if (!app.state.settings.scrollSyncEnabled || syncDriver === 'editor') return;
      syncDriver = 'preview';
      syncPreviewToEditor(previewScroll, textarea);
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => { syncDriver = null; }, 90);
    });

    previewScroll.addEventListener('click', (e) => {
      const cb = e.target.closest('input[type="checkbox"]');
      if (cb) {
        const li = cb.closest('[data-line]');
        const ln = li ? parseInt(li.dataset.line || '', 10) : NaN;
        if (Number.isFinite(ln)) {
          e.preventDefault();
          const lines = doc.content.split('\n');
          const idx = ln - 1;
          if (lines[idx]) {
            if (/- \[ \]/.test(lines[idx])) lines[idx] = lines[idx].replace(/- \[ \]/, '- [x]');
            else if (/- \[[xX]\]/.test(lines[idx])) lines[idx] = lines[idx].replace(/- \[[xX]\]/, '- [ ]');
            textarea.value = lines.join('\n');
            handleTextUpdate(textarea.value);
          }
        }
        return;
      }
      const a = e.target.closest('a');
      if (a) {
        const href = a.getAttribute('href') || '';
        if (/^(https?:\/\/|mailto:)/i.test(href)) { e.preventDefault(); MorbeusAPI.openExternalUrl(href); }
        else if (href.startsWith('#')) {
          e.preventDefault();
          const dest = previewScroll.querySelector(`#${CSS.escape(href.slice(1))}`);
          if (dest) dest.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });

    // Draggable Split Resizer (updates smoothly without re-rendering DOM!)
    const resizer = container.querySelector('#split-resizer');
    const splitCont = container.querySelector('#split-container');
    const paneEd = container.querySelector('#pane-editor');
    resizer.ondblclick = () => app.updateSettings({ splitRatio: 50 });
    resizer.onmousedown = (startEvt) => {
      startEvt.preventDefault();
      resizer.classList.add('dragging');
      const onMove = (ev) => {
        const rect = splitCont.getBoundingClientRect();
        const pct = Math.max(22, Math.min(78, ((ev.clientX - rect.left) / rect.width) * 100));
        paneEd.style.flex = `0 0 ${pct}%`;
      };
      const onUp = (ev) => {
        resizer.classList.remove('dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        const rect = splitCont.getBoundingClientRect();
        const pct = Math.round(Math.max(22, Math.min(78, ((ev.clientX - rect.left) / rect.width) * 100)));
        app.updateSettings({ splitRatio: pct });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    if (app.state.pendingJumpLine) {
      jumpTextareaToLine(textarea, app.state.pendingJumpLine);
      app.state.pendingJumpLine = null;
    }
  }

  function updateCursor(textarea, app) {
    const before = textarea.value.slice(0, textarea.selectionStart);
    const lines = before.split('\n');
    app.state.cursor = { line: lines.length, col: lines[lines.length - 1].length + 1 };
    app.updateStatusbar();
  }

  function jumpTextareaToLine(textarea, lineNum) {
    const lines = textarea.value.split('\n');
    const target = Math.max(1, Math.min(lines.length, lineNum));
    let offset = 0;
    for (let i = 0; i < target - 1; i++) offset += lines[i].length + 1;
    textarea.focus();
    textarea.setSelectionRange(offset, offset);
    const maxS = textarea.scrollHeight - textarea.clientHeight;
    textarea.scrollTop = Math.max(0, ((target - 1) / Math.max(1, lines.length - 1)) * maxS);
  }

  function renderDrawer(drawerEl, doc, app, onJump) {
    const fm = doc.frontmatter || { hasFrontmatter: false, valid: true, fields: { title: '', slug: '', date: '', tags: [], excerpt: '', extra: {} } };
    const f = fm.fields;
    const issues = doc.issues || [];
    drawerEl.innerHTML = `
      <details class="accordion">
        <summary>${t('fmTitle')} (${fm.hasFrontmatter ? (fm.valid ? t('fmActive') : t('fmInvalid')) : t('fmAbsent')})</summary>
        <div class="accordion-body">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;">
            <div><label class="field-lbl">${t('fmFieldTitle')}</label><input id="fm-title" class="input" value="${esc(f.title)}" /></div>
            <div><label class="field-lbl">${t('fmFieldSlug')}</label><input id="fm-slug" class="input" value="${esc(f.slug)}" /></div>
            <div><label class="field-lbl">${t('fmFieldDate')}</label><input id="fm-date" type="date" class="input" value="${esc(f.date)}" /></div>
            <div><label class="field-lbl">${t('fmFieldTags')}</label><input id="fm-tags" class="input" value="${esc((f.tags || []).join(', '))}" /></div>
          </div>
          <div style="margin-top:10px;display:flex;gap:10px;align-items:flex-end;">
            <div style="flex:1;"><label class="field-lbl">${t('fmFieldExcerpt')}</label><input id="fm-excerpt" class="input" value="${esc(f.excerpt)}" /></div>
            <button type="button" id="fm-apply" class="btn-primary sm">${t('fmApply')}</button>
          </div>
        </div>
      </details>
      <details class="accordion" ${issues.some((i) => i.severity !== 'info') ? 'open' : ''}>
        <summary>${t('qaTitle')} (${t('qaItems', { n: issues.length })})</summary>
        <div class="accordion-body">
          ${issues.length === 0
            ? `<span class="chip ok"><span class="chip-dot"></span>${t('qaClean')}</span>`
            : issues.map((i) => `<button type="button" class="tree-btn" data-jump-line="${i.line}" style="border:1px solid var(--border-subtle);margin-bottom:6px;">
                <span class="chip ${i.severity === 'error' ? 'err' : i.severity === 'warning' ? 'warn' : ''}">Ln ${i.line}</span>
                <span>${esc(i.message)}</span>
              </button>`).join('')}
        </div>
      </details>`;

    drawerEl.querySelector('#fm-apply').onclick = async () => {
      const nextFields = {
        title: drawerEl.querySelector('#fm-title').value,
        slug: drawerEl.querySelector('#fm-slug').value,
        date: drawerEl.querySelector('#fm-date').value,
        tags: drawerEl.querySelector('#fm-tags').value.split(',').map((t) => t.trim()).filter(Boolean),
        excerpt: drawerEl.querySelector('#fm-excerpt').value,
        extra: f.extra || {},
      };
      const updated = await MorbeusAPI.applyFrontmatter(doc.content, nextFields);
      doc.content = updated;
      doc.dirty = updated !== doc.savedContent;
      const res = await MorbeusAPI.renderMarkdown(updated, doc.isScratchpad ? '' : doc.path);
      doc.rendered = res.rendered;
      doc.frontmatter = res.frontmatter;
      doc.issues = res.issues;
      app.renderCurrentView();
      app.toast(t('toastFmUpdated'));
    };
    drawerEl.querySelectorAll('[data-jump-line]').forEach((b) => { b.onclick = () => onJump(parseInt(b.dataset.jumpLine, 10)); });
  }

  return { render, syncInPlace, closeFloatingMenus };
})();
