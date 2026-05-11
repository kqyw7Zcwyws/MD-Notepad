/* ============================================
   MD Notepad — File I/O
   Open, Save, Export using File System Access API
   ============================================ */

export class FileManager {
  constructor() {
    this.currentHandle = null;
    this.fileName = 'Untitled.md';
    this.isModified = false;
    this._onFileChange = null;
    this._onModifiedChange = null;
    this.supportsFileSystemAPI = 'showOpenFilePicker' in window;
  }

  _emitFileChange() {
    if (this._onFileChange) {
      this._onFileChange({
        name: this.fileName,
        isModified: this.isModified,
      });
    }
  }

  _emitModifiedChange() {
    if (this._onModifiedChange) {
      this._onModifiedChange(this.isModified);
    }
  }

  setModified(modified) {
    this.isModified = modified;
    this._emitModifiedChange();
  }

  onFileChange(callback) {
    this._onFileChange = callback;
  }

  onModifiedChange(callback) {
    this._onModifiedChange = callback;
  }

  /**
   * New file — reset state
   */
  async newFile(currentText) {
    if (this.isModified) {
      const result = await this._confirmSave();
      if (result === 'cancel') return null;
      if (result === 'save') {
        const saved = await this.save(currentText);
        if (!saved) return null;
      }
    }

    this.currentHandle = null;
    this.fileName = 'Untitled.md';
    this.isModified = false;
    this._emitFileChange();
    this._emitModifiedChange();
    return '';
  }

  /**
   * Open file
   */
  async open() {
    try {
      if (this.supportsFileSystemAPI) {
        const [handle] = await window.showOpenFilePicker({
          types: [
            {
              description: 'Markdown files',
              accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.mkd'] },
            },
            {
              description: 'Text files',
              accept: { 'text/plain': ['.txt'] },
            },
          ],
          multiple: false,
        });

        const file = await handle.getFile();
        const text = await file.text();

        this.currentHandle = handle;
        this.fileName = file.name;
        this.isModified = false;
        this._emitFileChange();
        this._emitModifiedChange();
        return text;
      } else {
        // Fallback for browsers without File System Access API
        return await this._openFallback();
      }
    } catch (e) {
      if (e.name === 'AbortError') return null; // User cancelled
      console.error('Error opening file:', e);
      return null;
    }
  }

  async _openFallback() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.md,.markdown,.mdown,.mkd,.txt';

      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) { resolve(null); return; }

        const text = await file.text();
        this.currentHandle = null;
        this.fileName = file.name;
        this.isModified = false;
        this._emitFileChange();
        this._emitModifiedChange();
        resolve(text);
      });

      input.click();
    });
  }

  /**
   * Save file
   */
  async save(text) {
    try {
      if (this.currentHandle && this.supportsFileSystemAPI) {
        const writable = await this.currentHandle.createWritable();
        await writable.write(text);
        await writable.close();
        this.isModified = false;
        this._emitModifiedChange();
        return true;
      } else {
        return await this.saveAs(text);
      }
    } catch (e) {
      if (e.name === 'AbortError') return false;
      console.error('Error saving file:', e);
      // Fallback
      this._downloadFallback(text, this.fileName);
      return true;
    }
  }

  /**
   * Save As
   */
  async saveAs(text) {
    try {
      if (this.supportsFileSystemAPI) {
        const handle = await window.showSaveFilePicker({
          suggestedName: this.fileName,
          types: [
            {
              description: 'Markdown files',
              accept: { 'text/markdown': ['.md'] },
            },
            {
              description: 'Text files',
              accept: { 'text/plain': ['.txt'] },
            },
          ],
        });

        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();

        this.currentHandle = handle;
        this.fileName = handle.name;
        this.isModified = false;
        this._emitFileChange();
        this._emitModifiedChange();
        return true;
      } else {
        this._downloadFallback(text, this.fileName);
        this.isModified = false;
        this._emitModifiedChange();
        return true;
      }
    } catch (e) {
      if (e.name === 'AbortError') return false;
      console.error('Error saving file:', e);
      return false;
    }
  }

  /**
   * Export as HTML
   */
  async exportHTML(html, title) {
    const filename = this.fileName.replace(/\.[^.]+$/, '') + '.html';
    try {
      if (this.supportsFileSystemAPI) {
        const handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: 'HTML files',
            accept: { 'text/html': ['.html'] },
          }],
        });
        const writable = await handle.createWritable();
        await writable.write(html);
        await writable.close();
      } else {
        this._downloadFallback(html, filename);
      }
    } catch (e) {
      if (e.name !== 'AbortError') {
        console.error('Error exporting HTML:', e);
      }
    }
  }

  /**
   * Export as PDF (uses print)
   */
  exportPDF() {
    window.print();
  }

  _downloadFallback(content, filename) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async _confirmSave() {
    return new Promise((resolve) => {
      const result = confirm(
        `Do you want to save changes to "${this.fileName}"?\n\nYour changes will be lost if you don't save them.`
      );
      if (result) {
        resolve('save');
      } else {
        resolve('discard');
      }
    });
  }

  /**
   * Handle file from drag & drop
   */
  async handleDroppedFile(file) {
    const text = await file.text();
    this.currentHandle = null;
    this.fileName = file.name;
    this.isModified = false;
    this._emitFileChange();
    this._emitModifiedChange();
    return text;
  }

  /**
   * Handle file from launchQueue (PWA file handler)
   */
  async handleLaunchFile(handle) {
    try {
      const file = await handle.getFile();
      const text = await file.text();
      this.currentHandle = handle;
      this.fileName = file.name;
      this.isModified = false;
      this._emitFileChange();
      this._emitModifiedChange();
      return text;
    } catch (e) {
      console.error('Error handling launch file:', e);
      return null;
    }
  }
}
