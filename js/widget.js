// The floating robot: style choice, show/hide switch and hold-to-move.
(() => {
  const HOLD_MS = 3000;
  const STYLES = {
    classic: { name: 'Classic', shell: ['#fff', '#dbe7ff', '#7f93d9'], accent: ['#a5f3fc', '#38bdf8', '#4338ca'], glow: '#67e8f9', head: 'round' },
    violet: { name: 'Violet', shell: ['#fff', '#eadcff', '#8b6fd6'], accent: ['#fbcfe8', '#c084fc', '#6b21a8'], glow: '#f0abfc', head: 'visor' },
    mint: { name: 'Mint', shell: ['#fff', '#d3f8e8', '#4fb293'], accent: ['#d9f99d', '#34d399', '#047857'], glow: '#a7f3d0', head: 'square' },
    sunny: { name: 'Sunny', shell: ['#fffdf5', '#ffe8b8', '#e59a45'], accent: ['#fef08a', '#fb923c', '#c2410c'], glow: '#fde047', head: 'ears' }
  };
  let uid = 0;

  function svg(key) {
    const s = STYLES[key] || STYLES.classic, n = ++uid;
    const stops = c => c.map((color, i) => `<stop offset="${[0, .55, 1][i]}" stop-color="${color}"/>`).join('');
    const shell = `url(#bs${n})`, accent = `url(#ba${n})`;
    const headShape = s.head === 'square' ? `<rect x="18" y="15" width="60" height="51" rx="13" fill="${shell}"/>`
      : s.head === 'ears' ? `<path d="M22 30L20 8l22 12zM74 30l2-22-22 12z" fill="${accent}"/><rect x="17" y="15" width="62" height="51" rx="25" fill="${shell}"/>`
      : `<rect x="17" y="15" width="62" height="51" rx="24" fill="${shell}"/>`;
    const eyes = s.head === 'visor' ? `<rect x="31" y="36" width="34" height="8" rx="4"/>`
      : s.head === 'square' ? `<rect x="33" y="35" width="9" height="10" rx="2"/><rect x="54" y="35" width="9" height="10" rx="2"/>`
      : `<ellipse cx="38" cy="40" rx="4.5" ry="6"/><ellipse cx="58" cy="40" rx="4.5" ry="6"/>`;
    return `<svg class="ai-bot" viewBox="0 0 100 112" aria-hidden="true" focusable="false">
      <defs><radialGradient id="bs${n}" cx="35%" cy="25%" r="80%">${stops(s.shell)}</radialGradient><radialGradient id="ba${n}" cx="35%" cy="30%" r="80%">${stops(s.accent)}</radialGradient></defs>
      <ellipse class="bot-shadow" cx="50" cy="106" rx="24" ry="5" fill="#1e2959" opacity=".22"/>
      <g class="bot-float">
        <ellipse cx="22" cy="78" rx="7" ry="12" transform="rotate(22 22 78)" fill="${shell}"/>
        <path d="M30 66q20-8 40 0 4 26-20 32-24-6-20-32Z" fill="${shell}"/><circle cx="50" cy="80" r="7" fill="${accent}"/>
        <g class="bot-arm"><path d="M72 70q11-3 13-19" fill="none" stroke="${accent}" stroke-width="9" stroke-linecap="round"/><circle cx="86" cy="45" r="9" fill="${shell}"/><path d="M81 40l-2-7M87 37V29M92 41l4-6" stroke="${s.shell[2]}" stroke-width="4.5" stroke-linecap="round"/></g>
        <g class="bot-head"><path d="M50 17V7" stroke="${s.shell[2]}" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="6" r="5" fill="${accent}"/>
          <circle cx="17" cy="41" r="8" fill="${accent}"/><circle cx="79" cy="41" r="8" fill="${accent}"/>${headShape}
          <rect x="25" y="27" width="46" height="29" rx="${s.head === 'square' ? 8 : 14}" fill="#0f1533"/>
          <g class="bot-eyes" fill="${s.glow}">${eyes}</g><path d="M42 49q6 4 12 0" fill="none" stroke="${s.glow}" stroke-width="2.4" stroke-linecap="round"/>
        </g>
      </g></svg>`;
  }

  // Preferences are per account on this device (same keys as before, so existing choices stay).
  const key = name => `couple_pwa_ai_widget_${name}_${window.DB?.currentUser?.id || 'guest'}`;
  const read = name => { try { return localStorage.getItem(key(name)); } catch (_) { return null; } };
  const write = (name, value) => { try { localStorage.setItem(key(name), value); } catch (_) {} };
  const launcher = () => document.getElementById('ai-widget-launcher');
  const isHidden = () => read('hidden_v1') === '1';
  const style = () => (STYLES[read('style')] ? read('style') : 'classic');

  function place() {
    const el = launcher(); if (!el || el.hidden) return;
    let pos = null;
    try { pos = JSON.parse(read('pos_v1') || 'null'); } catch (_) {}
    if (!pos || typeof pos.left !== 'number') return;
    move(el, pos.left, pos.top);
  }
  function move(el, left, top) {
    el.style.position = 'fixed';
    el.style.left = `${Math.min(Math.max(4, left), window.innerWidth - el.offsetWidth - 4)}px`;
    el.style.top = `${Math.min(Math.max(4, top), window.innerHeight - el.offsetHeight - 4)}px`;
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
    let timer = null, dragging = false, moved = false, start = null;
    const stop = () => { clearTimeout(timer); el.classList.remove('is-arming-move', 'is-dragging'); };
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
        navigator.vibrate?.(80); // Android vibrates; iPhone browsers do not support this, so the robot pops instead.
      }, HOLD_MS);
    });
    el.addEventListener('pointermove', e => {
      if (!start) return;
      if (dragging) return move(el, e.clientX - start.dx, e.clientY - start.dy);
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) { moved = true; stop(); }
    });
    const end = () => {
      if (dragging) { const box = el.getBoundingClientRect(); write('pos_v1', JSON.stringify({ left: box.left, top: box.top })); }
      dragging = false; start = null; stop();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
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
    window.AIWidget?.sync?.();
  });
  window.addEventListener('resize', place);

  function init() {
    const el = launcher(); if (!el) return;
    if (!el.dataset.bound) { el.dataset.bound = '1'; bindHold(el); }
    draw();
    window.AIWidget?.sync?.();
  }

  window.AIBot = { init, place, isHidden };
})();
