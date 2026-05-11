/* ============================================
   MD Notepad — Editor Core
   Line numbers, tab handling, auto-indent
   ============================================ */

export class Editor {
  constructor(container) {
    this.container = container;
    this.textarea = container.querySelector('.editor-textarea');
    this.lineNumbers = container.querySelector('.line-numbers');
    this.wordWrap = false;
    this.tabSize = 4;
    this.fontSize = 14;
    this.fontFamily = "'Cascadia Code', 'Consolas', 'Courier New', monospace";

    this._lineCount = 0;
    this._onChange = null;
    this._onCursorChange = null;

    this._init();
  }

  _init() {
    // Sync scroll between textarea and line numbers
    this.textarea.addEventListener('scroll', () => {
      this.lineNumbers.scrollTop = this.textarea.scrollTop;
    });

    // Update line numbers on input
    this.textarea.addEventListener('input', () => {
      this._updateLineNumbers();
      this._emitChange();
    });

    // Handle special keys
    this.textarea.addEventListener('keydown', (e) => this._handleKeyDown(e));

    // Track cursor position
    this.textarea.addEventListener('click', () => this._emitCursorChange());
    this.textarea.addEventListener('keyup', () => this._emitCursorChange());
    this.textarea.addEventListener('select', () => this._emitCursorChange());

    // Initial line numbers
    this._updateLineNumbers();
  }

  _handleKeyDown(e) {
    // Tab key — insert spaces
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = this.textarea.selectionStart;
      const end = this.textarea.selectionEnd;
      const value = this.textarea.value;

      if (e.shiftKey) {
        // Outdent: remove leading spaces from selected lines
        const beforeCursor = value.substring(0, start);
        const lineStart = beforeCursor.lastIndexOf('\n') + 1;
        const selectedText = value.substring(lineStart, end);
        const lines = selectedText.split('\n');
        const spaces = ' '.repeat(this.tabSize);
        const newLines = lines.map(line => {
          if (line.startsWith(spaces)) return line.substring(this.tabSize);
          return line.replace(/^ +/, '');
        });
        const newText = newLines.join('\n');
        const diff = selectedText.length - newText.length;
        this.textarea.value = value.substring(0, lineStart) + newText + value.substring(end);
        this.textarea.selectionStart = Math.max(lineStart, start - (lines[0].length - newLines[0].length));
        this.textarea.selectionEnd = end - diff;
      } else if (start !== end) {
        // Indent selected lines
        const beforeCursor = value.substring(0, start);
        const lineStart = beforeCursor.lastIndexOf('\n') + 1;
        const selectedText = value.substring(lineStart, end);
        const spaces = ' '.repeat(this.tabSize);
        const newText = selectedText.split('\n').map(l => spaces + l).join('\n');
        const addedChars = newText.length - selectedText.length;
        this.textarea.value = value.substring(0, lineStart) + newText + value.substring(end);
        this.textarea.selectionStart = start + this.tabSize;
        this.textarea.selectionEnd = end + addedChars;
      } else {
        // Insert tab spaces
        const spaces = ' '.repeat(this.tabSize);
        this.textarea.value = value.substring(0, start) + spaces + value.substring(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + this.tabSize;
      }
      this._updateLineNumbers();
      this._emitChange();
    }

    // Enter key — auto indent
    if (e.key === 'Enter') {
      const start = this.textarea.selectionStart;
      const value = this.textarea.value;
      const beforeCursor = value.substring(0, start);
      const currentLineStart = beforeCursor.lastIndexOf('\n') + 1;
      const currentLine = beforeCursor.substring(currentLineStart);
      const indent = currentLine.match(/^(\s*)/)[1];

      // Check for list continuation
      const listMatch = currentLine.match(/^(\s*)([-*+]|\d+\.)\s/);
      const checkboxMatch = currentLine.match(/^(\s*)([-*+])\s\[[ x]\]\s/i);

      if (checkboxMatch || listMatch) {
        // If the line is just a bullet with no content, remove the bullet
        const bulletOnly = currentLine.match(/^(\s*)([-*+]|\d+\.)\s(\[[ x]\]\s)?$/i);
        if (bulletOnly) {
          e.preventDefault();
          this.textarea.value = value.substring(0, currentLineStart) + '\n' + value.substring(start);
          this.textarea.selectionStart = this.textarea.selectionEnd = currentLineStart + 1;
          this._updateLineNumbers();
          this._emitChange();
          return;
        }

        e.preventDefault();
        let prefix;
        if (checkboxMatch) {
          prefix = checkboxMatch[1] + checkboxMatch[2] + ' [ ] ';
        } else if (listMatch) {
          const marker = listMatch[2];
          const numMatch = marker.match(/^(\d+)\./);
          if (numMatch) {
            prefix = listMatch[1] + (parseInt(numMatch[1]) + 1) + '. ';
          } else {
            prefix = listMatch[1] + marker + ' ';
          }
        }
        const insertion = '\n' + prefix;
        this.textarea.value = value.substring(0, start) + insertion + value.substring(start);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + insertion.length;
        this._updateLineNumbers();
        this._emitChange();
        return;
      }

      if (indent) {
        e.preventDefault();
        const insertion = '\n' + indent;
        this.textarea.value = value.substring(0, start) + insertion + value.substring(start);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + insertion.length;
        this._updateLineNumbers();
        this._emitChange();
      }
    }

    // Auto-close brackets and quotes
    const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
    if (pairs[e.key] && this.textarea.selectionStart === this.textarea.selectionEnd) {
      // Don't auto-close if it's a quote and previous char is alphanumeric
      if ((e.key === '"' || e.key === "'" || e.key === '`')) {
        const pos = this.textarea.selectionStart;
        const before = this.textarea.value[pos - 1];
        if (before && /\w/.test(before)) return;
      }
      e.preventDefault();
      const start = this.textarea.selectionStart;
      const end = this.textarea.selectionEnd;
      const value = this.textarea.value;
      const selected = value.substring(start, end);
      const insertion = e.key + selected + pairs[e.key];
      this.textarea.value = value.substring(0, start) + insertion + value.substring(end);
      this.textarea.selectionStart = start + 1;
      this.textarea.selectionEnd = start + 1 + selected.length;
      this._emitChange();
    }
  }

  _updateLineNumbers() {
    const text = this.textarea.value;
    const lines = text.split('\n');
    const count = lines.length;

    if (count === this._lineCount) return;
    this._lineCount = count;

    // Build line numbers efficiently
    const fragment = document.createDocumentFragment();
    for (let i = 1; i <= count; i++) {
      const div = document.createElement('div');
      div.className = 'line-number';
      div.textContent = i;
      fragment.appendChild(div);
    }
    this.lineNumbers.innerHTML = '';
    this.lineNumbers.appendChild(fragment);
  }

  _emitChange() {
    if (this._onChange) {
      this._onChange(this.textarea.value);
    }
  }

  _emitCursorChange() {
    if (this._onCursorChange) {
      const pos = this.getCursorPosition();
      this._onCursorChange(pos);
    }
  }

  // Public API
  getValue() {
    return this.textarea.value;
  }

  setValue(value, resetUndo = false) {
    this.textarea.value = value;
    this._updateLineNumbers();
    this._emitChange();
    if (resetUndo) {
      // Can't easily clear undo stack for textarea, but focus helps reset
      this.textarea.blur();
      this.textarea.focus();
    }
  }

  getCursorPosition() {
    const value = this.textarea.value;
    const pos = this.textarea.selectionStart;
    const textBefore = value.substring(0, pos);
    const lines = textBefore.split('\n');
    return {
      line: lines.length,
      column: lines[lines.length - 1].length + 1,
      offset: pos,
      selectionLength: this.textarea.selectionEnd - this.textarea.selectionStart
    };
  }

  getStats() {
    const text = this.textarea.value;
    const lines = text.split('\n').length;
    const characters = text.length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return { lines, characters, words };
  }

  setWordWrap(enabled) {
    this.wordWrap = enabled;
    this.textarea.classList.toggle('word-wrap', enabled);
  }

  setTabSize(size) {
    this.tabSize = size;
    this.textarea.style.tabSize = size;
    this.textarea.style.MozTabSize = size;
  }

  setFontSize(size) {
    this.fontSize = size;
    this.textarea.style.fontSize = size + 'px';
    this.lineNumbers.style.fontSize = size + 'px';

    // Update line height
    const lineHeight = size * 1.6;
    this.textarea.style.lineHeight = '1.6';
    this.lineNumbers.style.lineHeight = '1.6';

    // Rebuild line numbers with new size
    const nums = this.lineNumbers.querySelectorAll('.line-number');
    nums.forEach(n => n.style.height = lineHeight + 'px');
  }

  setFontFamily(family) {
    this.fontFamily = family;
    this.textarea.style.fontFamily = family;
    this.lineNumbers.style.fontFamily = family;
  }

  focus() {
    this.textarea.focus();
  }

  goToLine(lineNumber) {
    const lines = this.textarea.value.split('\n');
    const targetLine = Math.max(1, Math.min(lineNumber, lines.length));
    let offset = 0;
    for (let i = 0; i < targetLine - 1; i++) {
      offset += lines[i].length + 1;
    }
    this.textarea.selectionStart = offset;
    this.textarea.selectionEnd = offset + lines[targetLine - 1].length;
    this.textarea.focus();

    // Scroll into view
    const lineHeight = this.fontSize * 1.6;
    const scrollTop = (targetLine - 1) * lineHeight - this.textarea.clientHeight / 2;
    this.textarea.scrollTop = Math.max(0, scrollTop);
    this._emitCursorChange();
  }

  onChange(callback) {
    this._onChange = callback;
  }

  onCursorChange(callback) {
    this._onCursorChange = callback;
  }

  // Find text and select it
  findAndSelect(query, options = {}) {
    const { caseSensitive = false, regex = false, fromPos = 0 } = options;
    const text = this.textarea.value;
    let searchText = text;
    let searchQuery = query;

    if (!caseSensitive && !regex) {
      searchText = text.toLowerCase();
      searchQuery = query.toLowerCase();
    }

    let index;
    if (regex) {
      try {
        const flags = caseSensitive ? 'g' : 'gi';
        const re = new RegExp(query, flags);
        re.lastIndex = fromPos;
        const match = re.exec(text);
        if (match) {
          index = match.index;
          searchQuery = match[0];
        } else {
          index = -1;
        }
      } catch {
        index = -1;
      }
    } else {
      index = searchText.indexOf(searchQuery, fromPos);
    }

    if (index === -1) return null;

    this.textarea.selectionStart = index;
    this.textarea.selectionEnd = index + searchQuery.length;
    this.textarea.focus();

    // Scroll into view
    const beforeMatch = text.substring(0, index);
    const line = beforeMatch.split('\n').length;
    const lineHeight = this.fontSize * 1.6;
    this.textarea.scrollTop = (line - 1) * lineHeight - this.textarea.clientHeight / 2;

    return { index, length: searchQuery.length };
  }

  countMatches(query, options = {}) {
    const { caseSensitive = false, regex = false } = options;
    const text = this.textarea.value;
    if (!query) return 0;

    try {
      if (regex) {
        const flags = caseSensitive ? 'g' : 'gi';
        const re = new RegExp(query, flags);
        const matches = text.match(re);
        return matches ? matches.length : 0;
      } else {
        const searchText = caseSensitive ? text : text.toLowerCase();
        const searchQuery = caseSensitive ? query : query.toLowerCase();
        let count = 0;
        let pos = 0;
        while ((pos = searchText.indexOf(searchQuery, pos)) !== -1) {
          count++;
          pos += searchQuery.length;
        }
        return count;
      }
    } catch {
      return 0;
    }
  }

  replaceSelection(replacement) {
    const start = this.textarea.selectionStart;
    const end = this.textarea.selectionEnd;
    const value = this.textarea.value;
    this.textarea.value = value.substring(0, start) + replacement + value.substring(end);
    this.textarea.selectionStart = start;
    this.textarea.selectionEnd = start + replacement.length;
    this._updateLineNumbers();
    this._emitChange();
  }

  replaceAll(query, replacement, options = {}) {
    const { caseSensitive = false, regex = false } = options;
    const text = this.textarea.value;

    try {
      let newText;
      if (regex) {
        const flags = caseSensitive ? 'g' : 'gi';
        newText = text.replace(new RegExp(query, flags), replacement);
      } else {
        const flags = caseSensitive ? 'g' : 'gi';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        newText = text.replace(new RegExp(escaped, flags), replacement);
      }
      this.textarea.value = newText;
      this._updateLineNumbers();
      this._emitChange();
      return true;
    } catch {
      return false;
    }
  }

  selectAll() {
    this.textarea.select();
  }
}
