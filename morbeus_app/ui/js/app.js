/* Morbeus Markdown Workspace — Zero-Flicker Stable Controller */
(function () {
  function esc(s) {
    return String(s || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  const t = (k, v) => MorbeusI18n.t(k, v);

  const state = {
    view: 'editor',
    sidebarOpen: true,
    drawerOpen: false,
    customLogoUri: null,
    settings: {
      language: 'en',
      theme: 'dark',
      fontFamily: 'inter',
      widthMode: 'full',
      editorLayout: 'split',
      uiScale: 100,
      editorZoom: 100,
      previewZoom: 100,
      zoomLinked: true,
      splitRatio: 50,
      outlineOpen: false,
      brandName: 'Morbeus Markdown Workspace',
      autosaveEnabled: true,
      autosaveDelayMs: 1000,
      scrollSyncEnabled: true,
      lineNumbers: false,
      metadataMode: 'appData',
      historyRetentionCount: 50,
      historyThrottleSec: 180,
    },
    workspaces: [],
    activeWorkspaceId: null,
    trees: {},
    documents: [],
    favorites: [],
    recentFiles: [],
    looseFiles: [],
    hiddenFiles: new Set(),
    appDataPath: '',
    pythonVersion: 'Python',
    openTabs: [],
    activePath: null,
    cursor: { line: 1, col: 1 },
    pendingJumpLine: null,
    collapsedFolders: {},
    inlineMode: null,
    scratchCounter: 1,
  };

  let refreshTimer = null;

  const app = {
    state,

    getLogoSrc() {
      return state.customLogoUri || './assets/brand/logo.svg';
    },

    activeDoc() {
      if (!state.activePath) return null;
      return state.openTabs.find((tab) => tab.path.toLowerCase() === state.activePath.toLowerCase()) || null;
    },

    toast(text) {
      const host = document.getElementById('toast-host');
      const el = document.createElement('div');
      el.className = 'toast';
      el.innerHTML = `<span class="chip-dot" style="background:var(--accent);"></span><span>${esc(text)}</span>`;
      host.appendChild(el);
      setTimeout(() => el.remove(), 3200);
    },

    /** Yes/No question in the app's own dialog. Resolves to false when dismissed. */
    confirm({ title, text, okLabel }) {
      return new Promise((resolve) => {
        const dlg = document.getElementById('action-dialog');
        const onClose = () => {
          if (dlg.open) return; // late event of the dialog shown before this one
          dlg.removeEventListener('close', onClose);
          setTimeout(() => resolve(false), 0);
        };
        dlg.addEventListener('close', onClose);
        this.openFormModal({ title, subtitle: text, iconHtml: Icons.callout(), submitLabel: okLabel, onSubmit: () => resolve(true) });
      });
    },

    /**
     * Unified styled Morbeus Form Modal — completely replaces native browser prompt().
     * Supports text, textarea, and select fields with keyboard navigation & WCAG styling.
     */
    openFormModal({ title, subtitle = '', iconHtml = '', submitLabel = '', fields = [], onSubmit }) {
      const dlg = document.getElementById('action-dialog');
      const form = document.getElementById('action-dialog-form');
      const iconBox = document.getElementById('action-dialog-icon');
      const titleEl = document.getElementById('action-dialog-title');
      const subEl = document.getElementById('action-dialog-sub');
      const bodyEl = document.getElementById('action-dialog-body');
      const cancelBtn = document.getElementById('action-dialog-cancel');
      const submitBtn = document.getElementById('action-dialog-submit');

      titleEl.textContent = title;
      if (subtitle) {
        subEl.textContent = subtitle;
        subEl.classList.remove('hidden');
      } else {
        subEl.textContent = '';
        subEl.classList.add('hidden');
      }
      if (iconHtml) {
        iconBox.innerHTML = iconHtml;
        iconBox.classList.remove('hidden');
      } else {
        iconBox.classList.add('hidden');
      }

      cancelBtn.textContent = t('cancel');
      submitBtn.textContent = submitLabel || t('confirm');

      bodyEl.innerHTML = `<div class="modal-form-grid">
        ${fields.map((f) => {
          const fid = `af-${esc(f.name)}`;
          let control = '';
          if (f.type === 'textarea') {
            control = `<textarea id="${fid}" name="${esc(f.name)}" class="textarea" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}>${esc(f.value || '')}</textarea>`;
          } else if (f.type === 'select') {
            control = `<select id="${fid}" name="${esc(f.name)}" class="select">
              ${(f.options || []).map((o) => `<option value="${esc(o.value)}" ${o.value === f.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
            </select>`;
          } else {
            control = `<input id="${fid}" name="${esc(f.name)}" type="text" class="input" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} />`;
          }
          return `<div>
            <label class="field-lbl" for="${fid}">${esc(f.label)}</label>
            ${control}
            ${f.hint ? `<p class="modal-field-hint">${esc(f.hint)}</p>` : ''}
          </div>`;
        }).join('')}
      </div>`;

      form.onsubmit = async (e) => {
        e.preventDefault();
        const values = {};
        for (const f of fields) {
          const el = bodyEl.querySelector(`#af-${CSS.escape(f.name)}`);
          const raw = el ? el.value : '';
          values[f.name] = typeof raw === 'string' ? raw : '';
          if (f.required && !values[f.name].trim()) {
            if (el) el.focus();
            return;
          }
        }
        dlg.close();
        if (onSubmit) await onSubmit(values);
      };

      // Allow Ctrl+Enter to submit from textarea
      bodyEl.querySelectorAll('textarea').forEach((ta) => {
        ta.onkeydown = (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            form.requestSubmit();
          }
        };
      });

      if (!dlg.open) dlg.showModal();
      bodyEl.classList.toggle('hidden', fields.length === 0);
      const firstInput = bodyEl.querySelector('input, textarea, select') || cancelBtn;
      if (firstInput) {
        setTimeout(() => {
          firstInput.focus();
          if (fields[0] && fields[0].selectAll && firstInput.select) firstInput.select();
        }, 0);
      }
    },

    applyVisualSettings() {
      const s = state.settings;
      MorbeusI18n.setLang(s.language || 'en');
      document.documentElement.dataset.theme = s.theme;
      document.documentElement.dataset.font = s.fontFamily || 'inter';
      document.documentElement.style.setProperty('--editor-zoom', String((s.editorZoom || 100) / 100));
      document.documentElement.style.setProperty('--preview-zoom', String((s.previewZoom || 100) / 100));

      const logoEl = document.getElementById('topbar-logo');
      if (logoEl) logoEl.src = this.getLogoSrc();
      const brandEl = document.getElementById('topbar-brand-name');
      if (brandEl) brandEl.textContent = s.brandName || 'Morbeus Markdown Workspace';

      const activeLang = MorbeusI18n.getLang();
      const langBtn = document.getElementById('btn-lang');
      if (langBtn) {
        langBtn.innerHTML = `${Icons.flag(activeLang)}${Icons.chevronDown()}`;
      }
      document.querySelectorAll('#lang-menu [data-lang-pick]').forEach((b) => {
        b.classList.toggle('active', b.dataset.langPick === activeLang);
      });

      // Translate ALL static chrome labels & tooltips
      const navMap = { editor: 'navEditor', library: 'navLibrary', converter: 'navConverter', todo: 'navTodo', export: 'navExport', history: 'navHistory' };
      document.querySelectorAll('#main-nav [data-view]').forEach((b) => {
        b.textContent = t(navMap[b.dataset.view] || b.dataset.view);
        b.classList.toggle('active', b.dataset.view === state.view);
      });
      const modeMap = { editor: 'modeSource', split: 'modeSplit', preview: 'modePreview', focus: 'modeFocus' };
      const layoutBar = document.getElementById('layout-switcher');
      layoutBar.classList.toggle('hidden', state.view !== 'editor');
      layoutBar.querySelectorAll('[data-layout]').forEach((b) => {
        b.textContent = t(modeMap[b.dataset.layout] || b.dataset.layout);
        b.classList.toggle('active', b.dataset.layout === s.editorLayout);
      });

      const setTip = (id, key) => {
        const el = document.getElementById(id);
        if (el) { el.title = t(key); el.setAttribute('aria-label', t(key)); }
      };
      setTip('btn-toggle-sidebar', 'tipSidebar');
      setTip('btn-brand-home', 'tipBrand');
      setTip('btn-refresh', 'tipRefresh');
      setTip('btn-new-folder', 'newFolder');
      setTip('btn-import-files', 'openFiles');
      setTip('btn-copy-path', 'tipCopyPath');
      setTip('btn-settings', 'tipSettings');

      const docLabel = document.querySelector('.sidebar .sidebar-label span');
      if (docLabel) docLabel.textContent = t('documents');
      const btnNewFile = document.getElementById('btn-new-file');
      if (btnNewFile) btnNewFile.innerHTML = `${Icons.plus()}<span>${t('newMd')}</span>`;
      const inlineSubmit = document.getElementById('sidebar-inline-submit');
      if (inlineSubmit) inlineSubmit.textContent = t('create');
      const inlineCancel = document.getElementById('sidebar-inline-cancel');
      if (inlineCancel) inlineCancel.textContent = t('cancel');

      const btnPal = document.getElementById('btn-palette');
      if (btnPal) btnPal.innerHTML = `${Icons.command()}<span>${t('cmdPalette')}</span>`;
      const palInput = document.getElementById('palette-input');
      if (palInput) palInput.placeholder = t('palettePh');
      const setTitle = document.getElementById('settings-title');
      if (setTitle) setTitle.textContent = t('settingsTitle');
      const setDone = document.getElementById('settings-done-btn');
      if (setDone) setDone.textContent = t('done');
      const statusOffline = document.getElementById('status-offline');
      if (statusOffline) statusOffline.innerHTML = `<span class="chip-dot"></span>${t('offline')}`;

      const themeBtn = document.getElementById('btn-theme');
      if (themeBtn) {
        themeBtn.innerHTML = s.theme === 'dark' ? Icons.sun() : Icons.moon();
        themeBtn.title = s.theme === 'dark' ? t('themeToLight') : t('themeToDark');
      }

      const isFocus = state.view === 'editor' && s.editorLayout === 'focus';
      document.getElementById('shell').classList.toggle('focus-mode', isFocus);
      document.getElementById('body-grid').classList.toggle('sidebar-collapsed', !state.sidebarOpen || isFocus);
    },

    /**
     * Updates settings cleanly IN PLACE without destroying the active view DOM!
     * Re-renders view only when language changes so every label translates immediately.
     */
    async updateSettings(patch) {
      const langChanged = Boolean(patch.language && patch.language !== state.settings.language);
      state.settings = await MorbeusAPI.updateSettings(patch);
      this.applyVisualSettings();
      if (langChanged) {
        const doc = this.activeDoc();
        if (doc) {
          if (doc.isScratchpad && !doc.dirty && doc.path === '__scratchpad_1__') {
            doc.name = t('starterName');
            doc.content = t('starterDoc');
            doc.savedContent = doc.content;
          }
          const res = await MorbeusAPI.renderMarkdown(doc.content, doc.isScratchpad ? '' : doc.path);
          doc.rendered = res.rendered;
          doc.frontmatter = res.frontmatter;
          doc.issues = res.issues;
        }
        this.renderSidebar();
        this.renderCurrentView();
        this.toast(t('toastLangChanged'));
      } else if (state.view === 'editor') {
        MorbeusEditor.syncInPlace(this);
      }
      this.updateStatusbar();
    },

    adjustZoom(delta, target = 'both') {
      const s = state.settings;
      const clamp = (v) => Math.max(75, Math.min(220, v));
      if (s.zoomLinked || target === 'both') {
        const next = clamp((s.editorZoom || 100) + delta);
        this.updateSettings({ editorZoom: next, previewZoom: next });
      } else if (target === 'editor') {
        this.updateSettings({ editorZoom: clamp((s.editorZoom || 100) + delta) });
      } else {
        this.updateSettings({ previewZoom: clamp((s.previewZoom || 100) + delta) });
      }
    },

    resetZoom() {
      this.updateSettings({ editorZoom: 100, previewZoom: 100 });
      this.toast(t('toastZoomReset'));
    },

    setView(v) {
      state.view = v;
      this.applyVisualSettings();
      this.renderCurrentView();
      this.updateStatusbar();
    },

    async ensureScratchpadOpen() {
      if (state.openTabs.length > 0) return;
      const starter = t('starterDoc');
      const res = await MorbeusAPI.renderMarkdown(starter, '');
      const tab = {
        path: '__scratchpad_1__',
        name: t('starterName'),
        content: starter,
        savedContent: starter,
        dirty: false,
        isScratchpad: true,
        rendered: res.rendered,
        frontmatter: res.frontmatter,
        issues: res.issues,
      };
      state.openTabs.push(tab);
      state.activePath = tab.path;
      this.applyVisualSettings();
      this.renderCurrentView();
      this.updateStatusbar();
    },

    async openNewScratchpad() {
      state.scratchCounter += 1;
      const initial = `# ${t('draftTitle', { n: state.scratchCounter })}\n\n`;
      const res = await MorbeusAPI.renderMarkdown(initial, '');
      const tab = {
        path: `__scratchpad_${state.scratchCounter}__`,
        name: t('draftFileName', { n: state.scratchCounter }),
        content: initial,
        savedContent: initial,
        dirty: false,
        isScratchpad: true,
        rendered: res.rendered,
        frontmatter: res.frontmatter,
        issues: res.issues,
      };
      state.openTabs.push(tab);
      state.activePath = tab.path;
      state.view = 'editor';
      this.applyVisualSettings();
      this.renderCurrentView();
      this.updateStatusbar();
    },

    async refreshBootstrap() {
      const data = await MorbeusAPI.getBootstrap();
      state.settings = { ...state.settings, ...data.settings };
      state.customLogoUri = data.customLogoUri || null;
      state.workspaces = data.workspaces;
      state.trees = data.trees;
      state.documents = data.documents;
      state.favorites = data.favorites;
      state.recentFiles = data.recentFiles;
      state.looseFiles = data.looseFiles;
      state.hiddenFiles = new Set(data.hiddenFiles.map((f) => f.toLowerCase()));
      state.appDataPath = data.appDataPath;
      state.pythonVersion = data.pythonVersion || 'Python';

      if (!state.activeWorkspaceId || !state.workspaces.some((w) => w.id === state.activeWorkspaceId)) {
        state.activeWorkspaceId = state.workspaces[0] ? state.workspaces[0].id : null;
      }

      this.applyVisualSettings();
      this.renderSidebar();
      this.updateStatusbar();
    },

    renderSidebar() {
      const wsHost = document.getElementById('sidebar-workspaces');
      const scHost = document.getElementById('sidebar-shortcuts');

      const renderBranch = (nodes, depth) =>
        nodes.map((n) => {
          if (n.type === 'folder') {
            const collapsed = state.collapsedFolders[n.path] ?? (n.name === '_archive');
            return `<div>
              <button type="button" class="tree-btn ${n.isArchived ? 'archived' : ''}" data-folder="${esc(n.path)}" style="padding-left:${10 + depth * 14}px;">
                ${collapsed ? Icons.chevronRight() : Icons.chevronDown()}
                ${n.name === '_archive' ? Icons.archive() : Icons.folder()}
                <span class="tree-label">${esc(n.name)}</span>
              </button>
              ${collapsed ? '' : renderBranch(n.children || [], depth + 1)}
            </div>`;
          }
          if (state.hiddenFiles.has(n.path.toLowerCase())) return '';
          const active = state.activePath && state.activePath.toLowerCase() === n.path.toLowerCase();
          return `<div class="tree-row"><button type="button" class="tree-btn ${active ? 'active' : ''} ${n.isArchived ? 'archived' : ''}" data-file="${esc(n.path)}" style="padding-left:${24 + depth * 14}px;" title="${esc(n.relativePath)}">
            ${Icons.file()}<span class="tree-label">${esc(n.name)}</span>
          </button><button type="button" class="tree-x" data-file-remove="${esc(n.path)}" title="${t('removeFileTitle')}: ${esc(n.name)}">${Icons.close()}</button></div>`;
        }).join('');

      const loose = state.looseFiles.length ? `
        <div class="sidebar-label"><span>${t('looseFiles')} (${state.looseFiles.length})</span></div>
        <div style="margin-bottom:16px;">${state.looseFiles.map((f) => {
          const active = state.activePath && state.activePath.toLowerCase() === f.path.toLowerCase();
          return `<div class="tree-row"><button type="button" class="tree-btn ${active ? 'active' : ''} ${f.exists ? '' : 'archived'}" data-file="${esc(f.path)}" title="${esc(f.path)}">
            ${Icons.file()}<span class="tree-label">${esc(f.name)}</span>
          </button><button type="button" class="tree-x" data-loose-unlink="${esc(f.path)}" title="${t('unlinkFile')}: ${esc(f.name)}">${Icons.close()}</button></div>`;
        }).join('')}</div>` : '';
      const hiddenIn = (ws) => {
        const root = ws.path.toLowerCase().replace(/[\\/]+$/, '');
        return Array.from(state.hiddenFiles).filter((f) => f.startsWith(root) && /[\\/]/.test(f[root.length])).length;
      };

      wsHost.innerHTML = `${loose}
        <div class="sidebar-label">
          <span>${t('localFolders')} (${state.workspaces.length})</span>
          <button type="button" id="sb-add-ws" class="icon-btn" style="height:26px;min-width:26px;padding:0;" title="${t('connectFolder')}">${Icons.plus()}</button>
        </div>
        ${state.workspaces.length === 0
          ? `<div style="padding:8px 4px;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">
              ${t('connectFolderHint')}
              <button type="button" id="sb-add-ws-cta" class="btn-outline sm" style="width:100%;margin-top:12px;">${Icons.folderPlus()}<span>${t('connectFolder')}</span></button>
            </div>`
          : state.workspaces.map((ws) => {
              const active = ws.id === state.activeWorkspaceId;
              const nodes = state.trees[ws.id] || [];
              return `<div style="margin-bottom:12px;">
                <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;background:${active ? 'var(--bg-subtle)' : 'transparent'};">
                  <button type="button" data-ws-select="${esc(ws.id)}" style="flex:1;min-width:0;min-height:24px;display:flex;align-items:center;gap:8px;border:none;background:transparent;padding:0;text-align:left;color:var(--text-primary);font-weight:600;font-size:14px;">
                    <span class="chip-dot" style="background:${ws.exists ? 'var(--status-ok-dot)' : 'var(--status-err-dot)'};"></span>
                    <span class="tree-label">${esc(ws.name)}</span>
                  </button>
                  ${!ws.exists ? `<button type="button" data-ws-relink="${esc(ws.id)}" title="${t('tipRelink')}" class="icon-btn" style="height:24px;min-width:24px;padding:0;">${Icons.link()}</button>` : ''}
                  <button type="button" data-ws-unlink="${esc(ws.id)}" title="${t('tipUnlink')}" class="icon-btn" style="height:24px;min-width:24px;padding:0;">${Icons.close()}</button>
                </div>
                ${ws.exists ? (nodes.length ? renderBranch(nodes, 0) : `<div style="padding:6px 14px;font-size:13px;color:var(--text-muted);">${t('noMdFiles')}</div>`) : ''}
                ${ws.exists && hiddenIn(ws) ? `<button type="button" class="tree-btn" data-show-hidden="${esc(ws.id)}" style="padding-left:24px;font-size:13px;color:var(--text-muted);">${t('showHidden', { n: hiddenIn(ws) })}</button>` : ''}
              </div>`;
            }).join('')}`;

      const addBtn = wsHost.querySelector('#sb-add-ws');
      if (addBtn) addBtn.onclick = () => this.addWorkspace();
      const ctaBtn = wsHost.querySelector('#sb-add-ws-cta');
      if (ctaBtn) ctaBtn.onclick = () => this.addWorkspace();
      wsHost.querySelectorAll('[data-ws-select]').forEach((b) => { b.onclick = () => { state.activeWorkspaceId = b.dataset.wsSelect; this.renderSidebar(); }; });
      wsHost.querySelectorAll('[data-ws-relink]').forEach((b) => { b.onclick = async () => { await MorbeusAPI.relinkWorkspace(b.dataset.wsRelink); await this.refreshBootstrap(); }; });
      wsHost.querySelectorAll('[data-ws-unlink]').forEach((b) => { b.onclick = async () => { await MorbeusAPI.removeWorkspace(b.dataset.wsUnlink); await this.refreshBootstrap(); this.toast(t('toastFolderDisconnected')); }; });
      wsHost.querySelectorAll('[data-folder]').forEach((b) => { b.onclick = () => { state.collapsedFolders[b.dataset.folder] = !(state.collapsedFolders[b.dataset.folder] ?? false); this.renderSidebar(); }; });
      wsHost.querySelectorAll('[data-file-remove]').forEach((b) => { b.onclick = () => this.askRemoveFile(b.dataset.fileRemove); });
      wsHost.querySelectorAll('[data-loose-unlink]').forEach((b) => {
        b.onclick = async () => {
          const path = b.dataset.looseUnlink;
          await this.removeFromSidebar(path, () => MorbeusAPI.unlinkFile(path));
          if (!this.findTab(path)) this.toast(t('toastFileUnlinked'));
        };
      });
      wsHost.querySelectorAll('[data-show-hidden]').forEach((b) => { b.onclick = async () => { await MorbeusAPI.showHiddenFiles(b.dataset.showHidden); await this.refreshBootstrap(); }; });
      wsHost.querySelectorAll('[data-file]').forEach((b) => { b.onclick = () => this.openFile(b.dataset.file); });

      if (state.favorites.length > 0) {
        scHost.classList.remove('hidden');
        scHost.innerHTML = `<div class="sidebar-label"><span>${t('favorites')}</span></div>` +
          state.favorites.slice(0, 6).map((fp) => {
            const name = fp.split(/[\\/]/).pop();
            return `<button type="button" class="tree-btn" data-fav-open="${esc(fp)}">${Icons.star(true)}<span class="tree-label">${esc(name)}</span></button>`;
          }).join('');
        scHost.querySelectorAll('[data-fav-open]').forEach((b) => { b.onclick = () => this.openFile(b.dataset.favOpen); });
      } else {
        scHost.classList.add('hidden');
      }
    },

    updateStatusbar() {
      const watchEl = document.getElementById('status-watch');
      const watching = state.workspaces.some((w) => w.watching);
      watchEl.className = `chip ${watching ? 'accent' : ''}`;
      watchEl.innerHTML = `<span class="chip-dot"></span>${watching ? t('foldersCount', { n: state.workspaces.length }) : t('localDraft')}`;

      const doc = this.activeDoc();
      const saveEl = document.getElementById('status-save');
      const pathWrap = document.getElementById('status-path-wrap');
      const pathText = document.getElementById('status-path-text');
      const metrics = document.getElementById('status-metrics');

      if (doc) {
        saveEl.classList.remove('hidden');
        saveEl.className = `chip ${doc.conflict ? 'warn' : doc.isScratchpad ? 'accent' : doc.dirty ? 'warn' : 'ok'}`;
        saveEl.innerHTML = `<span class="chip-dot"></span>${doc.conflict ? t('conflict') : doc.isScratchpad ? t('draft') : doc.dirty ? t('modified') : t('saved')}`;
        if (!doc.isScratchpad) {
          pathWrap.classList.remove('hidden');
          pathText.textContent = doc.path;
        } else {
          pathWrap.classList.add('hidden');
        }
        const words = doc.content.trim() ? doc.content.trim().split(/\s+/).length : 0;
        const readMin = Math.max(1, Math.ceil(words / 210));
        metrics.textContent = `Ln ${state.cursor.line}, Col ${state.cursor.col} · ${words} ${t('words')} · ~${readMin} min`;
      } else {
        saveEl.classList.add('hidden');
        pathWrap.classList.add('hidden');
        metrics.textContent = state.pythonVersion;
      }
    },

    findTab(filePath) {
      const low = String(filePath || '').toLowerCase();
      return state.openTabs.find((tab) => tab.path.toLowerCase() === low) || null;
    },

    async openFile(filePath, { quiet = false } = {}) {
      const existing = this.findTab(filePath);
      if (existing) {
        this.switchTab(existing.path);
        return true;
      }
      try {
        const data = await MorbeusAPI.readFile(filePath);
        if (!this.findTab(data.path)) {
          state.openTabs.push({ ...data, savedContent: data.content, dirty: false, isScratchpad: false });
        }
        state.activePath = this.findTab(data.path).path;
        state.view = 'editor';
        await this.refreshBootstrap();
        this.renderCurrentView();
        return true;
      } catch (err) {
        if (!quiet) this.toast(t('toastOpenError', { err: err.message }));
        return false;
      }
    },

    switchTab(filePath) {
      state.activePath = filePath;
      state.view = 'editor';
      this.applyVisualSettings();
      this.renderSidebar();
      this.renderCurrentView();
      this.updateStatusbar();
      this.checkDocOnDisk(this.activeDoc());
    },

    async closeTab(filePath) {
      const doc = this.findTab(filePath);
      if (!doc) return;
      if (doc.dirty && !doc.isScratchpad && !doc.conflict && state.settings.autosaveEnabled) await this.saveDoc(doc, 'save');
      if (doc.dirty) {
        const discard = await this.confirm({ title: t('unsavedTitle'), text: t('unsavedText', { names: doc.name }), okLabel: t('discard') });
        if (!discard) return;
      }
      clearTimeout(doc.autosaveTimer);
      const idx = state.openTabs.indexOf(doc);
      if (idx < 0) return;
      state.openTabs.splice(idx, 1);
      if (state.openTabs.length === 0) {
        await this.ensureScratchpadOpen();
        return;
      }
      if (state.activePath && state.activePath.toLowerCase() === filePath.toLowerCase()) {
        const next = state.openTabs[idx] || state.openTabs[idx - 1];
        state.activePath = next.path;
      }
      this.applyVisualSettings();
      this.renderSidebar();
      this.renderCurrentView();
      this.updateStatusbar();
    },

    replaceDocFromDisk(data) {
      const tab = this.findTab(data.path);
      if (tab) {
        clearTimeout(tab.autosaveTimer);
        Object.assign(tab, data, { savedContent: data.content, dirty: false, isScratchpad: false, conflict: null });
      }
      this.updateStatusbar();
    },

    updateDraftContent(nextText, doc = this.activeDoc()) {
      if (!doc) return;
      doc.content = nextText;
      doc.dirty = nextText !== doc.savedContent;
      this.updateStatusbar();
      this.scheduleAutosave(doc);
    },

    /** Replace a document's text from outside the textarea (YAML inspector, TXT insert…). */
    async setDocContent(doc, nextText) {
      this.updateDraftContent(nextText, doc);
      const res = await MorbeusAPI.renderMarkdown(nextText, doc.isScratchpad ? '' : doc.path);
      doc.rendered = res.rendered;
      doc.frontmatter = res.frontmatter;
      doc.issues = res.issues;
    },

    scheduleAutosave(doc) {
      clearTimeout(doc.autosaveTimer);
      if (doc.isScratchpad || !doc.dirty || doc.conflict || !state.settings.autosaveEnabled) return;
      doc.autosaveTimer = setTimeout(() => this.saveDoc(doc, 'autosave'), state.settings.autosaveDelayMs || 1000);
    },

    /** Save one document. Saves of the same document are queued; resolves to true when it is on disk. */
    saveDoc(doc, reason, { force = false } = {}) {
      clearTimeout(doc.autosaveTimer);
      const run = async () => {
        if (reason === 'autosave' && !doc.dirty) return true;
        const content = doc.content;
        try {
          const res = await MorbeusAPI.writeFile(doc.path, content, reason, force ? '' : doc.hash);
          if (res.conflict) {
            this.setConflict(doc, { kind: res.conflict, diskContent: res.diskContent });
            return false;
          }
          doc.savedContent = content;
          doc.hash = res.hash;
          doc.mtimeMs = res.mtimeMs;
          doc.size = res.size;
          doc.dirty = doc.content !== content; // the user may have typed while the file was being written
          this.scheduleAutosave(doc);
          this.updateStatusbar();
          MorbeusEditor.syncSaveState(this);
          return true;
        } catch (err) {
          this.toast(t('toastSaveError', { name: doc.name, err: err.message }));
          return false;
        }
      };
      doc.saveQueue = (doc.saveQueue || Promise.resolve()).then(run);
      return doc.saveQueue;
    },

    async saveActiveDocument(reason = 'save') {
      const doc = this.activeDoc();
      if (!doc) return;

      if (doc.isScratchpad) {
        const saved = await MorbeusAPI.saveScratchpadAs(doc.content, doc.name);
        if (!saved) return;
        const alreadyOpen = this.findTab(saved.path);
        if (alreadyOpen) state.openTabs.splice(state.openTabs.indexOf(alreadyOpen), 1);
        Object.assign(doc, saved, { savedContent: saved.content, dirty: false, isScratchpad: false });
        state.activePath = doc.path;
        await this.refreshBootstrap();
        this.renderCurrentView();
        this.toast(t('toastSavedPath', { name: doc.name }));
        return;
      }
      if (await this.saveDoc(doc, reason)) this.toast(t('toastSaved'));
    },

    setConflict(doc, conflict) {
      clearTimeout(doc.autosaveTimer);
      doc.conflict = conflict;
      this.updateStatusbar();
      if (state.view === 'editor' && doc === this.activeDoc()) this.renderCurrentView();
    },

    /** Compare an open document with the file on disk: reload it when clean, raise a conflict when edited. */
    async checkDocOnDisk(doc) {
      if (!doc || doc.isScratchpad) return;
      const path = doc.path;
      let disk = await MorbeusAPI.checkDisk(path, doc.hash);
      if (disk.state === 'missing') {
        // Editors and Git replace files in two steps: do not mistake that for a deletion.
        await new Promise((res) => setTimeout(res, 450));
        if (doc.path !== path) return;
        disk = await MorbeusAPI.checkDisk(path, doc.hash);
      }
      if (doc.path !== path || !state.openTabs.includes(doc)) return;
      if (disk.state === 'same' || disk.content === doc.savedContent) {
        if (doc.conflict) {
          doc.conflict = null;
          this.scheduleAutosave(doc);
          if (state.view === 'editor' && doc === this.activeDoc()) this.renderCurrentView();
        }
        return;
      }
      if (disk.state === 'missing') {
        if (!doc.conflict || doc.conflict.kind !== 'unlink') this.setConflict(doc, { kind: 'unlink' });
      } else if (!doc.dirty) {
        const fresh = await MorbeusAPI.readFile(path);
        if (doc.dirty) { this.setConflict(doc, { kind: 'change', diskContent: fresh.content }); return; }
        this.replaceDocFromDisk(fresh);
        if (doc === this.activeDoc()) {
          if (state.view === 'editor') this.renderCurrentView();
          this.toast(t('toastExternalReload'));
        }
      } else if (!doc.conflict || doc.conflict.diskContent !== disk.content) {
        this.setConflict(doc, { kind: 'change', diskContent: disk.content });
      }
    },

    async resolveConflictReload() {
      const doc = this.activeDoc();
      if (!doc) return;
      await MorbeusAPI.createManualSnapshot(doc.path, doc.content, t('histPreReloadLabel'));
      this.replaceDocFromDisk(await MorbeusAPI.readFile(doc.path));
      this.renderCurrentView();
      this.toast(t('toastReloadedDisk'));
    },

    async resolveConflictKeep() {
      const doc = this.activeDoc();
      if (!doc || !doc.conflict) return;
      if (typeof doc.conflict.diskContent === 'string') {
        await MorbeusAPI.createManualSnapshot(doc.path, doc.conflict.diskContent, t('histExternalLabel'));
      }
      doc.conflict = null;
      if (await this.saveDoc(doc, 'save', { force: true })) this.toast(t('toastSaved'));
      this.renderCurrentView();
    },

    /** Run a rename/move on disk and keep the open tab (and its unsaved text) attached to the file. */
    async relocateDoc(filePath, action) {
      const doc = this.findTab(filePath);
      if (doc && doc.dirty && !doc.conflict && !(await this.saveDoc(doc, 'save'))) return null;
      const nextPath = await action();
      if (doc) {
        const wasActive = doc === this.activeDoc();
        doc.path = nextPath;
        doc.name = nextPath.split(/[\\/]/).pop();
        if (wasActive) state.activePath = nextPath;
        this.scheduleAutosave(doc);
      }
      await this.refreshBootstrap();
      return nextPath;
    },

    /** Called by the native window before closing: nothing typed may be lost silently. */
    async requestClose() {
      await MorbeusAPI.acknowledgeClose();
      if (this.closing) return;
      this.closing = true;
      try {
        if (state.settings.autosaveEnabled) {
          for (const doc of state.openTabs) {
            if (doc.dirty && !doc.isScratchpad && !doc.conflict) await this.saveDoc(doc, 'save');
          }
        }
        const unsaved = state.openTabs.filter((doc) => doc.dirty);
        if (unsaved.length) {
          const names = unsaved.map((doc) => doc.name).join(', ');
          if (!(await this.confirm({ title: t('unsavedTitle'), text: t('unsavedText', { names }), okLabel: t('quitAnyway') }))) return;
        }
        const active = this.activeDoc();
        await MorbeusAPI.updateSettings({
          openFiles: state.openTabs.filter((doc) => !doc.isScratchpad).map((doc) => doc.path),
          activeFile: active && !active.isScratchpad ? active.path : null,
        }).catch(() => {}); // not remembering the tabs must never block closing
        await MorbeusAPI.approveClose();
      } finally {
        this.closing = false;
      }
    },

    /** Links inside rendered documents never navigate the app window. */
    async followLink(anchor) {
      const href = anchor.getAttribute('href') || anchor.getAttribute('xlink:href') || '';
      if (/^(https?:\/\/|mailto:)/i.test(href)) { await MorbeusAPI.openExternalUrl(href); return; }
      if (href.startsWith('#')) {
        let id = href.slice(1);
        try { id = decodeURIComponent(id); } catch (_) { /* keep the raw id */ }
        const root = anchor.closest('.editorial-doc');
        const dest = root && root.querySelector(`#${CSS.escape(id)}`);
        if (dest) dest.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const doc = this.activeDoc();
      const res = await MorbeusAPI.resolveLink(doc && !doc.isScratchpad ? doc.path : '', href);
      if (res.kind === 'document') await this.openFile(res.path);
      else if (res.kind === 'file') { await MorbeusAPI.showInFolder(res.path); this.toast(t('toastLinkShown')); }
      else this.toast(t(res.kind === 'missing' ? 'toastLinkMissing' : 'toastLinkBlocked', { path: res.path || href }));
    },

    async addWorkspace() {
      const ws = await MorbeusAPI.pickAndAddWorkspace();
      if (!ws) return;
      state.activeWorkspaceId = ws.id;
      await this.refreshBootstrap();
      this.toast(t('toastFolderConnected', { name: ws.name }));
    },

    getActiveWorkspaceDir() {
      const ws = state.workspaces.find((w) => w.id === state.activeWorkspaceId && w.exists) || state.workspaces.find((w) => w.exists);
      return ws ? ws.path : null;
    },

    async createNewDocument(dir = null, name = '', initialContent = '') {
      const target = dir || this.getActiveWorkspaceDir();
      if (!target) {
        await this.openNewScratchpad();
        return;
      }
      const fname = name || `note-${new Date().toISOString().slice(0, 10)}`;
      const created = await MorbeusAPI.createMarkdownFile(target, fname, initialContent);
      const tab = { ...created, savedContent: created.content, dirty: false, isScratchpad: false };
      state.openTabs.push(tab);
      state.activePath = tab.path;
      state.view = 'editor';
      await this.refreshBootstrap();
      this.renderCurrentView();
      this.toast(t('toastCreatedFile', { name: created.name }));
    },

    /** Open files where they are, without connecting a folder or copying anything. */
    async openFiles() {
      const files = await MorbeusAPI.pickAndOpenFiles();
      for (const f of files) await this.openFile(f);
    },

    /** Take a file out of the sidebar. Its text is saved first; the tab closes with it. */
    async removeFromSidebar(filePath, action) {
      if (this.findTab(filePath)) {
        await this.closeTab(filePath);
        if (this.findTab(filePath)) return; // the user kept unsaved changes
      }
      await action();
      await this.refreshBootstrap();
    },

    askRemoveFile(filePath) {
      this.openFormModal({
        title: t('removeFileTitle'),
        subtitle: filePath.split(/[\\/]/).pop(),
        iconHtml: Icons.file(),
        submitLabel: t('removeFileBtn'),
        fields: [{ name: 'mode', type: 'select', label: t('removeFileField'), options: [
          { value: 'hide', label: t('removeFileHide') },
          { value: 'trash', label: t('removeFileTrash') },
        ] }],
        onSubmit: async ({ mode }) => {
          const trash = mode === 'trash';
          await this.removeFromSidebar(filePath, () => (trash ? MorbeusAPI.trashFile(filePath) : MorbeusAPI.unlinkFile(filePath)));
          if (!this.findTab(filePath)) this.toast(t(trash ? 'toastFileTrashed' : 'toastFileUnlinked'));
        },
      });
    },

    async importFiles() {
      const dir = this.getActiveWorkspaceDir();
      if (!dir) { await this.openFiles(); return; }
      const imported = await MorbeusAPI.pickAndImportFiles(dir);
      if (imported.length) {
        await this.refreshBootstrap();
        await this.openFile(imported[0]);
        this.toast(t('toastImported', { n: imported.length }));
      }
    },

    async toggleFavorite(fp) {
      state.favorites = await MorbeusAPI.toggleFavorite(fp);
      this.renderSidebar();
      const btnFav = document.getElementById('btn-fav');
      if (btnFav) {
        const isFav = state.favorites.some((f) => f.toLowerCase() === fp.toLowerCase());
        btnFav.classList.toggle('active', isFav);
        btnFav.innerHTML = Icons.star(isFav);
      }
    },

    renderCurrentView() {
      const stage = document.getElementById('main-stage');
      if (state.view === 'editor') MorbeusEditor.render(stage, this);
      else if (state.view === 'library') MorbeusViews.renderLibrary(stage, this);
      else if (state.view === 'converter') MorbeusViews.renderConverter(stage, this);
      else if (state.view === 'todo') MorbeusViews.renderTodo(stage, this);
      else if (state.view === 'export') MorbeusViews.renderExport(stage, this);
      else if (state.view === 'history') MorbeusViews.renderHistory(stage, this);
      else MorbeusEditor.render(stage, this);
    },

    openPalette() {
      const dlg = document.getElementById('palette-dialog');
      const inp = document.getElementById('palette-input');
      const list = document.getElementById('palette-list');
      let selIdx = 0;

      const doc = this.activeDoc();
      const actions = [
        { group: 'Lang', label: 'Language: English (Default)', run: () => this.updateSettings({ language: 'en' }) },
        { group: 'Lang', label: 'Sprache: Deutsch', run: () => this.updateSettings({ language: 'de' }) },
        { group: 'Lang', label: 'Lingua: Italiano', run: () => this.updateSettings({ language: 'it' }) },
        { group: 'Logo', label: t('setUploadLogo'), run: () => this.pickLogoFlow() },
        { group: t('palGroupTheme'), label: state.settings.theme === 'dark' ? t('themeToLight') : t('themeToDark'), run: () => this.updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' }) },
        { group: t('palGroupView'), label: `${t('setWidth')}: ${t('widthFull')}`, run: () => this.updateSettings({ widthMode: 'full' }) },
        { group: t('palGroupFile'), label: t('newMd'), run: () => this.createNewDocument() },
        { group: t('palGroupFile'), label: t('openFiles'), run: () => this.openFiles() },
        { group: t('palGroupFolder'), label: t('connectFolder'), run: () => this.addWorkspace() },
        { group: t('palGroupNav'), label: t('navLibrary'), run: () => this.setView('library') },
        { group: t('palGroupNav'), label: t('navConverter'), run: () => this.setView('converter') },
        { group: t('palGroupNav'), label: t('navTodo'), run: () => this.setView('todo') },
        { group: t('palGroupNav'), label: t('navExport'), run: () => this.setView('export') },
        { group: t('palGroupNav'), label: t('navHistory'), run: () => this.setView('history') },
      ];
      if (doc && doc.rendered && doc.rendered.headings) {
        doc.rendered.headings.forEach((h) => {
          actions.push({ group: t('palGroupSection'), label: `${'#'.repeat(h.level)} ${h.text}`, run: () => { state.pendingJumpLine = h.line; this.setView('editor'); } });
        });
      }
      state.documents.slice(0, 50).forEach((d) => {
        actions.push({ group: t('palGroupFile'), label: `${d.title} (${d.workspaceId ? d.workspaceName : t('looseFiles')})`, run: () => this.openFile(d.path) });
      });

      let filtered = actions;
      const draw = () => {
        const q = inp.value.trim().toLowerCase();
        filtered = q ? actions.filter((a) => `${a.group} ${a.label}`.toLowerCase().includes(q)).slice(0, 20) : actions.slice(0, 16);
        selIdx = Math.max(0, Math.min(filtered.length - 1, selIdx));
        list.innerHTML = filtered.map((a, i) => `<li><button type="button" class="tree-btn ${i === selIdx ? 'active' : ''}" data-pal-idx="${i}">
          <span class="chip">${esc(a.group)}</span><span class="tree-label">${esc(a.label)}</span>
        </button></li>`).join('') || `<li style="padding:14px;text-align:center;color:var(--text-secondary);">${esc(t('paletteEmpty'))}</li>`;
        list.querySelectorAll('[data-pal-idx]').forEach((b) => {
          b.onclick = () => { dlg.close(); filtered[parseInt(b.dataset.palIdx, 10)].run(); };
        });
      };

      inp.value = '';
      inp.oninput = () => { selIdx = 0; draw(); };
      inp.onkeydown = (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); selIdx++; draw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); selIdx--; draw(); }
        else if (e.key === 'Enter' && filtered[selIdx]) { e.preventDefault(); dlg.close(); filtered[selIdx].run(); }
      };
      draw();
      if (!dlg.open) dlg.showModal();
      setTimeout(() => inp.focus(), 0);
    },

    async pickLogoFlow() {
      const res = await MorbeusAPI.pickCustomLogo();
      if (!res) return;
      state.customLogoUri = res.uri;
      this.applyVisualSettings();
      this.toast(t('toastLogoApplied'));
    },

    openSettingsModal() {
      const dlg = document.getElementById('settings-dialog');
      const body = document.getElementById('settings-body');
      const s = state.settings;
      body.innerHTML = `
        <div style="display:grid;gap:18px;">
          <div class="card" style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <img id="st-logo-preview" src="${this.getLogoSrc()}" alt="Logo" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:1px solid var(--border-default);" />
            <div style="flex:1;min-width:200px;display:grid;gap:10px;">
              <label class="field-lbl" style="margin:0;">${t('setBrandLabel')}</label>
              <input id="st-brand-name" class="input" value="${esc(s.brandName || 'Morbeus Markdown Workspace')}" />
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" id="st-pick-logo" class="btn-primary sm">${t('setUploadLogo')}</button>
                <button type="button" id="st-reset-logo" class="btn-outline sm">${t('setResetLogo')}</button>
              </div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div>
              <label class="field-lbl">${t('setLanguage')}</label>
              <select id="st-lang" class="select">
                <option value="en" ${(s.language || 'en') === 'en' ? 'selected' : ''}>English (Default)</option>
                <option value="de" ${s.language === 'de' ? 'selected' : ''}>Deutsch</option>
                <option value="it" ${s.language === 'it' ? 'selected' : ''}>Italiano</option>
              </select>
            </div>
            <div>
              <label class="field-lbl">${t('setTheme')}</label>
              <select id="st-theme" class="select">
                <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>${t('setThemeDark')}</option>
                <option value="light" ${s.theme === 'light' ? 'selected' : ''}>${t('setThemeLight')}</option>
              </select>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div>
              <label class="field-lbl">${t('setUiScale')}: <span id="st-scale-lbl">${s.uiScale || 100}%</span></label>
              <input id="st-ui-scale" type="range" min="90" max="140" step="5" value="${s.uiScale || 100}" style="width:100%;accent-color:var(--accent);" />
            </div>
            <div>
              <label class="field-lbl">${t('setFont')}</label>
              <select id="st-font" class="select">
                <option value="inter" ${s.fontFamily === 'inter' ? 'selected' : ''}>Inter</option>
                <option value="serif" ${s.fontFamily === 'serif' ? 'selected' : ''}>Source Serif 4</option>
                <option value="jakarta" ${s.fontFamily === 'jakarta' ? 'selected' : ''}>Plus Jakarta Sans</option>
                <option value="mono" ${s.fontFamily === 'mono' ? 'selected' : ''}>JetBrains Mono</option>
              </select>
            </div>
          </div>

          <div>
            <label class="field-lbl">${t('setWidth')}</label>
            <select id="st-width" class="select">
              <option value="full" ${s.widthMode === 'full' ? 'selected' : ''}>${t('widthFull')}</option>
              <option value="wide" ${s.widthMode === 'wide' ? 'selected' : ''}>${t('widthWide')}</option>
              <option value="reading" ${s.widthMode === 'reading' ? 'selected' : ''}>${t('widthReading')}</option>
            </select>
          </div>

          <div>
            <label class="field-lbl">${t('setHistoryPlace')}</label>
            <select id="st-meta" class="select">
              <option value="appData" ${s.metadataMode !== 'workspaceDotDir' ? 'selected' : ''}>${t('setHistoryApp')}</option>
              <option value="workspaceDotDir" ${s.metadataMode === 'workspaceDotDir' ? 'selected' : ''}>${t('setHistoryWs')}</option>
            </select>
          </div>

          <div style="display:grid;gap:10px;">
            <label style="display:flex;gap:10px;align-items:center;cursor:pointer;"><input type="checkbox" id="st-reopen" ${s.reopenFiles ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('setReopenFiles')}</label>
            <label style="display:flex;gap:10px;align-items:center;cursor:pointer;"><input type="checkbox" id="st-auto" ${s.autosaveEnabled ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('setAutosave')}</label>
            <label style="display:flex;gap:10px;align-items:center;cursor:pointer;"><input type="checkbox" id="st-lines" ${s.lineNumbers ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('setLineNumbers')}</label>
            <label style="display:flex;gap:10px;align-items:center;cursor:pointer;"><input type="checkbox" id="st-sync" ${s.scrollSyncEnabled ? 'checked' : ''} style="accent-color:var(--accent);" /> ${t('setScrollSync')}</label>
          </div>
        </div>`;

      body.querySelector('#st-pick-logo').onclick = async () => {
        await this.pickLogoFlow();
        const img = body.querySelector('#st-logo-preview');
        if (img) img.src = this.getLogoSrc();
      };
      body.querySelector('#st-reset-logo').onclick = async () => {
        await MorbeusAPI.resetCustomLogo();
        state.customLogoUri = null;
        this.applyVisualSettings();
        const img = body.querySelector('#st-logo-preview');
        if (img) img.src = this.getLogoSrc();
      };
      body.querySelector('#st-brand-name').onchange = (e) => this.updateSettings({ brandName: e.target.value.trim() || 'Morbeus Markdown Workspace' });
      body.querySelector('#st-lang').onchange = async (e) => {
        await this.updateSettings({ language: e.target.value });
        this.openSettingsModal();
      };
      body.querySelector('#st-ui-scale').oninput = (e) => { body.querySelector('#st-scale-lbl').textContent = `${e.target.value}%`; };
      body.querySelector('#st-ui-scale').onchange = (e) => this.updateSettings({ uiScale: parseInt(e.target.value, 10) });
      body.querySelector('#st-theme').onchange = (e) => this.updateSettings({ theme: e.target.value });
      body.querySelector('#st-font').onchange = (e) => this.updateSettings({ fontFamily: e.target.value });
      body.querySelector('#st-width').onchange = (e) => this.updateSettings({ widthMode: e.target.value });
      body.querySelector('#st-meta').onchange = (e) => this.updateSettings({ metadataMode: e.target.value });
      body.querySelector('#st-reopen').onchange = (e) => this.updateSettings({ reopenFiles: e.target.checked });
      body.querySelector('#st-auto').onchange = (e) => this.updateSettings({ autosaveEnabled: e.target.checked });
      body.querySelector('#st-lines').onchange = (e) => this.updateSettings({ lineNumbers: e.target.checked });
      body.querySelector('#st-sync').onchange = (e) => this.updateSettings({ scrollSyncEnabled: e.target.checked });

      if (!dlg.open) dlg.showModal();
    },
  };

  function hydrateStaticIcons() {
    document.getElementById('btn-toggle-sidebar').innerHTML = Icons.sidebar();
    document.getElementById('btn-palette').innerHTML = `${Icons.command()}<span>Ctrl+K</span>`;
    document.getElementById('btn-settings').innerHTML = Icons.settings();
    document.getElementById('btn-refresh').innerHTML = Icons.refresh();
    document.getElementById('btn-new-file').innerHTML = `${Icons.plus()}<span>New .md</span>`;
    document.getElementById('btn-new-folder').innerHTML = Icons.folderPlus();
    document.getElementById('btn-import-files').innerHTML = Icons.upload();
    document.getElementById('btn-copy-path').innerHTML = Icons.copy();

    const langLabels = { en: 'English', de: 'Deutsch', it: 'Italiano' };
    document.querySelectorAll('#lang-menu [data-lang-pick]').forEach((b) => {
      const code = b.dataset.langPick;
      b.innerHTML = `${Icons.flag(code)}<span>${langLabels[code]}</span>`;
    });
  }

  /** Accessible names, pressed states and label associations, kept in sync with every re-render. */
  function syncAccessibility() {
    document.querySelectorAll('button[title]:not([aria-label])').forEach((b) => {
      if (!b.textContent.trim()) b.setAttribute('aria-label', b.title);
    });
    document.querySelectorAll('.seg-btn').forEach((b) => {
      const on = b.classList.contains('active');
      if (b.dataset.view) { if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
      else b.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('label.field-lbl:not([for])').forEach((label) => {
      const control = label.parentElement.querySelector('input[id], select[id], textarea[id]');
      if (control) label.htmlFor = control.id;
    });
  }

  async function boot() {
    let a11yQueued = false;
    new MutationObserver(() => {
      if (a11yQueued) return;
      a11yQueued = true;
      setTimeout(() => { a11yQueued = false; syncAccessibility(); }, 0);
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('unhandledrejection', (e) => app.toast(t('toastError', { err: (e.reason && e.reason.message) || e.reason })));
    hydrateStaticIcons();

    document.getElementById('btn-toggle-sidebar').onclick = () => {
      if (state.view === 'editor' && state.settings.editorLayout === 'focus') {
        app.updateSettings({ editorLayout: 'split' });
        state.sidebarOpen = true;
      } else {
        state.sidebarOpen = !state.sidebarOpen;
      }
      app.applyVisualSettings();
    };
    document.getElementById('btn-brand-home').onclick = () => app.openSettingsModal();
    document.getElementById('btn-palette').onclick = () => app.openPalette();

    const langBtn = document.getElementById('btn-lang');
    const langMenu = document.getElementById('lang-menu');
    langBtn.onclick = (e) => {
      e.stopPropagation();
      const willOpen = langMenu.classList.contains('hidden');
      document.querySelectorAll('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
      if (willOpen) {
        const r = langBtn.getBoundingClientRect();
        langMenu.style.position = 'fixed';
        langMenu.style.left = `${Math.max(12, r.right - 168)}px`;
        langMenu.style.top = `${r.bottom + 8}px`;
        langMenu.classList.remove('hidden');
      }
    };
    document.querySelectorAll('#lang-menu [data-lang-pick]').forEach((b) => {
      b.onclick = () => {
        langMenu.classList.add('hidden');
        app.updateSettings({ language: b.dataset.langPick });
      };
    });
    document.addEventListener('click', () => langMenu.classList.add('hidden'));

    document.getElementById('btn-theme').onclick = () =>
      app.updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' });
    document.getElementById('btn-settings').onclick = () => app.openSettingsModal();
    document.getElementById('btn-refresh').onclick = () => app.refreshBootstrap().then(() => app.toast(t('toastFoldersRefreshed')));
    document.getElementById('btn-import-files').onclick = () => app.openFiles();
    document.getElementById('btn-copy-path').onclick = async () => {
      const d = app.activeDoc();
      if (d && !d.isScratchpad) { await MorbeusAPI.copyToClipboard(d.path); app.toast(t('toastPathCopied')); }
    };

    const inlineForm = document.getElementById('sidebar-inline-form');
    const inlineInput = document.getElementById('sidebar-inline-input');
    document.getElementById('btn-new-file').onclick = () => {
      if (!app.getActiveWorkspaceDir()) { app.openNewScratchpad(); return; }
      state.inlineMode = 'file';
      inlineInput.placeholder = t('phNewDoc');
      inlineInput.value = '';
      inlineForm.classList.remove('hidden');
      inlineInput.focus();
    };
    document.getElementById('btn-new-folder').onclick = () => {
      if (!app.getActiveWorkspaceDir()) { app.addWorkspace(); return; }
      state.inlineMode = 'folder';
      inlineInput.placeholder = t('phNewFolder');
      inlineInput.value = '';
      inlineForm.classList.remove('hidden');
      inlineInput.focus();
    };
    document.getElementById('sidebar-inline-cancel').onclick = () => inlineForm.classList.add('hidden');
    inlineForm.onsubmit = async (e) => {
      e.preventDefault();
      const val = inlineInput.value.trim();
      const dir = app.getActiveWorkspaceDir();
      if (!val || !dir) return;
      inlineForm.classList.add('hidden');
      if (state.inlineMode === 'file') await app.createNewDocument(dir, val);
      else { await MorbeusAPI.createFolder(dir, val); await app.refreshBootstrap(); app.toast(t('toastFolderCreated', { name: val })); }
    };

    document.querySelectorAll('#main-nav [data-view]').forEach((b) => { b.onclick = () => app.setView(b.dataset.view); });
    document.querySelectorAll('#layout-switcher [data-layout]').forEach((b) => { b.onclick = () => app.updateSettings({ editorLayout: b.dataset.layout }); });
    document.querySelectorAll('[data-close-dialog]').forEach((b) => { b.onclick = () => document.getElementById(b.dataset.closeDialog).close(); });
    document.querySelectorAll('dialog.modal').forEach((dlg) => { dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); }; });

    window.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); app.openPalette(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); app.saveActiveDocument('save'); }
      else if (mod && e.key === '\\') { e.preventDefault(); state.sidebarOpen = !state.sidebarOpen; app.applyVisualSettings(); }
      else if (mod && (e.key === '+' || e.key === '=')) { e.preventDefault(); app.adjustZoom(+10, 'both'); }
      else if (mod && e.key === '-') { e.preventDefault(); app.adjustZoom(-10, 'both'); }
      else if (mod && e.key === '0') { e.preventDefault(); app.resetZoom(); }
    });

    document.addEventListener('click', (e) => {
      const anchor = e.target.closest && e.target.closest('.editorial-doc a');
      if (!anchor) return;
      e.preventDefault();
      app.followLink(anchor);
    });
    window.addEventListener('focus', () => app.checkDocOnDisk(app.activeDoc()));

    await MorbeusAPI.onExternalFileEvent((evt) => {
      clearTimeout(refreshTimer); // bursts (git checkout, sync tools) must not rescan the library every time
      refreshTimer = setTimeout(() => app.refreshBootstrap(), 400);
      if (evt.kind === 'dir-change') state.openTabs.forEach((doc) => app.checkDocOnDisk(doc));
      else app.checkDocOnDisk(app.findTab(evt.path));
    });

    await MorbeusAPI.onPdfExportCompleted((res) => {
      if (res.ok) app.toast(t('toastPdfSaved', { path: res.savedPath }));
      else app.toast(t('toastPdfError', { err: res.error }));
    });

    await app.refreshBootstrap();
    if (state.settings.reopenFiles) {
      for (const path of state.settings.openFiles || []) await app.openFile(path, { quiet: true });
      if (state.settings.activeFile && app.findTab(state.settings.activeFile)) app.switchTab(state.settings.activeFile);
    }
    await app.ensureScratchpadOpen();
  }

  window.MorbeusApp = app;

  window.addEventListener('DOMContentLoaded', () => {
    boot().catch((err) => {
      document.getElementById('main-stage').innerHTML =
        `<div style="padding:32px;color:var(--status-err-text);">${esc(t('toastBootError', { err: err.message }))}</div>`;
    });
  });
})();
