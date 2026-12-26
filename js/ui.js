// Shared iOS-style helpers: theme, confirmation sheet and add-form bottom sheets.
(() => {
  const THEME_KEY = 'couple_pwa_theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const stored = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'light' ? v : null; } catch (_) { return null; } };

  function applyTheme() {
    const theme = stored() || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a120e' : '#f4efe4');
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

  // For actions that can't be undone: the button stays off until the exact name or email is typed.
  // Resolves to what was typed, or null if the person backs out.
  function confirmTyped(message, expected, action, { ignoreCase = false } = {}) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'ui-sheet-backdrop is-typed';
      back.innerHTML = '<form class="ui-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ui-typed-message"><p id="ui-typed-message"></p><label for="ui-typed-input"></label><input id="ui-typed-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" /><button type="submit" data-ok disabled></button><button type="button" data-cancel>Cancel</button></form>';
      back.querySelector('p').textContent = message;
      back.querySelector('label').textContent = `Type ${expected} to confirm`;
      const input = back.querySelector('input'), ok = back.querySelector('[data-ok]');
      ok.textContent = action;
      const normal = (value) => { const text = String(value).trim(); return ignoreCase ? text.toLowerCase() : text; };
      const done = (answer) => { document.removeEventListener('keydown', key, true); back.remove(); resolve(answer); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      input.addEventListener('input', () => { ok.disabled = normal(input.value) !== normal(expected); });
      back.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); if (!ok.disabled) done(input.value.trim()); });
      back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-cancel]')) done(null); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(back);
      input.focus({ preventScroll: true });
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

  window.UI = { applyTheme, confirmTyped, confirm: confirmSheet, notify, sheet, setOpen, isOpen, syncLock };
})();

// Shared form behaviour: messages under the field instead of browser bubbles, and a working "next" key.
(() => {
  let errorId = 0, focusing = false;
  const labelFor = (field) => {
    const label = field.labels?.[0];
    const text = label?.querySelector('span')?.textContent || label?.firstChild?.textContent || field.getAttribute('aria-label') || field.placeholder || '';
    return text.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[?:*]+\s*$/, '').trim().toLowerCase() || 'this field';
  };
  function messageFor(field) {
    const v = field.validity;
    if (v.badInput) return 'Enter a number.';
    if (v.valueMissing) return field.tagName === 'SELECT' || field.type === 'date' || field.type === 'time' ? `Choose ${labelFor(field)}.` : `Enter ${labelFor(field)}.`;
    if (v.typeMismatch && field.type === 'email') return 'Enter a valid email address.';
    if (v.tooShort) return `Use at least ${field.minLength} characters.`;
    if (v.rangeUnderflow) return `Must be ${field.min} or more.`;
    if (v.rangeOverflow) return `Must be ${field.max} or less.`;
    if (v.stepMismatch) return 'Use no more than 2 decimal places.';
    return field.validationMessage;
  }
  function clear(field) {
    if (!field.dataset?.errorId) return;
    document.getElementById(field.dataset.errorId)?.remove();
    delete field.dataset.errorId;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
  document.addEventListener('invalid', (e) => {
    const field = e.target;
    e.preventDefault();
    clear(field);
    const note = document.createElement('small');
    note.className = 'field-error';
    note.id = `field-error-${++errorId}`;
    note.setAttribute('role', 'alert');
    note.textContent = messageFor(field);
    // Keep the message out of rows that lay their children side by side.
    const anchor = field.closest('.inline-form, .ai-input-bar, .household-chat-form') || field.closest('.expense-money-input, .password-input-wrap') || field;
    anchor.after(note);
    field.dataset.errorId = note.id;
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', note.id);
    if (focusing) return;
    focusing = true;
    for (let d = field.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'nearest' });
    setTimeout(() => { focusing = false; }, 0);
  }, true);
  document.addEventListener('input', (e) => clear(e.target), true);
  document.addEventListener('change', (e) => clear(e.target), true);
  document.addEventListener('reset', (e) => e.target.querySelectorAll('[data-error-id]').forEach(clear), true);

  // enterkeyhint only renames the key; iOS still submits, so move to the next field ourselves.
  document.addEventListener('keydown', (e) => {
    const field = e.target;
    if (e.key !== 'Enter' || e.isComposing || field.getAttribute?.('enterkeyhint') !== 'next' || !field.form) return;
    const all = [...field.form.elements].filter((el) => el === field || (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !/^(hidden|checkbox|radio|color|file)$/.test(el.type) && !el.disabled && el.getClientRects().length));
    const next = all[all.indexOf(field) + 1];
    if (next) { e.preventDefault(); next.focus(); }
  });
})();
