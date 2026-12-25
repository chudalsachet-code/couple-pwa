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
    if (toggle) toggle.checked = theme === 'dark';
  }
  applyTheme();
  system.addEventListener?.('change', applyTheme);
  document.addEventListener('DOMContentLoaded', applyTheme);
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-theme-toggle]')) return;
    try { localStorage.setItem(THEME_KEY, e.target.checked ? 'dark' : 'light'); } catch (_) {}
    applyTheme();
  });

  // Keeps Tab inside a pop-up.
  function trapFocus(box, e) {
    if (e.key !== 'Tab') return;
    const items = [...box.querySelectorAll('button:not([hidden])')];
    if (!items.length) return;
    const at = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
  }

  // Bottom-sheet replacement for window.confirm. Resolves true only when the action button is tapped.
  function confirmSheet(message, action = 'Delete') {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'ui-sheet-backdrop';
      back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ui-confirm-text"><p id="ui-confirm-text"></p><button type="button" data-ok></button><button type="button" data-cancel>Cancel</button></div>';
      back.querySelector('p').textContent = message;
      back.querySelector('[data-ok]').textContent = action;
      const opener = document.activeElement;
      const done = (answer) => { document.removeEventListener('keydown', key, true); back.remove(); opener?.focus?.({ preventScroll: true }); resolve(answer); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } else trapFocus(back, e); };
      back.addEventListener('click', (e) => {
        if (e.target.closest('[data-ok]')) done(true);
        else if (e.target === back || e.target.closest('[data-cancel]')) done(false);
      });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(back);
      back.querySelector('[data-cancel]').focus({ preventScroll: true });
    });
  }

  // Message pop-up that replaces the browser's alert box. With `code` it also offers a Copy button.
  function notify(message, { code = '' } = {}) {
    const back = document.createElement('div');
    back.className = 'ui-sheet-backdrop';
    back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ui-notice-text"><p id="ui-notice-text"></p><output class="ui-code"></output><button type="button" data-copy>Copy code</button><button type="button" data-close></button></div>';
    back.querySelector('p').textContent = message;
    const out = back.querySelector('output'), copy = back.querySelector('[data-copy]'), close = back.querySelector('[data-close]');
    close.textContent = code ? 'Done' : 'OK';
    out.textContent = code;
    out.hidden = copy.hidden = !code;
    const opener = document.activeElement;
    const done = () => { document.removeEventListener('keydown', key, true); back.remove(); opener?.focus?.({ preventScroll: true }); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } else trapFocus(back, e); };
    back.addEventListener('click', async (e) => {
      if (e.target.closest('[data-copy]')) {
        // Copy from a direct tap: iPhone only allows clipboard access that way.
        try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied ✓'; }
        catch (_) { getSelection().selectAllChildren(out); copy.textContent = 'Press and hold the code to copy'; }
      } else if (e.target === back || e.target.closest('[data-close]')) done();
    });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(back);
    close.focus({ preventScroll: true });
  }

  // Turns an add/edit card into a bottom sheet. `ids` remembers which sheets are open across redraws.
  const openSheets = new Set();
  const OVERLAYS = '.ui-sheet-backdrop, .time-modal-backdrop, .roster-toast-backdrop, .roster-date-popover, .label-sheet';
  let lockedScrollY = 0;
  let scrollIsLocked = false;
  const syncLock = () => {
    const shouldLock = Boolean(document.querySelector('.tab-view:not(.hidden) .form-sheet.is-open, .tab-view:not(.hidden) .edit-shift-form, ' + OVERLAYS));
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
    bar.querySelector('strong').id = `sheet-title-${id}`;
    card.prepend(bar);
    card.before(trigger, scrim);
    const show = (on) => {
      if (on) openSheets.add(id); else openSheets.delete(id);
      card.classList.toggle('is-open', on);
      if (on) { card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', `sheet-title-${id}`); }
      else ['role', 'aria-modal', 'aria-labelledby'].forEach(name => card.removeAttribute(name));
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
  // Escape closes the open form sheet, unless a pop-up sits on top of it.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('.ui-sheet-backdrop, .time-modal-backdrop')) return;
    document.querySelector('.tab-view:not(.hidden) .form-sheet.is-open .sheet-close')?.click();
  });
  const setOpen = (id, on = true) => { if (on) openSheets.add(id); else openSheets.delete(id); };

  // Every pop-up attached to the page freezes the background, and releases it when removed.
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(syncLock).observe(document.body, { childList: true }));

  const isOpen = (id) => openSheets.has(id);

  window.UI = { applyTheme, confirm: confirmSheet, notify, sheet, setOpen, isOpen, syncLock };
})();
