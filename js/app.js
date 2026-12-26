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

  function syncAIWidget() {
    const panel = $('ai-widget-panel');
    const launcher = $('ai-widget-launcher');
    const off = Boolean(window.AIBot?.isHidden?.()); // only hides the floating robot, never the assistant itself
    if (panel) panel.hidden = !aiWidgetState.open;
    if (launcher) {
      launcher.hidden = aiWidgetState.open || off;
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

  // #sync-status reads Synced, Syncing or Offline (N pending).
  let liveDown = false;
  let pendingWrites = 0;
  function showSyncState() {
    if (!window.DB?.isConfigured) return setSyncPill('Local mode');
    const waiting = pendingWrites ? ` (${pendingWrites} pending)` : '';
    if (navigator.onLine === false || liveDown) return setSyncPill(`Offline${waiting}`, 'is-error');
    setSyncPill(pendingWrites ? `Syncing…${waiting}` : 'Synced', pendingWrites ? 'is-busy' : '');
  }
  let onHouseholdChange = null;
  window.addEventListener('household:changed', (e) => onHouseholdChange?.(e.detail.table));
  window.addEventListener('sync:pending', (e) => { pendingWrites = e.detail.count; showSyncState(); showFailedWrites(e.detail); });

  // Writes the server refused stay on this device until the person decides what to do with them.
  function showFailedWrites({ failed = 0, reason = '' }) {
    let banner = $('sync-failed-banner');
    if (!failed) { banner?.remove(); return; }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'sync-failed-banner';
      banner.setAttribute('role', 'alert');
      banner.innerHTML = '<span></span><button type="button" data-retry>Retry</button><button type="button" data-discard>Discard</button>';
      banner.querySelector('[data-retry]').addEventListener('click', () => window.DB.retryFailedWrites().catch(err => console.warn('Retry failed:', err)));
      banner.querySelector('[data-discard]').addEventListener('click', async () => {
        if (await window.UI.confirm('Discard the changes that could not be saved? This cannot be undone.', 'Discard')) await window.DB.discardFailedWrites();
      });
      document.body.appendChild(banner);
    }
    banner.querySelector('span').textContent = `${failed} change${failed === 1 ? '' : 's'} not saved. ${reason}`.trim();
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
      if (active === 'roster' && window.UI?.isOpen?.('shift')) { /* preserve the open shift editor */ }
      else if (active === 'expenses' && window.UI?.isOpen?.('expense')) { /* preserve the open expense form */ }
      else if (active === 'roster' && window.RosterView?.refresh) {
        await window.RosterView.refresh();
        await renderAdminApprovals();
      } else {
        await renderTab(active);
      }
      showSyncState();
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
    $('auth-screen')?.classList.toggle('hidden', loggedIn);
    $('app-screen')?.classList.toggle('hidden', !loggedIn);
  }

  async function switchTab(tab) {
    try { await switchTabInner(tab); } catch (err) {
      console.error('Could not open tab:', err);
      showToast(err?.message || 'Could not load this page.', true);
      globalThis.reportError?.(err); // reaches the signed-in error log in account.js
      const view = $(`view-${tab}`);
      if (view && !view.textContent.trim()) {
        view.innerHTML = '<div class="hm-empty"><strong>This page could not load.</strong><br><button type="button" class="hm-add">Try again</button></div>';
        view.querySelector('button').addEventListener('click', () => { view.innerHTML = ''; switchTab(tab); });
      }
    }
  }

  async function switchTabInner(tab) {
    const safeTab = TABS.includes(tab) ? tab : 'roster';
    currentTab = safeTab;
    setHeaderDate();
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

  async function renderTab(safeTab) {
    $('app-announcement')?.classList.toggle('hidden', safeTab !== 'home');
    if (safeTab === 'admin' && window.AdminView) await window.AdminView.render();
    if (safeTab === 'home' && window.HomeView) await window.HomeView.render();
    if (safeTab === 'roster' && window.RosterView && (!window.UI?.isOpen?.('shift') || !$('view-roster')?.querySelector('#add-sheet.is-open'))) { await window.RosterView.render(); await renderAdminApprovals(); }
    if (safeTab === 'pay' && window.PayView) await window.PayView.render();
    if (safeTab === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
    if (safeTab === 'expenses' && window.ExpensesView && (!window.UI?.isOpen?.('expense') || !$('view-expenses')?.querySelector('#expense-form-card.is-open'))) await window.ExpensesView.render();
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
        window.UI.notify(err.message);
        btn.disabled = false;
      }
    }));
  }

  async function bootApp() {
    hydrateIcons();
    if ('serviceWorker' in navigator) {
      // Registration and precaching must never delay the first usable screen.
      void (async () => {
      const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker timed out')), ms))]);
      let reloadAfterUpdate = false;
      let updateFallbackTimer = 0;
      const reloadForUpdate = () => {
        if (!reloadAfterUpdate) return;
        reloadAfterUpdate = false;
        window.clearTimeout(updateFallbackTimer);
        window.location.reload();
      };
      // False on the very first visit, when taking control is not an update.
      let hadController = Boolean(navigator.serviceWorker.controller);
      const showPwaUpdate = (registration, alreadyActive = false) => {
        if (!alreadyActive && (!registration?.waiting || !navigator.serviceWorker.controller)) return;
        let banner = $('pwa-update-banner');
        if (!banner) {
          banner = document.createElement('div');
          banner.id = 'pwa-update-banner';
          banner.setAttribute('role', 'status');
          banner.innerHTML = '<span>A new version of Our Roster is ready.</span><button type="button">Update now</button>';
          document.body.appendChild(banner);
          banner.querySelector('button').addEventListener('click', () => {
            const button = banner.querySelector('button');
            const waitingWorker = registration?.waiting;
            if (!waitingWorker) {
              window.location.reload();
              return;
            }
            reloadAfterUpdate = true;
            button.disabled = true;
            button.textContent = 'Applying update…';
            waitingWorker.addEventListener('statechange', () => {
              if (waitingWorker.state === 'activated') reloadForUpdate();
            });
            navigator.serviceWorker.addEventListener('controllerchange', reloadForUpdate, { once: true });
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
            // Some installed browsers do not deliver controllerchange reliably.
            // Never leave the button spinning forever; reload after a bounded wait.
            updateFallbackTimer = window.setTimeout(reloadForUpdate, 10000);
          });
        }
      };
      navigator.serviceWorker.addEventListener('controllerchange', reloadForUpdate);
      // The worker activates on its own, so offer a reload to pages still running the old code.
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !reloadAfterUpdate) showPwaUpdate(null, true);
        hadController = true;
      });
      try {
        const registration = await withTimeout(navigator.serviceWorker.register('./sw.js'), 5000);
        await withTimeout(navigator.serviceWorker.ready, 5000);
        showPwaUpdate(registration);
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          installing?.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) showPwaUpdate(registration);
          });
        });
        registration.update().catch(err => console.warn('PWA update check failed:', err));
        // An installed app can stay open for days, so look again whenever it comes back.
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) registration.update().catch(() => {});
        });
      } catch (err) {
        console.warn('Service worker registration failed:', err);
      }
      })();
    }
    // Use locally cached settings for the first paint; refresh shared values in the background.
    const settingsSync = Promise.resolve()
      .then(() => window.DB?.pullSettings?.())
      .catch(err => console.warn('Settings sync failed:', err));
    syncHouseholdLayout();
    setLoggedIn(true);
    // Push status waits for service-worker readiness; keep that work off the render path.
    window.AIView?.renderWidget?.();
    showSyncState();
    setHeaderDate();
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
      return hasUnsavedInput() || Boolean(document.querySelector('.time-modal-backdrop, .roster-toast-backdrop, .form-sheet.is-open, .edit-shift-form, .ui-sheet-backdrop, .roster-date-popover, dialog[open]'));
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
    // One listener for the life of the page, so signing in again does not stack handlers.
    onHouseholdChange = (table) => {
      pendingTables.add(table);
      if (!realtimeTimer) realtimeTimer = setTimeout(flushRealtime, 400);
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
    await switchTab(startTab);
    const runWhenIdle = callback => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(callback, { timeout: 2500 });
      else window.setTimeout(callback, 900);
    };
    runWhenIdle(() => {
      void Promise.resolve().then(() => window.PushNotifications?.init?.())
        .catch(error => console.warn('Push notification setup failed:', error));
      window.AIBot?.init?.();
      window.AIView?.startReminderChecks?.();
    });
    void settingsSync.then(() => {
      // Repaint once settings arrive, but never overwrite a form or active edit.
      if (safeToAutoRefresh()) return renderTab(currentTab);
    }).catch(error => console.warn('Could not refresh after settings sync:', error));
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
    if (target instanceof Element && (target.closest('#ai-widget-panel') || target.closest('#ai-widget-launcher'))) return;
    window.AIWidget?.close?.();
  }, true);

  document.addEventListener('change', async (event) => {
    if (!event.target.matches('[data-more-ics-file]') || !event.target.files?.[0]) return;
    const file = event.target.files[0];
    try {
      const parsed = window.ICS.parse(await file.text());
      const result = await window.DB.importShifts(parsed.entries);
      window.UI.notify(`Calendar import complete: ${result.added} added, ${result.duplicates} duplicates, ${result.skipped.length} skipped.`);
    } catch (error) { window.UI.notify(error.message || 'Could not import this calendar.'); }
    finally { event.target.value = ''; }
  });
  document.addEventListener('change', async event => {
    if (!event.target.matches('[data-more-bundle-file]')) return;
    const file = event.target.files?.[0]; if (!file) return;
    try {
      const selected = [...document.querySelectorAll('[data-export-category]:checked')].map(input => input.dataset.exportCategory);
      if (file.size > 5 * 1024 * 1024) throw new Error('That file is too large to import.');
      const plan = window.DataImport.plan(await file.text(), selected);
      if (!plan.total) throw new Error('Nothing in that file matches the ticked categories.');
      if (!await window.UI.confirm(`Import ${window.DataImport.describe(plan)}? Records you already have are left as they are.`, 'Import')) return;
      const result = await window.DataImport.run(plan);
      window.UI.notify(`Import finished: ${result.added} added, ${result.duplicates} already there, ${result.skipped.length} skipped.${result.skipped[0] ? ' First skipped: ' + result.skipped[0] : ''}`);
      await refreshCurrent({ silent: true });
    } catch (error) { window.UI.notify(error.message || 'Could not import that file.'); }
    finally { event.target.value = ''; }
  });
  // Backdrop dismissal is a tap, not a drag or a text-selection gesture.
  let backdropStart = null;
  document.addEventListener('pointerdown', event => {
    const target=event.target;
    if (!(target instanceof Element) || !target.matches('.ui-sheet-backdrop,.time-modal-backdrop,.sheet-scrim,.roster-date-scrim,.roster-toast-backdrop,#account-panel')) { backdropStart=null; return; }
    backdropStart={target,x:event.clientX,y:event.clientY,id:event.pointerId};
  }, true);
  document.addEventListener('click', event => {
    const target=event.target;
    if (!(target instanceof Element) || !target.matches('.ui-sheet-backdrop,.time-modal-backdrop,.sheet-scrim,.roster-date-scrim,.roster-toast-backdrop,#account-panel')) return;
    if (!backdropStart) return; // retain keyboard-generated clicks
    const start=backdropStart; backdropStart=null;
    const moved=Math.hypot(event.clientX-start.x,event.clientY-start.y)>10;
    const selected=String(window.getSelection?.()||'').length>0;
    if (start.target!==target || moved || selected) {
      event.stopImmediatePropagation(); event.preventDefault();
    }
  }, true);
  document.addEventListener('click', event => {
    if (event.target instanceof Element && !event.target.closest('.header-more-menu')) {
      document.querySelectorAll('.header-more-menu[open]').forEach(menu => { menu.open=false; });
    }
  }, true);
  document.addEventListener('click', async (e) => {
    const tools = $('data-tools');
    if (e.target.closest('[data-open-data-tools]')) {
      const menu = e.target.closest('.header-more-menu'); if (menu) menu.open = false;
      tools.showModal(); return;
    }
    // A tap on the backdrop lands on the dialog itself. Actions close it first so their pop-ups are not hidden behind it.
    if (tools?.open && (e.target === tools || e.target.closest('[data-close-data-tools], [data-export-bundle], [data-import-bundle], [data-import-calendar]'))) tools.close();
    if (e.target.closest('[data-export-bundle]')) {
      e.preventDefault();
      const menu=e.target.closest('.header-more-menu');
      const selected=[...document.querySelectorAll('[data-export-category]:checked')].map(input=>input.dataset.exportCategory);
      if (!selected.length) { window.UI.notify('Select at least one category to export.'); return; }
      const button=e.target.closest('[data-export-bundle]'); button.disabled=true;
      try {
        const full=await window.DB.exportHousehold();
        const bundle={format:'the-roster-export',version:1,exported_at:full.exported_at};
        for (const key of selected) {
          if (key==='calendar_ics') bundle.calendar_ics=window.ICS.build(full.shifts||[],{timeZone:window.Region.timeZone()});
          else if (key==='expenses') bundle.expenses=(full.expenses||[]).filter(row=>!row.is_settlement);
          else if (key==='settlements') bundle.settlements=(full.expenses||[]).filter(row=>Boolean(row.is_settlement));
          else if (key==='loans') { bundle.loans=full.loans; bundle.loan_repayments=full.loan_repayments; }
          else bundle[key]=full[key];
        }
        const blob=new Blob([JSON.stringify(bundle,null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob), link=document.createElement('a');
        link.href=url; link.download='the-roster-export-'+new Date().toISOString().slice(0,10)+'.json';
        document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
        if(menu)menu.open=false;
        window.UI.notify('Selected data exported into one JSON bundle.');
      } catch(error) { window.UI.notify(error.message||'Export failed.'); }
      finally { button.disabled=false; }
      return;
    }
    if (e.target.closest('[data-import-bundle]')) {
      e.preventDefault(); const menu=e.target.closest('.header-more-menu');
      if(menu)menu.open=false;
      document.querySelector('[data-more-bundle-file]')?.click(); return;
    }
    if (e.target.closest('[data-import-calendar]')) {
      e.preventDefault(); const menu=e.target.closest('.header-more-menu');
      if(menu)menu.open=false;
      document.querySelector('[data-more-ics-file]')?.click(); return;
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
      setLoggedIn(false);
      return;
    }
    if (e.target.closest('#refresh-btn')) {
      e.preventDefault();
      await refreshCurrent();
      return;
    }
    // The launcher handles its own clicks (see widget.js).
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
    if (document.querySelector('.time-modal-backdrop, .roster-toast-backdrop, .header-more-menu[open], .form-sheet.is-open, .edit-shift-form, .ui-sheet-backdrop, .roster-date-popover, dialog[open]')) return false;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    return !hasUnsavedInput();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    flushOfflineWrites();
    if (hiddenAt && Date.now() - hiddenAt > 30000 && safeToAutoRefresh()) refreshCurrent({ silent: true });
  });
  window.addEventListener('online', async () => {
    showSyncState();
    await flushOfflineWrites();
    if (safeToAutoRefresh()) refreshCurrent({ silent: true });
  });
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
    if (password !== confirmPassword) {
      if (msg) msg.textContent = 'Your passwords do not match. Please check both fields.';
      $('signup-confirm-password')?.focus();
      return;
    }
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
      document.querySelector('.auth-signup-details')?.removeAttribute('open');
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