/* ============================================
   MD Notepad — Menu System
   Dropdown menus with keyboard navigation
   ============================================ */

export class MenuSystem {
  constructor(menubar, actions) {
    this.menubar = menubar;
    this.actions = actions;
    this.activeMenu = null;
    this.menuOpen = false;

    this._init();
  }

  _init() {
    // Click on menu triggers
    this.menubar.querySelectorAll('.menu-trigger').forEach((trigger) => {
      trigger.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const menuItem = trigger.closest('.menu-item');
        if (this.activeMenu === menuItem) {
          this.closeAll();
        } else {
          this.openMenu(menuItem);
        }
      });

      // Hover to switch menus when one is open
      trigger.addEventListener('mouseenter', () => {
        if (this.menuOpen) {
          const menuItem = trigger.closest('.menu-item');
          if (this.activeMenu !== menuItem) {
            this.openMenu(menuItem);
          }
        }
      });
    });

    // Click on menu actions
    this.menubar.querySelectorAll('.menu-action').forEach((action) => {
      action.addEventListener('click', (e) => {
        const actionName = action.dataset.action;
        if (!actionName || action.classList.contains('disabled')) return;

        this.closeAll();
        if (this.actions[actionName]) {
          this.actions[actionName]();
        }
      });
    });

    // Close menus on outside click
    document.addEventListener('mousedown', (e) => {
      if (!this.menubar.contains(e.target)) {
        this.closeAll();
      }
    });

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
      if (e.altKey && !e.ctrlKey && !e.shiftKey) {
        // Alt+F, Alt+E, etc.
        const key = e.key.toLowerCase();
        const menuMap = { f: 0, e: 1, o: 2, v: 3, h: 4 };
        if (key in menuMap) {
          e.preventDefault();
          const items = this.menubar.querySelectorAll('.menu-item');
          if (items[menuMap[key]]) {
            this.openMenu(items[menuMap[key]]);
          }
        }
      }

      if (this.menuOpen) {
        if (e.key === 'Escape') {
          this.closeAll();
          e.preventDefault();
        }
      }
    });
  }

  openMenu(menuItem) {
    this.closeAll();
    menuItem.classList.add('active');
    this.activeMenu = menuItem;
    this.menuOpen = true;
  }

  closeAll() {
    this.menubar.querySelectorAll('.menu-item').forEach((item) => {
      item.classList.remove('active');
    });
    this.activeMenu = null;
    this.menuOpen = false;
  }

  setChecked(actionName, checked) {
    const action = this.menubar.querySelector(`[data-action="${actionName}"]`);
    if (action) {
      action.classList.toggle('checked', checked);
      const checkEl = action.querySelector('.menu-check');
      if (checkEl) {
        checkEl.classList.toggle('visible', checked);
      }
    }
  }

  setDisabled(actionName, disabled) {
    const action = this.menubar.querySelector(`[data-action="${actionName}"]`);
    if (action) {
      action.classList.toggle('disabled', disabled);
    }
  }
}
