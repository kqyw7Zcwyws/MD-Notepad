/* ============================================
   MD Notepad — Main Application
   Orchestrates all modules
   ============================================ */

import { Editor } from './editor.js';
import { Preview } from './preview.js';
import { MenuSystem } from './menu.js';
import { FileManager } from './file.js';
import { Search } from './search.js';
import { ShortcutManager } from './shortcuts.js';
import { StatusBar } from './statusbar.js';

class App {
  constructor() {
    // State
    this.viewMode = 'raw'; // 'raw' | 'preview' | 'split'
    this.zoomLevel = 100;
    this.theme = 'light';
    this.wordWrap = true;
    this.tabSize = 4;
    this.fontSize = 14;
    this.fontFamily = "'Cascadia Code', 'Consolas', 'Courier New', monospace";

    // DOM refs
    this.appEl = document.getElementById('app');
    this.titleEl = document.querySelector('.titlebar-title');
    this.modifiedIndicator = document.querySelector('.modified-indicator');
    this.editorPane = document.querySelector('.editor-pane');
    this.previewPane = document.querySelector('.preview-pane');
    this.splitHandle = document.querySelector('.split-handle');
    this.mainContent = document.querySelector('.main-content');

    // Initialize modules
    this.editor = new Editor(this.editorPane);
    this.preview = new Preview(this.previewPane);
    this.fileManager = new FileManager();
    this.statusBar = new StatusBar(document.querySelector('.statusbar'));
    this.search = new Search(document.querySelector('.find-bar'), this.editor);

    this._initMenu();
    this._initShortcuts();
    this._initEvents();
    this._loadSettings();
    this._applyViewMode();
    this._registerServiceWorker();
    this._handleLaunchQueue();

    // Set initial state
    this.editor.setWordWrap(this.wordWrap);
    this.editor.setTabSize(this.tabSize);
    this.editor.setFontSize(this.fontSize);
    this._updateTitle();
    this._updateStatusBar();
    this.editor.focus();
  }

  _initMenu() {
    const menubar = document.querySelector('.menubar');
    const actions = {
      // File
      'new-file': () => this._newFile(),
      'open-file': () => this._openFile(),
      'save-file': () => this._saveFile(),
      'save-as': () => this._saveAs(),
      'export-html': () => this._exportHTML(),
      'export-pdf': () => this._exportPDF(),

      // Edit
      'undo': () => document.execCommand('undo'),
      'redo': () => document.execCommand('redo'),
      'cut': () => document.execCommand('cut'),
      'copy': () => document.execCommand('copy'),
      'paste': () => this._pasteText(),
      'select-all': () => this.editor.selectAll(),
      'find': () => this.search.toggle(false),
      'replace': () => this.search.toggle(true),
      'go-to-line': () => this._showGoToLine(),

      // Format
      'word-wrap': () => this._toggleWordWrap(),
      'font-size-12': () => this._setFontSize(12),
      'font-size-14': () => this._setFontSize(14),
      'font-size-16': () => this._setFontSize(16),
      'font-size-18': () => this._setFontSize(18),
      'font-size-20': () => this._setFontSize(20),
      'font-size-24': () => this._setFontSize(24),
      'tab-size-2': () => this._setTabSize(2),
      'tab-size-4': () => this._setTabSize(4),
      'tab-size-8': () => this._setTabSize(8),
      'font-cascadia': () => this._setFontFamily("'Cascadia Code', 'Consolas', monospace"),
      'font-consolas': () => this._setFontFamily("'Consolas', 'Courier New', monospace"),
      'font-courier': () => this._setFontFamily("'Courier New', monospace"),

      // View
      'view-raw': () => this._setViewMode('raw'),
      'view-preview': () => this._setViewMode('preview'),
      'view-split': () => this._setViewMode('split'),
      'theme-toggle': () => this._toggleTheme(),
      'zoom-in': () => this._zoom(10),
      'zoom-out': () => this._zoom(-10),
      'zoom-reset': () => this._zoomReset(),
      'toggle-statusbar': () => this._toggleStatusBar(),

      // Help
      'md-cheatsheet': () => this._showModal('md-cheatsheet-modal'),
      'latex-cheatsheet': () => this._showModal('latex-cheatsheet-modal'),
      'shortcuts-help': () => this._showModal('shortcuts-modal'),
      'about': () => this._showModal('about-modal'),
    };

    this.menu = new MenuSystem(menubar, actions);
  }

  _initShortcuts() {
    new ShortcutManager({
      'ctrl+n': () => this._newFile(),
      'ctrl+o': () => this._openFile(),
      'ctrl+s': () => this._saveFile(),
      'ctrl+shift+s': () => this._saveAs(),
      'ctrl+f': () => this.search.toggle(false),
      'ctrl+h': () => this.search.toggle(true),
      'ctrl+g': () => this._showGoToLine(),
      'ctrl+1': () => this._setViewMode('raw'),
      'ctrl+2': () => this._setViewMode('preview'),
      'ctrl+3': () => this._setViewMode('split'),
      'ctrl+=': () => this._zoom(10),
      'ctrl+-': () => this._zoom(-10),
      'ctrl+0': () => this._zoomReset(),
    });
  }

  _initEvents() {
    // Editor change events
    this.editor.onChange((text) => {
      this.fileManager.setModified(true);
      this._updateTitle();

      // Update preview if visible
      if (this.viewMode === 'preview' || this.viewMode === 'split') {
        this.preview.update(text);
      }
    });

    // Cursor position tracking
    this.editor.onCursorChange(() => {
      this._updateStatusBar();
    });

    // File manager events
    this.fileManager.onModifiedChange((isModified) => {
      this._updateTitle();
    });

    this.fileManager.onFileChange(() => {
      this._updateTitle();
    });

    // Drag & drop
    document.addEventListener('dragover', (e) => {
      e.preventDefault();
      document.body.classList.add('drop-zone-active');
    });

    document.addEventListener('dragleave', (e) => {
      if (e.relatedTarget === null) {
        document.body.classList.remove('drop-zone-active');
      }
    });

    document.addEventListener('drop', async (e) => {
      e.preventDefault();
      document.body.classList.remove('drop-zone-active');

      const file = e.dataTransfer.files[0];
      if (file && (file.name.endsWith('.md') || file.name.endsWith('.txt') || file.name.endsWith('.markdown'))) {
        if (this.fileManager.isModified) {
          const confirm = window.confirm('You have unsaved changes. Open this file anyway?');
          if (!confirm) return;
        }
        const text = await this.fileManager.handleDroppedFile(file);
        if (text !== null) {
          this.editor.setValue(text);
          this._updatePreviewIfVisible();
        }
      }
    });

    // Before unload warning
    window.addEventListener('beforeunload', (e) => {
      if (this.fileManager.isModified) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    // Split view resize handle
    if (this.splitHandle) {
      let isDragging = false;
      let startX = 0;
      let startWidth = 0;

      this.splitHandle.addEventListener('mousedown', (e) => {
        isDragging = true;
        startX = e.clientX;
        startWidth = this.editorPane.getBoundingClientRect().width;
        this.splitHandle.classList.add('dragging');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        e.preventDefault();
      });

      document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const diff = e.clientX - startX;
        const totalWidth = this.mainContent.getBoundingClientRect().width;
        const newWidth = Math.max(200, Math.min(totalWidth - 200, startWidth + diff));
        const percent = (newWidth / totalWidth) * 100;
        this.editorPane.style.flex = `0 0 ${percent}%`;
        this.previewPane.style.flex = '1';
      });

      document.addEventListener('mouseup', () => {
        if (isDragging) {
          isDragging = false;
          this.splitHandle.classList.remove('dragging');
          document.body.style.cursor = '';
          document.body.style.userSelect = '';
        }
      });

      // Touch support for mobile split handle
      this.splitHandle.addEventListener('touchstart', (e) => {
        isDragging = true;
        startX = e.touches[0].clientX;
        startWidth = this.editorPane.getBoundingClientRect().width;
        this.splitHandle.classList.add('dragging');
        e.preventDefault();
      });

      document.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        const diff = e.touches[0].clientX - startX;
        const totalWidth = this.mainContent.getBoundingClientRect().width;
        const newWidth = Math.max(150, Math.min(totalWidth - 150, startWidth + diff));
        const percent = (newWidth / totalWidth) * 100;
        this.editorPane.style.flex = `0 0 ${percent}%`;
        this.previewPane.style.flex = '1';
      });

      document.addEventListener('touchend', () => {
        if (isDragging) {
          isDragging = false;
          this.splitHandle.classList.remove('dragging');
        }
      });
    }

    // Scroll sync in split mode
    this.editor.textarea.addEventListener('scroll', () => {
      if (this.viewMode !== 'split') return;
      const textarea = this.editor.textarea;
      const ratio = textarea.scrollTop / (textarea.scrollHeight - textarea.clientHeight || 1);
      const previewEl = this.previewPane;
      previewEl.scrollTop = ratio * (previewEl.scrollHeight - previewEl.clientHeight);
    });

    // Modal close buttons
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.closest('.modal-overlay').classList.remove('visible');
      });
    });

    // Close modal on overlay click
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          overlay.classList.remove('visible');
        }
      });
    });

    // Escape to close modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay.visible').forEach((m) => {
          m.classList.remove('visible');
        });
      }
    });

    // View mode buttons in status bar
    const viewModeBtn = document.querySelector('#status-viewmode');
    if (viewModeBtn) {
      viewModeBtn.addEventListener('click', () => {
        const modes = ['raw', 'preview', 'split'];
        const idx = modes.indexOf(this.viewMode);
        this._setViewMode(modes[(idx + 1) % modes.length]);
      });
    }
  }

  // ====== File Operations ======

  async _newFile() {
    const result = await this.fileManager.newFile(this.editor.getValue());
    if (result !== null) {
      this.editor.setValue('', true);
      this._updatePreviewIfVisible();
    }
  }

  async _openFile() {
    if (this.fileManager.isModified) {
      const confirm = window.confirm('You have unsaved changes. Open a new file anyway?');
      if (!confirm) return;
    }
    const text = await this.fileManager.open();
    if (text !== null) {
      this.editor.setValue(text);
      this.fileManager.setModified(false);
      this._updatePreviewIfVisible();
      this._updateTitle();
    }
  }

  async _saveFile() {
    await this.fileManager.save(this.editor.getValue());
    this._updateTitle();
  }

  async _saveAs() {
    await this.fileManager.saveAs(this.editor.getValue());
    this._updateTitle();
  }

  async _exportHTML() {
    const text = this.editor.getValue();
    const title = this.fileManager.fileName.replace(/\.[^.]+$/, '');
    const html = await this.preview.getExportHTML(text, title);
    await this.fileManager.exportHTML(html, title);
  }

  _exportPDF() {
    // Temporarily switch to preview mode for printing
    const origMode = this.viewMode;
    if (origMode === 'raw') {
      this._setViewMode('preview');
    }

    // Ensure preview is fully rendered before printing
    this.preview.updateNow(this.editor.getValue()).then(() => {
      setTimeout(() => {
        this.fileManager.exportPDF();
        if (origMode === 'raw') {
          this._setViewMode(origMode);
        }
      }, 300);
    });
  }

  async _pasteText() {
    try {
      const text = await navigator.clipboard.readText();
      const textarea = this.editor.textarea;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;
      textarea.value = value.substring(0, start) + text + value.substring(end);
      textarea.selectionStart = textarea.selectionEnd = start + text.length;
      this.editor._updateLineNumbers();
      this.editor._emitChange();
    } catch {
      document.execCommand('paste');
    }
  }

  // ====== View Mode ======

  _setViewMode(mode) {
    this.viewMode = mode;
    this._applyViewMode();
    this.statusBar.setViewMode(mode);
    this.menu.setChecked('view-raw', mode === 'raw');
    this.menu.setChecked('view-preview', mode === 'preview');
    this.menu.setChecked('view-split', mode === 'split');
    this._saveSettings();

    if (mode === 'preview' || mode === 'split') {
      this.preview.updateNow(this.editor.getValue());
    }
  }

  _applyViewMode() {
    const mode = this.viewMode;
    this.editorPane.classList.toggle('hidden', mode === 'preview');
    this.previewPane.classList.toggle('hidden', mode === 'raw');

    if (this.splitHandle) {
      this.splitHandle.style.display = mode === 'split' ? 'block' : 'none';
    }

    if (mode === 'split') {
      this.editorPane.style.flex = '0 0 50%';
      this.previewPane.style.flex = '1';
    } else {
      this.editorPane.style.flex = '';
      this.previewPane.style.flex = '';
    }
  }

  _updatePreviewIfVisible() {
    if (this.viewMode === 'preview' || this.viewMode === 'split') {
      this.preview.updateNow(this.editor.getValue());
    }
  }

  // ====== Theme ======

  _toggleTheme() {
    this.theme = this.theme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', this.theme);
    this.menu.setChecked('theme-toggle', this.theme === 'dark');
    this._saveSettings();
  }

  // ====== Format ======

  _toggleWordWrap() {
    this.wordWrap = !this.wordWrap;
    this.editor.setWordWrap(this.wordWrap);
    this.menu.setChecked('word-wrap', this.wordWrap);
    this._saveSettings();
  }

  _setFontSize(size) {
    this.fontSize = size;
    this.editor.setFontSize(size);
    this._saveSettings();
  }

  _setTabSize(size) {
    this.tabSize = size;
    this.editor.setTabSize(size);
    this._saveSettings();
  }

  _setFontFamily(family) {
    this.fontFamily = family;
    this.editor.setFontFamily(family);
    this._saveSettings();
  }

  // ====== Zoom ======

  _zoom(delta) {
    this.zoomLevel = Math.max(50, Math.min(200, this.zoomLevel + delta));
    document.body.style.zoom = this.zoomLevel / 100;
    this.statusBar.setZoom(this.zoomLevel);
    this._saveSettings();
  }

  _zoomReset() {
    this.zoomLevel = 100;
    document.body.style.zoom = 1;
    this.statusBar.setZoom(100);
    this._saveSettings();
  }

  // ====== Status Bar ======

  _updateStatusBar() {
    const pos = this.editor.getCursorPosition();
    const stats = this.editor.getStats();
    this.statusBar.update({
      line: pos.line,
      column: pos.column,
      words: stats.words,
      characters: stats.characters,
      selectionLength: pos.selectionLength,
    });
  }

  _toggleStatusBar() {
    const visible = this.statusBar.toggle();
    this.menu.setChecked('toggle-statusbar', visible);
    this._saveSettings();
  }

  // ====== Title ======

  _updateTitle() {
    const modified = this.fileManager.isModified ? '●' : '';
    const name = this.fileManager.fileName;
    document.title = `${modified ? modified + ' ' : ''}${name} — MD Notepad`;

    if (this.titleEl) {
      this.titleEl.innerHTML = `<span class="modified-indicator ${this.fileManager.isModified ? 'visible' : ''}">\u25CF </span>${this._escapeHtml(name)} — MD Notepad`;
    }
  }

  _escapeHtml(text) {
    const el = document.createElement('span');
    el.textContent = text;
    return el.innerHTML;
  }

  // ====== Go To Line ======

  _showGoToLine() {
    const stats = this.editor.getStats();
    const input = prompt(`Go to Line (1 — ${stats.lines}):`);
    if (input !== null) {
      const line = parseInt(input, 10);
      if (!isNaN(line)) {
        this.editor.goToLine(line);
      }
    }
  }

  // ====== Modal ======

  _showModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
      modal.classList.add('visible');
    }
  }

  // ====== Settings Persistence ======

  _saveSettings() {
    const settings = {
      theme: this.theme,
      viewMode: this.viewMode,
      wordWrap: this.wordWrap,
      tabSize: this.tabSize,
      fontSize: this.fontSize,
      fontFamily: this.fontFamily,
      zoomLevel: this.zoomLevel,
      statusBarVisible: this.statusBar.visible,
    };
    try {
      localStorage.setItem('md-notepad-settings', JSON.stringify(settings));
    } catch { /* ignore */ }
  }

  _loadSettings() {
    try {
      const json = localStorage.getItem('md-notepad-settings');
      if (!json) return;
      const s = JSON.parse(json);

      if (s.theme) {
        this.theme = s.theme;
        document.documentElement.setAttribute('data-theme', this.theme);
        this.menu.setChecked('theme-toggle', this.theme === 'dark');
      }
      if (s.viewMode) {
        this.viewMode = s.viewMode;
      }
      if (s.wordWrap !== undefined) {
        this.wordWrap = s.wordWrap;
        this.editor.setWordWrap(this.wordWrap);
        this.menu.setChecked('word-wrap', this.wordWrap);
      }
      if (s.tabSize) {
        this.tabSize = s.tabSize;
        this.editor.setTabSize(s.tabSize);
      }
      if (s.fontSize) {
        this.fontSize = s.fontSize;
        this.editor.setFontSize(s.fontSize);
      }
      if (s.fontFamily) {
        this.fontFamily = s.fontFamily;
        this.editor.setFontFamily(s.fontFamily);
      }
      if (s.zoomLevel) {
        this.zoomLevel = s.zoomLevel;
        if (this.zoomLevel !== 100) {
          document.body.style.zoom = this.zoomLevel / 100;
        }
      }
      if (s.statusBarVisible === false) {
        this.statusBar.hide();
        this.menu.setChecked('toggle-statusbar', false);
      }

      this.statusBar.setViewMode(this.viewMode);
      this.statusBar.setZoom(this.zoomLevel);
      this.menu.setChecked('view-raw', this.viewMode === 'raw');
      this.menu.setChecked('view-preview', this.viewMode === 'preview');
      this.menu.setChecked('view-split', this.viewMode === 'split');
    } catch { /* ignore */ }
  }

  // ====== PWA ======

  async _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('./sw.js');
      } catch (e) {
        console.warn('SW registration failed:', e);
      }
    }
  }

  _handleLaunchQueue() {
    if ('launchQueue' in window) {
      window.launchQueue.setConsumer(async (launchParams) => {
        if (launchParams.files && launchParams.files.length > 0) {
          const handle = launchParams.files[0];
          const text = await this.fileManager.handleLaunchFile(handle);
          if (text !== null) {
            this.editor.setValue(text);
            this._updatePreviewIfVisible();
          }
        }
      });
    }
  }
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
  window.app = new App();
});
