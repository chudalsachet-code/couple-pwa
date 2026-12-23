// Shared iOS-style helpers: theme, confirmation sheet and add-form bottom sheets.
(() => {
  const THEME_KEY = 'couple_pwa_theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const stored = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'light' ? v : null; } catch (_) { return null; } };

  function applyTheme() {
    const theme = stored() || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#f2f2f7');
    const toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(theme === 'dark'));
      toggle.textContent = theme === 'dark' ? 'Dark mode: On' : 'Dark mode: Off';
    }
  }
  applyTheme();
  system.addEventListener?.('change', applyTheme);
  document.addEventListener('DOMContentLoaded', applyTheme);
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-theme-toggle]');
    if (!button) return;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    applyTheme();
  });

  // Bottom-sheet replacement for window.confirm. Resolves true only when the action button is tapped.
  function confirmSheet(message, action = 'Delete') {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'ui-sheet-backdrop';
      back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true"><p></p><button type="button" data-ok></button><button type="button" data-cancel>Cancel</button></div>';
      back.querySelector('p').textContent = message;
      back.querySelector('[data-ok]').textContent = action;
      const done = (answer) => { document.removeEventListener('keydown', key, true); back.remove(); resolve(answer); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
      back.addEventListener('click', (e) => {
        if (e.target.closest('[data-ok]')) done(true);
        else if (e.target === back || e.target.closest('[data-cancel]')) done(false);
      });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(back);
      back.querySelector('[data-cancel]').focus({ preventScroll: true });
    });
  }

  // Turns an add/edit card into a bottom sheet. `ids` remembers which sheets are open across redraws.
  const openSheets = new Set();
  let lockedScrollY = 0;
  let scrollIsLocked = false;
  const syncLock = () => {
    const shouldLock = Boolean(document.querySelector('.tab-view:not(.hidden) .form-sheet.is-open, .tab-view:not(.hidden) .edit-shift-form'));
    if (shouldLock && !scrollIsLocked) {
      lockedScrollY = window.scrollY || window.pageYOffset || 0;
      scrollIsLocked = true;
      document.body.style.top = '-' + lockedScrollY + 'px';
    } else if (!shouldLock && scrollIsLocked) {
      scrollIsLocked = false;
      document.body.style.top = '';
      window.scrollTo(0, lockedScrollY);
    }
    document.body.classList.toggle('has-sheet', shouldLock);
  };
  function sheet(card, { id, title, button, onClose }) {
    if (!card) return null;
    card.classList.add('form-sheet');
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'btn-primary sheet-open';
    trigger.dataset.sheetOpen = id;
    trigger.textContent = button;
    const scrim = document.createElement('div');
    scrim.className = 'sheet-scrim';
    const bar = document.createElement('div');
    bar.className = 'sheet-bar';
    bar.innerHTML = '<strong></strong><button type="button" class="sheet-close" aria-label="Close">×</button>';
    bar.querySelector('strong').textContent = title;
    card.prepend(bar);
    card.before(trigger, scrim);
    const show = (on) => {
      if (on) openSheets.add(id); else openSheets.delete(id);
      card.classList.toggle('is-open', on);
      scrim.hidden = !on;
      syncLock();
    };
    const close = () => { show(false); onClose?.(); };
    trigger.addEventListener('click', () => show(true));
    scrim.addEventListener('click', close);
    bar.querySelector('.sheet-close').addEventListener('click', close);
    show(openSheets.has(id));
    return { open: () => show(true), close };
  }
  const setOpen = (id, on = true) => { if (on) openSheets.add(id); else openSheets.delete(id); };

  window.UI = { applyTheme, confirm: confirmSheet, sheet, setOpen, syncLock };
})();
