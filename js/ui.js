// Shared iOS-style helpers: theme, confirmation sheet and add-form bottom sheets.
(() => {
  const THEME_KEY = 'couple_pwa_theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const stored = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'light' ? v : null; } catch (_) { return null; } };

  function applyTheme() {
    const theme = stored() || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#241B16' : '#F7F3EC');
    const toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) toggle.checked = theme === 'dark';
  }
  // Sunlit Kitchen Table: subtle time-of-day + seasonal palette shifts.
  function applySunlit(now = new Date()) {
    const h = now.getHours();
    const part = h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'evening' : 'night';
    const m = now.getMonth(); // southern-hemisphere seasons (AU household)
    const season = m === 11 || m < 2 ? 'summer' : m < 5 ? 'autumn' : m < 8 ? 'winter' : 'spring';
    root.classList.remove('sun-morning', 'sun-day', 'sun-evening', 'sun-night',
      'sun-summer', 'sun-autumn', 'sun-winter', 'sun-spring');
    root.classList.add(`sun-${part}`, `sun-${season}`);
    return part;
  }
  applySunlit();
  setInterval(applySunlit, 15 * 60 * 1000);
  applyTheme();
  system.addEventListener?.('change', applyTheme);
  document.addEventListener('DOMContentLoaded', applyTheme);
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-theme-toggle]')) return;
    try { localStorage.setItem(THEME_KEY, e.target.checked ? 'dark' : 'light'); } catch (_) {}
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

  // Message pop-up that replaces the browser's alert box. With `code` it also offers a Copy button.
  function notify(message, { code = '' } = {}) {
    const back = document.createElement('div');
    back.className = 'ui-sheet-backdrop';
    back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true"><p></p><output class="ui-code"></output><button type="button" data-copy>Copy code</button><button type="button" data-close></button></div>';
    back.querySelector('p').textContent = message;
    const out = back.querySelector('output'), copy = back.querySelector('[data-copy]'), close = back.querySelector('[data-close]');
    close.textContent = code ? 'Done' : 'OK';
    out.textContent = code;
    out.hidden = copy.hidden = !code;
    const done = () => { document.removeEventListener('keydown', key, true); back.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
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
  const sheetStack = []; // open sheet closers, topmost last, for Escape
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
  // Escape closes only the topmost sheet (confirm/notify handle their own, earlier in capture).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !sheetStack.length) return;
    if (document.querySelector('.ui-sheet-backdrop')) return;
    e.preventDefault();
    sheetStack[sheetStack.length - 1]();
  });
  function sheet(card, { id, title, button, onClose }) {
    if (!card) return null;
    card.classList.add('form-sheet');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    if (title) card.setAttribute('aria-label', title);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'btn-primary sheet-open';
    trigger.dataset.sheetOpen = id;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.textContent = button;
    const scrim = document.createElement('div');
    scrim.className = 'sheet-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    const bar = document.createElement('div');
    bar.className = 'sheet-bar';
    bar.innerHTML = '<strong></strong><button type="button" class="sheet-close" aria-label="Close">\u00d7</button>';
    bar.querySelector('strong').textContent = title;
    card.prepend(bar);
    card.before(trigger, scrim);
    let returnFocusTo = null;
    const show = (on, { focus = true } = {}) => {
      const wasOpen = card.classList.contains('is-open');
      if (on) openSheets.add(id); else openSheets.delete(id);
      card.classList.toggle('is-open', on);
      scrim.hidden = !on;
      trigger.setAttribute('aria-expanded', String(on));
      const at = sheetStack.indexOf(close);
      if (on && at === -1) sheetStack.push(close);
      if (!on && at !== -1) sheetStack.splice(at, 1);
      syncLock();
      if (!focus || on === wasOpen) return;
      if (on) {
        returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : trigger;
        // Fine pointers only: focusing a field on touch pops the keyboard and jumps the sheet.
        if (window.matchMedia?.('(pointer: fine)').matches) {
          card.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])')
            ?.focus({ preventScroll: true });
        }
      } else if (returnFocusTo?.isConnected) {
        returnFocusTo.focus({ preventScroll: true });
        returnFocusTo = null;
      }
    };
    const close = () => { show(false); onClose?.(); };
    trigger.addEventListener('click', () => show(true));
    scrim.addEventListener('click', close);
    bar.querySelector('.sheet-close').addEventListener('click', close);
    show(openSheets.has(id), { focus: false }); // restored across a redraw: don't steal focus
    return { open: () => show(true), close };
  }
  const setOpen = (id, on = true) => { if (on) openSheets.add(id); else openSheets.delete(id); };

  // Every pop-up attached to the page freezes the background, and releases it when removed.
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(syncLock).observe(document.body, { childList: true }));

  const isOpen = (id) => openSheets.has(id);

  window.UI = { applyTheme, confirm: confirmSheet, notify, sheet, setOpen, isOpen, syncLock };
})();
