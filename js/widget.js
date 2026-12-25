// The floating robot: style choice, show/hide switch and hold-to-move.
(() => {
  const HOLD_MS = 2000;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };
  // Four different bodies, not recolours. The ids are unchanged so saved choices still apply.
  const STYLES = {
    classic: { name: 'Robot 1' },
    violet: { name: 'Robot 2' },
    mint: { name: 'Robot 3' },
    sunny: { name: 'Robot 4' }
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

  const MODEL_URLS = {
    classic: new URL('./3d-robot-toy (1).glb', document.baseURI).href,
    violet: new URL('./stone-golem-rigged 2.glb', document.baseURI).href,
    mint: new URL('./robot-rigged 3.glb', document.baseURI).href,
    sunny: new URL('./werewolf-rigged 4.glb', document.baseURI).href
  };
  const THREE_MODULE_URL = 'https://esm.sh/three@0.164.1';
  const GLTF_LOADER_URL = 'https://esm.sh/three@0.164.1/examples/jsm/loaders/GLTFLoader.js';
  // Picker previews are transparent PNG snapshots rendered from the exact GLB models above.
  const thumbnailImages = Object.create(null);
  let thumbnailRenderPromise = null;
  let pickerPreviewObserver = null;

  async function renderPickerThumbnails() {
    const picker = document.querySelector('[data-bot-picker]');
    if (!picker || thumbnailRenderPromise) return thumbnailRenderPromise;
    if (Object.keys(thumbnailImages).length === Object.keys(MODEL_URLS).length) {
      picker.querySelectorAll('.bot-preview-slot').forEach(img => {
        const id = img.closest('[data-bot-style]')?.dataset.botStyle;
        if (thumbnailImages[id]) img.src = thumbnailImages[id];
      });
      return;
    }
    thumbnailRenderPromise = (async () => {
      let renderer;
      try {
        const { THREE, GLTFLoader } = await threeLoadPromise;
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(1);
        renderer.setSize(192, 192, false);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const scene = new THREE.Scene();
        scene.add(new THREE.AmbientLight(0xffffff, 1.7));
        const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
        keyLight.position.set(2, 3, 4);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0x9cebd0, 0.75);
        fillLight.position.set(-3, 1, -2);
        scene.add(fillLight);
        const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 50);
        camera.position.set(0, 0, 2.65);
        const loader = new GLTFLoader();
        const loadModel = url => new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));

        for (const id of Object.keys(MODEL_URLS)) {
          const gltf = await loadModel(MODEL_URLS[id]);
          const model = gltf.scene;
          const bounds = new THREE.Box3().setFromObject(model);
          const size = bounds.getSize(new THREE.Vector3());
          const center = bounds.getCenter(new THREE.Vector3());
          const maxDimension = Math.max(size.x, size.y, size.z) || 1;
          const scale = 1.32 / maxDimension;
          model.scale.setScalar(scale);
          model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
          const fittedRadius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius * scale, 0.01);
          const fitDistance = (fittedRadius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.18;
          camera.position.set(0, 0, fitDistance);
          camera.lookAt(0, 0, 0);
          camera.near = Math.max(0.01, fitDistance - fittedRadius * 2);
          camera.far = fitDistance + fittedRadius * 3;
          camera.updateProjectionMatrix();
          scene.add(model);
          renderer.render(scene, camera);
          thumbnailImages[id] = renderer.domElement.toDataURL('image/png');
          picker.querySelectorAll('.bot-preview-slot').forEach(img => {
            if (img.closest('[data-bot-style]')?.dataset.botStyle === id) img.src = thumbnailImages[id];
          });
          scene.remove(model);
          model.traverse(node => {
            node.geometry?.dispose?.();
            const materials = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
            materials.forEach(material => material.dispose?.());
          });
        }
      } catch (error) {
        console.error('[AI widget] Could not render GLB picker previews:', error);
      } finally {
        renderer?.dispose();
        thumbnailRenderPromise = null;
      }
    })();
    return thumbnailRenderPromise;
  }
  let threeLoadPromise = null;
  let threeRobot = null;
  let spinEnabled = false;
  let spinFrame = 0;
  let lastFrameTime = 0;
  let idlePhase = 0;

  function disposeThreeRobot() {
    if (!threeRobot) return;
    if (spinFrame) cancelAnimationFrame(spinFrame);
    spinFrame = 0;
    lastFrameTime = 0;
    threeRobot.scene.traverse(node => {
      node.geometry?.dispose?.();
      const materials = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
      materials.forEach(material => material.dispose?.());
    });
    threeRobot.renderer.dispose();
    threeRobot.renderer.forceContextLoss?.();
    threeRobot = null;
  }

  function robotCanAnimate() {
    const bot = threeRobot;
    if (!bot || document.hidden || reducedMotion.matches || bot.dragging || isHidden()) return false;
    const panel = document.getElementById('ai-widget-panel');
    if (panel && !panel.hidden) return false;
    const el = launcher();
    return !el || el.dataset.inViewport !== 'false';
  }

  function stopRobotAnimation() {
    if (spinFrame) cancelAnimationFrame(spinFrame);
    spinFrame = 0;
    lastFrameTime = 0;
  }

  function syncRobotAnimation() {
    if (robotCanAnimate()) {
      if (!spinFrame) spinFrame = requestAnimationFrame(animateRobot);
    } else {
      stopRobotAnimation();
    }
  }

  function animateRobot(now = 0) {
    spinFrame = 0;
    if (!threeRobot || !robotCanAnimate()) return;
    const delta = Math.min(0.05, lastFrameTime ? (now - lastFrameTime) / 1000 : 0);
    lastFrameTime = now;
    const bot = threeRobot;
    // A jump is an isolated motion: freeze the GLB mixer, idle sway, spin,
    // momentum and tilt until the one-second jump has fully landed.
    if (!bot.isJumping) {
      idlePhase += delta * 0.72 * (bot.motionScale || 1);
      const idleYaw = Math.sin(idlePhase) * 0.34;
      if (spinEnabled) bot.velocity += delta * 0.75 * (bot.motionScale || 1);
      bot.pivot.rotation.y += ((bot.baseYaw || 0) + idleYaw - bot.pivot.rotation.y) * Math.min(1, delta * 1.8);
      bot.pivot.rotation.y += bot.velocity * delta;
      bot.velocity *= Math.pow(0.94, delta * 60);
      if (Math.abs(bot.velocity) < 0.0008 && !spinEnabled) bot.velocity = 0;
      bot.mixer?.update(delta);
      bot.pivot.rotation.x += (bot.targetTilt - bot.pivot.rotation.x) * Math.min(1, delta * 8);
    }
    bot.renderer.render(bot.scene, bot.camera);
    syncRobotAnimation();
  }

  async function mountThreeRobot() {
    const host = launcher()?.querySelector('.bot-3d-canvas');
    if (!host || isHidden()) { disposeThreeRobot(); return; }
    if (threeRobot?.host === host) return;
    disposeThreeRobot();
    if (!threeLoadPromise) {
      threeLoadPromise = Promise.all([import(THREE_MODULE_URL), import(GLTF_LOADER_URL)])
        .then(([THREE, loaderModule]) => ({ THREE, GLTFLoader: loaderModule.GLTFLoader }))
        .catch(error => { threeLoadPromise = null; throw error; });
    }
    let renderer = null;
    try {
      const { THREE, GLTFLoader } = await threeLoadPromise;
      if (!host.isConnected || host !== launcher()?.querySelector('.bot-3d-canvas')) return;
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(134, 150, false);
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.setAttribute('aria-hidden', 'true');
      host.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.AmbientLight(0xffffff, 1.65));
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
      keyLight.position.set(2, 3, 4);
      scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0x9cebd0, 0.8);
      fillLight.position.set(-3, 1, -2);
      scene.add(fillLight);
      const camera = new THREE.PerspectiveCamera(43, 134 / 150, .1, 50);
      camera.position.set(0, 0, 2.65);
      const pivot = new THREE.Group();
      scene.add(pivot);
      new GLTFLoader().load(MODEL_URLS[style()] || MODEL_URLS.classic, gltf => {
        if (!host.isConnected || host !== launcher()?.querySelector('.bot-3d-canvas')) {
          gltf.scene.traverse(node => { node.geometry?.dispose?.(); const mats = Array.isArray(node.material) ? node.material : [node.material].filter(Boolean); mats.forEach(mat => mat.dispose?.()); });
          renderer.dispose();
          return;
        }
        const model = gltf.scene;
        // Keep the original skinned materials and rig intact for GLB animation playback.
        model.traverse(node => {
          if (!node.isMesh) return;
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach(material => { material.side = THREE.DoubleSide; });
        });
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const maxDimension = Math.max(size.x, size.y, size.z) || 1;
        const scale = 1.32 / maxDimension;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        pivot.add(model);
        const mixer = new THREE.AnimationMixer(model);
        const clips = gltf.animations || [];
        const walkClip = clips.find(clip => /walk|walking|locomotion|run/i.test(clip.name || '')) || clips[0];
        const motionScale = ['violet', 'mint', 'sunny'].includes(style()) ? 0.6 : 1;
        const walkAction = walkClip ? mixer.clipAction(walkClip).setEffectiveTimeScale(motionScale).reset().play() : null;
        if (!walkClip) console.warn('[AI widget] Selected robot GLB has no embedded animation clip.');
        threeRobot = { host, renderer, scene, camera, pivot, mixer, walkAction, motionScale, velocity: 0, dragging: false, targetTilt: 0, baseYaw: 0, jumpTimer: 0 };
        renderer.render(scene, camera);
        lastFrameTime = 0;
        syncRobotAnimation();
      }, undefined, error => {
        console.error('[AI widget] Robot model failed to load:', error);
        host.classList.add('is-model-error');
        renderer?.dispose();
      });
    } catch (error) {
      console.error('[AI widget] 3D renderer could not start:', error);
      host.classList.add('is-model-error');
      renderer?.dispose();
    }
  }


  function draw() {
    const el = launcher();
    if (el) {
      disposeThreeRobot();
      el.innerHTML = '<span class="ai-widget-launcher-icon" aria-hidden="true"><span class="bot-3d-scene"><span class="bot-3d-shadow"></span><span class="bot-3d-canvas" aria-hidden="true"></span></span></span>';
      updateDockSide(el, false);
      if (!isHidden()) mountThreeRobot();
    }
    const picker = document.querySelector('[data-bot-picker]');
    if (picker && !picker.dataset.previewProtectionBound) {
      picker.dataset.previewProtectionBound = 'true';
      picker.addEventListener('contextmenu', event => { if (event.target.closest('.bot-preview-slot')) event.preventDefault(); });
      picker.addEventListener('dragstart', event => { if (event.target.closest('.bot-preview-slot')) event.preventDefault(); });
    }
    if (picker && !picker.children.length) picker.innerHTML = Object.entries(STYLES).map(([id, s]) =>
      `<button type="button" role="radio" aria-checked="${id === style()}" data-bot-style="${id}"><img class="bot-preview-slot" alt="${s.name} 3D model preview" loading="lazy" decoding="async" draggable="false"><span>${s.name}</span></button>`).join('');
    picker?.querySelectorAll('[data-bot-style]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.botStyle === style())));
    // Picker previews are intentionally deferred until the More menu is opened and
    // the picker is actually visible. Never download every large GLB during app startup.
    if (picker && !picker.dataset.previewObserverBound) {
      picker.dataset.previewObserverBound = 'true';
      const startPickerPreviews = () => {
        if (pickerPreviewObserver) {
          pickerPreviewObserver.disconnect();
          pickerPreviewObserver = null;
        }
        if (!threeLoadPromise) threeLoadPromise = Promise.all([import(THREE_MODULE_URL), import(GLTF_LOADER_URL)])
          .then(([THREE, loaderModule]) => ({ THREE, GLTFLoader: loaderModule.GLTFLoader }))
          .catch(error => { threeLoadPromise = null; throw error; });
        renderPickerThumbnails();
      };
      if ('IntersectionObserver' in window) {
        pickerPreviewObserver = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) startPickerPreviews();
        }, { rootMargin: '80px' });
        pickerPreviewObserver.observe(picker);
      } else {
        picker.addEventListener('focusin', startPickerPreviews, { once: true });
        picker.addEventListener('pointerdown', startPickerPreviews, { once: true });
      }
    }
    picker?.querySelectorAll('.bot-preview-slot').forEach(img => {
      const id = img.closest('[data-bot-style]')?.dataset.botStyle;
      if (thumbnailImages[id]) img.src = thumbnailImages[id];
    });
    const toggle = document.querySelector('[data-bot-toggle]');
    if (toggle) toggle.checked = !isHidden();
  }

  let giggleTimer = 0, giggleObserver = null, giggleLifecycleBound = false;
  function stopGiggle() { clearTimeout(giggleTimer); giggleTimer = 0; launcher()?.classList.remove('is-giggling'); }
  function scheduleGiggle() {
    clearTimeout(giggleTimer); giggleTimer = 0;
    const el=launcher(), panel=document.getElementById('ai-widget-panel');
    if (!el || isHidden() || document.hidden || reducedMotion.matches || el.classList.contains('is-tap-jump') || (panel && !panel.hidden)) return;
    giggleTimer=window.setTimeout(() => {
      if (document.hidden || reducedMotion.matches || el.classList.contains('is-tap-jump') || (panel && !panel.hidden) || !el.isConnected) return scheduleGiggle();
      el.classList.remove('is-giggling'); void el.offsetWidth; el.classList.add('is-giggling');
      window.setTimeout(()=>el.classList.remove('is-giggling'),1100);
      giggleTimer=window.setTimeout(()=>{ giggleTimer=0; scheduleGiggle(); },15000);
    },15000);
  }
  function bindGiggleLifecycle() {
    const panel=document.getElementById('ai-widget-panel');
    if (panel && !giggleObserver) {
      giggleObserver=new MutationObserver(() => { scheduleGiggle(); syncRobotAnimation(); });
      giggleObserver.observe(panel,{attributes:true,attributeFilter:['hidden']});
    }
    if (!giggleLifecycleBound) {
      document.addEventListener('visibilitychange',scheduleGiggle);
      reducedMotion.addEventListener?.('change', () => { scheduleGiggle(); syncRobotAnimation(); });
      giggleLifecycleBound=true;
    }
    scheduleGiggle();
  }

  function bindHold(el) {
    let holdTimer = null, movingLauncher = false, orbiting = false, suppressClick = false;
    let start = null, scrim = null, lastX = 0, lastY = 0, lastMoveAt = 0;
    const showScrim = () => {
      scrim = document.createElement('div');
      scrim.className = 'bot-scrim';
      document.body.appendChild(scrim);
      document.body.classList.add('is-moving-bot');
    };
    const clearHold = () => { clearTimeout(holdTimer); el.classList.remove('is-arming-move'); };
    const finish = () => {
      clearHold();
      if (movingLauncher) {
        const box = el.getBoundingClientRect();
        write('pos_v1', JSON.stringify({ left: box.left, top: box.top }));
      }
      if (threeRobot) threeRobot.dragging = false;
      syncRobotAnimation();
      scrim?.remove(); scrim = null;
      document.body.classList.remove('is-moving-bot');
      movingLauncher = false; orbiting = false; start = null;
      el.classList.remove('is-dragging');
      if (suppressClick) window.setTimeout(() => { suppressClick = false; }, 0);
    };
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start = { x:e.clientX, y:e.clientY, left:el.getBoundingClientRect().left, top:el.getBoundingClientRect().top };
      lastX=e.clientX; lastY=e.clientY; lastMoveAt=performance.now();
      movingLauncher=false; orbiting=false; suppressClick=false;
      el.classList.add('is-arming-move');
      holdTimer = window.setTimeout(() => {
        if (!start || orbiting) return;
        movingLauncher=true; suppressClick=true;
        el.classList.replace('is-arming-move','is-dragging');
        showScrim();
        try { navigator.vibrate?.(25); } catch (_) {}
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }, HOLD_MS);
    });
    el.addEventListener('pointermove', e => {
      if (!start) return;
      const dx=e.clientX-start.x, dy=e.clientY-start.y;
      if (!movingLauncher && Math.hypot(dx,dy)>7) {
        clearHold();
        orbiting=true; suppressClick=true;
        if (threeRobot) threeRobot.dragging=true;
        el.classList.add('is-orbiting');
      }
      if (movingLauncher) {
        move(el,e.clientX-(start.x-start.left),e.clientY-(start.y-start.top));
        updateDockSide(el);
      } else if (orbiting && threeRobot) {
        const now=performance.now(), dt=Math.max(8,now-lastMoveAt);
        const deltaX=e.clientX-lastX, deltaY=e.clientY-lastY;
        threeRobot.pivot.rotation.y += deltaX*0.012;
        threeRobot.targetTilt=Math.max(-0.38,Math.min(0.38,threeRobot.targetTilt+deltaY*0.004));
        threeRobot.velocity=(deltaX*0.012)/(dt/16.67);
        threeRobot.renderer.render(threeRobot.scene,threeRobot.camera);
        lastX=e.clientX; lastY=e.clientY; lastMoveAt=now;
      }
    });
    const end = () => {
      if (!start) return;
      if (movingLauncher || orbiting) finish();
      else { clearHold(); start=null; }
    };
    el.addEventListener('pointerup',end);
    el.addEventListener('pointercancel',end);
    el.addEventListener('lostpointercapture',end);
    el.addEventListener('click',e => {
      if (suppressClick || orbiting || movingLauncher) { e.preventDefault(); e.stopPropagation(); suppressClick=false; return; }
      stopGiggle();
      el.classList.remove('is-tap-jump');
      void el.offsetWidth;
      const jumpingBot = threeRobot;
      if (jumpingBot) {
        window.clearTimeout(jumpingBot.jumpTimer);
        jumpingBot.isJumping = true;
        jumpingBot.velocity = 0;
        if (jumpingBot.walkAction) jumpingBot.walkAction.paused = true;
        jumpingBot.jumpTimer = window.setTimeout(() => {
          if (threeRobot === jumpingBot) {
            jumpingBot.isJumping = false;
            if (jumpingBot.walkAction) {
              jumpingBot.walkAction.paused = false;
              jumpingBot.walkAction.setEffectiveTimeScale(jumpingBot.motionScale);
            }
          }
          jumpingBot.jumpTimer = 0;
        }, 1000);
      }
      el.classList.add('is-tap-jump');
      window.setTimeout(() => {
        el.classList.remove('is-tap-jump');
        scheduleGiggle();
      }, 1000);
      window.AIWidget?.open?.();
    });
    el.addEventListener('keydown',e => {
      if (e.key.toLowerCase()==='s' && !e.repeat) {
        spinEnabled=!spinEnabled;
        el.setAttribute('aria-label',spinEnabled?'Open AI assistant (auto-spin on)':'Open AI assistant (auto-spin off)');
      }
    });
    el.title='Drag to rotate · Hold 2 seconds to move · Press S to toggle spin';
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


  function updateDockSide(el = launcher()) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.dataset.dockSide = rect.left + rect.width / 2 >= window.innerWidth / 2 ? 'right' : 'left';
  }

  function stopActivity() {}

  function updateActivity() {
    const el = launcher();
    if (el?.isConnected) updateDockSide(el);
  }

  function resetActivityForWidgetChange() {
    updateActivity();
  }

  let visibilityObserver = null;
  function updateAnimationVisibility() {
    const el = launcher(); if (!el) return;
    updateActivity();
    syncRobotAnimation();
  }

  function init() {
    const el = launcher(); if (!el) return;
    if (!el.dataset.bound) { el.dataset.bound = '1'; bindHold(el); }
    draw();
    resetActivityForWidgetChange();
    bindGiggleLifecycle();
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
      document.addEventListener('visibilitychange', () => { if (document.hidden && threeRobot) { threeRobot.velocity=0; } updateAnimationVisibility(); }, { passive: true });
      launcherObserver = new MutationObserver(() => { updateActivity(); syncRobotAnimation(); });
      const launcherNode = launcher();
      if (launcherNode) launcherObserver.observe(launcherNode, { attributes: true, attributeFilter: ['hidden'] });
      const panelNode = document.getElementById('ai-widget-panel');
      if (panelNode) {
        panelObserver = new MutationObserver(() => { updateActivity(); syncRobotAnimation(); });
        panelObserver.observe(panelNode, { attributes: true, attributeFilter: ['hidden'] });
      }
    }
    updateAnimationVisibility();
    window.AIWidget?.sync?.();
  }

  window.AIBot = { init, place, isHidden, refreshMascot: resetActivityForWidgetChange };
})();
