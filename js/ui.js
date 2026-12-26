// Shared iOS-style helpers: theme, confirmation sheet and add-form bottom sheets.
(() => {
  const THEME_KEY = 'couple_pwa_theme';
  const PALETTE_KEY = 'couple_pwa_palette';
  // Palette themes (More menu > Theme). Mode (light/dark) stays separate.
  // Text ON a company/member colour: the colour itself is never altered;
  // black or white is chosen by luminance. The better of the two is always
  // >=4.58:1 (sqrt(21)), so every stored colour stays exact and readable.
  const onColor = (hex) => {
    const m = String(hex || '').trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return '#FFFFFF';
    let h = m[1]; if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const lin = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) ? '#000000' : '#FFFFFF';
  };
  const companyVars = (hex) => { const c = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(hex || '').trim()) ? String(hex).trim() : '#2563EB'; return `--company:${c};--on-company:${onColor(c)}`; };
  const PALETTES = [
    { id: 'patro', name: 'Patro Crimson', sw: ['#FBF0EE', '#D92B2B', '#1A1A1F'], bg: ['#FBF0EE', '#0D0D10'] },
    { id: 'glass', name: 'Pearl Glass', sw: ['#EEF4F6', '#B9D2DA', '#0E5A6D'], bg: ['#EEF4F6', '#10161C'] },
    { id: 'sunlit', name: 'Sunlit Kitchen', sw: ['#F7F3EC', '#C0562F', '#C99A2C'], bg: ['#F7F3EC', '#241B16'] },
    { id: 'terracotta', name: 'Terracotta Courtyard', sw: ['#F6E8D8', '#B8502A', '#6B7A3F'], bg: ['#F6E8D8', '#241A12'] },
    { id: 'midnight', name: 'Midnight OLED Quiet', sw: ['#000000', '#E8B34B', '#7FE3B0'], bg: ['#000000', '#000000'] },
    { id: 'coastal', name: 'Coastal Linen', sw: ['#EEF3F1', '#2E6E8E', '#7FC4B4'], bg: ['#EEF3F1', '#10202B'] },
    { id: 'botanical', name: 'Botanical Conservatory', sw: ['#EFF2E6', '#5F7F5A', '#A85B38'], bg: ['#EFF2E6', '#16211A'] },
    { id: 'scrapbook', name: 'Tactile Scrapbook', sw: ['#FBF3DC', '#EFC65E', '#C24E2E'], bg: ['#FBF3DC', '#2A2113'] },
    { id: 'alpine', name: 'Alpine Dusk', sw: ['#E9ECF4', '#3E4A7A', '#F0A97E'], bg: ['#E9ECF4', '#171D30'] },
    { id: 'kyoto', name: 'Kyoto Tea Room', sw: ['#F4F0E6', '#C73E2C', '#33302A'], bg: ['#F4F0E6', '#201E1A'] },
    { id: 'ios', name: 'iOS Native Glass', sw: ['#F2F2F7', '#0066D6', '#30D158'], bg: ['#F2F2F7', '#000000'] }
  ];
  // One-time: Patro Crimson becomes the default (user can switch back in the picker).
  try {
    if (localStorage.getItem('couple_pwa_palette_v2') !== 'patro-default') {
      localStorage.setItem(PALETTE_KEY, 'patro');
      localStorage.setItem('couple_pwa_palette_v2', 'patro-default');
    }
  } catch (_) {}
  const palette = () => {
    try { const v = localStorage.getItem(PALETTE_KEY); return PALETTES.find(t => t.id === v) || PALETTES[0]; }
    catch (_) { return PALETTES[0]; }
  };
  function applyPalette() {
    const t = palette();
    root.dataset.palette = t.id;
    const dark = root.dataset.theme === 'dark' || t.id === 'midnight';
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? t.bg[1] : t.bg[0]));
    document.querySelectorAll('[data-theme-name]').forEach(el => { el.textContent = t.name; });
    return t;
  }
  function setPalette(id) {
    if (!PALETTES.some(t => t.id === id)) return palette();
    try { localStorage.setItem(PALETTE_KEY, id); } catch (_) {}
    return applyPalette();
  }
  // Theme picker: bottom sheet of swatch cards, applies instantly.
  function openThemeSheet() {
    document.querySelector('.theme-sheet-backdrop')?.remove();
    const back = document.createElement('div');
    back.className = 'theme-sheet-backdrop';
    const current = palette().id;
    back.innerHTML = '<div class="theme-sheet" role="dialog" aria-modal="true" aria-label="Choose theme">' +
      '<h3>Theme</h3><p class="theme-sub">Tap to apply. Dark mode still works with every theme.</p>' +
      '<div class="theme-grid" role="radiogroup" aria-label="Theme">' +
      PALETTES.map(t => `<button type="button" class="theme-card" role="radio" aria-checked="${t.id === current}" data-palette-pick="${t.id}">` +
        `<span class="theme-swatches">${t.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>` +
        `<strong>${t.name}</strong><span class="theme-check" aria-hidden="true">✓</span></button>`).join('') +
      '</div></div>';
    const done = () => { document.removeEventListener('keydown', key, true); back.remove(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
    back.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-palette-pick]');
      if (pick) {
        setPalette(pick.dataset.palettePick);
        back.querySelectorAll('[data-palette-pick]').forEach(c => c.setAttribute('aria-checked', String(c === pick)));
        setTimeout(done, 350);
      } else if (e.target === back) done();
    });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(back);
    back.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-themes]')) openThemeSheet();
  });
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const stored = () => { try { const v = localStorage.getItem(THEME_KEY); return v === 'dark' || v === 'light' ? v : null; } catch (_) { return null; } };

  function applyTheme() {
    const theme = stored() || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    applyPalette();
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
  applyPalette(); // before first paint: ui.js loads in <head>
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

  // Publish the visual viewport so bottom sheets can ride above the iOS
  // keyboard (fixed elements stay on the layout viewport there). Pinch-zoom
  // also shrinks visualViewport.height, so ignore it for the keyboard inset.
  // app.js publishes the same numbers as --ai-* for the chat panel; sheets
  // use these generic names so they work even before app.js runs.
  function syncVisualViewport() {
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight || root.clientHeight;
    const top = viewport?.offsetTop || 0;
    const zoomed = (viewport?.scale || 1) > 1.01;
    const keyboard = viewport && !zoomed ? Math.max(0, window.innerHeight - height - top) : 0;
    root.style.setProperty('--vv-height', `${Math.round(height)}px`);
    root.style.setProperty('--vv-top', `${Math.round(zoomed ? 0 : top)}px`);
    root.style.setProperty('--kb-inset', `${Math.round(keyboard)}px`);
  }
  syncVisualViewport();
  window.visualViewport?.addEventListener('resize', syncVisualViewport, { passive: true });
  window.visualViewport?.addEventListener('scroll', syncVisualViewport, { passive: true });
  window.addEventListener('resize', syncVisualViewport, { passive: true });
  window.addEventListener('orientationchange', syncVisualViewport, { passive: true });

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
  const OVERLAYS = '.ui-sheet-backdrop, .time-modal-backdrop, .roster-toast-backdrop, .roster-date-popover, .label-sheet, .theme-sheet-backdrop, .patro-picker-backdrop';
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
    if (e.key !== 'Escape') return;
    if (document.querySelector('.ui-sheet-backdrop, .theme-sheet-backdrop, .patro-picker-backdrop')) return;
    const orphan = document.querySelector('#time-picker-overlay, .roster-toast-backdrop');
    if (orphan) { e.preventDefault(); orphan.remove(); syncLock(); return; }
    // Account/label sheets and the date popover close themselves; don't also
    // close the form sheet underneath them on the same Escape.
    if (document.querySelector('.time-modal-backdrop, .roster-date-popover')) return;
    if (!sheetStack.length) {
      const cancelEdit = document.querySelector('.tab-view:not(.hidden) .edit-shift-form .cancel-edit-shift');
      if (cancelEdit) { e.preventDefault(); cancelEdit.click(); }
      return;
    }
    e.preventDefault();
    while (sheetStack.length && !sheetStack[sheetStack.length - 1].card.isConnected) sheetStack.pop();
    sheetStack[sheetStack.length - 1]?.close();
  });
  // The edit-shift sheet has no scrim element: a tap outside it dismisses it
  // (via its own Cancel, so roster state stays consistent) instead of
  // falling through to the frozen page behind it.
  document.addEventListener('click', (e) => {
    const form = document.querySelector('.tab-view:not(.hidden) .edit-shift-form');
    if (!form || form.contains(e.target)) return;
    if (document.querySelector('.ui-sheet-backdrop, .time-modal-backdrop, .theme-sheet-backdrop, .patro-picker-backdrop, .roster-toast-backdrop, .roster-date-popover')) return;
    e.preventDefault();
    e.stopPropagation();
    form.querySelector('.cancel-edit-shift')?.click();
  }, true);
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
      const at = sheetStack.findIndex(entry => entry.close === close);
      if (on && at === -1) sheetStack.push({ close, card });
      if (!on && at !== -1) sheetStack.splice(at, 1);
      syncLock();
      if (!focus || on === wasOpen) return;
      if (on) {
        // Never focus a field on open: that pops the keyboard and jumps the
        // sheet before the person has chosen what to type. Focus returns to
        // the opener on close (a button, so no keyboard there either).
        returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : trigger;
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

  window.UI = { applyTheme, applyPalette, setPalette, openThemeSheet, palettes: PALETTES, onColor, companyVars, confirm: confirmSheet, notify, sheet, setOpen, isOpen, syncLock };
})();
