(() => {
  const $ = (id) => document.getElementById(id);
  const TABS = ['roster', 'pay', 'ai', 'shopping', 'history', 'reminders'];
  let currentTab = 'roster';
  const TAB_TITLES = {
    roster: 'Roster',
    pay: 'Pay',
    ai: 'AI Assistant',
    shopping: 'Shopping',
    history: 'History',
    reminders: 'Reminders'
  };

  function setLoggedIn(loggedIn) {
    $('auth-screen')?.classList.toggle('hidden', loggedIn);
    $('app-screen')?.classList.toggle('hidden', !loggedIn);
  }

  async function switchTab(tab) {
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

    if (safeTab === 'roster' && window.RosterView) { await window.RosterView.render(); await renderAdminApprovals(); }
    if (safeTab === 'pay' && window.PayView) await window.PayView.render();
    if (safeTab === 'ai' && window.AIView) await window.AIView.render();
    if (safeTab === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
    if (safeTab === 'history' && window.HistoryView) await window.HistoryView.render();
    if (safeTab === 'reminders' && window.RemindersView) await window.RemindersView.render();
  }

  async function refreshCurrentTab() {
    const btn = $('refresh-btn');
    const status = $('sync-status');
    if (btn) btn.disabled = true;
    if (status) status.textContent = 'Syncing…';
    try {
      await window.DB?.pullSettings?.();
      const active = currentTab || document.querySelector('.nav-item.active')?.dataset.tab || 'roster';
      if (active === 'roster') window.RosterView?.resetToToday?.();
      await switchTab(active);
      if (status) status.textContent = window.DB?.isConfigured ? 'Synced' : 'Local mode';
    } catch (err) {
      console.warn('Refresh failed:', err);
      if (status) status.textContent = 'Retry';
    } finally {
      if (btn) btn.disabled = false;
    }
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
    card.innerHTML = `<h3>New household account requests <span>${requests.length}</span></h3><p>Approve a request to create a separate, private household. It will not connect to your household data.</p>${requests.map(r => `<article class="admin-request-row"><div><strong>${String(r.display_name || 'New member').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))}</strong><small>${String(r.email || '').replace(/[&<>"']/g, '')}</small><small>${String(r.household_name || '').replace(/[&<>"']/g, '')}</small></div><div><button type="button" class="btn-primary" data-approve-user="${r.user_id}">Approve</button><button type="button" class="btn-ghost" data-reject-user="${r.user_id}">Decline</button></div></article>`).join('')}`;
    root.prepend(card);
    card.querySelectorAll('[data-approve-user],[data-reject-user]').forEach(btn => btn.addEventListener('click', async () => {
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
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; } catch (err) { console.warn('Service worker registration failed:', err); }
    }
    try { await window.DB?.pullSettings?.(); } catch (err) { console.warn('Settings sync failed:', err); }
    setLoggedIn(true);
    await window.PushNotifications?.init?.();
    window.AIView?.startReminderChecks?.();
    if ($('sync-status')) {
      $('sync-status').textContent = window.DB?.isConfigured ? 'Synced' : 'Local mode';
    }
    if ($('user-badge')) {
      const greetingName = String(window.DB.currentPersonName || 'Sachet').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      const personColor = window.DB.currentPersonName === 'Sandhya' ? '#db2777' : '#2563eb';
      $('user-badge').innerHTML = `Hi <span class="greeting-name" style="color:${personColor}">${greetingName}</span>!`;
    }
    window.DB.subscribeRealtime(async (table) => {
      if (table === 'shifts') {
        if (window.RosterView) await window.RosterView.render();
        if (window.PayView) await window.PayView.render();
      }
      if (table === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
      if (table === 'history' && window.HistoryView) await window.HistoryView.render();
      if (table === 'reminders' && document.querySelector('.nav-item.active')?.dataset.tab === 'reminders' && window.RemindersView) await window.RemindersView.render();
      if (table === 'settings') {
        await window.DB.pullSettings();
        if (window.PayView) await window.PayView.render();
        if (window.AIView) await window.AIView.render();
      }
    });

    await switchTab('roster');
  }

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-open-history]')) {
      e.preventDefault();
      const menu = e.target.closest('.header-more-menu');
      if (menu) menu.open = false;
      await switchTab('history');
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
      await refreshCurrentTab();
      return;
    }
    const navBtn = e.target.closest('.nav-item');
    if (navBtn?.dataset.tab) {
      e.preventDefault();
      await switchTab(navBtn.dataset.tab);
    }
  }, true);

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
      if (msg) msg.textContent = /invalid email|email_address_invalid/i.test(raw) ? 'Supabase rejected this email address. Check the spelling and your Supabase Authentication → Providers → Email / SMTP settings.' : raw;
    } finally {
      if (btn) btn.disabled = false;
    }
  }, true);

  document.addEventListener('DOMContentLoaded', async () => {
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