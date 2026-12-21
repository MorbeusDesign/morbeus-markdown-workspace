/* QWebChannel client wrapper for Python MorbeusBridge */
window.MorbeusAPI = (function () {
  let bridgePromise = null;

  function initBridge() {
    if (bridgePromise) return bridgePromise;
    bridgePromise = new Promise((resolve, reject) => {
      if (typeof QWebChannel === 'undefined' || !window.qt || !window.qt.webChannelTransport) {
        reject(new Error('Qt WebChannel non disponibile.'));
        return;
      }
      new QWebChannel(window.qt.webChannelTransport, (channel) => {
        resolve(channel.objects.morbeusBridge);
      });
    });
    return bridgePromise;
  }

  async function call(method, ...args) {
    const bridge = await initBridge();
    const raw = await new Promise((resolve, reject) => {
      try {
        bridge[method](...args, (res) => resolve(res));
      } catch (err) {
        reject(err);
      }
    });
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || parsed.ok === false) {
      throw new Error((parsed && parsed.error) || `Errore IPC su ${method}`);
    }
    return parsed.data;
  }

  return {
    ready: initBridge,
    getBootstrap: () => call('getBootstrap'),
    updateSettings: (patch) => call('updateSettings', JSON.stringify(patch)),
    pickCustomLogo: () => call('pickCustomLogo'),
    resetCustomLogo: () => call('resetCustomLogo'),
    saveScratchpadAs: (content, name) => call('saveScratchpadAs', content, name),
    pickLocalImage: (basePath = '') => call('pickLocalImage', basePath),
    toggleFavorite: (fp) => call('toggleFavorite', fp),
    copyToClipboard: (txt) => call('copyToClipboard', txt),
    openExternalUrl: (url) => call('openExternalUrl', url),
    showInFolder: (fp) => call('showInFolder', fp),

    pickAndAddWorkspace: () => call('pickAndAddWorkspace'),
    relinkWorkspace: (id) => call('relinkWorkspace', id),
    removeWorkspace: (id) => call('removeWorkspace', id),
    searchDocuments: (q) => call('searchDocuments', q),

    readFile: (fp) => call('readFile', fp),
    writeFile: (fp, content, reason = '') => call('writeFile', fp, content, reason),
    createMarkdownFile: (dir, name, content = '') => call('createMarkdownFile', dir, name, content),
    createFolder: (parentDir, name) => call('createFolder', parentDir, name),
    renamePath: (oldPath, newName) => call('renamePath', oldPath, newName),
    moveFile: (src, destDir) => call('moveFile', src, destDir),
    archiveFile: (wsId, fp) => call('archiveFile', wsId, fp),
    restoreArchivedFile: (wsId, fp) => call('restoreArchivedFile', wsId, fp),
    pickAndImportFiles: (dir) => call('pickAndImportFiles', dir),

    renderMarkdown: (content, fp = '') => call('renderMarkdown', content, fp),
    applyFrontmatter: (content, fields) => call('applyFrontmatter', content, JSON.stringify(fields)),
    convertTxt: (raw, opts) => call('convertTxt', raw, JSON.stringify(opts)),
    pickTxtFile: () => call('pickTxtFile'),

    listHistory: (fp) => call('listHistory', fp),
    getHistoryDiff: (fp, id, cur) => call('getHistoryDiff', fp, id, cur),
    computeTextDiff: (a, b) => call('computeTextDiff', a, b),
    createManualSnapshot: (fp, content, label = '') => call('createManualSnapshot', fp, content, label),
    restoreSnapshot: (fp, id, cur) => call('restoreSnapshot', fp, id, cur),

    pickTodoDirectory: () => call('pickTodoDirectory'),
    listTodoLists: () => call('listTodoLists'),
    createTodoList: (title, desc = '') => call('createTodoList', title, desc),
    saveTodoList: (listObj) => call('saveTodoList', JSON.stringify(listObj)),
    deleteTodoList: (fp) => call('deleteTodoList', fp),
    exportTodos: (lists, fmt) => call('exportTodos', JSON.stringify(lists), fmt),

    generateExportPreview: (md, opts) => call('generateExportPreview', md, JSON.stringify(opts)),
    saveTextExport: (content, defaultName, filter) => call('saveTextExport', content, defaultName, filter),
    exportPdf: (opts) => call('exportPdf', JSON.stringify(opts)),

    async onExternalFileEvent(cb) {
      const bridge = await initBridge();
      bridge.externalFileEvent.connect((raw) => {
        try { cb(JSON.parse(raw)); } catch (_) {}
      });
    },
    async onPdfExportCompleted(cb) {
      const bridge = await initBridge();
      bridge.pdfExportCompleted.connect((raw) => {
        try { cb(JSON.parse(raw)); } catch (_) {}
      });
    },
  };
})();
