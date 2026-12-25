// The floating robot: style choice, show/hide switch and hold-to-move.
(() => {
  const HOLD_MS = 3000;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };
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
    classic: `<g class="bot-float bot-robot-3d">
        <defs>
          <linearGradient id="bot-shell" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".42" stop-color="#edf3fa"/><stop offset=".76" stop-color="#b9c7d8"/><stop offset="1" stop-color="#f9fcff"/></linearGradient>
          <linearGradient id="bot-side" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8fcff"/><stop offset=".55" stop-color="#9eafc3"/><stop offset="1" stop-color="#e8f0fa"/></linearGradient>
          <linearGradient id="bot-glass" x1="0" y1="0" x2=".15" y2="1"><stop stop-color="#263b58"/><stop offset=".5" stop-color="#07172c"/><stop offset="1" stop-color="#102c49"/></linearGradient>
          <linearGradient id="bot-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#75eaff"/><stop offset=".45" stop-color="#219dff"/><stop offset="1" stop-color="#2459df"/></linearGradient>
          <radialGradient id="bot-glow"><stop stop-color="#36dfff" stop-opacity=".62"/><stop offset="1" stop-color="#36dfff" stop-opacity="0"/></radialGradient>
          <filter id="bot-eye-glow"><feGaussianBlur stdDeviation="1.6" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <ellipse class="bot-shadow" cx="50" cy="105" rx="25" ry="5" fill="#28cfff" opacity=".32"/>
        <ellipse class="bot-hover-ring" cx="50" cy="104" rx="29" ry="6" fill="url(#bot-glow)"/>
        <g class="bot-body"><path d="M35 68h30l5 25q-20 12-40 0z" fill="url(#bot-shell)" stroke="#aabbd0" stroke-width="1.2"/><path d="M38 72q12 5 24 0" fill="none" stroke="#fff" stroke-width="2.2"/>
          <g class="bot-arm bot-arm-left"><path d="M31 76Q25 82 25 89" fill="none" stroke="url(#bot-side)" stroke-width="8" stroke-linecap="round"/><circle cx="25" cy="91" r="5.5" fill="url(#bot-shell)" stroke="#a9b9cc" stroke-width="1"/></g><g class="bot-arm bot-arm-right"><path d="M69 76Q75 82 75 89" fill="none" stroke="url(#bot-side)" stroke-width="8" stroke-linecap="round"/><circle cx="75" cy="91" r="5.5" fill="url(#bot-shell)" stroke="#a9b9cc" stroke-width="1"/></g>
          <rect x="40" y="80" width="20" height="13" rx="5" fill="url(#bot-blue)" stroke="#d8f8ff"/><text x="50" y="89.2" text-anchor="middle" font-size="7" font-weight="800" fill="#fff" font-family="Arial,sans-serif">AI</text><path d="M40 98q10 4 20 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></g>
        <g class="bot-head"><ellipse cx="50" cy="42" rx="35" ry="29" fill="url(#bot-shell)" stroke="#aabbd0" stroke-width="1.5"/><path d="M23 27q8-12 25-12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
          <ellipse cx="15.5" cy="43" rx="5.5" ry="9" fill="url(#bot-side)" stroke="#9eafc3"/><ellipse cx="84.5" cy="43" rx="5.5" ry="9" fill="url(#bot-side)" stroke="#9eafc3"/>
          <rect class="bot-glass" x="22" y="29" width="56" height="27" rx="12" fill="url(#bot-glass)" stroke="#58718e" stroke-width="1.2"/><path d="M28 33q15-6 35-1" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".22"/>
          <g class="bot-eyes" fill="none" stroke="#69eaff" stroke-width="3" stroke-linecap="round" filter="url(#bot-eye-glow)"><path d="M34 44q5-8 10 0"/><path d="M56 44q5-8 10 0"/></g><path d="M44 49q6 4 12 0" fill="none" stroke="#b8f8ff" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="50" cy="64" rx="7" ry="2" fill="#b4c4d8" opacity=".7"/></g>
      </g>`,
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
    if (id === 'classic') return `<span class="ai-bot ai-bot-classic bot-3d-scene" aria-hidden="true">
      <span class="bot-3d-shadow"></span>
      <span class="bot-3d-canvas" aria-hidden="true"></span>
      <span class="bot-3d-fallback">
        <span class="bot-3d-model">
          <span class="bot-leg bot-leg-left"><i></i><b></b></span><span class="bot-leg bot-leg-right"><i></i><b></b></span>
          <span class="bot-torso"><i class="bot-chest-core">AI</i><i class="bot-chest-line"></i></span>
          <span class="bot-arm bot-arm-left"><i class="bot-upper"></i><b class="bot-joint"></b><i class="bot-forearm"></i><em class="bot-hand"></em></span>
          <span class="bot-arm bot-arm-right"><i class="bot-upper"></i><b class="bot-joint"></b><i class="bot-forearm"></i><em class="bot-hand"></em></span>
          <span class="bot-neck"></span><span class="bot-head"><i class="bot-ear bot-ear-left"></i><i class="bot-ear bot-ear-right"></i>
            <span class="bot-visor"><i class="bot-eye bot-eye-left"></i><i class="bot-eye bot-eye-right"></i><i class="bot-visor-glint"></i></span>
            <i class="bot-crown-light"></i></span>
        </span>
      </span></span>`;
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
    updateDockSide(el, false);
  }

  const MODEL_URL = new URL('./3d-robot-toy (1).glb', document.baseURI).href;
  const THREE_MODULE_URL = 'https://esm.sh/three@0.164.1';
  const GLTF_LOADER_URL = 'https://esm.sh/three@0.164.1/examples/jsm/loaders/GLTFLoader.js';
  let threeRobot = null;
  let threeLoadPromise = null;
  let threeFrame = 0;

  function disposeThreeRobot() {
    if (threeFrame) cancelAnimationFrame(threeFrame);
    threeFrame = 0;
    if (!threeRobot) return;
    threeRobot.scene.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      const materials = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
      materials.forEach(material => {
        Object.values(material).forEach(value => {
          if (value && value.isTexture) value.dispose();
        });
        material.dispose();
      });
    });
    threeRobot.renderer.dispose();
    threeRobot.renderer.forceContextLoss?.();
    threeRobot = null;
  }

  function canAnimateThreeRobot() {
    const el = launcher();
    return Boolean(threeRobot && isWidgetOneAvailable() && !document.hidden && el?.dataset.inViewport !== 'false');
  }

  function renderThreeRobot() {
    if (!threeRobot || threeFrame) return;
    const frame = () => {
      threeFrame = 0;
      if (!canAnimateThreeRobot()) return;
      const { renderer, scene, camera, group } = threeRobot;
      const el = launcher();
      const t = performance.now() / 1000;
      const thinking = el.classList.contains('is-thinking');
      const responding = el.classList.contains('is-responding');
      const waving = el.classList.contains('is-wave-left') || el.classList.contains('is-wave-right');
      const jumping = el.classList.contains('is-joy-jump') || el.classList.contains('is-tap-jump');
      const speed = thinking ? 3.2 : responding ? 5.2 : 1;
      group.position.y = Math.sin(t * speed) * (responding ? .055 : .022) + (jumping ? Math.abs(Math.sin(t * 8)) * .16 : 0);
      group.rotation.y = .12 + Math.sin(t * (thinking ? 1.8 : .55)) * (thinking ? .22 : .075) + (jumping ? Math.sin(t * 8) * .34 : 0);
      group.rotation.x = Math.sin(t * .72) * .045 + (thinking ? -.12 : 0);
      if (waving) group.rotation.z = Math.sin(t * 7) * .08;
      else group.rotation.z = Math.sin(t * .9) * .018;
      const pulse = responding ? 1 + Math.sin(t * 7) * .035 : thinking ? 1 + Math.sin(t * 4) * .018 : 1;
      group.scale.setScalar(threeRobot.baseScale * pulse * (jumping ? 1.04 : 1));
      renderer.render(scene, camera);
      threeFrame = requestAnimationFrame(frame);
    };
    threeFrame = requestAnimationFrame(frame);
  }

  function syncThreeRobot() {
    if (!threeRobot) return;
    if (canAnimateThreeRobot() && !reducedMotion.matches) renderThreeRobot();
    else {
      if (threeFrame) cancelAnimationFrame(threeFrame);
      threeFrame = 0;
      threeRobot.renderer.render(threeRobot.scene, threeRobot.camera);
    }
  }

  async function mountThreeRobot() {
    const host = launcher()?.querySelector('.bot-3d-canvas');
    if (!host || style() !== 'classic' || isHidden()) { disposeThreeRobot(); return; }
    if (threeRobot?.host === host) { syncThreeRobot(); return; }
    disposeThreeRobot();
    if (!threeLoadPromise) {
      threeLoadPromise = Promise.all([import(THREE_MODULE_URL), import(GLTF_LOADER_URL)])
        .then(([THREE, loaderModule]) => ({ THREE, GLTFLoader: loaderModule.GLTFLoader }))
        .catch(error => { threeLoadPromise = null; throw error; });
    }
    try {
      const { THREE, GLTFLoader } = await threeLoadPromise;
      if (!host.isConnected || host !== launcher()?.querySelector('.bot-3d-canvas')) return;
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(84, 92, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.setAttribute('aria-hidden', 'true');
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(43, 84 / 92, .1, 50);
      camera.position.set(0, 0, 2.65);
      scene.add(new THREE.HemisphereLight(0xe9f8ff, 0x26354b, 2.15));
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
      keyLight.position.set(-2.5, 3.5, 4);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0x53dfff, 1.8);
      rimLight.position.set(3, 1, -2);
      scene.add(rimLight);
      const group = new THREE.Group();
      scene.add(group);

      const loader = new GLTFLoader();
      loader.load(MODEL_URL, gltf => {
        if (!host.isConnected || host !== launcher()?.querySelector('.bot-3d-canvas')) {
          gltf.scene.traverse(node => {
            node.geometry?.dispose?.();
            const mats = Array.isArray(node.material) ? node.material : [node.material].filter(Boolean);
            mats.forEach(mat => mat.dispose?.());
          });
          renderer.dispose();
          return;
        }
        const model = gltf.scene;
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const maxDimension = Math.max(size.x, size.y, size.z) || 1;
        const scale = 1.32 / maxDimension;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        group.add(model);
        threeRobot = { host, renderer, scene, camera, group, baseScale: 1 };
        host.closest('.bot-3d-scene')?.classList.add('is-model-loaded');
        syncThreeRobot();
      }, undefined, () => {
        host.classList.add('is-model-error');
        renderer.dispose();
      });
    } catch (_) {
      // Keep the lightweight CSS robot visible if the 3D library or WebGL is unavailable.
      host.classList.add('is-model-error');
    }
  }

  function draw() {
    const el = launcher();
    if (el) {
      disposeThreeRobot();
      el.innerHTML = `<span class="ai-widget-launcher-icon">${svg(style())}</span>`;
      updateDockSide(el, false);
      if (style() === 'classic' && !isHidden()) mountThreeRobot();
    }
    const picker = document.querySelector('[data-bot-picker]');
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
      if (dragging) { move(el, e.clientX - start.dx, e.clientY - start.dy); updateDockSide(el, false); return; }
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) { moved = true; stop(); }
    });
    const end = () => {
      if (dragging) { const box = el.getBoundingClientRect(); write('pos_v1', JSON.stringify({ left: box.left, top: box.top })); updateDockSide(el, false); triggerWave(el.dataset.dockSide); }
      dragging = false; start = null; stop();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('click', e => {
      if (moved && e.detail !== 0) { moved = false; return; }
      if (reducedMotion.matches) { window.AIWidget?.open?.(); return; }
      el.classList.remove('is-tap-jump'); void el.offsetWidth; el.classList.add('is-tap-jump');
      clearTimeout(tapTimeout);
      tapTimeout = window.setTimeout(() => { el.classList.remove('is-tap-jump'); window.AIWidget?.open?.(); }, 500);
    });
  }

  document.addEventListener('click', e => {
    const pick = e.target.closest('[data-bot-style]');
    if (!pick) return;
    write('style', pick.dataset.botStyle);
    draw();
    resetActivityForWidgetChange();
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-bot-toggle]')) return;
    write('hidden_v1', e.target.checked ? '0' : '1');
    draw();
    resetActivityForWidgetChange();
    window.AIWidget?.sync?.();
  });
  window.addEventListener('resize', place);


  // Widget #1 activity clock. It counts only visible, mounted time and never runs for the other styles.
  const WAVE_EVERY_MS = 15000;
  const GREETING_FIRST_MS = 10000;
  const GREETING_EVERY_MS = 60000;
  const GREETING_VISIBLE_MS = 2500;
  const JUMP_FIRST_MS = 50000;
  const JUMP_EVERY_MS = 55000;
  let activityInterval = null;
  let elapsedVisibleMs = 0;
  let lastActivityTick = 0;
  let greetingTimeout = null;
  let waveTimeout = null;
  let jumpTimeout = null;
  let tapTimeout = null;
  let launcherObserver = null;
  let panelObserver = null;

  function ensureGreeting(el) {
    let pill = el.querySelector('.ai-widget-greeting');
    if (!pill) {
      pill = document.createElement('span');
      pill.className = 'ai-widget-greeting';
      pill.textContent = 'Hi, here to assist you!';
      pill.setAttribute('aria-hidden', 'true');
      el.appendChild(pill);
    }
    return pill;
  }

  function isWidgetOneAvailable() {
    const el = launcher();
    const panel = document.getElementById('ai-widget-panel');
    return Boolean(el && el.isConnected && !el.hidden && !isHidden() && style() === 'classic' && (!panel || panel.hidden));
  }

  function updateDockSide(el = launcher(), waveOnChange = false) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const side = rect.left + rect.width / 2 >= window.innerWidth / 2 ? 'right' : 'left';
    const changed = el.dataset.dockSide !== side;
    el.dataset.dockSide = side;
    if (waveOnChange && changed) triggerWave(side);
  }

  function triggerWave(side = launcher()?.dataset.dockSide || 'right') {
    const el = launcher();
    if (!el || !isWidgetOneAvailable() || reducedMotion.matches) return;
    el.classList.remove('is-wave-left', 'is-wave-right');
    void el.offsetWidth;
    el.classList.add(side === 'left' ? 'is-wave-left' : 'is-wave-right');
    clearTimeout(waveTimeout);
    waveTimeout = window.setTimeout(() => el.classList.remove('is-wave-left', 'is-wave-right'), 2100);
  }

  function triggerJump() {
    const el = launcher();
    if (!el || !isWidgetOneAvailable() || reducedMotion.matches) return;
    el.classList.remove('is-joy-jump'); void el.offsetWidth; el.classList.add('is-joy-jump');
    clearTimeout(jumpTimeout); jumpTimeout = window.setTimeout(() => el.classList.remove('is-joy-jump'), 1500);
  }

  function showGreeting() {
    const el = launcher();
    if (!el || !isWidgetOneAvailable()) return;
    const pill = ensureGreeting(el);
    pill.classList.remove('is-visible');
    void pill.offsetWidth;
    pill.classList.add('is-visible');
    clearTimeout(greetingTimeout);
    greetingTimeout = window.setTimeout(() => pill.classList.remove('is-visible'), GREETING_VISIBLE_MS);
  }

  function stopActivity(reset = false) {
    clearInterval(activityInterval);
    activityInterval = null;
    clearTimeout(greetingTimeout);
    clearTimeout(waveTimeout);
    greetingTimeout = waveTimeout = null;
    const el = launcher();
    el?.classList.remove('is-wave-left', 'is-wave-right', 'is-joy-jump', 'is-tap-jump');
    el?.querySelector('.ai-widget-greeting')?.classList.remove('is-visible');
    if (reset) {
      elapsedVisibleMs = 0; lastActivityTick = 0;
      if (el) { delete el.dataset.firstWaveDone; delete el.dataset.waveCount; delete el.dataset.greetingCount; delete el.dataset.jumpCount; }
    }
  }

  function updateActivity() {
    const el = launcher();
    if (!el?.isConnected) { stopActivity(true); return; }
    if (!isWidgetOneAvailable()) { stopActivity(true); return; }
    updateDockSide(el, false);
    if (document.hidden || el.dataset.inViewport === 'false') { stopActivity(false); return; }
    if (!activityInterval) {
      lastActivityTick = Date.now();
      if (!el.dataset.firstWaveDone) {
        el.dataset.firstWaveDone = '1';
        triggerWave();
      }
      activityInterval = window.setInterval(() => {
        if (!isWidgetOneAvailable()) { stopActivity(true); return; }
        const now = Date.now();
        elapsedVisibleMs += Math.max(0, Math.min(1500, now - lastActivityTick));
        lastActivityTick = now;
        const waveCount = Math.floor(elapsedVisibleMs / WAVE_EVERY_MS);
        if (waveCount > Number(el.dataset.waveCount || 0)) {
          el.dataset.waveCount = String(waveCount);
          triggerWave();
        }
        const greetingCount = elapsedVisibleMs < GREETING_FIRST_MS ? 0 : 1 + Math.floor((elapsedVisibleMs - GREETING_FIRST_MS) / GREETING_EVERY_MS);
        if (greetingCount > Number(el.dataset.greetingCount || 0)) {
          el.dataset.greetingCount = String(greetingCount);
          triggerWave();
        }
        const jumpCount = elapsedVisibleMs < JUMP_FIRST_MS ? 0 : 1 + Math.floor((elapsedVisibleMs - JUMP_FIRST_MS) / JUMP_EVERY_MS);
        if (jumpCount > Number(el.dataset.jumpCount || 0)) {
          el.dataset.jumpCount = String(jumpCount);
          triggerJump();
        }
      }, 1000);
    }
  }

  function resetActivityForWidgetChange() {
    stopActivity(true);
    const el = launcher();
    if (el) {
      delete el.dataset.firstWaveDone;
      delete el.dataset.waveCount;
      delete el.dataset.greetingCount;
    }
    updateActivity();
  }

  let visibilityObserver = null;
  function updateAnimationVisibility() {
    const el = launcher(); if (!el) return;
    el.classList.toggle('is-paused', document.hidden || el.dataset.inViewport === 'false');
    if (document.hidden) stopActivity(false); else updateActivity();
    syncThreeRobot();
  }

  function init() {
    const el = launcher(); if (!el) return;
    if (!el.dataset.bound) { el.dataset.bound = '1'; bindHold(el); }
    draw();
    resetActivityForWidgetChange();
    if (!visibilityObserver && 'IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver(entries => {
        const entry = entries[0];
        if (entry) el.dataset.inViewport = String(entry.isIntersecting && entry.intersectionRatio > 0);
        updateAnimationVisibility();
      }, { threshold: 0.01 });
      visibilityObserver.observe(el);
    }
    if (!document.documentElement.dataset.botVisibilityBound) {
      document.documentElement.dataset.botVisibilityBound = '1';
      document.addEventListener('visibilitychange', updateAnimationVisibility, { passive: true });
      launcherObserver = new MutationObserver(() => { updateActivity(); syncThreeRobot(); });
      const launcherNode = launcher();
      if (launcherNode) launcherObserver.observe(launcherNode, { attributes: true, attributeFilter: ['hidden'] });
      const panelNode = document.getElementById('ai-widget-panel');
      if (panelNode) {
        panelObserver = new MutationObserver(() => { updateActivity(); syncThreeRobot(); });
        panelObserver.observe(panelNode, { attributes: true, attributeFilter: ['hidden'] });
      }
    }
    updateAnimationVisibility();
    window.AIWidget?.sync?.();
  }

  window.AIBot = { init, place, isHidden, refreshMascot: resetActivityForWidgetChange };
})();
