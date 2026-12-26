// The floating robot: style choice, show/hide switch and hold-to-move.
(() => {
  const HOLD_MS = 3000;
  // Four different bodies, not recolours. The ids are unchanged so saved choices still apply.
  const STYLES = {
    classic: { name: 'Robot' },
    violet: { name: 'Orbit' },
    mint: { name: 'Capsule' },
    sunny: { name: 'Retro TV' }
  };

  const eye = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const smile = (x, y, color) => `<path d="M${x - 7} ${y}q7 6 14 0" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
  const SHAPES = {
    // Upright robot: square head, separate body, waving arm.
    classic: `<g class="bot-float">
        <rect x="31" y="70" width="38" height="30" rx="10" fill="#8fa6c4"/><circle cx="50" cy="84" r="6" fill="#0a6cdc"/>
        <ellipse cx="24" cy="82" rx="6" ry="11" fill="#c5d3e6"/>
        <g class="bot-arm"><path d="M70 78q13-2 15-20" fill="none" stroke="#8fa6c4" stroke-width="9" stroke-linecap="round"/><circle cx="85" cy="55" r="8" fill="#c5d3e6"/></g>
        <g class="bot-head"><path d="M50 20V9" stroke="#8fa6c4" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="8" r="6" fill="#0a6cdc"/>
          <rect x="18" y="19" width="64" height="48" rx="16" fill="#e8eef7" stroke="#8fa6c4" stroke-width="3"/>
          <rect x="27" y="29" width="46" height="28" rx="11" fill="#14213d"/>
          <g class="bot-eyes" fill="#8fe3ff">${eye(40, 40)}${eye(60, 40)}</g>${smile(50, 48, '#8fe3ff')}</g></g>`,
    // Floating sphere with a tilted ring: no arms, no legs, one wide visor.
    violet: `<g class="bot-float">
        <path d="M8 66C0 82 34 82 62 72S104 46 90 40" fill="none" stroke="#8b7ad8" stroke-width="6" stroke-linecap="round"/>
        <circle cx="50" cy="56" r="33" fill="#d9d2f6"/><path d="M24 36a33 33 0 0 1 36-11" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>
        <rect x="27" y="43" width="46" height="19" rx="9.5" fill="#2a2150"/>
        <g class="bot-eyes" fill="#f3c7ff"><rect x="34" y="50" width="32" height="6" rx="3"/></g>
        <path d="M8 66C18 82 52 76 74 64" fill="none" stroke="#6f5bc4" stroke-width="6" stroke-linecap="round"/></g>`,
    // Tall narrow pill with one big eye and a leaf sprout.
    mint: `<g class="bot-float">
        <path d="M50 16V7" stroke="#2f8f6b" stroke-width="4" stroke-linecap="round"/><path d="M51 9q4-10 18-8-3 12-18 8z" fill="#46b98c"/>
        <rect x="28" y="14" width="44" height="88" rx="22" fill="#c9efdf"/><path d="M28 66h44v14a22 22 0 0 1-44 0z" fill="#46b98c"/>
        <circle cx="50" cy="40" r="16" fill="#fff"/><g class="bot-eyes" fill="#123c2e">${eye(50, 40, 9)}</g><circle cx="54" cy="36" r="3" fill="#fff"/>
        ${smile(50, 59, '#123c2e')}</g>`,
    // Wide, squat television set on two little legs with rabbit-ear aerials.
    sunny: `<g class="bot-float">
        <path d="M38 31L22 10M62 31l16-21" stroke="#b9722f" stroke-width="4" stroke-linecap="round"/><circle cx="22" cy="10" r="4" fill="#b9722f"/><circle cx="78" cy="10" r="4" fill="#b9722f"/>
        <path d="M24 90l-6 12M76 90l6 12" stroke="#b9722f" stroke-width="7" stroke-linecap="round"/>
        <rect x="3" y="30" width="94" height="62" rx="14" fill="#f4b860"/>
        <rect x="11" y="38" width="62" height="46" rx="12" fill="#3b2a1a"/>
        <g class="bot-eyes" fill="#ffe9a8">${eye(30, 56)}${eye(54, 56)}</g>${smile(42, 66, '#ffe9a8')}
        <circle cx="85" cy="48" r="5" fill="#8a5424"/><circle cx="85" cy="66" r="5" fill="#8a5424"/></g>`
  };

  function svg(key) {
    const id = SHAPES[key] ? key : 'classic';
    return `<svg class="ai-bot ai-bot-${id}" viewBox="0 0 100 112" aria-hidden="true" focusable="false">
      <ellipse class="bot-shadow" cx="50" cy="107" rx="24" ry="4" fill="#000" opacity=".18"/>${SHAPES[id]}</svg>`;
  }

  // Preferences are per account on this device (same keys as before, so existing choices stay).
  const key = name => `couple_pwa_ai_widget_${name}_${window.DB?.currentUser?.id || 'guest'}`;
  const read = name => { try { return localStorage.getItem(key(name)); } catch (_) { return null; } };
  const write = (name, value) => { try { localStorage.setItem(key(name), value); } catch (_) {} };
  const launcher = () => document.getElementById('ai-widget-launcher');
  const isHidden = () => read('hidden_v1') === '1';
  const style = () => (STYLES[read('style')] ? read('style') : 'classic');

  // The on-screen keyboard shrinks the viewport and fires resize. Re-clamping
  // against that shrunken height used to drag a custom-placed robot up to
  // centre-right, and syncAIWidget re-placed it while the panel was open, so
  // it never returned to its spot. Clamp against the last keyboard-free
  // viewport height and never re-place while open/hidden/keyboard-up.
  let maxViewportHeight = window.innerHeight || 0;
  const panelOpen = () => {
    const panel = document.getElementById('ai-widget-panel');
    return Boolean(panel && !panel.hidden) ||
      document.getElementById('ai-widget-root')?.classList.contains('is-open');
  };
  const keyboardLikelyOpen = () => {
    const vv = window.visualViewport;
    return Boolean(vv && window.innerHeight && vv.height < window.innerHeight * 0.8);
  };
  function place() {
    const el = launcher(); if (!el || el.hidden || panelOpen() || keyboardLikelyOpen()) return;
    let pos = null;
    try { pos = JSON.parse(read('pos_v1') || 'null'); } catch (_) {}
    if (!pos || typeof pos.left !== 'number' || typeof pos.top !== 'number') return;
    // pos_v1 stays {left, top} for compatibility; fractions, when present,
    // keep the same relative spot across rotation / window resizes.
    const left = typeof pos.x === 'number' ? pos.x * window.innerWidth : pos.left;
    const top = typeof pos.y === 'number' ? pos.y * window.innerHeight : pos.top; // keyboard is closed here (guarded above)
    move(el, left, top);
  }
  function move(el, left, top) {
    if (!keyboardLikelyOpen()) maxViewportHeight = window.innerHeight || maxViewportHeight;
    const height = keyboardLikelyOpen() ? Math.max(maxViewportHeight, window.innerHeight || 0) : (window.innerHeight || 0);
    el.style.position = 'fixed';
    el.style.left = `${Math.min(Math.max(4, left), Math.max(4, window.innerWidth - el.offsetWidth - 4))}px`;
    el.style.top = `${Math.min(Math.max(4, top), Math.max(4, height - el.offsetHeight - 4))}px`;
    el.style.right = el.style.bottom = 'auto';
  }

  function draw() {
    const el = launcher();
    if (el) el.innerHTML = `<span class="ai-widget-launcher-icon">${svg(style())}</span>`;
    const picker = document.querySelector('[data-bot-picker]');
    // Built once, so choosing a style does not remove the tapped button (which would close the menu).
    if (picker && !picker.children.length) picker.innerHTML = Object.entries(STYLES).map(([id, s]) =>
      `<button type="button" role="radio" aria-checked="${id === style()}" data-bot-style="${id}">${svg(id)}<span>${s.name}</span></button>`).join('');
    picker?.querySelectorAll('[data-bot-style]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.botStyle === style())));
    const toggle = document.querySelector('[data-bot-toggle]');
    if (toggle) toggle.checked = !isHidden();
  }

  function bindHold(el) {
    let timer = null, dragging = false, moved = false, start = null, scrim = null;
    const showScrim = () => {
      scrim = document.createElement('div');
      scrim.className = 'bot-scrim';
      document.body.appendChild(scrim);
      document.body.classList.add('is-moving-bot');
    };
    const stop = () => {
      clearTimeout(timer);
      el.classList.remove('is-arming-move', 'is-dragging');
      scrim?.remove(); scrim = null;
      document.body.classList.remove('is-moving-bot');
    };
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const box = el.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, dx: e.clientX - box.left, dy: e.clientY - box.top };
      dragging = moved = false;
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('is-arming-move');
      timer = setTimeout(() => {
        dragging = moved = true;
        el.classList.replace('is-arming-move', 'is-dragging');
        showScrim();
        // Android vibrates; iPhone browsers do not support this, so the robot pops instead.
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (_) {}
      }, HOLD_MS);
    });
    el.addEventListener('pointermove', e => {
      if (!start) return;
      if (dragging) return move(el, e.clientX - start.dx, e.clientY - start.dy);
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) { moved = true; stop(); }
    });
    const end = () => {
      if (dragging) {
        const box = el.getBoundingClientRect();
        const height = Math.max(window.innerHeight || 0, 1);
        write('pos_v1', JSON.stringify({
          left: box.left, top: box.top,
          x: window.innerWidth ? box.left / window.innerWidth : 0,
          y: box.top / height
        }));
      }
      dragging = false; start = null; stop();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('click', e => {
      if (moved && e.detail !== 0) { moved = false; return; }
      window.AIWidget?.open?.();
    });
  }

  document.addEventListener('click', e => {
    const pick = e.target.closest('[data-bot-style]');
    if (!pick) return;
    write('style', pick.dataset.botStyle);
    draw();
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-bot-toggle]')) return;
    write('hidden_v1', e.target.checked ? '0' : '1');
    draw();
    window.AIWidget?.sync?.();
  });
  window.addEventListener('resize', () => {
    if (!keyboardLikelyOpen()) maxViewportHeight = window.innerHeight || maxViewportHeight;
    place(); // no-ops while the panel is open or the keyboard is up
  });
  window.visualViewport?.addEventListener('resize', place, { passive: true });

  function init() {
    const el = launcher(); if (!el) return;
    if (!el.dataset.bound) { el.dataset.bound = '1'; bindHold(el); }
    draw();
    window.AIWidget?.sync?.();
  }

  window.AIBot = { init, place, isHidden };
})();
