/* Welcome, Library, TXT Converter, To-do, Export & History Views */
window.MorbeusViews = (function () {
  const t = (k, v) => MorbeusI18n.t(k, v);

  function esc(s) {
    return String(s || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  const TEMPLATES = [
    {
      name: 'Articolo Editoriale',
      hint: 'articolo-editoriale',
      body: (d) => `---\ntitle: "Titolo dell'articolo"\ndate: "${d}"\ntags:\n  - editoriale\n---\n\n# Titolo dell'articolo\n\nIntroduzione chiara e leggibile.\n\n## Sezione principale\n\n> «La chiarezza è rispetto per chi legge.»\n\n- Primo punto\n- Secondo punto\n`,
    },
    {
      name: 'Nota Tecnica / RFC',
      hint: 'nota-tecnica',
      body: (d) => `---\ntitle: "Nota Tecnica"\ndate: "${d}"\ntags:\n  - engineering\n---\n\n# Nota Tecnica\n\n## Obiettivo\n\nDescrizione sintetica dei requisiti.\n\n## Tabella comparativa\n\n| Opzione | Pro | Contro |\n| --- | --- | --- |\n| Python + Qt6 | Nativo, offline, PDF perfetto | Dipendenza Qt |\n\n## Checklist\n\n- [ ] Verifica contrasto WCAG\n- [ ] Test offline completo\n`,
    },
    {
      name: 'Verbale Riunione',
      hint: 'verbale-riunione',
      body: (d) => `---\ntitle: "Verbale ${d}"\ndate: "${d}"\ntags:\n  - team\n---\n\n# Verbale Riunione — ${d}\n\n## Decisioni\n\n1. Prima decisione condivisa\n2. Prossime scadenze\n\n## Azioni\n\n- [ ] Completare revisione\n`,
    },
    {
      name: 'Changelog',
      hint: 'CHANGELOG',
      body: (d) => `# Changelog\n\n## [1.0.0] — ${d}\n\n### Aggiunto\n- Nuova architettura desktop in Python.\n\n### Migliorato\n- Contrasto WCAG AA/AAA su tema scuro e chiaro.\n`,
    },
  ];

  /* -------------------------------------------------------------------- */
  /* WELCOME VIEW (Brand logo.svg inside concentric dial emblem)          */
  /* -------------------------------------------------------------------- */
  function renderWelcome(container, app) {
    const ticks = Array.from({ length: 72 }, (_, i) => i * 5)
      .map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const r1 = deg % 15 === 0 ? 89 : 92;
        const r2 = 96;
        return `<line x1="${(112 + r1 * Math.cos(rad)).toFixed(1)}" y1="${(112 + r1 * Math.sin(rad)).toFixed(1)}" x2="${(112 + r2 * Math.cos(rad)).toFixed(1)}" y2="${(112 + r2 * Math.sin(rad)).toFixed(1)}" />`;
      })
      .join('');

    const recentsHtml = app.state.recentFiles.length
      ? `<div style="margin-top:22px;padding-top:16px;border-top:1px solid var(--border-subtle);">
          <div class="field-lbl">Documenti recenti</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${app.state.recentFiles.slice(0, 5).map((fp) => {
              const name = fp.split(/[\\/]/).pop();
              return `<button type="button" class="icon-btn bordered" data-open-file="${esc(fp)}" title="${esc(fp)}">📄 ${esc(name)}</button>`;
            }).join('')}
          </div>
        </div>`
      : '';

    container.innerHTML = `
      <section class="welcome-wrap">
        <div class="welcome-card">
          <div>
            <div class="field-lbl">MORBEUS DEV · PYTHON LOCAL MARKDOWN STUDIO</div>
            <h1 style="margin:0 0 12px;font-size:clamp(28px,3.6vw,42px);line-height:1.12;color:var(--text-primary);letter-spacing:-0.03em;">
              Morbeus Markdown Workspace
            </h1>
            <p style="margin:0 0 22px;font-size:16px;line-height:1.65;color:var(--text-secondary);max-width:54ch;">
              Scrittura e anteprima fluide in <strong>Full Width</strong> con zoom regolabile, contrasto certificato <strong>WCAG AA/AAA</strong> e veri file <code>.md</code> locali. 100% Python, 100% offline.
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px;">
              <button type="button" id="w-add-ws" class="btn-primary">+ Collega cartella</button>
              <button type="button" id="w-new-md" class="btn-outline">Nuovo Markdown</button>
              <button type="button" id="w-conv" class="btn-outline">Converti TXT</button>
              <button type="button" id="w-todo" class="btn-outline">Apri To-do</button>
            </div>
            <div class="cli-box" style="margin-bottom:16px;">
              <span style="color:var(--accent);font-weight:700;">$</span>
              <button type="button" id="w-cmd" style="border:none;background:transparent;padding:0;color:var(--text-primary);font-family:var(--font-mono);">
                Ctrl+K · apri Command Palette, file o comandi
              </button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <span class="chip ok"><span class="chip-dot"></span>Python Desktop Offline</span>
              <span class="chip accent"><span class="chip-dot"></span>WCAG AA/AAA Verified</span>
              <span class="chip"><span class="chip-dot"></span>Full Width + Zoom 75–200%</span>
              <span class="chip"><span class="chip-dot"></span>Watchdog live sync</span>
            </div>
            ${recentsHtml}
          </div>

          <div class="emblem" aria-hidden="true">
            <svg viewBox="0 0 224 224">
              <defs><path id="morb-orbit" d="M 112,112 m -78,0 a 78,78 0 1,1 156,0 a 78,78 0 1,1 -156,0" /></defs>
              <circle cx="112" cy="112" r="106" fill="none" stroke="var(--ring-stroke)" stroke-width="1" />
              <circle cx="112" cy="112" r="96" fill="none" stroke="var(--ring-stroke)" stroke-width="0.8" />
              <circle cx="112" cy="112" r="64" fill="none" stroke="var(--ring-stroke)" stroke-width="1" />
              <g stroke="var(--ring-stroke)" stroke-width="0.85">${ticks}</g>
              <g class="emblem-orbit">
                <text style="font-family:var(--font-mono);font-size:7.6px;letter-spacing:2.3px;fill:var(--ring-text);text-transform:uppercase;">
                  <textPath href="#morb-orbit">MORBEUS MARKDOWN WORKSPACE · PYTHON · OFFLINE ·</textPath>
                </text>
              </g>
            </svg>
            <img class="emblem-logo" src="./assets/brand/logo.svg" alt="Logo Morbeus Dev" />
          </div>
        </div>
      </section>`;

    container.querySelector('#w-add-ws').onclick = () => app.addWorkspace();
    container.querySelector('#w-new-md').onclick = () => app.createNewDocument();
    container.querySelector('#w-conv').onclick = () => app.setView('converter');
    container.querySelector('#w-todo').onclick = () => app.setView('todo');
    container.querySelector('#w-cmd').onclick = () => app.openPalette();
    container.querySelectorAll('[data-open-file]').forEach((b) => {
      b.onclick = () => app.openFile(b.dataset.openFile);
    });
  }

  /* -------------------------------------------------------------------- */
  /* LIBRARY VIEW (Full-Text Search, Archive, Rename, Move, Templates)    */
  /* -------------------------------------------------------------------- */
  const libState = { query: '', filter: 'all', tag: null, compact: false };

  async function renderLibrary(container, app) {
    const results = await MorbeusAPI.searchDocuments(libState.query);
    const recentSet = new Set(app.state.recentFiles.map((f) => f.toLowerCase()));
    const tagsCount = new Map();
    app.state.documents.forEach((d) => {
      if (!d.isArchived) (d.tags || []).forEach((t) => tagsCount.set(t, (tagsCount.get(t) || 0) + 1));
    });

    const filtered = results.filter((d) => {
      if (libState.filter === 'archived') { if (!d.isArchived) return false; }
      else if (d.isArchived) return false;
      if (libState.filter === 'favorites' && !d.isFavorite) return false;
      if (libState.filter === 'recent' && !recentSet.has(d.path.toLowerCase())) return false;
      if (libState.tag && !(d.tags || []).includes(libState.tag)) return false;
      return true;
    });

    container.innerHTML = `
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
            <input id="lib-search" class="input" style="flex:1 1 280px;" type="search" placeholder="${t('libSearchPh')}" value="${esc(libState.query)}" />
            <div class="segmented">
              ${[['all',t('libAll')],['recent',t('libRecent')],['favorites',t('libFavs')],['archived',t('libArch')]].map(([id,lbl]) =>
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
              ${TEMPLATES.map((tpl, idx) => `<div class="card" style="display:flex;flex-direction:column;gap:8px;">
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
                    <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);margin-top:2px;">${esc(d.workspaceName)} / ${esc(d.relativePath)}</div>
                  </button>
                  ${!libState.compact && d.snippet ? `<p style="margin:0;font-size:13.5px;color:var(--text-secondary);line-height:1.5;">${esc(d.snippet)}</p>` : ''}
                  <div style="display:flex;justify-content:space-between;align-items:center;padding-top:8px;border-top:1px solid var(--border-subtle);margin-top:auto;">
                    <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);">${d.words}w · ${Math.max(1, Math.round(d.size / 1024))} KB</span>
                    <div style="display:flex;gap:4px;">
                      <button type="button" class="icon-btn ${d.isFavorite ? 'active' : ''}" data-fav-doc="${esc(d.path)}" title="Preferito">${d.isFavorite ? '★' : '☆'}</button>
                      <button type="button" class="icon-btn" data-ren-doc="${esc(d.path)}" data-ren-name="${esc(d.name)}" title="Rinomina">✎</button>
                      <button type="button" class="icon-btn" data-arch-doc="${esc(d.path)}" data-arch-ws="${esc(d.workspaceId)}" data-archived="${d.isArchived ? '1' : '0'}" title="${d.isArchived ? 'Ripristina' : 'Archivia'}">${d.isArchived ? '↩' : '🗄'}</button>
                      <button type="button" class="icon-btn" data-show-doc="${esc(d.path)}" title="Mostra nella cartella">📂</button>
                    </div>
                  </div>
                </article>`).join('')}
              </div>`}
        </div>
      </section>`;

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
        const tpl = TEMPLATES[parseInt(b.dataset.useTpl, 10)];
        app.createNewDocument(null, tpl.hint, tpl.body(new Date().toISOString().slice(0, 10)));
      };
    });
    container.querySelectorAll('[data-open-doc]').forEach((b) => { b.onclick = () => app.openFile(b.dataset.openDoc); });
    container.querySelectorAll('[data-fav-doc]').forEach((b) => { b.onclick = async () => { await app.toggleFavorite(b.dataset.favDoc); renderLibrary(container, app); }; });
    container.querySelectorAll('[data-ren-doc]').forEach((b) => {
      b.onclick = async () => {
        const next = prompt('Nuovo nome del file:', b.dataset.renName);
        if (next && next.trim()) {
          await MorbeusAPI.renamePath(b.dataset.renDoc, next.trim());
          await app.refreshBootstrap();
          renderLibrary(container, app);
          app.toast('File rinominato.');
        }
      };
    });
    container.querySelectorAll('[data-arch-doc]').forEach((b) => {
      b.onclick = async () => {
        if (b.dataset.archived === '1') await MorbeusAPI.restoreArchivedFile(b.dataset.archWs, b.dataset.archDoc);
        else await MorbeusAPI.archiveFile(b.dataset.archWs, b.dataset.archDoc);
        await app.refreshBootstrap();
        renderLibrary(container, app);
        app.toast(b.dataset.archived === '1' ? 'Documento ripristinato.' : 'Archiviato in _archive/.');
      };
    });
    container.querySelectorAll('[data-show-doc]').forEach((b) => { b.onclick = () => MorbeusAPI.showInFolder(b.dataset.showDoc); });
  }

  /* -------------------------------------------------------------------- */
  /* TXT -> MARKDOWN CONVERTER                                            */
  /* -------------------------------------------------------------------- */
  const convState = {
    name: 'documento-convertito',
    tab: 'markdown',
    raw: `PIANO EDITORIALE\n================\n\nIntroduzione\n\nQuesto testo semplice viene convertito automaticamente\nin Markdown pulito e strutturato dal motore Python locale.\n\nObiettivi\n---------\n\n• Leggibilità WCAG AA/AAA su tema chiaro e scuro\n• Scrittura Full Width con zoom regolabile\n• Link automatici come https://morbeusdevelopment.com\n\nModulo\tStato\nEditor\tPronto\nExport PDF\tOffline\n`,
    opts: {
      detectHeadings: true, detectLists: true, detectQuotes: true, autoLinkUrls: true,
      detectSeparators: true, unwrapHardLines: true, detectCodeBlocks: true, detectTables: true,
    },
  };

  async function renderConverter(container, app) {
    const res = await MorbeusAPI.convertTxt(convState.raw, convState.opts);
    const rules = [
      ['detectHeadings', 'Riconosci titoli (H1–H3)'],
      ['detectLists', 'Elenchi puntati e numerati'],
      ['detectQuotes', 'Citazioni (blockquote)'],
      ['autoLinkUrls', 'Autolink URL http(s)'],
      ['detectSeparators', 'Separatori orizzontali'],
      ['unwrapHardLines', 'Normalizza righe spezzate'],
      ['detectCodeBlocks', 'Rileva blocchi codice'],
      ['detectTables', 'Rileva tabelle tab/colonne'],
    ];

    container.innerHTML = `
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
                  <span>${lbl}</span>
                </label>`).join('')}
              </div>
            </div>
          </details>
        </div>
        <div class="split-container" style="flex:1;">
          <div class="pane" style="flex:1;padding:20px;border-right:1px solid var(--border-subtle);">
            <div class="field-lbl">${t('convSource')}</div>
            <textarea id="cv-raw" class="textarea" style="flex:1;resize:none;font-family:var(--font-mono);line-height:1.65;">${esc(convState.raw)}</textarea>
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
              ? `<textarea id="cv-out" class="textarea" readonly style="flex:1;resize:none;font-family:var(--font-mono);line-height:1.65;">${esc(res.markdown)}</textarea>`
              : `<div class="preview-scroll" style="padding:12px;"><article class="editorial-doc">${res.previewHtml}</article></div>`}
          </div>
        </div>
      </section>`;

    container.querySelector('#cv-load').onclick = async () => {
      const picked = await MorbeusAPI.pickTxtFile();
      if (picked) { convState.name = picked.name; convState.raw = picked.content; renderConverter(container, app); }
    };
    container.querySelector('#cv-copy').onclick = async () => { await MorbeusAPI.copyToClipboard(res.markdown); app.toast('Markdown copiato.'); };
    container.querySelector('#cv-save').onclick = () => app.createNewDocument(null, convState.name, res.markdown);
    container.querySelector('#cv-ins').onclick = async () => {
      const doc = app.activeDoc();
      if (!doc) return;
      await MorbeusAPI.createManualSnapshot(doc.path, doc.content, 'Pre-inserimento TXT');
      app.updateDraftContent(`${doc.content.trimEnd()}\n\n${res.markdown}`);
      app.setView('editor');
      app.toast('Markdown inserito nel documento corrente.');
    };
    container.querySelectorAll('[data-cv-opt]').forEach((cb) => {
      cb.onchange = () => { convState.opts[cb.dataset.cvOpt] = cb.checked; renderConverter(container, app); };
    });
    container.querySelectorAll('[data-cv-tab]').forEach((b) => {
      b.onclick = () => { convState.tab = b.dataset.cvTab; renderConverter(container, app); };
    });
    container.querySelector('#cv-raw').oninput = (e) => {
      convState.raw = e.target.value;
      clearTimeout(convState._t);
      convState._t = setTimeout(() => renderConverter(container, app), 180);
    };
  }

  /* -------------------------------------------------------------------- */
  /* DEDICATED TO-DO VIEW (Multi-list .md checklists + MD/PDF/TXT export) */
  /* -------------------------------------------------------------------- */
  const todoState = { selectedId: null, showArchived: false, filter: 'all' };

  async function renderTodo(container, app) {
    const lists = await MorbeusAPI.listTodoLists();
    const visible = lists.filter((l) => (todoState.showArchived ? l.archived : !l.archived));
    if (!todoState.selectedId || !lists.some((l) => l.id === todoState.selectedId)) {
      todoState.selectedId = (visible[0] || lists[0] || {}).id || null;
    }
    const active = lists.find((l) => l.id === todoState.selectedId) || null;

    container.innerHTML = `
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
            <button type="button" id="td-new-list" class="btn-primary sm">+ ${t('todoNewList')}</button>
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
              }).join('') || '<div style="color:var(--text-secondary);font-size:13.5px;">Crea la tua prima lista to-do con titolo proprio.</div>'}
            </div>
          </div>

          <div class="two-col-right" id="td-main"></div>
        </div>
      </section>`;

    container.querySelector('#td-dir').onclick = async () => {
      const p = await MorbeusAPI.pickTodoDirectory();
      if (p) { app.toast(`Cartella To-do: ${p}`); renderTodo(container, app); }
    };
    container.querySelector('#td-toggle-arch').onclick = () => { todoState.showArchived = !todoState.showArchived; renderTodo(container, app); };
    container.querySelector('#td-exp-all-md').onclick = async () => {
      const r = await MorbeusAPI.exportTodos(lists.filter((l) => !l.archived), 'md');
      if (!r.canceled) app.toast('Raccolta To-do esportata in .md.');
    };
    container.querySelector('#td-exp-all-pdf').onclick = () => MorbeusAPI.exportTodos(lists.filter((l) => !l.archived), 'pdf');
    container.querySelector('#td-new-list').onclick = async () => {
      const title = prompt('Titolo della nuova lista To-do:');
      if (!title || !title.trim()) return;
      const desc = prompt('Descrizione breve opzionale:') || '';
      const created = await MorbeusAPI.createTodoList(title.trim(), desc.trim());
      todoState.selectedId = created.id;
      todoState.showArchived = false;
      renderTodo(container, app);
      app.toast(`Lista «${created.title}» creata.`);
    };
    container.querySelectorAll('[data-td-sel]').forEach((b) => {
      b.onclick = () => { todoState.selectedId = b.dataset.tdSel; renderTodo(container, app); };
    });

    const main = container.querySelector('#td-main');
    if (!active) {
      main.innerHTML = '<div class="card" style="text-align:center;padding:36px;color:var(--text-secondary);">Seleziona o crea una lista per iniziare.</div>';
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
              <input id="td-title" value="${esc(active.title)}" style="width:100%;border:none;background:transparent;font-size:24px;font-weight:700;color:var(--text-primary);padding:0;" />
              <input id="td-desc" value="${esc(active.description)}" placeholder="Descrizione breve opzionale…" style="width:100%;border:none;background:transparent;font-size:14px;color:var(--text-secondary);margin-top:4px;padding:0;" />
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="td-exp-md" class="icon-btn bordered">.md</button>
              <button type="button" id="td-exp-pdf" class="icon-btn bordered">.pdf</button>
              <button type="button" id="td-exp-txt" class="icon-btn bordered">.txt</button>
              <button type="button" id="td-arch" class="icon-btn bordered">${active.archived ? 'Ripristina' : 'Archivia'}</button>
              <button type="button" id="td-del" class="icon-btn bordered" style="color:var(--status-err-text);">Elimina</button>
            </div>
          </div>
          <div style="margin-top:12px;">
            <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:12px;color:var(--text-secondary);margin-bottom:5px;">
              <span>Avanzamento: ${doneCount}/${active.items.length} (${pct}%)</span>
              <button type="button" id="td-open-disk" style="border:none;background:transparent;color:var(--accent);font-family:inherit;padding:0;">Mostra .md su disco</button>
            </div>
            <div style="height:6px;border-radius:999px;background:var(--bg-subtle);overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:var(--accent);"></div>
            </div>
          </div>
        </div>

        <form id="td-add-form" class="card" style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="td-new-text" class="input" style="flex:1 1 260px;" placeholder="Aggiungi una voce e premi Invio…" />
          <select id="td-new-prio" class="select" style="width:140px;">
            <option value="low">Priorità: Bassa</option>
            <option value="normal" selected>Priorità: Normale</option>
            <option value="high">Priorità: Alta</option>
          </select>
          <button type="submit" class="btn-primary sm">+ Aggiungi</button>
        </form>

        <div class="segmented" style="justify-self:start;">
          ${[['all', `Tutte (${active.items.length})`], ['active', `Attive (${active.items.length - doneCount})`], ['completed', `Completate (${doneCount})`]]
            .map(([id, lbl]) => `<button type="button" class="seg-btn ${todoState.filter === id ? 'active' : ''}" data-td-f="${id}">${lbl}</button>`).join('')}
        </div>

        <div style="display:grid;gap:8px;">
          ${shownItems.map((it) => `<div class="card" draggable="true" data-td-item="${esc(it.id)}" style="display:flex;align-items:flex-start;gap:10px;padding:12px 14px;">
            <span style="cursor:grab;color:var(--text-muted);user-select:none;">⋮⋮</span>
            <input type="checkbox" data-td-chk="${esc(it.id)}" ${it.completed ? 'checked' : ''} style="width:17px;height:17px;margin-top:2px;accent-color:var(--accent);cursor:pointer;" />
            <div style="flex:1;min-width:0;">
              <div style="color:var(--text-primary);font-size:15px;${it.completed ? 'text-decoration:line-through;opacity:.68;' : ''}">${esc(it.text)}
                ${it.priority !== 'normal' ? `<span class="chip ${it.priority === 'high' ? 'warn' : ''}" style="margin-left:6px;">${it.priority}</span>` : ''}
              </div>
              ${it.note ? `<div style="font-size:13px;color:var(--text-secondary);margin-top:3px;">${esc(it.note)}</div>` : ''}
            </div>
            <button type="button" class="icon-btn" data-td-edit="${esc(it.id)}" title="Modifica testo o nota">✎</button>
            <button type="button" class="icon-btn" data-td-rm="${esc(it.id)}" title="Rimuovi">×</button>
          </div>`).join('')}
        </div>
      </div>`;

    const save = async (next) => { await MorbeusAPI.saveTodoList(next); renderTodo(container, app); };

    main.querySelector('#td-title').onchange = (e) => save({ ...active, title: e.target.value.trim() || active.title });
    main.querySelector('#td-desc').onchange = (e) => save({ ...active, description: e.target.value });
    main.querySelector('#td-open-disk').onclick = () => MorbeusAPI.showInFolder(active.filePath);
    main.querySelector('#td-exp-md').onclick = async () => { const r = await MorbeusAPI.exportTodos([active], 'md'); if (!r.canceled) app.toast('Lista esportata in .md.'); };
    main.querySelector('#td-exp-txt').onclick = async () => { const r = await MorbeusAPI.exportTodos([active], 'txt'); if (!r.canceled) app.toast('Lista esportata in .txt.'); };
    main.querySelector('#td-exp-pdf').onclick = () => MorbeusAPI.exportTodos([active], 'pdf');
    main.querySelector('#td-arch').onclick = () => save({ ...active, archived: !active.archived });
    main.querySelector('#td-del').onclick = async () => {
      await MorbeusAPI.deleteTodoList(active.filePath);
      todoState.selectedId = null;
      renderTodo(container, app);
      app.toast('Lista eliminata.');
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
        const nextText = prompt('Testo voce:', it.text);
        if (nextText === null) return;
        const nextNote = prompt('Nota opzionale:', it.note || '');
        save({
          ...active,
          items: active.items.map((x) => (x.id === it.id ? { ...x, text: nextText.trim() || x.text, note: nextNote ?? x.note } : x)),
        });
      };
    });

    // Drag & drop reorder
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
      container.innerHTML = `<section class="page-view"><div class="page-header"><h1 class="page-title">Export Professionale</h1></div>
        <div class="page-body" style="display:grid;place-items:center;"><div class="card" style="padding:32px;text-align:center;">Apri prima un documento Markdown da esportare.</div></div></section>`;
      return;
    }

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
    }

    container.innerHTML = `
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
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-fm" ${expState.mdFm ? 'checked' : ''} /> Includi frontmatter YAML</label>
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-norm" ${expState.mdNorm ? 'checked' : ''} /> Normalizza spaziatura</label>
              <div style="margin-top:auto;display:grid;gap:8px;">
                <button type="button" id="ex-save" class="btn-primary">Salva .md</button>
                <button type="button" id="ex-copy" class="btn-outline">Copia Markdown</button>
              </div>` : ''}

            ${expState.tab === 'pdf' ? `
              <div><label class="field-lbl">Tema PDF</label>
                <select id="ex-pdf-theme" class="select">
                  <option value="light" ${expState.pdfTheme === 'light' ? 'selected' : ''}>Morbeus Light (stampa)</option>
                  <option value="dark" ${expState.pdfTheme === 'dark' ? 'selected' : ''}>Morbeus Dark (ossidiana)</option>
                </select>
              </div>
              <div><label class="field-lbl">Margini: ${expState.pdfMargin} mm</label>
                <input id="ex-pdf-margin" type="range" min="10" max="30" value="${expState.pdfMargin}" style="width:100%;accent-color:var(--accent);" />
              </div>
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-pdf-h" ${expState.pdfHeader ? 'checked' : ''} /> Mostra intestazione</label>
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-pdf-f" ${expState.pdfFooter ? 'checked' : ''} /> Mostra piè di pagina</label>
              <div style="margin-top:auto;">
                <button type="button" id="ex-pdf-run" class="btn-primary" style="width:100%;">Esporta PDF Offline</button>
              </div>` : ''}

            ${expState.tab === 'html' ? `
              <div><label class="field-lbl">Modalità HTML</label>
                <select id="ex-html-mode" class="select">
                  <option value="standalone" ${expState.htmlMode === 'standalone' ? 'selected' : ''}>Pagina HTML standalone (.html)</option>
                  <option value="fragment" ${expState.htmlMode === 'fragment' ? 'selected' : ''}>Frammento HTML semantico pulito</option>
                </select>
              </div>
              ${expState.htmlMode === 'standalone' ? `<div><label class="field-lbl">Stile CSS inline</label>
                <select id="ex-html-style" class="select">
                  <option value="morbeus-light" ${expState.htmlStyle === 'morbeus-light' ? 'selected' : ''}>Morbeus Light (WCAG)</option>
                  <option value="morbeus-dark" ${expState.htmlStyle === 'morbeus-dark' ? 'selected' : ''}>Morbeus Dark (WCAG)</option>
                  <option value="minimal" ${expState.htmlStyle === 'minimal' ? 'selected' : ''}>Minimal pulito</option>
                </select>
              </div>` : ''}
              <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" id="ex-html-rel" ${expState.htmlNoopener ? 'checked' : ''} /> rel="noopener noreferrer" sui link esterni</label>
              <div style="margin-top:auto;display:grid;gap:8px;">
                <button type="button" id="ex-save" class="btn-primary">Salva .html</button>
                <button type="button" id="ex-copy" class="btn-outline">Copia codice HTML</button>
              </div>` : ''}
          </div>

          <div class="two-col-right">
            ${expState.tab === 'pdf'
              ? `<div class="field-lbl">Anteprima pagina PDF (${expState.pdfTheme})</div>
                 <div data-theme="${expState.pdfTheme}" class="card" style="max-width:840px;margin:0 auto;padding:32px;background:var(--bg-canvas);"><article class="editorial-doc">${(doc.rendered && doc.rendered.html) || ''}</article></div>`
              : `<div class="field-lbl">Anteprima codice esportato (${codePreview.length} caratteri)</div>
                 <pre style="margin:0;padding:16px;border-radius:var(--radius-md);background:var(--bg-panel);border:1px solid var(--border-subtle);color:var(--text-primary);font-family:var(--font-mono);font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word;">${esc(codePreview)}</pre>`}
          </div>
        </div>
      </section>`;

    container.querySelectorAll('[data-exp-tab]').forEach((b) => { b.onclick = () => { expState.tab = b.dataset.expTab; renderExport(container, app); }; });
    if (expState.tab === 'markdown') {
      container.querySelector('#ex-fm').onchange = (e) => { expState.mdFm = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-norm').onchange = (e) => { expState.mdNorm = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-copy').onclick = async () => { await MorbeusAPI.copyToClipboard(codePreview); app.toast('Markdown copiato.'); };
      container.querySelector('#ex-save').onclick = async () => { const r = await MorbeusAPI.saveTextExport(codePreview, `${baseName}.md`, 'Markdown (*.md)'); if (!r.canceled) app.toast(`Salvato: ${r.savedPath}`); };
    } else if (expState.tab === 'html') {
      container.querySelector('#ex-html-mode').onchange = (e) => { expState.htmlMode = e.target.value; renderExport(container, app); };
      const stSel = container.querySelector('#ex-html-style');
      if (stSel) stSel.onchange = (e) => { expState.htmlStyle = e.target.value; renderExport(container, app); };
      container.querySelector('#ex-html-rel').onchange = (e) => { expState.htmlNoopener = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-copy').onclick = async () => { await MorbeusAPI.copyToClipboard(codePreview); app.toast('HTML copiato negli appunti.'); };
      container.querySelector('#ex-save').onclick = async () => {
        const fname = expState.htmlMode === 'standalone' ? `${baseName}.html` : `${baseName}-fragment.html`;
        const r = await MorbeusAPI.saveTextExport(codePreview, fname, 'HTML Document (*.html)');
        if (!r.canceled) app.toast(`HTML salvato: ${r.savedPath}`);
      };
    } else if (expState.tab === 'pdf') {
      container.querySelector('#ex-pdf-theme').onchange = (e) => { expState.pdfTheme = e.target.value; renderExport(container, app); };
      container.querySelector('#ex-pdf-margin').onchange = (e) => { expState.pdfMargin = parseInt(e.target.value, 10); renderExport(container, app); };
      container.querySelector('#ex-pdf-h').onchange = (e) => { expState.pdfHeader = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-pdf-f').onchange = (e) => { expState.pdfFooter = e.target.checked; renderExport(container, app); };
      container.querySelector('#ex-pdf-run').onclick = async () => {
        const r = await MorbeusAPI.exportPdf({
          htmlBody: (doc.rendered && doc.rendered.html) || '',
          title,
          theme: expState.pdfTheme,
          fontFamily: app.state.settings.fontFamily,
          marginMm: expState.pdfMargin,
          showHeader: expState.pdfHeader,
          showFooter: expState.pdfFooter,
          defaultFileName: `${baseName}.pdf`,
        });
        if (!r.canceled) app.toast('Generazione PDF offline avviata…');
      };
    }
  }

  /* -------------------------------------------------------------------- */
  /* HISTORY & DIFF VIEW                                                  */
  /* -------------------------------------------------------------------- */
  const histState = { selectedId: null, diffMode: 'side-by-side' };

  async function renderHistory(container, app) {
    const doc = app.activeDoc();
    if (!doc) {
      container.innerHTML = `<section class="page-view"><div class="page-header"><h1 class="page-title">History & Diff Locale</h1></div>
        <div class="page-body" style="display:grid;place-items:center;"><div class="card" style="padding:32px;text-align:center;">Apri un documento per visualizzarne la cronologia versioni locale.</div></div></section>`;
      return;
    }

    const snaps = await MorbeusAPI.listHistory(doc.path);
    if (!histState.selectedId || !snaps.some((s) => s.id === histState.selectedId)) {
      histState.selectedId = snaps[0] ? snaps[0].id : null;
    }

    let diffData = null;
    if (histState.selectedId) {
      diffData = await MorbeusAPI.getHistoryDiff(doc.path, histState.selectedId, doc.content);
    }

    container.innerHTML = `
      <section class="page-view">
        <div class="page-header">
          <div>
            <h1 class="page-title">${t('histTitle')} — ${esc(doc.name)}</h1>
            <p class="page-sub">${t('histSub')}</p>
          </div>
          <form id="h-snap-form" class="topbar-group">
            <input id="h-snap-lbl" class="input" style="width:220px;" placeholder="${t('histLabelPh')}" />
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
                  <div style="margin-top:3px;font-family:var(--font-mono);font-size:11.5px;color:var(--text-secondary);">${new Date(s.createdAt).toLocaleString('it-IT')}</div>
                </button>`;
              }).join('') || '<div style="color:var(--text-secondary);font-size:13.5px;">Ancora nessuno snapshot registrato.</div>'}
            </div>
          </div>

          <div class="two-col-right">
            ${!diffData ? '<div class="card" style="padding:28px;text-align:center;">Seleziona uno snapshot per confrontare il diff.</div>' : `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
                <div class="segmented">
                  <button type="button" class="seg-btn ${histState.diffMode === 'side-by-side' ? 'active' : ''}" data-h-mode="side-by-side">Side-by-side</button>
                  <button type="button" class="seg-btn ${histState.diffMode === 'unified' ? 'active' : ''}" data-h-mode="unified">Unified</button>
                </div>
                <button type="button" id="h-restore" class="btn-primary sm">↩ Ripristina questa versione</button>
              </div>
              ${histState.diffMode === 'unified'
                ? `<div class="diff-box">${diffData.diff.unified.map((r) => `<div class="diff-row ${r.kind}">${esc(r.text)}</div>`).join('')}</div>`
                : `<div class="diff-box">
                    <div style="display:grid;grid-template-columns:1fr 1fr;background:var(--bg-subtle);border-bottom:1px solid var(--border-subtle);font-weight:700;color:var(--text-primary);">
                      <div style="padding:8px 10px;border-right:1px solid var(--border-subtle);">Snapshot selezionato</div>
                      <div style="padding:8px 10px;">Versione attuale in editor</div>
                    </div>
                    ${diffData.diff.sideBySide.map((r) => `<div style="display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--border-subtle);">
                      <div class="diff-row ${r.leftKind === 'del' ? 'del' : 'ctx'}" style="border-bottom:none;border-right:1px solid var(--border-subtle);">${esc(r.left || ' ')}</div>
                      <div class="diff-row ${r.rightKind === 'add' ? 'add' : 'ctx'}" style="border-bottom:none;">${esc(r.right || ' ')}</div>
                    </div>`).join('')}
                  </div>`}
            `}
          </div>
        </div>
      </section>`;

    container.querySelector('#h-snap-form').onsubmit = async (e) => {
      e.preventDefault();
      const lbl = container.querySelector('#h-snap-lbl').value.trim();
      await MorbeusAPI.createManualSnapshot(doc.path, doc.content, lbl || 'Snapshot manuale');
      renderHistory(container, app);
      app.toast('Snapshot manuale creato.');
    };
    container.querySelectorAll('[data-h-sel]').forEach((b) => { b.onclick = () => { histState.selectedId = b.dataset.hSel; renderHistory(container, app); }; });
    container.querySelectorAll('[data-h-mode]').forEach((b) => { b.onclick = () => { histState.diffMode = b.dataset.hMode; renderHistory(container, app); }; });
    const btnRestore = container.querySelector('#h-restore');
    if (btnRestore) {
      btnRestore.onclick = async () => {
        const restored = await MorbeusAPI.restoreSnapshot(doc.path, histState.selectedId, doc.content);
        app.replaceDocFromDisk(restored);
        renderHistory(container, app);
        app.toast('Versione ripristinata (stato precedente salvato come backup).');
      };
    }
  }

  return { renderWelcome, renderLibrary, renderConverter, renderTodo, renderExport, renderHistory };
})();
