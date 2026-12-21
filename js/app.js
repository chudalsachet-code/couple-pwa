(() => {
  const $ = (id) => document.getElementById(id);
  const TABS = ['roster', 'pay', 'ai', 'shopping', 'history', 'reminders'];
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

    if (safeTab === 'roster' && window.RosterView) await window.RosterView.render();
    if (safeTab === 'pay' && window.PayView) await window.PayView.render();
    if (safeTab === 'ai' && window.AIView) await window.AIView.render();
    if (safeTab === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
    if (safeTab === 'history' && window.HistoryView) await window.HistoryView.render();
    if (safeTab === 'reminders' && window.RemindersView) await window.RemindersView.render();
  }

  async function bootApp() {
    // Register the existing PWA service worker so the updated app shell can be cached.
    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; } catch (err) { console.warn('Service worker registration failed:', err); }
    }
    // Load shared settings (including saved pay rates and reminders) before views calculate data.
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
        if (window.AIView) await window.AIView.render();}
    });

    await switchTab('roster');
  }

  document.addEventListener('click', async (e) => {
    if (e.target.closest('#logout-btn')) {
      e.preventDefault();
      await window.DB.signOut();
      setLoggedIn(false);
      return;
    }
    if (e.target.closest('#refresh-btn')) {
      e.preventDefault();
      const active = document.querySelector('.nav-item.active')?.dataset.tab || 'roster';
      if (active === 'roster') window.RosterView?.resetToToday?.();
      await switchTab(active);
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
      const email = $('login-email')?.value.trim() || '';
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
    const msg = $('signup-message'); const btn = $('signup-btn');
    if (btn) btn.disabled = true; if (msg) msg.textContent = 'Creating your private household…';
    try {
      const email = $('signup-email')?.value.trim() || '';
      const password = $('signup-password')?.value || '';
      const name = $('signup-name')?.value.trim() || 'My household';
      const displayName = $('signup-display-name')?.value.trim() || 'Member';
      const result = await window.DB.createAccount(email, password, name, displayName);
      if (result?.needsEmailConfirmation) {
        if (msg) msg.textContent = 'Account created. Confirm your email, then sign in. Your private household will be created on first sign-in.';
      } else {
        await bootApp();
      }
    } catch (err) { if (msg) msg.textContent = err?.message || 'Could not create account.'; }
    finally { if (btn) btn.disabled = false; }
  }, true);

  document.addEventListener('DOMContentLoaded', async () => {
    const session = await window.DB.getSession();
    if (session) {
      await bootApp();
    } else {
      setLoggedIn(false);
    }
  });
})();
