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
    appDataPath: '',
    pythonVersion: 'Python',
    openTabs: [],
    activePath: null,
    conflict: null,
    cursor: { line: 1, col: 1 },
    pendingJumpLine: null,
    collapsedFolders: {},
    inlineMode: null,
    scratchCounter: 1,
  };

  let autosaveTimer = null;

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
      const firstInput = bodyEl.querySelector('input, textarea, select');
      if (firstInput) {
        setTimeout(() => {
          firstInput.focus();
          if (firstInput.select && fields[0] && fields[0].selectAll) firstInput.select();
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
      setTip('btn-import-files', 'importFiles');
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
        savedContent: '',
        dirty: true,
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
          const active = state.activePath && state.activePath.toLowerCase() === n.path.toLowerCase();
          return `<button type="button" class="tree-btn ${active ? 'active' : ''} ${n.isArchived ? 'archived' : ''}" data-file="${esc(n.path)}" style="padding-left:${24 + depth * 14}px;" title="${esc(n.relativePath)}">
            ${Icons.file()}<span class="tree-label">${esc(n.name)}</span>
          </button>`;
        }).join('');

      wsHost.innerHTML = `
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
                  <button type="button" data-ws-select="${esc(ws.id)}" style="flex:1;min-width:0;display:flex;align-items:center;gap:8px;border:none;background:transparent;padding:0;text-align:left;color:var(--text-primary);font-weight:600;font-size:14px;">
                    <span class="chip-dot" style="background:${ws.exists ? 'var(--status-ok-dot)' : 'var(--status-err-dot)'};"></span>
                    <span class="tree-label">${esc(ws.name)}</span>
                  </button>
                  ${!ws.exists ? `<button type="button" data-ws-relink="${esc(ws.id)}" class="icon-btn" style="height:24px;min-width:24px;padding:0;">${Icons.link()}</button>` : ''}
                  <button type="button" data-ws-unlink="${esc(ws.id)}" class="icon-btn" style="height:24px;min-width:24px;padding:0;">${Icons.close()}</button>
                </div>
                ${ws.exists ? (nodes.length ? renderBranch(nodes, 0) : `<div style="padding:6px 14px;font-size:13px;color:var(--text-muted);">${t('noMdFiles')}</div>`) : ''}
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
        saveEl.className = `chip ${state.conflict ? 'warn' : doc.isScratchpad ? 'accent' : doc.dirty ? 'warn' : 'ok'}`;
        saveEl.innerHTML = `<span class="chip-dot"></span>${state.conflict ? t('conflict') : doc.isScratchpad ? t('draft') : doc.dirty ? t('modified') : t('saved')}`;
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

    async openFile(filePath) {
      const existing = state.openTabs.find((tab) => tab.path.toLowerCase() === filePath.toLowerCase());
      if (existing) {
        state.activePath = existing.path;
        state.view = 'editor';
        this.applyVisualSettings();
        this.renderSidebar();
        this.renderCurrentView();
        this.updateStatusbar();
        return;
      }
      try {
        const data = await MorbeusAPI.readFile(filePath);
        const tab = { ...data, savedContent: data.content, dirty: false, isScratchpad: false };
        state.openTabs.push(tab);
        state.activePath = tab.path;
        state.conflict = null;
        state.view = 'editor';
        await this.refreshBootstrap();
        this.renderCurrentView();
      } catch (err) {
        this.toast(t('toastOpenError', { err: err.message }));
      }
    },

    switchTab(filePath) {
      state.activePath = filePath;
      state.view = 'editor';
      this.applyVisualSettings();
      this.renderSidebar();
      this.renderCurrentView();
      this.updateStatusbar();
    },

    closeTab(filePath) {
      const idx = state.openTabs.findIndex((tab) => tab.path.toLowerCase() === filePath.toLowerCase());
      if (idx < 0) return;
      state.openTabs.splice(idx, 1);
      if (state.openTabs.length === 0) {
        this.ensureScratchpadOpen();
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
      const tab = state.openTabs.find((x) => x.path.toLowerCase() === data.path.toLowerCase());
      if (tab) Object.assign(tab, data, { savedContent: data.content, dirty: false, isScratchpad: false });
      state.conflict = null;
      this.updateStatusbar();
    },

    updateDraftContent(nextText) {
      const doc = this.activeDoc();
      if (!doc) return;
      doc.content = nextText;
      doc.dirty = nextText !== doc.savedContent;
      this.updateStatusbar();

      clearTimeout(autosaveTimer);
      if (!doc.isScratchpad && state.settings.autosaveEnabled && !state.conflict) {
        autosaveTimer = setTimeout(() => {
          if (doc.dirty && !state.conflict) this.saveActiveDocument('autosave');
        }, state.settings.autosaveDelayMs || 1000);
      }
    },

    async saveActiveDocument(reason = 'save') {
      const doc = this.activeDoc();
      if (!doc) return;
      clearTimeout(autosaveTimer);

      if (doc.isScratchpad) {
        const saved = await MorbeusAPI.saveScratchpadAs(doc.content, doc.name);
        if (!saved) return;
        Object.assign(doc, saved, { savedContent: saved.content, dirty: false, isScratchpad: false });
        state.activePath = doc.path;
        await this.refreshBootstrap();
        this.renderCurrentView();
        this.toast(t('toastSavedPath', { name: doc.name }));
        return;
      }

      const res = await MorbeusAPI.writeFile(doc.path, doc.content, reason);
      doc.savedContent = doc.content;
      doc.hash = res.hash;
      doc.mtimeMs = res.mtimeMs;
      doc.size = res.size;
      doc.dirty = false;
      this.updateStatusbar();
      if (reason === 'save') {
        const saveSpan = document.querySelector('#btn-save span');
        if (saveSpan) saveSpan.textContent = t('saved');
        this.toast(t('toastSaved'));
      }
    },

    async resolveConflictReload() {
      const doc = this.activeDoc();
      if (!doc) return;
      await MorbeusAPI.createManualSnapshot(doc.path, doc.content, t('histPreReloadLabel'));
      const disk = await MorbeusAPI.readFile(doc.path);
      this.replaceDocFromDisk(disk);
      this.renderCurrentView();
      this.toast(t('toastReloadedDisk'));
    },

    async resolveConflictKeep() {
      const doc = this.activeDoc();
      if (!doc) return;
      if (state.conflict && state.conflict.diskContent) {
        await MorbeusAPI.createManualSnapshot(doc.path, state.conflict.diskContent, t('histExternalLabel'));
      }
      state.conflict = null;
      await this.saveActiveDocument('save');
      this.renderCurrentView();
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

    async importFiles() {
      const dir = this.getActiveWorkspaceDir();
      if (!dir) { this.toast(t('toastConnectFirst')); return; }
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
        actions.push({ group: t('palGroupFile'), label: `${d.title} (${d.workspaceName})`, run: () => this.openFile(d.path) });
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

          <div style="display:grid;gap:10px;">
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

  async function boot() {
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
    document.getElementById('btn-import-files').onclick = () => app.importFiles();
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

    await MorbeusAPI.onExternalFileEvent(async (evt) => {
      await app.refreshBootstrap();
      const doc = app.activeDoc();
      if (!doc || doc.isScratchpad || doc.path.toLowerCase() !== (evt.path || '').toLowerCase()) return;
      if (evt.kind === 'unlink') {
        state.conflict = { filePath: doc.path, kind: 'unlink' };
        app.renderCurrentView();
        return;
      }
      if (evt.kind === 'change') {
        if (evt.hash && evt.hash === doc.hash && !doc.dirty) return;
        const disk = await MorbeusAPI.readFile(doc.path);
        if (!doc.dirty) {
          app.replaceDocFromDisk(disk);
          app.renderCurrentView();
          app.toast(t('toastExternalReload'));
        } else {
          state.conflict = { filePath: doc.path, kind: 'change', diskContent: disk.content };
          app.renderCurrentView();
        }
      }
    });

    await MorbeusAPI.onPdfExportCompleted((res) => {
      if (res.ok) app.toast(t('toastPdfSaved', { path: res.savedPath }));
      else app.toast(t('toastPdfError', { err: res.error }));
    });

    await app.refreshBootstrap();
    if (state.recentFiles.length > 0) {
      await app.openFile(state.recentFiles[0]);
    } else {
      await app.ensureScratchpadOpen();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    boot().catch((err) => {
      document.getElementById('main-stage').innerHTML =
        `<div style="padding:32px;color:var(--status-err-text);">${esc(t('toastBootError', { err: err.message }))}</div>`;
    });
  });
})();
