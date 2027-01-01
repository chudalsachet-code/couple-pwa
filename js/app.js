(() => {
  const $ = (id) => document.getElementById(id);
  const TABS = ['home', 'roster', 'pay', 'shopping', 'expenses', 'history', 'reminders', 'admin'];
  let currentTab = 'home';
  const AI_WIDGET_STORAGE = 'couple_pwa_ai_widget_state';
  let savedWidgetState = {};
  try { savedWidgetState = JSON.parse(localStorage.getItem(AI_WIDGET_STORAGE) || '{}') || {}; } catch (_) {}
  const aiWidgetState = { open: savedWidgetState.open === true, minimized: savedWidgetState.minimized !== false, closed: savedWidgetState.closed === true };
  let aiScrollY = 0;

  function setAIPageLock(locked) {
    if (locked === document.body.classList.contains('ai-page-locked')) return;
    if (locked) {
      aiScrollY = window.PageScroll.y();
      if (!window.PageScroll.scroller()) { document.body.style.position = 'fixed'; document.body.style.top = `-${aiScrollY}px`; }
      document.body.style.width = '100%';
      document.body.classList.add('ai-page-locked');
    } else {
      document.body.classList.remove('ai-page-locked');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.PageScroll.to(aiScrollY);
    }
  }

  let aiVvFrame = 0, aiVvLast = '', aiVvBaseline = 0, aiVvWidth = 0;
  function syncAIVisualViewport() {
    if (aiVvFrame) return;
    aiVvFrame = requestAnimationFrame(() => {
      aiVvFrame = 0;
      const viewport = window.visualViewport;
      const height = viewport?.height || window.innerHeight || document.documentElement.clientHeight;
      const top = viewport?.offsetTop || 0;
      const zoomed = (viewport?.scale || 1) > 1.01;
      // v265: innerHeight shrinks with the keyboard (resizes-content),
      // so measure the inset against a remembered no-keyboard baseline
      // (same rule as ui.js) or the chat/sheets sink behind the keys.
      const width = window.innerWidth || 0;
      if (width && aiVvWidth && Math.abs(width - aiVvWidth) > 2) aiVvBaseline = 0;
      if (width) aiVvWidth = width;
      const visualBottom = top + height;
      const focused = document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');
      if (!zoomed && (!focused || visualBottom >= aiVvBaseline - 2)) {
        aiVvBaseline = Math.max(aiVvBaseline, visualBottom, window.innerHeight || 0);
      } else if (!aiVvBaseline) aiVvBaseline = Math.max(visualBottom, window.innerHeight || 0);
      const keyboard = viewport && !zoomed ? Math.max(0, Math.round(aiVvBaseline - visualBottom)) : 0;
      const next = `${Math.round(height)}|${Math.round(zoomed ? 0 : top)}|${Math.round(keyboard)}`;
      if (next === aiVvLast) return;
      aiVvLast = next;
      const [h, t, k] = next.split('|');
      const style = document.documentElement.style;
      style.setProperty('--ai-visual-height', `${h}px`);
      style.setProperty('--ai-visual-top', `${t}px`);
      style.setProperty('--ai-keyboard-inset', `${k}px`);
    });
  }
  syncAIVisualViewport();
  window.visualViewport?.addEventListener('resize', syncAIVisualViewport, { passive: true });
  window.visualViewport?.addEventListener('scroll', syncAIVisualViewport, { passive: true });
  window.addEventListener('resize', syncAIVisualViewport, { passive: true });

  function syncAIWidget() {
    const panel = $('ai-widget-panel');
    const launcher = $('ai-widget-launcher');
    const off = Boolean(window.AIBot?.isHidden?.()); // only hides the floating robot, never the assistant itself
    if (panel && aiWidgetState.open) { panel.hidden = false; panel.classList.remove('spatial-closing'); }
    else if (panel && !panel.hidden && window.UI?.spatialClose && !panel.classList.contains('spatial-closing')) {
      window.UI.spatialClose(panel, () => { if (!aiWidgetState.open) { panel.hidden = true; panel.classList.remove('spatial-closing'); } });
    } else if (panel) panel.hidden = !aiWidgetState.open;
    if (launcher) {
      launcher.hidden = aiWidgetState.open; launcher.classList.toggle('is-robot-off', off);
      launcher.setAttribute('aria-expanded', String(aiWidgetState.open));
      window.AIBot?.place?.();
    }
    $('ai-widget-root')?.classList.toggle('is-open', aiWidgetState.open);
    if (!aiWidgetState.open) setAIPage(false);
    setAIPageLock(aiWidgetState.open);
    $('ai-widget-root')?.classList.toggle('is-minimized', aiWidgetState.minimized);
    window.AIView?.setWidgetState?.(aiWidgetState.open, aiWidgetState.closed);
    try { localStorage.setItem(AI_WIDGET_STORAGE, JSON.stringify(aiWidgetState)); } catch (_) {}
  }

  // The same assistant, shown as a full page when opened from the menu.
  function setAIPage(on) {
    $('ai-widget-root')?.classList.toggle('is-page', on);
    const back = $('ai-widget-minimize');
    if (back) {
      back.textContent = on ? '✕' : '−';
      back.setAttribute('aria-label', on ? 'Close AI page' : 'Minimize assistant');
    }
  }

  window.AIWidget = {
    sync: syncAIWidget,
    openPage() {
      setAIPage(true);
      window.AIView?.setMode?.('ai');
      this.open();
    },
    open() {
      aiWidgetState.open = true;
      aiWidgetState.minimized = false;
      aiWidgetState.closed = false;
      syncAIWidget();
      window.AIView?.renderWidget?.();
    },
    minimize() {
      aiWidgetState.open = false;
      aiWidgetState.minimized = true;
      aiWidgetState.closed = true;
      syncAIWidget();
    },
    close() { this.minimize(); }
  };

  let pendingHouseholdDeepLink = null;
  async function applyHouseholdDeepLink(detail) {
    const payload = detail?.payload || detail || {};
    if (payload.targetTab !== 'household' && payload.notificationType !== 'household_chat') return false;
    pendingHouseholdDeepLink = {
      targetTab: 'household',
      messageId: payload.messageId ? String(payload.messageId) : null,
      threadId: payload.threadId ? String(payload.threadId) : null
    };
    const ai = window.AIView;
    if (!ai?.openHouseholdMessage) return false;
    const pending = pendingHouseholdDeepLink;
    pendingHouseholdDeepLink = null;
    window.AIWidget?.open?.();
    await ai.openHouseholdMessage(pending.messageId, pending.threadId);
    return true;
  }

  window.openHouseholdChatFromPush = (detail) => applyHouseholdDeepLink(detail);
  window.addEventListener('couple-pwa:household-chat-deeplink', (event) => {
    applyHouseholdDeepLink(event.detail).catch((error) => console.warn('Could not open household chat from notification:', error));
  });

  const TAB_TITLES = {
    admin: 'Admin',
    home: 'Today',
    roster: 'Roster',
    pay: 'Pay',
    shopping: 'Shop',
    expenses: 'Bills',
    history: 'History',
    reminders: 'Alerts',
  };

  function hydrateIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach((el) => {
      const name = el.dataset.icon;
      if (!el.dataset.iconDone && window.UIIcons?.[name]) {
        el.innerHTML = window.UIIcons[name]();
        el.dataset.iconDone = '1';
      }
    });
  }

  // ---- Refresh: re-pull shared settings, reload the active page from Supabase, show clear feedback ----
  let refreshing = false;
  let lastDataAt = 0; // last successful data render; auto-refresh skips fresh data
  const dataFresh = () => Date.now() - lastDataAt < 60000;
  function setSyncPill(text, cls = '') {
    const pill = $('sync-status');
    if (!pill) return;
    if(pill.textContent!==text)pill.textContent=text;
    pill.classList.remove('is-error', 'is-busy');
    if (cls) pill.classList.add(cls);
  }

  // #sync-status reads Synced, Syncing · N queued, or Offline · N queued.
  let liveDown = false;
  let pendingWrites = 0;
  function showSyncState() {
    if (!window.DB?.isConfigured) return setSyncPill('Local mode');
    const waiting = pendingWrites ? ` · ${pendingWrites} queued` : '';
    if (navigator.onLine === false || liveDown) return setSyncPill(`Offline${waiting}`, 'is-error');
    setSyncPill('Synced',''); // silent background sync
  }
  let onHouseholdChange = null;
  window.addEventListener('household:changed', (e) => onHouseholdChange?.(e.detail.table));
  window.addEventListener('sync:pending', (e) => { pendingWrites = e.detail.count; showSyncState(); });

  async function refreshCurrent({ silent = false } = {}) {
    if (refreshing) return;
    if (silent && dataFresh()) return; // nothing to gain: page stays exactly as-is
    refreshing = true;
    const keepY = window.PageScroll.y();
    const btn = $('refresh-btn');
    if (!silent) {
      btn?.classList.add('is-spinning');
      if (btn) btn.disabled = true;
      /* silent */
    }
    const active = currentTab || 'roster';
    document.documentElement.dataset.refreshing = '1';
    try {
      await Promise.race([window.DB.pullSettings(), new Promise((_,rej)=>setTimeout(()=>rej(new Error('Sync timed out')),8000))]);
      if (active === 'roster' && window.RosterView?.refresh) {
        await window.RosterView.refresh();
        await renderAdminApprovals();
      } else {
        await renderTab(active, { refresh: true });
      }
      lastDataAt = Date.now();
      if (Math.abs(window.PageScroll.y() - keepY) > 1) window.PageScroll.to(keepY);
      showSyncState();
    } catch (err) {
      console.error('Refresh failed:', err);
      setSyncPill('Offline', 'is-error');
      if (!silent) showToast(err?.message || 'Could not refresh. Check your connection and try again.', true);
    } finally {
      delete document.documentElement.dataset.refreshing;
      refreshing = false; showSyncState();
      if (!silent) {
        btn?.classList.remove('is-spinning');
        if (btn) btn.disabled = false;
      }
    }
  }

  function showToast(message, isError = false) {
    document.querySelector('.app-toast')?.remove();
    const t = document.createElement('div');
    t.className = `app-toast${isError ? ' is-error' : ''}`;
    t.setAttribute('role', 'status');
    t.textContent = message;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('is-leaving'), 3200);
    setTimeout(() => t.remove(), 3600);
  }

  // True when the open page holds input that a redraw would throw away.
  function hasUnsavedInput() {
    const view = document.querySelector('.tab-view:not(.hidden)');
    if (!view) return false;
    if (view.querySelector('.edit-shift-form')) return true;
    return [...view.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea')]
      .some((el) => el.value !== el.defaultValue);
  }

  function setHeaderDate() {
    if ($('header-date')) $('header-date').textContent = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function syncHouseholdLayout() {
    const isMultiMember = Number(window.DB?.currentHouseholdMemberCount || 1) > 1;
    const householdMode = document.querySelector('#ai-mode-switch [data-ai-mode="household"]');
    if (householdMode) householdMode.hidden = !isMultiMember;
    if (!isMultiMember && window.AIView?.setMode) window.AIView.setMode('ai');
    document.querySelector('#ai-mode-switch')?.setAttribute('aria-label', isMultiMember ? 'Choose conversation' : 'AI assistant');
  }

  function setLoggedIn(loggedIn) {
    document.getElementById('boot-splash')?.remove();
    delete document.documentElement.dataset.booting;
    $('auth-screen')?.classList.toggle('hidden', loggedIn);
    $('app-screen')?.classList.toggle('hidden', !loggedIn);
  }

  window.AppNav = { go: (tab) => switchTab(tab), get current() { return currentTab; } };
  async function switchTab(tab) {
    try { await switchTabInner(tab); } catch (err) {
      console.error('Could not open tab:', err);
      showToast(err?.message || 'Could not load this page.', true);
    }
  }

  let switchSeq = 0;
  let bootedTab = false;
  async function switchTabInner(tab) {
    const safeTab = TABS.includes(tab) ? tab : 'roster';
    // v242: tapping any tab (incl. re-tapping the active one) goes to top.
    if (bootedTab && safeTab === currentTab && !$('view-' + safeTab)?.classList.contains('hidden')) {
      window.UI?.closeAllSheets?.(); window.AIWidget?.close?.();
      window.PageScroll.to(0, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
      return;
    }
    const seq = ++switchSeq;
    // Nothing floats across a tab switch: sheets, More menu, AI chat and
    // the keyboard all close first, so pages never overlap or ghost.
    window.UI?.closeAllSheets?.();
    window.AIWidget?.close?.();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    currentTab = safeTab;
    window.PageScroll.to(0); // v242 top, no ghost
    setHeaderDate();
    try { localStorage.setItem('couple_pwa_active_tab', safeTab); } catch (_) {}

    TABS.forEach((name) => {
      $(`view-${name}`)?.classList.toggle('hidden', name !== safeTab);
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      const active = btn.dataset.tab === safeTab;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
    });

    if ($('header-title')) {
      $('header-title').textContent = TAB_TITLES[safeTab] || 'Roster';
    }

    // Let the nav pill's first frames paint before the heavy view render
    // blocks the main thread (the pill itself travels on the compositor).
    // Rapid taps: only the latest switch renders.
    if (window.UI?.pillAnimating?.()) {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (seq !== switchSeq) return;
    }
    // v228 perf: bouncing between tabs refetched everything every time.
    // A tab rendered <15s ago with no write/realtime change since is
    // already fresh — show it instantly, skip the network render.
    if (!(tabRenderedAt[safeTab] && Date.now() - tabRenderedAt[safeTab] < 15000 && tabRenderedGen[safeTab] === dataGen)) {
      await renderTab(safeTab);
    }
    if(seq!==switchSeq) return; TABS.forEach(n=>$(`view-${n}`)?.classList.toggle('hidden',n!==safeTab)); bootedTab = true;
    const tv=$('view-'+safeTab); if(tv)tv.scrollTop=0; if (window.PageScroll.y() > 1) window.PageScroll.to(0);
    window.UI?.syncLock();
  }

  // Fill the quick-add form with shared text. Nothing is saved until the person taps Add.
  async function prefillShared({ target, text }) {
    if (target === 'roster') { window.RosterView?.openAdd?.(); await window.RosterView?.render?.(); }
    const input = $(target === 'roster' ? 'shift-company' : 'shop-input');
    if (!input) return;
    input.value = text.slice(0, 120);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const tabRenderedAt = {}; const tabRenderedGen={}; const tabRenderSeq={}; let dataGen=0; const bumpDataGen=()=>{dataGen++;};
  window.addEventListener('db:write', bumpDataGen);
  window.addEventListener('household:changed', bumpDataGen);
  async function renderTab(safeTab, { refresh = false } = {}) { const gen=dataGen; const seq=(tabRenderSeq[safeTab]=(tabRenderSeq[safeTab]||0)+1);
    if (refresh) document.documentElement.dataset.refreshing = '1';
    try { await Promise.race([renderTabInner(safeTab), new Promise((_,rej)=>setTimeout(()=>rej(new Error('Page load timed out')),10000))]); if(seq===tabRenderSeq[safeTab]){ tabRenderedAt[safeTab]=Date.now(); tabRenderedGen[safeTab]=gen; if(gen===dataGen) lastDataAt=Date.now(); } }
    finally { if (refresh) delete document.documentElement.dataset.refreshing; }
  }
  async function renderTabInner(safeTab) {
    $('app-announcement')?.classList.toggle('hidden', safeTab !== 'home');
    if (safeTab === 'admin' && window.AdminView) await window.AdminView.render();
    if (safeTab === 'home' && window.HomeView) await window.HomeView.render();
    if (safeTab === 'roster' && window.RosterView) { await window.RosterView.render(); await renderAdminApprovals(); }
    if (safeTab === 'pay' && window.PayView) await window.PayView.render();
    if (safeTab === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
    if (safeTab === 'expenses' && window.ExpensesView) await window.ExpensesView.render();
    if (safeTab === 'history' && window.HistoryView) await window.HistoryView.render();
    if (safeTab === 'reminders' && window.RemindersView) await window.RemindersView.render();
  }

  let approvalsSeq = 0;
  async function renderAdminApprovals() {
    const root = $('view-roster');
    if (!root || !window.DB?.isHouseholdAdmin) return;
    const seq = ++approvalsSeq;
    root.querySelector('.admin-approval-card')?.remove();
    if (!await window.DB.isHouseholdAdmin()) return;
    let requests = [];
    try { requests = await window.DB.listSignupRequests(); } catch (err) { console.warn(err); return; }
    if (seq !== approvalsSeq || !requests.length) return;
    root.querySelector('.admin-approval-card')?.remove();
    const card = document.createElement('section');
    card.className = 'card admin-approval-card';
    card.innerHTML = `<h3>New household account requests <span>${requests.length}</span></h3><p>Approve a request to create a separate, private household. It will not connect to your household data.</p>${requests.map((r) => `<article class="admin-request-row"><div><strong>${String(r.display_name || 'New member').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</strong><small>${String(r.email || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</small><small>${String(r.household_name || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</small></div><div><button type="button" class="btn-primary" data-approve-user="${String(r.user_id || '').replace(/[^a-zA-Z0-9-]/g, '')}">Approve</button><button type="button" class="btn-ghost" data-reject-user="${String(r.user_id || '').replace(/[^a-zA-Z0-9-]/g, '')}">Decline</button></div></article>`).join('')}`;
    root.prepend(card);
    card.querySelectorAll('[data-approve-user],[data-reject-user]').forEach((btn) => btn.addEventListener('click', async () => {
      btn.disabled = true;
      const id = btn.dataset.approveUser || btn.dataset.rejectUser;
      try {
        await window.DB.reviewSignupRequest(id, btn.dataset.approveUser ? 'approved' : 'rejected');
        await renderAdminApprovals();
      } catch (err) {
        window.UI.notify(err.message);
        btn.disabled = false;
      }
    }));
  }

  let bootPromise = null;
  let swStarted = false; // once per page, however many times someone signs in
  function bootApp() {
    if (!bootPromise) bootPromise = bootAppOnce().finally(() => { bootPromise = null; });
    return bootPromise;
  }
  async function bootAppOnce() {
    hydrateIcons();
    document.querySelectorAll('[data-app-version]').forEach(el => { el.textContent = 'Version ' + (window.APP_VERSION || ''); });
    // Runs beside the boot, not before it: on a slow link registration can take
    // seconds, and the app must not wait on it to appear.
    if ('serviceWorker' in navigator && !swStarted) (async () => {
      swStarted = true;
      const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker timed out')), ms))]);
      let reloadAfterUpdate = false;
      let updateRegistration = null;
      const bootAt = Date.now();
      const reloadOnce = () => {
        if (!reloadAfterUpdate) return;
        reloadAfterUpdate = false;
        window.location.reload();
      };
      // Never yank the page away mid-edit: an open sheet or a focused field
      // means the banner waits for a tap instead of auto-applying.
      const userBusy = () => {
        const a = document.activeElement;
        if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
        return Boolean(document.querySelector('.form-sheet.is-open, .ui-sheet-backdrop, .time-modal-backdrop, .edit-shift-form'));
      };
      // Loop guard: auto-apply at most once per two minutes. If a reload
      // somehow lands back on a waiting worker, the banner takes over
      // instead of reloading forever.
      const autoApplyAllowed = () => {
        try {
          const last = Number(sessionStorage.getItem('pwa-auto-update-at') || 0);
          if (Date.now() - last < 120000) return false;
          sessionStorage.setItem('pwa-auto-update-at', String(Date.now()));
        } catch (_) { /* private mode: still apply, controllerchange reloads once */ }
        return true;
      };
      const applyUpdate = registration => {
        reloadAfterUpdate = true;
        const waiting = registration?.waiting;
        if (waiting) {
          waiting.postMessage({ type: 'SKIP_WAITING' });
          // Fallback: if controllerchange never fires (iOS Safari can
          // drop it, or the worker already activated), reload anyway.
          setTimeout(reloadOnce, 3000);
        } else {
          reloadOnce();
        }
      };
      const showPwaUpdate = registration => {
        if (!registration?.waiting || !navigator.serviceWorker.controller) return;
        updateRegistration = registration;
        let banner = $('pwa-update-banner');
        if (!banner) {
          banner = document.createElement('div');
          banner.id = 'pwa-update-banner';
          banner.setAttribute('role', 'status');
          banner.innerHTML = '<span>A new version of Our Roster is ready.</span><button type="button">Update now</button>';
          document.body.appendChild(banner);
          banner.querySelector('button').addEventListener('click', () => {
            const btn = banner.querySelector('button');
            if (btn.disabled) return;
            btn.disabled = true;
            btn.textContent = 'Updating…';
            applyUpdate(updateRegistration);
          });
        }
      };
      // Auto-apply when the person is not mid-task: just opened the app
      // (close-reopen), or returning after time away. Mid-session discoveries
      // while they are using the app still get the tap-to-update banner.
      const maybeAutoApply = (registration, reason) => {
        if (!registration?.waiting || !navigator.serviceWorker.controller) return false;
        const freshOpen = reason === 'boot' && Date.now() - bootAt < 60000;
        if ((freshOpen || reason === 'foreground') && !userBusy() && autoApplyAllowed()) {
          applyUpdate(registration);
          return true;
        }
        showPwaUpdate(registration);
        return false;
      };
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce);
      try {
        // updateViaCache 'none': the update check always fetches sw.js fresh
        // instead of trusting the HTTP cache, so a new version is seen on
        // the very next open rather than up to ten minutes later.
        const registration = await withTimeout(navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }), 5000);
        await withTimeout(navigator.serviceWorker.ready, 5000);
        maybeAutoApply(registration, 'boot');
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          installing?.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) maybeAutoApply(registration, 'boot');
          });
        });
        registration.update().then(() => maybeAutoApply(registration, 'boot')).catch(err => console.warn('PWA update check failed:', err));
        let lastUpdateCheck = Date.now();
        let hiddenAt = 0;
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) { hiddenAt = Date.now(); return; }
          const awayMs = hiddenAt ? Date.now() - hiddenAt : 0;
          hiddenAt = 0;
          if (Date.now() - lastUpdateCheck < 60000 && awayMs < 120000) return;
          lastUpdateCheck = Date.now();
          registration.update()
            .then(() => maybeAutoApply(registration, awayMs >= 120000 ? 'foreground' : 'banner'))
            .catch(() => {});
        });
      } catch (err) {
        console.warn('Service worker registration failed:', err);
      }
    })();
    try { await window.DB?.pullSettings?.(); } catch (err) { console.warn('Settings sync failed:', err); }
    syncHouseholdLayout();
    setLoggedIn(true);
    // The app is usable from here on: remember where the person is, so the rest
    // of boot never pulls them back off a tab they have already tapped.
    const seqAtBoot = switchSeq;
    // Not awaited: reading the notification status can take several seconds.
    Promise.resolve(window.PushNotifications?.init?.()).catch((err) => console.warn('Notification setup failed:', err));
    window.AIView?.renderWidget?.();
    window.AIBot?.init?.();
    window.AIView?.startReminderChecks?.();
    showSyncState();
    setHeaderDate();
    const TAB_TABLES = {
      home: ['shifts', 'settings', 'reminders', 'shopping', 'expenses', 'recurring'],
      roster: ['shifts', 'settings'],
      pay: ['shifts', 'settings'],
      shopping: ['shopping'],
      expenses: ['expenses', 'recurring', 'settings'],
      history: ['history'],
      reminders: ['reminders']
    };
    const pendingTables = new Set();
    let realtimeTimer = null;
    const userIsEditing = () => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('.tab-view')) return true;
      return hasUnsavedInput() || Boolean(document.querySelector('.time-modal-backdrop, .roster-toast-backdrop, .form-sheet.is-open, .edit-shift-form, .ui-sheet-backdrop'));
    };
    const flushRealtime = async () => {
      realtimeTimer = null;
      if (!pendingTables.size) return;
      if (userIsEditing()) { realtimeTimer = setTimeout(flushRealtime, 4000); return; }
      const tables = [...pendingTables];
      pendingTables.clear();
      try {
        if (tables.includes('settings')) await Promise.race([window.DB.pullSettings(), new Promise((_,rej)=>setTimeout(()=>rej(new Error('Sync timed out')),8000))]);
        if (tables.some((t) => (TAB_TABLES[currentTab] || []).includes(t))) { const y = window.PageScroll.y(); await renderTab(currentTab, { refresh: true }); if (Math.abs(window.PageScroll.y() - y) > 1) window.PageScroll.to(y); }
      } catch (err) {
        console.warn('Live update failed:', err);
      }
    };
    // One listener for the life of the page, so signing in again does not stack handlers.
    onHouseholdChange = (table) => {
      pendingTables.add(table);
      if (!realtimeTimer) realtimeTimer = setTimeout(flushRealtime, 800); // coalesce bursts into one silent update
    };
    // Phones drop the live connection whenever the app is in the background, and it reconnects by itself.
    // So there is no pop-up: the header only says "Offline" if it stays down while the app is open.
    let pausedTimer = null;
    let missedUpdates = false;
    liveDown = false;
    window.DB.subscribeRealtime((status, error) => {
      if (status === 'connected') {
        clearTimeout(pausedTimer);
        pausedTimer = null;
        liveDown = false;
        showSyncState();
        flushOfflineWrites();
        // Catch up on anything that changed while disconnected.
        if (missedUpdates && safeToAutoRefresh()) refreshCurrent({ silent: true });
        missedUpdates = false;
      } else if (status === 'error') {
        missedUpdates = true;
        console.warn('Live updates disconnected; reconnecting:', error);
        if (!pausedTimer) pausedTimer = setTimeout(() => {
          pausedTimer = null;
          if (!document.hidden && missedUpdates) { liveDown = true; showSyncState(); }
        }, 15000);
      }
    });
    pendingWrites = await window.DB.pendingCount();
    showSyncState();
    flushOfflineWrites();

    let startTab = 'home';
    let openAIFromRoute = false;
    let openHouseholdChatFromRoute = false;
    let routeMessageId = null;
    let routeThreadId = null;
    let addFromRoute = false;
    let shared = null;
    try {
      const params = new URLSearchParams(location.search);
      addFromRoute = params.get('action') === 'add';
      shared = window.ShareRoute.parse(params);
      const wanted = params.get('tab');
      if (wanted === 'ai' || params.get('ai') === 'open') openAIFromRoute = true;
      if (params.get('chat') === 'household' || params.get('target') === 'household') {
        openAIFromRoute = true;
        openHouseholdChatFromRoute = true;
        routeMessageId = params.get('messageId');
        routeThreadId = params.get('threadId');
      } else if (TABS.includes(wanted)) {
        startTab = wanted;
      }
      if (/\/ai\/?$/i.test(location.pathname)) {
        history.replaceState({}, '', './');
        startTab = 'home';
        openAIFromRoute = true;
      }
      if (location.search) history.replaceState(history.state, '', location.pathname);
    } catch (_) {}

    if (shared) startTab = shared.target;
    if (switchSeq === seqAtBoot || shared || addFromRoute) await switchTab(startTab);
    if (shared) await prefillShared(shared);
    else if (addFromRoute && startTab === 'roster') { window.RosterView?.openAdd?.(); await window.RosterView?.render?.(); }
    document.dispatchEvent(new Event('roster:ready'));
    syncAIWidget();
    if (openAIFromRoute) {
      if (openHouseholdChatFromRoute) {
        window.__pendingHouseholdPushDeepLink = null;
        await applyHouseholdDeepLink({ targetTab: 'household', messageId: routeMessageId, threadId: routeThreadId });
      } else {
        window.AIWidget?.open?.();
      }
    }
    const coldStartDeepLink = window.__pendingHouseholdPushDeepLink || pendingHouseholdDeepLink;
    if (coldStartDeepLink) {
      window.__pendingHouseholdPushDeepLink = null;
      await applyHouseholdDeepLink(coldStartDeepLink);
    }
  }

  // Dismiss the floating assistant only when interaction starts outside both the panel and launcher.
  document.addEventListener('pointerdown', (event) => {
    if (!aiWidgetState.open) return;
    const target = event.target;
    if (target instanceof Element && (target.closest('#ai-widget-panel') || target.closest('#ai-widget-launcher') || target.closest('#robot-peek-2'))) return;
    window.AIWidget?.close?.();
  }, true);

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-open-ai]')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      window.AIWidget?.openPage?.();
      return;
    }
    if (e.target.closest('[data-open-history]')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      await switchTab('history');
      return;
    }
    if (e.target.closest('[data-open-owner]')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      await switchTab('admin');
      return;
    }
    if (e.target.closest('[data-open-labels]')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      await window.RosterView?.openLabelEditor?.();
      return;
    }
    if (e.target.closest('#logout-btn')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      const waiting = await window.DB.pendingCount();
      if (waiting && !await window.UI.confirm(`${waiting} change${waiting === 1 ? ' has' : 's have'} not been sent yet and will be lost. Log out anyway?`, 'Log out')) return;
      await window.DB.signOut();
      bootedTab = false; // the next sign-in must redraw, never show the previous account's page
      setLoggedIn(false);
      return;
    }
    if (e.target.closest('#refresh-btn')) {
      e.preventDefault();
      await refreshCurrent();
      return;
    }
    if (e.target.closest('#ai-widget-launcher') || e.target.closest('#robot-peek-2')) {
      e.preventDefault(); window.AIWidget?.open?.(); // no auto-focus: keyboard only when the person taps the composer
      return;
    }
    if (e.target.closest('#ai-widget-minimize')) {
      e.preventDefault();
      window.AIWidget?.minimize?.();
      return;
    }
    const navBtn = e.target.closest('.nav-item');
    if (navBtn?.dataset.tab) {
      e.preventDefault();
      await switchTab(navBtn.dataset.tab);
    }
  }, true);

  const closeMenusOutside = (e) => {
    document.querySelectorAll('.header-more-menu[open], .cal-menu[open]').forEach((menu) => {
      if (!menu.contains(e.target)) menu.open = false;
    });
  };
  document.addEventListener('pointerdown', closeMenusOutside, true);
  document.addEventListener('click', closeMenusOutside);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.header-more-menu[open], .cal-menu[open]').forEach((menu) => { menu.open = false; });
      if (aiWidgetState.open) window.AIWidget?.minimize?.();
    }
  });

  let hiddenAt = 0;
  function safeToAutoRefresh() {
    if ($('app-screen')?.classList.contains('hidden')) return false;
    if (document.querySelector('.time-modal-backdrop, .roster-toast-backdrop, .header-more-menu[open], .form-sheet.is-open, .edit-shift-form, .ui-sheet-backdrop')) return false;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    return !hasUnsavedInput();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 60000 && safeToAutoRefresh()) refreshCurrent({ silent: true });
  });
  window.addEventListener('online', async () => {
    showSyncState();
    await flushOfflineWrites();
    if (safeToAutoRefresh()) refreshCurrent({ silent: true });
  });
  // Suspended while the app is open: check on return and on reconnect,
  // then drop to the sign-in screen.
  async function leaveIfSignInRevoked() {
    if (document.hidden || !window.DB?.currentUser) return;
    if (await window.DB.sessionStillAllowed?.() !== false) return;
    await window.DB.signOut();
    window.location.reload();
  }
  document.addEventListener('visibilitychange', leaveIfSignInRevoked);
  window.addEventListener('online', leaveIfSignInRevoked);
  window.addEventListener('offline', () => { showSyncState(); window.RosterView?.showConnection?.(); });
  window.addEventListener('online', () => window.RosterView?.showConnection?.());

  async function flushOfflineWrites() {
    try {
      const { failed } = await window.DB.flushQueue();
      if (failed.length) showToast(`${failed.length} change${failed.length === 1 ? '' : 's'} made offline could not be saved: ${failed[0].error.message}`, true);
    } catch (err) { console.warn('Could not send offline changes:', err); }
  }

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('#login-form');
    if (!form) return;
    e.preventDefault();

    if (form.dataset.busy === 'true') return;
    form.dataset.busy = 'true';
    const errEl = $('auth-error');
    const btn = $('login-btn');
    errEl?.classList.add('hidden');
    if (btn) btn.disabled = true;

    try {
      const email = ($('login-email')?.value.trim() || '').toLowerCase();
      const password = $('login-password')?.value || '';
      await window.DB.signIn(email, password);
      await bootApp();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err?.message || 'Sign-in failed.';
        errEl.classList.remove('hidden');
      }
    } finally {
      delete form.dataset.busy;
      if (btn) btn.disabled = false;
    }
  }, true);

  document.addEventListener('click', async (event) => {
    const inviteButton = event.target.closest('[data-create-household-invite]');
    if (!inviteButton) return;
    inviteButton.disabled = true;
    const label = inviteButton.querySelector('span:last-child');
    const original = label?.textContent;
    if (label) label.textContent = 'Creating invite…';
    try {
      const code = await window.DB.createHouseholdInvite();
      inviteButton.closest('details')?.removeAttribute('open');
      window.UI.notify('Share this code with the person joining your household. It works once and expires in 7 days.', { code });
    } catch (error) { window.UI.notify(error?.message || 'Could not create invite.'); }
    finally { inviteButton.disabled = false; if (label) label.textContent = original; }
  });

  // Sign in <-> Create account: distinct panels, smooth height + slide morph.
  window.switchAuthMode = (mode, trigger) => {
    const stage = document.querySelector('.auth-stage');
    if (!stage || stage.dataset.authMode === mode) return;
    const panels = stage.querySelector('.auth-panels');
    const from = stage.querySelector('.auth-panel.is-active');
    const to = stage.querySelector(`.auth-panel--${mode}`);
    if (!panels || !from || !to) return;
    stage.dataset.authMode = mode;
    // Grow from the tapped Sign in / Create account object itself.
    if (trigger) { const r = trigger.getBoundingClientRect(), pr = panels.getBoundingClientRect();
      panels.style.setProperty('--pop-ox', Math.min(125, Math.max(-25, ((r.left + r.width / 2 - pr.left) / pr.width) * 100)) + '%');
      panels.style.setProperty('--pop-oy', Math.min(125, Math.max(-25, ((r.top + r.height / 2 - pr.top) / pr.height) * 100)) + '%'); }
    stage.querySelectorAll('[data-auth-switch]').forEach((b) => {
      if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(b.dataset.authSwitch === mode));
    });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = () => {
      from.classList.remove('is-active', 'is-leaving'); from.setAttribute('aria-hidden', 'true');
      to.classList.remove('is-entering'); to.classList.add('is-active'); to.removeAttribute('aria-hidden');
      panels.classList.remove('is-animating'); panels.style.height = '';
    };
    if (reduced) { finish(); return; }
    panels.style.height = `${panels.offsetHeight}px`;
    panels.classList.add('is-animating');
    from.classList.add('is-leaving');
    to.classList.add('is-entering'); to.removeAttribute('aria-hidden');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      panels.style.height = `${to.offsetHeight}px`;
      to.classList.add('is-in');
    }));
    setTimeout(() => { to.classList.remove('is-in'); finish(); }, 460);
  };
  document.addEventListener('click', (event) => {
    const sw = event.target.closest('[data-auth-switch]');
    if (sw) window.switchAuthMode(sw.dataset.authSwitch, sw);
  });

  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-toggle-password]');
    if (!toggle) return;
    const input = $(toggle.dataset.togglePassword);
    if (!input) return;
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    toggle.setAttribute('aria-pressed', String(visible));
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('#signup-form');
    if (!form) return;
    e.preventDefault();
    const msg = $('signup-message');
    const btn = $('signup-btn');
    const password = $('signup-password')?.value || '';
    const confirmPassword = $('signup-confirm-password')?.value || '';
    const weak = ['password','password1','12345678','123456789','qwerty123','letmein123','iloveyou','admin123'];
    if (password.length < 12 || weak.includes(password.toLowerCase())) {
      if (msg) msg.textContent = 'Use a longer password (12+ characters) that you do not use anywhere else. A short phrase of a few words works well.';
      $('signup-password')?.focus();
      return;
    }
    if (password !== confirmPassword) {
      if (msg) msg.textContent = 'Your passwords do not match. Please check both fields.';
      $('signup-confirm-password')?.focus();
      return;
    }
    if (form.dataset.busy === 'true') return;
    form.dataset.busy = 'true';
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = 'Submitting your account request…';
    try {
      const email = ($('signup-email')?.value.trim() || '').toLowerCase();
      const name = $('signup-name')?.value.trim() || 'My household';
      const displayName = $('signup-display-name')?.value.trim() || 'Member';
      const inviteCode = $('signup-invite-code')?.value.trim() || '';
      const result = await window.DB.createAccount(email, password, name, displayName, inviteCode);
      let successMessage;
      if (result?.joinedViaInvite) {
        successMessage = result.needsEmailConfirmation ? 'Invite accepted. Please confirm your email, then sign in to join the invited household.' : 'Invite accepted. Sign in to join the invited household.';
      } else if (result?.needsEmailConfirmation) {
        successMessage = 'Request received. Please verify your email if prompted. Your account will remain locked until the administrator approves it.';
      } else {
        successMessage = 'Request received. Sign-in will be available after admin approval.';
      }
      form.reset();
      window.switchAuthMode?.('signin');
      try {
        sessionStorage.setItem('couple_pwa_signup_success', successMessage);
        window.location.reload();
      } catch (_) {
        const feedback = $('signup-feedback');
        if (feedback) { feedback.textContent = successMessage; feedback.classList.remove('hidden'); }
      }
    } catch (err) {
      const raw = err?.message || 'Could not create account.';
      if (msg) msg.textContent = /invalid email|email_address_invalid/i.test(raw) ? 'Supabase rejected this email address. Check the spelling and your Supabase Authentication → Providers → Email / SMTP settings. The app cannot override provider-side email validation.' : raw;
    } finally {
      delete form.dataset.busy;
      if (btn) btn.disabled = false;
    }
  }, true);

  document.addEventListener('DOMContentLoaded', async () => {
    hydrateIcons();
    try {
      const signupSuccess = sessionStorage.getItem('couple_pwa_signup_success');
      if (signupSuccess) {
        sessionStorage.removeItem('couple_pwa_signup_success');
        const feedback = $('signup-feedback');
        if (feedback) {
          feedback.textContent = signupSuccess;
          feedback.classList.remove('hidden');
        }
      }
    } catch (_) {}
    const confirmation = new URLSearchParams(window.location.search).get('email-confirmed') === '1';
    if (confirmation) {
      const callbackParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const callbackError = callbackParams.get('error_description') || callbackParams.get('error') || new URLSearchParams(window.location.search).get('error_description');
      try { await window.DB.getSession(); await window.supabaseClient?.auth.signOut({ scope: 'local' }); } catch (error) { console.warn('Email confirmation cleanup:', error); }
      setLoggedIn(false);
      const confirmationCard = $('email-confirmed-card');
      if (callbackError && confirmationCard) {
        confirmationCard.querySelector('h2').textContent = 'Email confirmation needs attention';
        confirmationCard.querySelector('p').textContent = callbackError;
        confirmationCard.querySelector('.email-confirmed-next').textContent = 'Try opening the latest confirmation email link, or request a new confirmation email.';
      }
      confirmationCard?.classList.remove('hidden');
      $('email-confirmed-dismiss')?.addEventListener('click', () => $('email-confirmed-card')?.classList.add('hidden'));
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }
    try {
      const session = await window.DB.getSession();
      if (session) await bootApp();
      else setLoggedIn(false);
    } catch (err) {
      setLoggedIn(false);
      const error = $('auth-error');
      if (error) {
        error.textContent = err?.message || 'Could not verify your account. Please sign in again.';
        error.classList.remove('hidden');
      }
    }
  });
})();