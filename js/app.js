(() => {
  const $ = (id) => document.getElementById(id);
  const TABS = ['home', 'roster', 'pay', 'shopping', 'expenses', 'history', 'reminders'];
  let currentTab = 'home';
  const AI_WIDGET_STORAGE = 'couple_pwa_ai_widget_state';
  let savedWidgetState = {};
  try { savedWidgetState = JSON.parse(localStorage.getItem(AI_WIDGET_STORAGE) || '{}') || {}; } catch (_) {}
  const aiWidgetState = { open: savedWidgetState.open === true, minimized: savedWidgetState.minimized !== false, closed: savedWidgetState.closed === true };
  let aiScrollY = 0;

  function setAIPageLock(locked) {
    if (locked === document.body.classList.contains('ai-page-locked')) return;
    if (locked) {
      aiScrollY = window.scrollY || 0;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${aiScrollY}px`;
      document.body.style.width = '100%';
      document.body.classList.add('ai-page-locked');
    } else {
      document.body.classList.remove('ai-page-locked');
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.scrollTo(0, aiScrollY);
    }
  }

  function syncAIVisualViewport() {
    const viewport = window.visualViewport;
    const height = viewport?.height || window.innerHeight || document.documentElement.clientHeight;
    document.documentElement.style.setProperty('--ai-visual-height', `${Math.round(height)}px`);
  }
  syncAIVisualViewport();
  window.visualViewport?.addEventListener('resize', syncAIVisualViewport, { passive: true });
  window.visualViewport?.addEventListener('scroll', syncAIVisualViewport, { passive: true });
  window.addEventListener('resize', syncAIVisualViewport, { passive: true });

  function syncAILogoutControls() {
    const hidden = Boolean(window.AIView?.isWidgetHidden?.());
    document.querySelectorAll('[data-ai-widget-show]').forEach((btn) => {
      btn.textContent = hidden ? 'Show AI Widget' : 'AI Widget Visible';
      btn.setAttribute('aria-pressed', String(!hidden));
    });
  }

  function syncAIWidget() {
    const panel = $('ai-widget-panel');
    const launcher = $('ai-widget-launcher');
    const hiddenByLongPress = Boolean(window.AIView?.isWidgetHidden?.());
    if (panel) panel.hidden = !aiWidgetState.open || hiddenByLongPress;
    if (launcher) {
      launcher.hidden = aiWidgetState.open || hiddenByLongPress;
      launcher.setAttribute('aria-expanded', String(aiWidgetState.open && !hiddenByLongPress));
      if (!launcher.hidden) window.AIView?.applySavedPosition?.(launcher);
    }
    $('ai-widget-root')?.classList.toggle('is-open', aiWidgetState.open && !hiddenByLongPress);
    if (!aiWidgetState.open || hiddenByLongPress) setAIPage(false);
    setAIPageLock(aiWidgetState.open && !hiddenByLongPress);
    $('ai-widget-root')?.classList.toggle('is-minimized', aiWidgetState.minimized);
    window.AIView?.setWidgetState?.(aiWidgetState.open && !hiddenByLongPress, aiWidgetState.closed || hiddenByLongPress);
    syncAILogoutControls();
    try {
      localStorage.setItem(AI_WIDGET_STORAGE, JSON.stringify({
        open: aiWidgetState.open,
        minimized: aiWidgetState.minimized,
        closed: aiWidgetState.closed
      }));
    } catch (_) {}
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
    openPage() {
      window.AIView?.showWidget?.();
      setAIPage(true);
      window.AIView?.setMode?.('ai');
      this.open();
    },
    open() {
      if (window.AIView?.isWidgetHidden?.()) {
        syncAILogoutControls();
        return;
      }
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
    close() {
      aiWidgetState.open = false;
      aiWidgetState.minimized = true;
      aiWidgetState.closed = true;
      syncAIWidget();
    },
    showFromLogout() {
      window.AIView?.showWidget?.();
      aiWidgetState.closed = false;
      syncAIWidget();
    },
    openModeFromLogout(mode) {
      window.AIView?.showWidget?.();
      window.AIView?.setMode?.(mode);
      aiWidgetState.open = true;
      aiWidgetState.minimized = false;
      aiWidgetState.closed = false;
      syncAIWidget();
      window.AIView?.renderWidget?.();
    }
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
    window.AIWidget?.showFromLogout?.();
    window.AIWidget?.open?.();
    await ai.openHouseholdMessage(pending.messageId, pending.threadId);
    return true;
  }

  window.openHouseholdChatFromPush = (detail) => applyHouseholdDeepLink(detail);
  window.addEventListener('couple-pwa:household-chat-deeplink', (event) => {
    applyHouseholdDeepLink(event.detail).catch((error) => console.warn('Could not open household chat from notification:', error));
  });

  const TAB_TITLES = {
    home: 'Home',
    roster: 'Roster',
    pay: 'Pay',
    shopping: 'Shopping',
    expenses: 'Expenses',
    history: 'History',
    reminders: 'Reminders',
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
  function setSyncPill(text, cls = '') {
    const pill = $('sync-status');
    if (!pill) return;
    pill.textContent = text;
    pill.classList.remove('is-error', 'is-busy');
    if (cls) pill.classList.add(cls);
  }

  async function refreshCurrent({ silent = false } = {}) {
    if (refreshing) return;
    refreshing = true;
    const btn = $('refresh-btn');
    if (!silent) {
      btn?.classList.add('is-spinning');
      if (btn) btn.disabled = true;
      setSyncPill('Syncing…', 'is-busy');
    }
    const active = currentTab || 'roster';
    try {
      await window.DB.pullSettings();
      if (active === 'roster' && window.RosterView?.refresh) {
        await window.RosterView.refresh();
        await renderAdminApprovals();
      } else {
        await renderTab(active);
      }
      setSyncPill(window.DB?.isConfigured ? 'Synced' : 'Local mode');
    } catch (err) {
      console.error('Refresh failed:', err);
      setSyncPill('Offline', 'is-error');
      if (!silent) showToast(err?.message || 'Could not refresh. Check your connection and try again.', true);
    } finally {
      refreshing = false;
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

  function setLoggedIn(loggedIn) {
    $('auth-screen')?.classList.toggle('hidden', loggedIn);
    $('app-screen')?.classList.toggle('hidden', !loggedIn);
    syncAILogoutControls();
  }

  async function switchTab(tab) {
    try { await switchTabInner(tab); } catch (err) {
      console.error('Could not open tab:', err);
      showToast(err?.message || 'Could not load this page.', true);
    }
  }

  async function switchTabInner(tab) {
    const safeTab = TABS.includes(tab) ? tab : 'roster';
    currentTab = safeTab;
    try { localStorage.setItem('couple_pwa_active_tab', safeTab); } catch (_) {}

    TABS.forEach((name) => {
      $(`view-${name}`)?.classList.toggle('hidden', name !== safeTab);
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === safeTab);
    });

    if ($('header-title')) {
      $('header-title').textContent = TAB_TITLES[safeTab] || 'Roster';
    }

    await renderTab(safeTab);
  }

  async function renderTab(safeTab) {
    if (safeTab === 'home' && window.HomeView) await window.HomeView.render();
    if (safeTab === 'roster' && window.RosterView) { await window.RosterView.render(); await renderAdminApprovals(); }
    if (safeTab === 'pay' && window.PayView) await window.PayView.render();
    if (safeTab === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
    if (safeTab === 'expenses' && window.ExpensesView) await window.ExpensesView.render();
    if (safeTab === 'history' && window.HistoryView) await window.HistoryView.render();
    if (safeTab === 'reminders' && window.RemindersView) await window.RemindersView.render();
  }

  async function renderAdminApprovals() {
    const root = $('view-roster');
    if (!root || !window.DB?.isHouseholdAdmin) return;
    root.querySelector('.admin-approval-card')?.remove();
    if (!await window.DB.isHouseholdAdmin()) return;
    let requests = [];
    try { requests = await window.DB.listSignupRequests(); } catch (err) { console.warn(err); return; }
    if (!requests.length) return;
    const card = document.createElement('section');
    card.className = 'card admin-approval-card';
    card.innerHTML = `<h3>New household account requests <span>${requests.length}</span></h3><p>Approve a request to create a separate, private household. It will not connect to your household data.</p>${requests.map((r) => `<article class="admin-request-row"><div><strong>${String(r.display_name || 'New member').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</strong><small>${String(r.email || '').replace(/[&<>"']/g, '')}</small><small>${String(r.household_name || '').replace(/[&<>"']/g, '')}</small></div><div><button type="button" class="btn-primary" data-approve-user="${r.user_id}">Approve</button><button type="button" class="btn-ghost" data-reject-user="${r.user_id}">Decline</button></div></article>`).join('')}`;
    root.prepend(card);
    card.querySelectorAll('[data-approve-user],[data-reject-user]').forEach((btn) => btn.addEventListener('click', async () => {
      btn.disabled = true;
      const id = btn.dataset.approveUser || btn.dataset.rejectUser;
      try {
        await window.DB.reviewSignupRequest(id, btn.dataset.approveUser ? 'approved' : 'rejected');
        await renderAdminApprovals();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    }));
  }

  async function bootApp() {
    hydrateIcons();
    if ('serviceWorker' in navigator) {
      const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker timed out')), ms))]);
      try {
        await withTimeout(navigator.serviceWorker.register('./sw.js'), 5000);
        await withTimeout(navigator.serviceWorker.ready, 5000);
      } catch (err) {
        console.warn('Service worker registration failed:', err);
      }
    }
    try { await window.DB?.pullSettings?.(); } catch (err) { console.warn('Settings sync failed:', err); }
    setLoggedIn(true);
    await window.PushNotifications?.init?.();
    window.AIView?.renderWidget?.();
    window.AIView?.initLauncherGestures?.();
    window.AIView?.startReminderChecks?.();
    if ($('sync-status')) {
      $('sync-status').textContent = window.DB?.isConfigured ? 'Synced' : 'Local mode';
    }
    if ($('user-badge')) {
      const greetingName = String(window.DB.currentPersonName || 'Sachet').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      const personColor = window.DB.currentPersonName === 'Sandhya' ? '#db2777' : '#2563eb';
      $('user-badge').innerHTML = `Hi <span class="greeting-name" style="color:${personColor}">${greetingName}</span>!`;
    }
    const TAB_TABLES = {
      home: ['shifts', 'settings', 'reminders', 'shopping'],
      roster: ['shifts', 'settings'],
      pay: ['shifts', 'settings'],
      shopping: ['shopping'],
      expenses: ['expenses'],
      history: ['history'],
      reminders: ['reminders']
    };
    const pendingTables = new Set();
    let realtimeTimer = null;
    const userIsEditing = () => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('.tab-view')) return true;
      return hasUnsavedInput() || Boolean(document.querySelector('.time-modal-backdrop, .roster-toast-backdrop'));
    };
    const flushRealtime = async () => {
      realtimeTimer = null;
      if (!pendingTables.size) return;
      if (userIsEditing()) { realtimeTimer = setTimeout(flushRealtime, 4000); return; }
      const tables = [...pendingTables];
      pendingTables.clear();
      try {
        if (tables.includes('settings')) await window.DB.pullSettings();
        if (tables.some((t) => (TAB_TABLES[currentTab] || []).includes(t))) await renderTab(currentTab);
      } catch (err) {
        console.warn('Live update failed:', err);
      }
    };
    window.DB.subscribeRealtime((table) => {
      pendingTables.add(table);
      if (!realtimeTimer) realtimeTimer = setTimeout(flushRealtime, 400);
    });

    let startTab = 'home';
    let openAIFromRoute = false;
    let openHouseholdChatFromRoute = false;
    let routeMessageId = null;
    let routeThreadId = null;
    try {
      const params = new URLSearchParams(location.search);
      const wanted = params.get('tab');
      if (wanted === 'ai') openAIFromRoute = true;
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

    await switchTab(startTab);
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
    if (target instanceof Element && (target.closest('#ai-widget-panel') || target.closest('#ai-widget-launcher') || target.closest('[data-ai-widget-show]') || target.closest('[data-ai-switch-mode]'))) return;
    window.AIWidget?.close?.();
  }, true);

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-ai-widget-show]')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      window.AIWidget?.showFromLogout?.();
      return;
    }
    if (e.target.closest('[data-ai-switch-mode]')) {
      e.preventDefault();
      const modeBtn = e.target.closest('[data-ai-switch-mode]');
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      window.AIWidget?.openModeFromLogout?.(modeBtn.dataset.aiSwitchMode);
      return;
    }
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
      await window.DB.signOut();
      setLoggedIn(false);
      return;
    }
    if (e.target.closest('#refresh-btn')) {
      e.preventDefault();
      await refreshCurrent();
      return;
    }
    // Launcher click is handled by AIView.initLauncherGestures() so 3s drag / 5s hide don't double-toggle.
    if (e.target.closest('#ai-widget-launcher')) return;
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

  document.addEventListener('click', (e) => {
    document.querySelectorAll('.header-more-menu[open]').forEach((menu) => {
      if (!menu.contains(e.target)) menu.open = false;
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.header-more-menu[open]').forEach((menu) => { menu.open = false; });
      if (aiWidgetState.open) window.AIWidget?.minimize?.();
    }
  });

  let hiddenAt = 0;
  function safeToAutoRefresh() {
    if ($('app-screen')?.classList.contains('hidden')) return false;
    if (document.querySelector('.time-modal-backdrop, .roster-toast-backdrop, .header-more-menu[open]')) return false;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    return !hasUnsavedInput();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 30000 && safeToAutoRefresh()) refreshCurrent({ silent: true });
  });
  window.addEventListener('online', () => { if (safeToAutoRefresh()) refreshCurrent({ silent: true }); });
  window.addEventListener('offline', () => setSyncPill('Offline', 'is-error'));

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('#login-form');
    if (!form) return;
    e.preventDefault();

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
      if (btn) btn.disabled = false;
    }
  }, true);

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('#signup-form');
    if (!form) return;
    e.preventDefault();
    const msg = $('signup-message');
    const btn = $('signup-btn');
    if (btn) btn.disabled = true;
    if (msg) msg.textContent = 'Submitting your account request…';
    try {
      const email = ($('signup-email')?.value.trim() || '').toLowerCase();
      const password = $('signup-password')?.value || '';
      const name = $('signup-name')?.value.trim() || 'My household';
      const displayName = $('signup-display-name')?.value.trim() || 'Member';
      const result = await window.DB.createAccount(email, password, name, displayName);
      if (result?.needsEmailConfirmation) {
        if (msg) msg.textContent = 'Request received. Please verify your email if prompted. Your account will remain locked until the administrator approves it.';
      } else {
        if (msg) msg.textContent = 'Request received. Sign-in will be available after admin approval.';
      }
    } catch (err) {
      const raw = err?.message || 'Could not create account.';
      if (msg) msg.textContent = /invalid email|email_address_invalid/i.test(raw) ? 'Supabase rejected this email address. Check the spelling and your Supabase Authentication → Providers → Email / SMTP settings. The app cannot override provider-side email validation.' : raw;
    } finally {
      if (btn) btn.disabled = false;
    }
  }, true);

  document.addEventListener('DOMContentLoaded', async () => {
    hydrateIcons();
    syncAILogoutControls();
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