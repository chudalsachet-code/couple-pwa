(() => {
  const $ = (id) => document.getElementById(id);

  function setLoggedIn(loggedIn) {
    $('auth-screen')?.classList.toggle('hidden', loggedIn);
    $('app-screen')?.classList.toggle('hidden', !loggedIn);
  }

  async function switchTab(tab) {
    try { localStorage.setItem('couple_pwa_active_tab', tab); } catch (_) {}
    ['roster', 'shopping', 'history'].forEach((name) => {
      $(`view-${name}`)?.classList.toggle('hidden', name !== tab);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    if ($('header-title')) {
      $('header-title').textContent = tab[0].toUpperCase() + tab.slice(1);
    }
    if (tab === 'roster' && window.RosterView) await window.RosterView.render();
    if (tab === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
    if (tab === 'history' && window.HistoryView) await window.HistoryView.render();
  }

  async function bootApp() {
    setLoggedIn(true);
    if ($('sync-status')) {
      $('sync-status').textContent = window.DB?.isConfigured ? 'Synced' : 'Local mode';
    }
    if ($('user-badge')) {
      $('user-badge').textContent = `Hi ${window.DB.currentPersonName || 'Sachet'}!`;
    }
    window.DB.subscribeRealtime(async (table) => {
      if (table === 'shifts' && window.RosterView) await window.RosterView.render();
      if (table === 'shopping' && window.ShoppingView) await window.ShoppingView.render();
      if (table === 'history' && window.HistoryView) await window.HistoryView.render();
    });
    const savedTab = localStorage.getItem('couple_pwa_active_tab');
const initialTab = ['roster', 'shopping', 'history'].includes(savedTab) ? savedTab : 'roster';
await switchTab(initialTab);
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

  document.addEventListener('DOMContentLoaded', async () => {
    const session = await window.DB.getSession();
    if (session) {
      await bootApp();
    } else {
      setLoggedIn(false);
    }
  });
})();
