/* Welcome, Library, TXT Converter, To-do, Export & History Views — 100% i18n & Custom Modals */
window.MorbeusViews = (function () {
  const t = (k, v) => MorbeusI18n.t(k, v);

  function esc(s) {
    return String(s || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function getTemplates() {
    const lang = MorbeusI18n.getLang();
    if (lang === 'de') {
      return [
        {
          name: t('tplArticleName'),
          hint: 'artikel-entwurf',
          body: (d) => `---\ntitle: "Artikeltitel"\ndate: "${d}"\ntags:\n  - editorial\n---\n\n# Artikeltitel\n\nKlare und gut lesbare Einleitung.\n\n## Hauptabschnitt\n\n> „Klarheit ist Respekt vor der Leserschaft.“\n\n- Erster Punkt\n- Zweiter Punkt\n`,
        },
        {
          name: t('tplTechName'),
          hint: 'technische-notiz',
          body: (d) => `---\ntitle: "Technische Notiz"\ndate: "${d}"\ntags:\n  - engineering\n---\n\n# Technische Notiz\n\n## Ziel\n\nKurze Beschreibung der Anforderungen.\n\n## Vergleichstabelle\n\n| Option | Vorteile | Nachteile |\n| --- | --- | --- |\n| Python + Qt6 | Nativ, offline, präzises PDF | Qt-Abhängigkeit |\n\n## Checkliste\n\n- [ ] WCAG-Kontrast prüfen\n- [ ] Vollständiger Offline-Test\n`,
        },
        {
          name: t('tplMeetingName'),
          hint: 'besprechungsprotokoll',
          body: (d) => `---\ntitle: "Protokoll ${d}"\ndate: "${d}"\ntags:\n  - team\n---\n\n# Besprechungsprotokoll — ${d}\n\n## Entscheidungen\n\n1. Erste gemeinsame Entscheidung\n2. Nächste Meilensteine\n\n## Aufgaben\n\n- [ ] Review abschließen\n`,
        },
        {
          name: t('tplChangelogName'),
          hint: 'CHANGELOG',
          body: (d) => `# Changelog\n\n## [1.0.0] — ${d}\n\n### Hinzugefügt\n- Lokale Offline-Desktop-Architektur in Python.\n\n### Verbessert\n- Geprüfter WCAG AA/AAA-Kontrast im hellen und dunklen Design.\n`,
        },
      ];
    }
    if (lang === 'it') {
      return [
        {
          name: t('tplArticleName'),
          hint: 'articolo-editoriale',
          body: (d) => `---\ntitle: "Titolo dell'articolo"\ndate: "${d}"\ntags:\n  - editoriale\n---\n\n# Titolo dell'articolo\n\nIntroduzione chiara e leggibile.\n\n## Sezione principale\n\n> «La chiarezza è rispetto per chi legge.»\n\n- Primo punto\n- Secondo punto\n`,
        },
        {
          name: t('tplTechName'),
          hint: 'nota-tecnica',
          body: (d) => `---\ntitle: "Nota Tecnica"\ndate: "${d}"\ntags:\n  - engineering\n---\n\n# Nota Tecnica\n\n## Obiettivo\n\nDescrizione sintetica dei requisiti.\n\n## Tabella comparativa\n\n| Opzione | Pro | Contro |\n| --- | --- | --- |\n| Python + Qt6 | Nativo, offline, PDF perfetto | Dipendenza Qt |\n\n## Checklist\n\n- [ ] Verifica contrasto WCAG\n- [ ] Test offline completo\n`,
        },
        {
          name: t('tplMeetingName'),
          hint: 'verbale-riunione',
          body: (d) => `---\ntitle: "Verbale ${d}"\ndate: "${d}"\ntags:\n  - team\n---\n\n# Verbale Riunione — ${d}\n\n## Decisioni\n\n1. Prima decisione condivisa\n2. Prossime scadenze\n\n## Azioni\n\n- [ ] Completare revisione\n`,
        },
        {
          name: t('tplChangelogName'),
          hint: 'CHANGELOG',
          body: (d) => `# Changelog\n\n## [1.0.0] — ${d}\n\n### Aggiunto\n- Nuova architettura desktop in Python.\n\n### Migliorato\n- Contrasto WCAG AA/AAA su tema scuro e chiaro.\n`,
        },
      ];
    }
    return [
      {
        name: t('tplArticleName'),
        hint: 'editorial-article',
        body: (d) => `---\ntitle: "Article Title"\ndate: "${d}"\ntags:\n  - editorial\n---\n\n# Article Title\n\nClear and readable introduction.\n\n## Main Section\n\n> "Clarity is respect for the reader."\n\n- First point\n- Second point\n`,
      },
      {
        name: t('tplTechName'),
        hint: 'technical-note',
        body: (d) => `---\ntitle: "Technical Note"\ndate: "${d}"\ntags:\n  - engineering\n---\n\n# Technical Note\n\n## Goal\n\nConcise summary of requirements.\n\n## Comparison Table\n\n| Option | Pros | Cons |\n| --- | --- | --- |\n| Python + Qt6 | Native, offline, crisp PDF | Qt runtime |\n\n## Checklist\n\n- [ ] Verify WCAG contrast\n- [ ] Complete offline QA\n`,
      },
      {
        name: t('tplMeetingName'),
        hint: 'meeting-minutes',
        body: (d) => `---\ntitle: "Meeting Notes ${d}"\ndate: "${d}"\ntags:\n  - team\n---\n\n# Meeting Minutes — ${d}\n\n## Decisions\n\n1. First shared decision\n2. Upcoming milestones\n\n## Action Items\n\n- [ ] Complete review\n`,
      },
      {
        name: t('tplChangelogName'),
        hint: 'CHANGELOG',
        body: (d) => `# Changelog\n\n## [1.0.0] — ${d}\n\n### Added\n- Offline-first local Python desktop architecture.\n\n### Improved\n- Certified WCAG AA/AAA contrast in Light and Dark themes.\n`,
      },
    ];
  }

  /**
   * Views are rebuilt after an async call. This keeps the caret in the field the user is typing in,
   * and drops results that arrive after the user moved to another view.
   */
  let viewSeq = 0;
  function beginView(app, view) {
    const seq = ++viewSeq;
    const focused = document.activeElement && document.activeElement.id ? document.activeElement : null;
    return {
      stale: () => seq !== viewSeq || app.state.view !== view,
      restoreFocus() {
        const next = focused && document.getElementById(focused.id);
        if (!next || next === focused) return;
        const top = focused.savedTop || 0;
        next.focus({ preventScroll: true });
        if (typeof focused.selectionStart === 'number' && next.setSelectionRange) next.setSelectionRange(focused.selectionStart, focused.selectionEnd);
        next.scrollTop = top;
      },
      paint(container, html) {
        if (focused) focused.savedTop = focused.scrollTop;
        container.innerHTML = html;
        this.restoreFocus();
      },
    };
  }

  /* -------------------------------------------------------------------- */
  /* LIBRARY VIEW (Full-Text Search, Archive, Rename, Move, Templates)    */
  /* -------------------------------------------------------------------- */
  const libState = { query: '', filter: 'all', tag: null, compact: false };

  async function renderLibrary(container, app) {
    const templates = getTemplates();
    const view = beginView(app, 'library');
    const results = await MorbeusAPI.searchDocuments(libState.query);
    if (view.stale()) return;
    const recentSet = new Set(app.state.recentFiles.map((f) => f.toLowerCase()));
    const tagsCount = new Map();
    app.state.documents.forEach((d) => {
      if (!d.isArchived) (d.tags || []).forEach((tg) => tagsCount.set(tg, (tagsCount.get(tg) || 0) + 1));
    });

    const filtered = results.filter((d) => {
      if (libState.filter === 'archived') { if (!d.isArchived) return false; }
      else if (d.isArchived) return false;
      if (libState.filter === 'favorites' && !d.isFavorite) return false;
      if (libState.filter === 'recent' && !recentSet.has(d.path.toLowerCase())) return false;
      if (libState.tag && !(d.tags || []).includes(libState.tag)) return false;
      return true;
    });

    view.paint(container, `
      <section class="page-view">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('libTitle')}</h1>
            <p class="page-sub">${t('libSub', { n: filtered.length })}</p>
          </div>
          <div class="topbar-group">
            <button type="button" id="lib-new" class="btn-primary sm">+ ${t('newMd')}</button>
            <button type="button" id="lib-imp" class="btn-outline sm">${t('importFiles')}</button>
            <button type="button" id="lib-compact" class="icon-btn bordered">${libState.compact ? t('libExtended') : t('libCompact')}</button>
          </div>
        </div>
        <div class="page-body">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">
            <input id="lib-search" aria-label="${t('libSearchPh')}" class="input" style="flex:1 1 280px;" type="search" placeholder="${t('libSearchPh')}" value="${esc(libState.query)}" />
            <div class="segmented">
              ${[['all', t('libAll')], ['recent', t('libRecent')], ['favorites', t('libFavs')], ['archived', t('libArch')]].map(([id, lbl]) =>
                `<button type="button" class="seg-btn ${libState.filter === id ? 'active' : ''}" data-lib-filter="${id}">${lbl}</button>`
              ).join('')}
            </div>
          </div>

          ${tagsCount.size ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
            <button type="button" class="chip ${!libState.tag ? 'accent' : ''}" data-lib-tag="">${t('libAllTags')}</button>
            ${Array.from(tagsCount.entries()).slice(0, 16).map(([tg, c]) =>
              `<button type="button" class="chip ${libState.tag === tg ? 'accent' : ''}" data-lib-tag="${esc(tg)}">#${esc(tg)} (${c})</button>`
            ).join('')}
          </div>` : ''}

          <details class="accordion" style="margin-bottom:16px;">
            <summary>${t('libTemplates')}</summary>
            <div class="accordion-body" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;">
              ${templates.map((tpl, idx) => `<div class="card" style="display:flex;flex-direction:column;gap:8px;">
                <strong style="color:var(--text-primary);">${esc(tpl.name)}</strong>
                <button type="button" class="btn-outline sm" data-use-tpl="${idx}">${t('libUseTemplate')}</button>
              </div>`).join('')}
            </div>
          </details>

          ${filtered.length === 0
            ? `<div class="card" style="text-align:center;padding:36px;color:var(--text-secondary);">${t('libEmpty')}</div>`
            : `<div style="display:grid;grid-template-columns:${libState.compact ? '1fr' : 'repeat(auto-fill,minmax(320px,1fr))'};gap:12px;">
                ${filtered.map((d) => `<article class="card" style="display:flex;flex-direction:column;gap:8px;">
                  <button type="button" data-open-doc="${esc(d.path)}" style="border:none;background:transparent;padding:0;text-align:left;">
                    <div style="font-weight:700;font-size:16px;color:var(--text-primary);">${esc(d.title)}</div>
                    <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);margin-top:2px;">${esc(d.workspaceId ? d.workspaceName : t('looseFiles'))} / ${esc(d.relativePath)}</div>
                  </button>
                  ${!libState.compact && d.snippet ? `<p style="margin:0;font-size:13.5px;color:var(--text-secondary);line-height:1.5;">${esc(d.snippet)}</p>` : ''}
                  <div style="display:flex;justify-content:space-between;align-items:center;padding-top:8px;border-top:1px solid var(--border-subtle);margin-top:auto;">
                    <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);">${d.words}w · ${Math.max(1, Math.round(d.size / 1024))} KB</span>
                    <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;">
                      <button type="button" class="icon-btn ${d.isFavorite ? 'active' : ''}" data-fav-doc="${esc(d.path)}" title="${t('favorites')}">${Icons.star(d.isFavorite)}</button>
                      <button type="button" class="icon-btn" data-ren-doc="${esc(d.path)}" data-ren-name="${esc(d.name)}" title="${t('rename')}">${Icons.edit()}</button>
                      ${d.isArchived || !app.state.workspaces.some((ws) => ws.exists) ? '' : `<button type="button" class="icon-btn" data-move-doc="${esc(d.path)}" data-move-name="${esc(d.name)}" title="${t('libMoveTitle')}">${Icons.move()}</button>`}
                      ${d.workspaceId ? `<button type="button" class="icon-btn" data-arch-doc="${esc(d.path)}" data-arch-ws="${esc(d.workspaceId)}" data-archived="${d.isArchived ? '1' : '0'}" title="${d.isArchived ? t('restore') : t('archive')}">${d.isArchived ? Icons.refresh() : Icons.archive()}</button>` : ''}
                      <button type="button" class="icon-btn" data-show-doc="${esc(d.path)}" title="${t('libShowFolder')}">${Icons.folder()}</button>
                      <button type="button" class="icon-btn" data-del-doc="${esc(d.path)}" data-del-name="${esc(d.name)}" title="${t('delete')}">${Icons.trash()}</button>
                    </div>
                  </div>
                </article>`).join('')}
              </div>`}
        </div>
      </section>`);

    container.querySelector('#lib-new').onclick = () => app.createNewDocument();
    container.querySelector('#lib-imp').onclick = () => app.importFiles();
    container.querySelector('#lib-compact').onclick = () => { libState.compact = !libState.compact; renderLibrary(container, app); };

    const searchInput = container.querySelector('#lib-search');
    searchInput.oninput = (e) => {
      libState.query = e.target.value;
      clearTimeout(libState._t);
      libState._t = setTimeout(() => renderLibrary(container, app), 160);
    };
    container.querySelectorAll('[data-lib-filter]').forEach((b) => {
      b.onclick = () => { libState.filter = b.dataset.libFilter; renderLibrary(container, app); };
    });
    container.querySelectorAll('[data-lib-tag]').forEach((b) => {
      b.onclick = () => { libState.tag = b.dataset.libTag || null; renderLibrary(container, app); };
    });
    container.querySelectorAll('[data-use-tpl]').forEach((b) => {
      b.onclick = () => {
        const tpl = templates[parseInt(b.dataset.useTpl, 10)];
        app.createNewDocument(null, tpl.hint, tpl.body(new Date().toISOString().slice(0, 10)));
      };
    });
    container.querySelectorAll('[data-open-doc]').forEach((b) => { b.onclick = () => app.openFile(b.dataset.openDoc); });
    container.querySelectorAll('[data-fav-doc]').forEach((b) => { b.onclick = async () => { await app.toggleFavorite(b.dataset.favDoc); renderLibrary(container, app); }; });
    container.querySelectorAll('[data-ren-doc]').forEach((b) => {
      b.onclick = () => {
        app.openFormModal({
          title: t('libRenameTitle'),
          subtitle: t('libRenameSub'),
          iconHtml: Icons.edit(),
          submitLabel: t('libRenameBtn'),
          fields: [
            { name: 'name', label: t('libRenameField'), value: b.dataset.renName, required: true, selectAll: true },
          ],
          onSubmit: async ({ name }) => {
            const next = name.trim();
            if (!next) return;
            await app.relocateDoc(b.dataset.renDoc, () => MorbeusAPI.renamePath(b.dataset.renDoc, next));
            renderLibrary(container, app);
            app.toast(t('toastRenamed'));
          },
        });
      };
    });
    container.querySelectorAll('[data-move-doc]').forEach((b) => {
      b.onclick = () => {
        const options = [];
        const addFolders = (nodes, prefix) => nodes.forEach((n) => {
          if (n.type !== 'folder' || n.isArchived) return;
          options.push({ value: n.path, label: `${prefix} / ${n.name}` });
          addFolders(n.children || [], `${prefix} / ${n.name}`);
        });
        app.state.workspaces.filter((ws) => ws.exists).forEach((ws) => {
          options.push({ value: ws.path, label: ws.name });
          addFolders(app.state.trees[ws.id] || [], ws.name);
        });
        app.openFormModal({
          title: t('libMoveTitle'),
          subtitle: b.dataset.moveName,
          iconHtml: Icons.folder(),
          submitLabel: t('libMoveBtn'),
          fields: [{ name: 'dest', type: 'select', label: t('libMoveField'), options }],
          onSubmit: async ({ dest }) => {
            await app.relocateDoc(b.dataset.moveDoc, () => MorbeusAPI.moveFile(b.dataset.moveDoc, dest));
            renderLibrary(container, app);
            app.toast(t('toastMoved'));
          },
        });
      };
    });
    container.querySelectorAll('[data-arch-doc]').forEach((b) => {
      b.onclick = async () => {
        const { archWs, archDoc } = b.dataset;
        await app.relocateDoc(archDoc, () => (b.dataset.archived === '1'
          ? MorbeusAPI.restoreArchivedFile(archWs, archDoc)
          : MorbeusAPI.archiveFile(archWs, archDoc)));
        renderLibrary(container, app);
        app.toast(b.dataset.archived === '1' ? t('toastRestored') : t('toastArchived'));
      };
    });
    container.querySelectorAll('[data-del-doc]').forEach((b) => {
      b.onclick = async () => {
        const { delDoc, delName } = b.dataset;
        const sure = await app.confirm({ title: t('deleteFileTitle'), text: t('todoDeleteText', { title: delName }), okLabel: t('delete') });
        if (!sure) return;
        await app.removeFromSidebar(delDoc, () => MorbeusAPI.trashFile(delDoc));
        if (!app.findTab(delDoc)) app.toast(t('toastFileTrashed'));
        await renderLibrary(container, app);
      };
    });
    container.querySelectorAll('[data-show-doc]').forEach((b) => { b.onclick = () => MorbeusAPI.showInFolder(b.dataset.showDoc); });
  }

  /* -------------------------------------------------------------------- */
  /* TXT -> MARKDOWN CONVERTER                                            */
  /* -------------------------------------------------------------------- */
  const convState = {
    name: 'converted-document',
    tab: 'markdown',
    raw: null,
    userEdited: false,
    opts: {
      detectHeadings: true, detectLists: true, detectQuotes: true, autoLinkUrls: true,
      detectSeparators: true, unwrapHardLines: true, detectCodeBlocks: true, detectTables: true,
    },
  };

  async function renderConverter(container, app) {
    if (!convState.userEdited) {
      convState.raw = t('convSample');
    }
    const view = beginView(app, 'converter');
    const res = await MorbeusAPI.convertTxt(convState.raw, convState.opts);
    if (view.stale()) return;
    const rules = [
      ['detectHeadings', t('convRuleHeadings')],
      ['detectLists', t('convRuleLists')],
      ['detectQuotes', t('convRuleQuotes')],
      ['autoLinkUrls', t('convRuleUrls')],
      ['detectSeparators', t('convRuleSeps')],
      ['unwrapHardLines', t('convRuleUnwrap')],
      ['detectCodeBlocks', t('convRuleCode')],
      ['detectTables', t('convRuleTables')],
    ];

    view.paint(container, `
      <section class="page-view">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('convTitle')}</h1>
            <p class="page-sub">${t('convSub')}</p>
          </div>
          <div class="topbar-group">
            <button type="button" id="cv-load" class="btn-outline sm">${t('convLoad')}</button>
            <button type="button" id="cv-copy" class="btn-outline sm">${t('convCopy')}</button>
            <button type="button" id="cv-ins" class="btn-outline sm" ${app.activeDoc() ? '' : 'disabled'}>${t('convInsert')}</button>
            <button type="button" id="cv-save" class="btn-primary sm">${t('convSave')}</button>
          </div>
        </div>
        <div style="padding:0 24px;background:var(--bg-panel);border-bottom:1px solid var(--border-subtle);">
          <details class="accordion">
            <summary>${t('convRules')}</summary>
            <div class="accordion-body">
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;">
                ${rules.map(([k, lbl]) => `<label style="display:flex;gap:8px;align-items:center;cursor:pointer;color:var(--text-primary);font-size:13.5px;">
                  <input type="checkbox" data-cv-opt="${k}" ${convState.opts[k] ? 'checked' : ''} style="accent-color:var(--accent);" />
                  <span>${esc(lbl)}</span>
                </label>`).join('')}
              </div>
            </div>
          </details>
        </div>
        <div class="split-container" style="flex:1;">
          <div class="pane" style="flex:1;padding:20px;border-right:1px solid var(--border-subtle);">
            <div class="field-lbl">${t('convSource')}</div>
            <textarea id="cv-raw" aria-label="${t('convSource')}" class="textarea" style="flex:1;resize:none;font-family:var(--font-mono);line-height:1.65;">${esc(convState.raw)}</textarea>
          </div>
          <div class="pane" style="flex:1;padding:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="field-lbl" style="margin:0;">${t('convOutput')}</span>
              <div class="segmented">
                <button type="button" class="seg-btn ${convState.tab === 'markdown' ? 'active' : ''}" data-cv-tab="markdown">Markdown</button>
                <button type="button" class="seg-btn ${convState.tab === 'preview' ? 'active' : ''}" data-cv-tab="preview">${t('modePreview')}</button>
              </div>
            </div>
            ${convState.tab === 'markdown'
              ? `<textarea id="cv-out" aria-label="${t('convOutput')}" class="textarea" readonly style="flex:1;resize:none;font-family:var(--font-mono);line-height:1.65;">${esc(res.markdown)}</textarea>`
              : `<div class="preview-scroll" style="padding:12px;"><article class="editorial-doc">${res.previewHtml}</article></div>`}
          </div>
        </div>
      </section>`);

    if (convState.tab === 'preview') MorbeusEditor.enhancePreviewRichMedia(container.querySelector('.editorial-doc'), app.state.settings.theme);
    container.querySelector('#cv-load').onclick = async () => {
      const picked = await MorbeusAPI.pickTxtFile();
      if (picked) {
        convState.name = picked.name;
        convState.raw = picked.content;
        convState.userEdited = true;
        renderConverter(container, app);
      }
    };
    container.querySelector('#cv-copy').onclick = async () => { await MorbeusAPI.copyToClipboard(res.markdown); app.toast(t('toastMdCopied')); };
    container.querySelector('#cv-save').onclick = () => app.createNewDocument(null, convState.name, res.markdown);
    container.querySelector('#cv-ins').onclick = async () => {
      const doc = app.activeDoc();
      if (!doc) return;
      if (!doc.isScratchpad) await MorbeusAPI.createManualSnapshot(doc.path, doc.content, t('histPreTxtLabel'));
      await app.setDocContent(doc, `${doc.content.trimEnd()}\n\n${res.markdown}`);
      app.setView('editor');
      app.toast(t('toastTxtInserted'));
    };
    container.querySelectorAll('[data-cv-opt]').forEach((cb) => {
      cb.onchange = () => { convState.opts[cb.dataset.cvOpt] = cb.checked; renderConverter(container, app); };
    });
    container.querySelectorAll('[data-cv-tab]').forEach((b) => {
      b.onclick = () => { convState.tab = b.dataset.cvTab; renderConverter(container, app); };
    });
    container.querySelector('#cv-raw').oninput = (e) => {
      convState.raw = e.target.value;
      convState.userEdited = true;
      clearTimeout(convState._t);
      convState._t = setTimeout(() => renderConverter(container, app), 180);
    };
  }

  /* -------------------------------------------------------------------- */
  /* DEDICATED TO-DO VIEW (Multi-list .md checklists + MD/PDF/TXT export) */
  /* -------------------------------------------------------------------- */
  const todoState = { selectedId: null, showArchived: false, filter: 'all' };

  async function renderTodo(container, app) {
    const view = beginView(app, 'todo');
    const lists = await MorbeusAPI.listTodoLists();
    if (view.stale()) return;
    const visible = lists.filter((l) => (todoState.showArchived ? l.archived : !l.archived));
    if (!todoState.selectedId || !lists.some((l) => l.id === todoState.selectedId)) {
      todoState.selectedId = (visible[0] || lists[0] || {}).id || null;
    }
    const active = lists.find((l) => l.id === todoState.selectedId) || null;

    const openCreateListModal = () => {
      app.openFormModal({
        title: t('todoCreateModalTitle'),
        subtitle: t('todoCreateModalSub'),
        iconHtml: Icons.checkSquare(),
        submitLabel: t('todoCreateBtn'),
        fields: [
          {
            name: 'title',
            label: t('todoCreateTitleLbl'),
            placeholder: t('todoCreateTitlePh'),
            required: true,
          },
          {
            name: 'description',
            type: 'textarea',
            rows: 3,
            label: t('todoCreateDescLbl'),
            placeholder: t('todoCreateDescPh'),
          },
        ],
        onSubmit: async ({ title, description }) => {
          const created = await MorbeusAPI.createTodoList(title.trim(), description.trim());
          todoState.selectedId = created.id;
          todoState.showArchived = false;
          renderTodo(container, app);
          app.toast(t('toastTodoCreated', { title: created.title }));
        },
      });
    };

    view.paint(container, `
      <section class="page-view">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('todoTitle')}</h1>
            <p class="page-sub">${t('todoSub')}</p>
          </div>
          <div class="topbar-group">
            <button type="button" id="td-dir" class="icon-btn bordered">${Icons.folder()}<span>${t('todoFolder')}</span></button>
            <button type="button" id="td-exp-all-md" class="btn-outline sm" ${lists.length ? '' : 'disabled'}>${t('todoExportAllMd')}</button>
            <button type="button" id="td-exp-all-pdf" class="btn-outline sm" ${lists.length ? '' : 'disabled'}>${t('todoExportAllPdf')}</button>
            <button type="button" id="td-new-list" class="btn-primary sm">${Icons.plus()}<span>${t('todoNewList')}</span></button>
          </div>
        </div>

        <div class="two-col">
          <div class="two-col-left">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span class="field-lbl" style="margin:0;">${todoState.showArchived ? t('todoArchivedLists') : t('todoActiveLists')} (${visible.length})</span>
              <button type="button" id="td-toggle-arch" class="icon-btn">${todoState.showArchived ? t('todoViewActive') : t('todoViewArchive')}</button>
            </div>
            <div style="display:grid;gap:8px;">
              ${visible.map((l) => {
                const done = l.items.filter((i) => i.completed).length;
                const pct = l.items.length ? Math.round((done / l.items.length) * 100) : 0;
                const sel = active && active.id === l.id;
                return `<button type="button" data-td-sel="${esc(l.id)}" class="card" style="text-align:left;padding:12px;border-color:${sel ? 'var(--accent)' : 'var(--border-subtle)'};background:${sel ? 'var(--accent-soft)' : 'var(--bg-canvas)'};">
                  <div style="display:flex;justify-content:space-between;gap:8px;color:var(--text-primary);font-weight:700;">
                    <span>${esc(l.title)}</span><span style="font-family:var(--font-mono);font-size:12px;">${done}/${l.items.length}</span>
                  </div>
                  <div style="margin-top:8px;height:5px;border-radius:999px;background:var(--bg-subtle);overflow:hidden;">
                    <div style="width:${pct}%;height:100%;background:var(--accent);"></div>
                  </div>
                </button>`;
              }).join('') || `<div style="color:var(--text-secondary);font-size:13.5px;line-height:1.55;">${esc(t('todoEmptySidebar'))}</div>`}
            </div>
          </div>

          <div class="two-col-right" id="td-main"></div>
        </div>
      </section>`);

    container.querySelector('#td-dir').onclick = async () => {
      const p = await MorbeusAPI.pickTodoDirectory();
      if (p) { app.toast(t('toastTodoFolder', { path: p })); renderTodo(container, app); }
    };
    container.querySelector('#td-toggle-arch').onclick = () => { todoState.showArchived = !todoState.showArchived; renderTodo(container, app); };
    container.querySelector('#td-exp-all-md').onclick = async () => {
      const r = await MorbeusAPI.exportTodos(lists.filter((l) => !l.archived), 'md');
      if (!r.canceled) app.toast(t('toastTodoExportAllMd'));
    };
    container.querySelector('#td-exp-all-pdf').onclick = () => MorbeusAPI.exportTodos(lists.filter((l) => !l.archived), 'pdf');
    container.querySelector('#td-new-list').onclick = openCreateListModal;
    container.querySelectorAll('[data-td-sel]').forEach((b) => {
      b.onclick = () => { todoState.selectedId = b.dataset.tdSel; renderTodo(container, app); };
    });

    const main = container.querySelector('#td-main');
    if (!active) {
      main.innerHTML = `<div class="card" style="text-align:center;padding:42px 28px;color:var(--text-secondary);display:grid;justify-items:center;gap:14px;">
        <div class="modal-badge">${Icons.checkSquare()}</div>
        <div style="font-size:15px;">${esc(t('todoEmpty'))}</div>
        <button type="button" id="td-empty-new" class="btn-primary sm">${Icons.plus()}<span>${t('todoNewList')}</span></button>
      </div>`;
      main.querySelector('#td-empty-new').onclick = openCreateListModal;
      return;
    }

    const doneCount = active.items.filter((i) => i.completed).length;
    const pct = active.items.length ? Math.round((doneCount / active.items.length) * 100) : 0;
    const shownItems = active.items.filter((i) =>
      todoState.filter === 'active' ? !i.completed : todoState.filter === 'completed' ? i.completed : true
    );

    main.innerHTML = `
      <div style="max-width:860px;margin:0 auto;display:grid;gap:14px;">
        <div class="card">
          <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start;">
            <div style="flex:1;min-width:220px;">
              <input id="td-title" aria-label="${t('todoCreateTitleLbl')}" value="${esc(active.title)}" style="width:100%;border:none;background:transparent;font-size:24px;font-weight:700;color:var(--text-primary);padding:0;" />
              <input id="td-desc" aria-label="${t('todoCreateDescLbl')}" value="${esc(active.description)}" placeholder="${esc(t('todoDescPh'))}" style="width:100%;border:none;background:transparent;font-size:14px;color:var(--text-secondary);margin-top:4px;padding:0;" />
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="td-exp-md" class="icon-btn bordered">.md</button>
              <button type="button" id="td-exp-pdf" class="icon-btn bordered">.pdf</button>
              <button type="button" id="td-exp-txt" class="icon-btn bordered">.txt</button>
              <button type="button" id="td-arch" class="icon-btn bordered">${active.archived ? t('restore') : t('archive')}</button>
              <button type="button" id="td-del" class="icon-btn bordered" style="color:var(--status-err-text);">${t('delete')}</button>
            </div>
          </div>
          <div style="margin-top:12px;">
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:12px;color:var(--text-secondary);margin-bottom:5px;">
              <span>${t('todoProgress')}: ${doneCount}/${active.items.length} (${pct}%)</span>
              <button type="button" id="td-open-disk" style="min-height:24px;border:none;background:transparent;color:var(--accent);font-family:inherit;padding:0;">${t('todoShowDisk')}</button>
            </div>
            <div style="height:6px;border-radius:999px;background:var(--bg-subtle);overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:var(--accent);"></div>
            </div>
          </div>
        </div>

        <form id="td-add-form" class="card" style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="td-new-text" aria-label="${t('todoAddPh')}" class="input" style="flex:1 1 260px;" placeholder="${esc(t('todoAddPh'))}" />
          <select id="td-new-prio" aria-label="${t('todoEditPrioLbl')}" class="select" style="width:168px;">
            <option value="low">${t('todoPrioLow')}</option>
            <option value="normal" selected>${t('todoPrioNormal')}</option>
            <option value="high">${t('todoPrioHigh')}</option>
          </select>
          <button type="submit" class="btn-primary sm">${Icons.plus()}<span>${t('todoAddBtn')}</span></button>
        </form>

        <div class="segmented" style="justify-self:start;">
          ${[['all', `${t('todoFilterAll')} (${active.items.length})`], ['active', `${t('todoFilterActive')} (${active.items.length - doneCount})`], ['completed', `${t('todoFilterDone')} (${doneCount})`]]
            .map(([id, lbl]) => `<button type="button" class="seg-btn ${todoState.filter === id ? 'active' : ''}" data-td-f="${id}">${lbl}</button>`).join('')}
        </div>

        <div style="display:grid;gap:8px;">
          ${shownItems.map((it, idx) => `<div class="card" draggable="true" data-td-item="${esc(it.id)}" style="display:flex;align-items:flex-start;gap:10px;padding:12px 14px;">
            <span aria-hidden="true" style="cursor:grab;color:var(--text-muted);user-select:none;">⋮⋮</span>
            <input type="checkbox" data-td-chk="${esc(it.id)}" aria-label="${esc(it.text)}" ${it.completed ? 'checked' : ''} style="width:17px;height:17px;margin-top:2px;accent-color:var(--accent);cursor:pointer;" />
            <div style="flex:1;min-width:0;">
              <div style="color:var(--text-primary);font-size:15px;${it.completed ? 'text-decoration:line-through;opacity:.68;' : ''}">${esc(it.text)}
                ${it.priority !== 'normal' ? `<span class="chip ${it.priority === 'high' ? 'warn' : ''}" style="margin-left:6px;">${it.priority === 'high' ? t('todoBadgeHigh') : t('todoBadgeLow')}</span>` : ''}
              </div>
              ${it.note ? `<div style="font-size:13px;color:var(--text-secondary);margin-top:3px;">${esc(it.note)}</div>` : ''}
            </div>
            <button type="button" class="icon-btn" id="td-up-${idx}" data-td-move="-1" data-td-idx="${idx}" title="${t('todoMoveUp')}" ${idx === 0 ? 'disabled' : ''}><span aria-hidden="true">↑</span></button>
            <button type="button" class="icon-btn" id="td-down-${idx}" data-td-move="1" data-td-idx="${idx}" title="${t('todoMoveDown')}" ${idx === shownItems.length - 1 ? 'disabled' : ''}><span aria-hidden="true">↓</span></button>
            <button type="button" class="icon-btn" data-td-edit="${esc(it.id)}" title="${t('todoEditTip')}">${Icons.edit()}</button>
            <button type="button" class="icon-btn" data-td-rm="${esc(it.id)}" title="${t('todoRemoveTip')}">${Icons.close()}</button>
          </div>`).join('')}
        </div>
      </div>`;

    const save = async (next) => {
      try {
        await MorbeusAPI.saveTodoList(next);
      } catch (err) {
        app.toast(err.message === 'todo-changed-on-disk' ? t('toastTodoStale') : t('toastError', { err: err.message }));
      }
      await renderTodo(container, app);
    };

    main.querySelector('#td-title').onchange = (e) => save({ ...active, title: e.target.value.trim() || active.title });
    main.querySelector('#td-desc').onchange = (e) => save({ ...active, description: e.target.value });
    main.querySelector('#td-open-disk').onclick = () => MorbeusAPI.showInFolder(active.filePath);
    main.querySelector('#td-exp-md').onclick = async () => { const r = await MorbeusAPI.exportTodos([active], 'md'); if (!r.canceled) app.toast(t('toastTodoExportMd')); };
    main.querySelector('#td-exp-txt').onclick = async () => { const r = await MorbeusAPI.exportTodos([active], 'txt'); if (!r.canceled) app.toast(t('toastTodoExportTxt')); };
    main.querySelector('#td-exp-pdf').onclick = () => MorbeusAPI.exportTodos([active], 'pdf');
    main.querySelector('#td-arch').onclick = () => save({ ...active, archived: !active.archived });
    main.querySelector('#td-del').onclick = async () => {
      const sure = await app.confirm({ title: t('todoDeleteTitle'), text: t('todoDeleteText', { title: active.title }), okLabel: t('delete') });
      if (!sure) return;
      await MorbeusAPI.deleteTodoList(active.filePath);
      todoState.selectedId = null;
      renderTodo(container, app);
      app.toast(t('toastTodoDeleted'));
    };

    main.querySelector('#td-add-form').onsubmit = (e) => {
      e.preventDefault();
      const txt = main.querySelector('#td-new-text').value.trim();
      if (!txt) return;
      const prio = main.querySelector('#td-new-prio').value;
      save({
        ...active,
        items: [...active.items, { id: String(Date.now()), text: txt, completed: false, priority: prio, note: '' }],
      });
    };

    main.querySelectorAll('[data-td-f]').forEach((b) => { b.onclick = () => { todoState.filter = b.dataset.tdF; renderTodo(container, app); }; });
    main.querySelectorAll('[data-td-chk]').forEach((cb) => {
      cb.onchange = () => save({
        ...active,
        items: active.items.map((it) => (it.id === cb.dataset.tdChk ? { ...it, completed: cb.checked } : it)),
      });
    });
    main.querySelectorAll('[data-td-rm]').forEach((b) => {
      b.onclick = () => save({ ...active, items: active.items.filter((it) => it.id !== b.dataset.tdRm) });
    });
    main.querySelectorAll('[data-td-edit]').forEach((b) => {
      b.onclick = () => {
        const it = active.items.find((x) => x.id === b.dataset.tdEdit);
        if (!it) return;
        app.openFormModal({
          title: t('todoEditModalTitle'),
          subtitle: t('todoEditModalSub'),
          iconHtml: Icons.edit(),
          submitLabel: t('todoEditSaveBtn'),
          fields: [
            { name: 'text', label: t('todoEditTextLbl'), value: it.text, required: true },
            {
              name: 'priority',
              type: 'select',
              label: t('todoEditPrioLbl'),
              value: it.priority || 'normal',
              options: [
                { value: 'low', label: t('todoPrioLow') },
                { value: 'normal', label: t('todoPrioNormal') },
                { value: 'high', label: t('todoPrioHigh') },
              ],
            },
            { name: 'note', type: 'textarea', rows: 3, label: t('todoEditNoteLbl'), value: it.note || '', placeholder: t('todoEditNotePh') },
          ],
          onSubmit: async ({ text, priority, note }) => {
            save({
              ...active,
              items: active.items.map((x) =>
                x.id === it.id ? { ...x, text: text.trim() || x.text, priority: priority || 'normal', note: note.trim() } : x
              ),
            });
          },
        });
      };
    });

    // Reorder: arrow buttons (keyboard) and drag & drop (mouse)
    main.querySelectorAll('[data-td-move]').forEach((b) => {
      b.onclick = async () => {
        const step = parseInt(b.dataset.tdMove, 10);
        const from = parseInt(b.dataset.tdIdx, 10);
        const arr = [...active.items];
        const a = arr.indexOf(shownItems[from]);
        const z = arr.indexOf(shownItems[from + step]);
        if (a < 0 || z < 0) return;
        const [moved] = arr.splice(a, 1);
        arr.splice(z, 0, moved);
        await save({ ...active, items: arr });
        const again = document.getElementById(`${step < 0 ? 'td-up' : 'td-down'}-${from + step}`);
        const other = document.getElementById(`${step < 0 ? 'td-down' : 'td-up'}-${from + step}`);
        const target = again && !again.disabled ? again : other;
        if (target) target.focus();
      };
    });
    let dragId = null;
    main.querySelectorAll('[data-td-item]').forEach((el) => {
      el.ondragstart = () => { dragId = el.dataset.tdItem; };
      el.ondragover = (e) => e.preventDefault();
      el.ondrop = () => {
        if (!dragId || dragId === el.dataset.tdItem) return;
        const arr = [...active.items];
        const from = arr.findIndex((i) => i.id === dragId);
        const to = arr.findIndex((i) => i.id === el.dataset.tdItem);
        if (from < 0 || to < 0) return;
        const [moved] = arr.splice(from, 1);
        arr.splice(to, 0, moved);
        save({ ...active, items: arr });
      };
    });
  }

  /* -------------------------------------------------------------------- */
  /* EXPORT VIEW (Markdown, Offline PDF, Standard HTML Standalone/Frag)   */
  /* -------------------------------------------------------------------- */
  const expState = {
    tab: 'html',
    mdFm: true,
    mdNorm: true,
    htmlMode: 'standalone',
    htmlStyle: 'morbeus-dark',
    htmlNoopener: true,
    pdfTheme: 'light',
    pdfMargin: 16,
    pdfHeader: true,
    pdfFooter: true,
  };

  async function renderExport(container, app) {
    const doc = app.activeDoc();
    if (!doc) {
      container.innerHTML = `<section class="page-view"><div class="page-header"><h1 class="page-title">${t('expTitle')}</h1></div>
        <div class="page-body" style="display:grid;place-items:center;"><div class="card" style="padding:32px;text-align:center;">${t('expOpenFirst')}</div></div></section>`;
      return;
    }

    const view = beginView(app, 'export');
    const baseName = doc.name.replace(/\.(md|markdown)$/i, '');
    const title = (doc.frontmatter && doc.frontmatter.fields && doc.frontmatter.fields.title) || baseName;

    let codePreview = '';
    if (expState.tab === 'markdown') {
      codePreview = await MorbeusAPI.generateExportPreview(doc.content, {
        kind: 'markdown', includeFrontmatter: expState.mdFm, normalizeSpacing: expState.mdNorm,
      });
    } else if (expState.tab === 'html') {
      codePreview = await MorbeusAPI.generateExportPreview(doc.content, {
        kind: 'html', mode: expState.htmlMode, style: expState.htmlStyle, externalNoopener: expState.htmlNoopener, title,
      });
      codePreview = await MorbeusEditor.enrichExportHtml(codePreview, expState.htmlStyle === 'morbeus-dark' ? 'dark' : 'light');
    }

    if (view.stale()) return;
    view.paint(container, `
      <section class="page-view">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('expTitle')} — ${esc(title)}</h1>
            <p class="page-sub">${t('expSub')}</p>
          </div>
          <div class="segmented">
            <button type="button" class="seg-btn ${expState.tab === 'markdown' ? 'active' : ''}" data-exp-tab="markdown">Markdown (.md)</button>
            <button type="button" class="seg-btn ${expState.tab === 'pdf' ? 'active' : ''}" data-exp-tab="pdf">PDF</button>
            <button type="button" class="seg-btn ${expState.tab === 'html' ? 'active' : ''}" data-exp-tab="html">HTML</button>
          </div>
        </div>
        <div class="two-col">
          <div class="two-col-left" style="display:flex;flex-direction:column;gap:14px;">
            ${expState.tab === 'markdown' ? `
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-fm" ${expState.mdFm ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('expIncludeFm')}</label>
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-norm" ${expState.mdNorm ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('expNormSpace')}</label>
              <div style="margin-top:auto;display:grid;gap:8px;">
                <button type="button" id="ex-save" class="btn-primary">${t('expSaveMd')}</button>
                <button type="button" id="ex-copy" class="btn-outline">${t('convCopy')}</button>
              </div>` : ''}

            ${expState.tab === 'pdf' ? `
              <div><label class="field-lbl">${t('expPdfTheme')}</label>
                <select id="ex-pdf-theme" class="select">
                  <option value="light" ${expState.pdfTheme === 'light' ? 'selected' : ''}>${t('expPdfLight')}</option>
                  <option value="dark" ${expState.pdfTheme === 'dark' ? 'selected' : ''}>${t('expPdfDark')}</option>
                </select>
              </div>
              <div><label class="field-lbl">${t('expPdfMargins')}: ${expState.pdfMargin} mm</label>
                <input id="ex-pdf-margin" type="range" min="10" max="30" value="${expState.pdfMargin}" style="width:100%;accent-color:var(--accent);" />
              </div>
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-pdf-h" ${expState.pdfHeader ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('expPdfHeader')}</label>
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-pdf-f" ${expState.pdfFooter ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('expPdfFooter')}</label>
              <div style="margin-top:auto;">
                <button type="button" id="ex-pdf-run" class="btn-primary" style="width:100%;">${t('expPdfBtn')}</button>
              </div>` : ''}

            ${expState.tab === 'html' ? `
              <div><label class="field-lbl">${t('expHtmlMode')}</label>
                <select id="ex-html-mode" class="select">
                  <option value="standalone" ${expState.htmlMode === 'standalone' ? 'selected' : ''}>${t('expHtmlStandalone')}</option>
                  <option value="fragment" ${expState.htmlMode === 'fragment' ? 'selected' : ''}>${t('expHtmlFragment')}</option>
                </select>
              </div>
              ${expState.htmlMode === 'standalone' ? `<div><label class="field-lbl">${t('expHtmlCss')}</label>
                <select id="ex-html-style" class="select">
                  <option value="morbeus-light" ${expState.htmlStyle === 'morbeus-light' ? 'selected' : ''}>Morbeus Light (WCAG)</option>
                  <option value="morbeus-dark" ${expState.htmlStyle === 'morbeus-dark' ? 'selected' : ''}>Morbeus Dark (WCAG)</option>
                  <option value="minimal" ${expState.htmlStyle === 'minimal' ? 'selected' : ''}>${t('expHtmlCssMinimal')}</option>
                </select>
              </div>` : ''}
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-html-rel" ${expState.htmlNoopener ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('expHtmlRel')}</label>
              <div style="margin-top:auto;display:grid;gap:8px;">
                <button type="button" id="ex-save" class="btn-primary">${t('expSaveHtml')}</button>
                <button type="button" id="ex-copy" class="btn-outline">${t('expCopyHtml')}</button>
              </div>` : ''}
          </div>

          <div class="two-col-right">
            ${expState.tab === 'pdf'
              ? `<div class="field-lbl">${t('expPdfPreview', { theme: expState.pdfTheme })}</div>
                 <div data-theme="${expState.pdfTheme}" class="card" style="max-width:840px;margin:0 auto;padding:32px;background:var(--bg-canvas);"><article class="editorial-doc">${(doc.rendered && doc.rendered.html) || ''}</article></div>`
              : `<div class="field-lbl">${t('expCodePreview', { n: codePreview.length })}</div>
                 <pre style="margin:0;padding:16px;border-radius:var(--radius-md);background:var(--bg-panel);border:1px solid var(--border-subtle);color:var(--text-primary);font-family:var(--font-mono);font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word;">${esc(codePreview)}</pre>`}
          </div>
        </div>
      </section>`);

    if (expState.tab === 'pdf') MorbeusEditor.enhancePreviewRichMedia(container.querySelector('.editorial-doc'), expState.pdfTheme);
    container.querySelectorAll('[data-exp-tab]').forEach((b) => { b.onclick = () => { expState.tab = b.dataset.expTab; renderExport(container, app); }; });
    if (expState.tab === 'markdown') {
      container.querySelector('#ex-fm').onchange = (e) => { expState.mdFm = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-norm').onchange = (e) => { expState.mdNorm = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-copy').onclick = async () => { await MorbeusAPI.copyToClipboard(codePreview); app.toast(t('toastMdCopied')); };
      container.querySelector('#ex-save').onclick = async () => { const r = await MorbeusAPI.saveTextExport(codePreview, `${baseName}.md`, 'Markdown (*.md)'); if (!r.canceled) app.toast(t('toastExportSaved', { path: r.savedPath })); };
    } else if (expState.tab === 'html') {
      container.querySelector('#ex-html-mode').onchange = (e) => { expState.htmlMode = e.target.value; renderExport(container, app); };
      const stSel = container.querySelector('#ex-html-style');
      if (stSel) stSel.onchange = (e) => { expState.htmlStyle = e.target.value; renderExport(container, app); };
      container.querySelector('#ex-html-rel').onchange = (e) => { expState.htmlNoopener = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-copy').onclick = async () => { await MorbeusAPI.copyToClipboard(codePreview); app.toast(t('toastHtmlCopied')); };
      container.querySelector('#ex-save').onclick = async () => {
        const fname = expState.htmlMode === 'standalone' ? `${baseName}.html` : `${baseName}-fragment.html`;
        const r = await MorbeusAPI.saveTextExport(codePreview, fname, 'HTML Document (*.html)');
        if (!r.canceled) app.toast(t('toastExportSaved', { path: r.savedPath }));
      };
    } else if (expState.tab === 'pdf') {
      container.querySelector('#ex-pdf-theme').onchange = (e) => { expState.pdfTheme = e.target.value; renderExport(container, app); };
      container.querySelector('#ex-pdf-margin').onchange = (e) => { expState.pdfMargin = parseInt(e.target.value, 10); renderExport(container, app); };
      container.querySelector('#ex-pdf-h').onchange = (e) => { expState.pdfHeader = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-pdf-f').onchange = (e) => { expState.pdfFooter = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-pdf-run').onclick = async () => {
        const fresh = await MorbeusAPI.renderMarkdown(doc.content, doc.isScratchpad ? '' : doc.path);
        const r = await MorbeusAPI.exportPdf({
          htmlBody: await MorbeusEditor.renderForPdf(fresh.rendered.html, expState.pdfTheme),
          title,
          theme: expState.pdfTheme,
          fontFamily: app.state.settings.fontFamily,
          marginMm: expState.pdfMargin,
          showHeader: expState.pdfHeader,
          showFooter: expState.pdfFooter,
          defaultFileName: `${baseName}.pdf`,
        });
        if (!r.canceled) app.toast(t('toastPdfStarted'));
      };
    }
  }

  /* -------------------------------------------------------------------- */
  /* HISTORY & DIFF VIEW                                                  */
  /* -------------------------------------------------------------------- */
  const histState = { selectedId: null, diffMode: 'side-by-side' };

  async function renderHistory(container, app) {
    const doc = app.activeDoc();
    if (!doc || doc.isScratchpad) {
      container.innerHTML = `<section class="page-view"><div class="page-header"><h1 class="page-title">${t('histTitle')}</h1></div>
        <div class="page-body" style="display:grid;place-items:center;"><div class="card" style="padding:32px;text-align:center;">${t('histOpenFirst')}</div></div></section>`;
      return;
    }

    const view = beginView(app, 'history');
    const snaps = await MorbeusAPI.listHistory(doc.path);
    if (!histState.selectedId || !snaps.some((s) => s.id === histState.selectedId)) {
      histState.selectedId = snaps[0] ? snaps[0].id : null;
    }

    let diffData = null;
    if (histState.selectedId) {
      diffData = await MorbeusAPI.getHistoryDiff(doc.path, histState.selectedId, doc.content);
    }

    if (view.stale()) return;
    view.paint(container, `
      <section class="page-view">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('histTitle')} — ${esc(doc.name)}</h1>
            <p class="page-sub">${t('histSub')}</p>
          </div>
          <form id="h-snap-form" class="topbar-group">
            <input id="h-snap-lbl" aria-label="${t('histLabelPh')}" class="input" style="width:220px;" placeholder="${t('histLabelPh')}" />
            <button type="submit" class="btn-primary sm">${t('histSaveSnap')}</button>
          </form>
        </div>

        <div class="two-col">
          <div class="two-col-left">
            <div class="field-lbl">${t('histTimeline')} (${snaps.length})</div>
            <div style="display:grid;gap:8px;">
              ${snaps.map((s) => {
                const sel = s.id === histState.selectedId;
                return `<button type="button" data-h-sel="${esc(s.id)}" class="card" style="text-align:left;padding:10px 12px;border-color:${sel ? 'var(--accent)' : 'var(--border-subtle)'};background:${sel ? 'var(--accent-soft)' : 'var(--bg-canvas)'};">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span class="chip">${esc(s.reason)}</span>
                    <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);">${s.words}w</span>
                  </div>
                  ${s.label ? `<div style="margin-top:5px;font-weight:700;color:var(--text-primary);">${esc(s.label)}</div>` : ''}
                  <div style="margin-top:3px;font-family:var(--font-mono);font-size:11.5px;color:var(--text-secondary);">${new Date(s.createdAt).toLocaleString(t('locale'))}</div>
                </button>`;
              }).join('') || `<div style="color:var(--text-secondary);font-size:13.5px;">${esc(t('histNone'))}</div>`}
            </div>
          </div>

          <div class="two-col-right">
            ${!diffData ? `<div class="card" style="padding:28px;text-align:center;">${esc(t('histSelect'))}</div>` : `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
                <div class="segmented">
                  <button type="button" class="seg-btn ${histState.diffMode === 'side-by-side' ? 'active' : ''}" data-h-mode="side-by-side">Side-by-side</button>
                  <button type="button" class="seg-btn ${histState.diffMode === 'unified' ? 'active' : ''}" data-h-mode="unified">Unified</button>
                </div>
                <button type="button" id="h-restore" class="btn-primary sm">↩ ${t('histRestore')}</button>
              </div>
              ${histState.diffMode === 'unified'
                ? `<div class="diff-box">${diffData.diff.unified.map((r) => `<div class="diff-row ${r.kind}">${esc(r.text)}</div>`).join('')}</div>`
                : `<div class="diff-box">
                    <div style="display:grid;grid-template-columns:1fr 1fr;background:var(--bg-subtle);border-bottom:1px solid var(--border-subtle);font-weight:700;color:var(--text-primary);">
                      <div style="padding:8px 10px;border-right:1px solid var(--border-subtle);">${t('histSnapCol')}</div>
                      <div style="padding:8px 10px;">${t('histCurrCol')}</div>
                    </div>
                    ${diffData.diff.sideBySide.map((r) => `<div style="display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--border-subtle);">
                      <div class="diff-row ${r.leftKind === 'del' ? 'del' : 'ctx'}" style="border-bottom:none;border-right:1px solid var(--border-subtle);">${esc(r.left || ' ')}</div>
                      <div class="diff-row ${r.rightKind === 'add' ? 'add' : 'ctx'}" style="border-bottom:none;">${esc(r.right || ' ')}</div>
                    </div>`).join('')}
                  </div>`}
            `}
          </div>
        </div>
      </section>`);

    container.querySelector('#h-snap-form').onsubmit = async (e) => {
      e.preventDefault();
      const lbl = container.querySelector('#h-snap-lbl').value.trim();
      await MorbeusAPI.createManualSnapshot(doc.path, doc.content, lbl || t('histManualLabel'));
      renderHistory(container, app);
      app.toast(t('toastSnapCreated'));
    };
    container.querySelectorAll('[data-h-sel]').forEach((b) => { b.onclick = () => { histState.selectedId = b.dataset.hSel; renderHistory(container, app); }; });
    container.querySelectorAll('[data-h-mode]').forEach((b) => { b.onclick = () => { histState.diffMode = b.dataset.hMode; renderHistory(container, app); }; });
    const btnRestore = container.querySelector('#h-restore');
    if (btnRestore) {
      btnRestore.onclick = async () => {
        const restored = await MorbeusAPI.restoreSnapshot(doc.path, histState.selectedId, doc.content);
        app.replaceDocFromDisk(restored);
        renderHistory(container, app);
        app.toast(t('toastSnapRestored'));
      };
    }
  }

  return { renderLibrary, renderConverter, renderTodo, renderExport, renderHistory };
})();
