/* ============================================
   MD Notepad — Search (Find & Replace)
   ============================================ */

export class Search {
  constructor(findBar, editor) {
    this.findBar = findBar;
    this.editor = editor;

    this.findInput = findBar.querySelector('#find-input');
    this.replaceInput = findBar.querySelector('#replace-input');
    this.replaceRow = findBar.querySelector('.find-replace-row');
    this.countDisplay = findBar.querySelector('.find-count');

    this.caseSensitiveBtn = findBar.querySelector('#find-case');
    this.regexBtn = findBar.querySelector('#find-regex');

    this.isVisible = false;
    this.isReplaceVisible = false;
    this.currentMatch = 0;
    this.totalMatches = 0;
    this.caseSensitive = false;
    this.useRegex = false;
    this.lastFoundPos = -1;

    this._init();
  }

  _init() {
    // Input events
    this.findInput.addEventListener('input', () => this._onQueryChange());
    this.findInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          this.findPrev();
        } else {
          this.findNext();
        }
      }
      if (e.key === 'Escape') {
        this.hide();
      }
    });

    if (this.replaceInput) {
      this.replaceInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.replaceCurrent();
        }
        if (e.key === 'Escape') {
          this.hide();
        }
      });
    }

    // Toggle buttons
    if (this.caseSensitiveBtn) {
      this.caseSensitiveBtn.addEventListener('click', () => {
        this.caseSensitive = !this.caseSensitive;
        this.caseSensitiveBtn.classList.toggle('active', this.caseSensitive);
        this._onQueryChange();
      });
    }

    if (this.regexBtn) {
      this.regexBtn.addEventListener('click', () => {
        this.useRegex = !this.useRegex;
        this.regexBtn.classList.toggle('active', this.useRegex);
        this._onQueryChange();
      });
    }

    // Navigation buttons
    findBar.querySelector('#find-prev')?.addEventListener('click', () => this.findPrev());
    findBar.querySelector('#find-next')?.addEventListener('click', () => this.findNext());
    findBar.querySelector('#find-close')?.addEventListener('click', () => this.hide());
    findBar.querySelector('#replace-one')?.addEventListener('click', () => this.replaceCurrent());
    findBar.querySelector('#replace-all')?.addEventListener('click', () => this.replaceAllMatches());
  }

  _onQueryChange() {
    const query = this.findInput.value;
    if (!query) {
      this.totalMatches = 0;
      this.currentMatch = 0;
      this._updateCount();
      return;
    }

    this.totalMatches = this.editor.countMatches(query, {
      caseSensitive: this.caseSensitive,
      regex: this.useRegex,
    });
    this.currentMatch = 0;
    this.lastFoundPos = -1;
    this._updateCount();

    // Auto-find first match
    if (this.totalMatches > 0) {
      this.findNext();
    }
  }

  _updateCount() {
    if (this.countDisplay) {
      if (!this.findInput.value) {
        this.countDisplay.textContent = '';
      } else if (this.totalMatches === 0) {
        this.countDisplay.textContent = 'No results';
      } else {
        this.countDisplay.textContent = `${this.currentMatch} of ${this.totalMatches}`;
      }
    }
  }

  show(replaceMode = false) {
    this.isVisible = true;
    this.isReplaceVisible = replaceMode;
    this.findBar.classList.add('visible');

    if (this.replaceRow) {
      this.replaceRow.style.display = replaceMode ? 'flex' : 'none';
    }

    // Pre-fill with selected text
    const textarea = this.editor.textarea;
    const selected = textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
    if (selected && !selected.includes('\n')) {
      this.findInput.value = selected;
    }

    this.findInput.focus();
    this.findInput.select();
    this._onQueryChange();
  }

  hide() {
    this.isVisible = false;
    this.findBar.classList.remove('visible');
    this.editor.focus();
  }

  toggle(replaceMode = false) {
    if (this.isVisible && this.isReplaceVisible === replaceMode) {
      this.hide();
    } else {
      this.show(replaceMode);
    }
  }

  findNext() {
    const query = this.findInput.value;
    if (!query) return;

    const fromPos = this.lastFoundPos >= 0 ? this.lastFoundPos + 1 : 0;
    let result = this.editor.findAndSelect(query, {
      caseSensitive: this.caseSensitive,
      regex: this.useRegex,
      fromPos,
    });

    // Wrap around
    if (!result && fromPos > 0) {
      result = this.editor.findAndSelect(query, {
        caseSensitive: this.caseSensitive,
        regex: this.useRegex,
        fromPos: 0,
      });
      if (result) this.currentMatch = 1;
    } else if (result) {
      this.currentMatch++;
      if (this.currentMatch > this.totalMatches) this.currentMatch = 1;
    }

    if (result) {
      this.lastFoundPos = result.index;
    } else {
      this.lastFoundPos = -1;
      this.currentMatch = 0;
    }

    this._updateCount();
  }

  findPrev() {
    const query = this.findInput.value;
    if (!query) return;

    const text = this.editor.getValue();
    const searchOpts = { caseSensitive: this.caseSensitive, regex: this.useRegex };

    // Find all matches and get the one before current position
    let positions = [];
    let pos = 0;
    while (true) {
      const result = this.editor.findAndSelect(query, { ...searchOpts, fromPos: pos });
      if (!result) break;
      positions.push(result.index);
      pos = result.index + 1;
      // Reset selection silently
    }

    if (positions.length === 0) return;

    const currentPos = this.lastFoundPos;
    let targetIdx = positions.length - 1; // Wrap to last

    for (let i = positions.length - 1; i >= 0; i--) {
      if (positions[i] < currentPos) {
        targetIdx = i;
        break;
      }
    }

    const result = this.editor.findAndSelect(query, {
      ...searchOpts,
      fromPos: positions[targetIdx],
    });

    if (result) {
      this.lastFoundPos = result.index;
      this.currentMatch = targetIdx + 1;
    }

    this._updateCount();
  }

  replaceCurrent() {
    const query = this.findInput.value;
    const replacement = this.replaceInput?.value || '';
    if (!query) return;

    const textarea = this.editor.textarea;
    const selected = textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);

    // Check if current selection matches the query
    let matches = false;
    if (this.useRegex) {
      try {
        const flags = this.caseSensitive ? '' : 'i';
        matches = new RegExp(`^${query}$`, flags).test(selected);
      } catch { matches = false; }
    } else {
      matches = this.caseSensitive
        ? selected === query
        : selected.toLowerCase() === query.toLowerCase();
    }

    if (matches) {
      this.editor.replaceSelection(replacement);
      this.totalMatches = this.editor.countMatches(query, {
        caseSensitive: this.caseSensitive,
        regex: this.useRegex,
      });
      this.findNext();
    } else {
      this.findNext();
    }
  }

  replaceAllMatches() {
    const query = this.findInput.value;
    const replacement = this.replaceInput?.value || '';
    if (!query) return;

    this.editor.replaceAll(query, replacement, {
      caseSensitive: this.caseSensitive,
      regex: this.useRegex,
    });

    this.totalMatches = 0;
    this.currentMatch = 0;
    this.lastFoundPos = -1;
    this._updateCount();
  }
}
