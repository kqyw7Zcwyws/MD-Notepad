/* ============================================
   MD Notepad — Keyboard Shortcuts
   ============================================ */

export class ShortcutManager {
  constructor(actions) {
    this.actions = actions;
    this._init();
  }

  _init() {
    document.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const alt = e.altKey;

      // Build shortcut key string
      let shortcut = '';
      if (ctrl) shortcut += 'ctrl+';
      if (shift) shortcut += 'shift+';
      if (alt) shortcut += 'alt+';
      shortcut += key;

      const action = this.actions[shortcut];
      if (action) {
        e.preventDefault();
        e.stopPropagation();
        action();
      }
    });
  }
}
