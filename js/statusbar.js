/* ============================================
   MD Notepad — Status Bar
   ============================================ */

export class StatusBar {
  constructor(container) {
    this.container = container;
    this.elements = {
      position: container.querySelector('#status-position'),
      words: container.querySelector('#status-words'),
      encoding: container.querySelector('#status-encoding'),
      fileType: container.querySelector('#status-filetype'),
      viewMode: container.querySelector('#status-viewmode'),
      zoom: container.querySelector('#status-zoom'),
    };
    this.visible = true;
  }

  update({ line, column, words, characters, selectionLength } = {}) {
    if (this.elements.position) {
      let text = `Ln ${line}, Col ${column}`;
      if (selectionLength > 0) {
        text += ` (${selectionLength} selected)`;
      }
      this.elements.position.textContent = text;
    }

    if (this.elements.words) {
      this.elements.words.textContent = `${words} words, ${characters} chars`;
    }
  }

  setViewMode(mode) {
    if (this.elements.viewMode) {
      const labels = { raw: 'Raw', preview: 'Preview', split: 'Split' };
      this.elements.viewMode.textContent = labels[mode] || mode;
    }
  }

  setZoom(level) {
    if (this.elements.zoom) {
      this.elements.zoom.textContent = `${level}%`;
    }
  }

  setFileType(type) {
    if (this.elements.fileType) {
      this.elements.fileType.textContent = type;
    }
  }

  toggle() {
    this.visible = !this.visible;
    this.container.classList.toggle('hidden', !this.visible);
    return this.visible;
  }

  show() {
    this.visible = true;
    this.container.classList.remove('hidden');
  }

  hide() {
    this.visible = false;
    this.container.classList.add('hidden');
  }
}
