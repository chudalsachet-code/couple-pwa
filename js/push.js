(() => {
  // Bridge service-worker notification taps into the app shell. Keep one pending
  // payload when the app modules have not mounted yet (cold-start PWA launch).
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', event => {
      if (event.data?.type !== 'COUPLE_PWA_OPEN_HOUSEHOLD_CHAT') return;
      const detail = event.data.payload || {};
      if (typeof window.openHouseholdChatFromPush !== 'function') {
        window.__pendingHouseholdPushDeepLink = detail;
      }
      window.dispatchEvent(new CustomEvent('couple-pwa:household-chat-deeplink', { detail }));
      // Warm tap: reminder/briefing targets carry ?tab=… — navigate the open app.
      try {
        const tab = new URL(detail.url || '', location.href).searchParams.get('tab');
        const map = { reminders: 'alerts', home: 'home' };
        const target = map[tab] || tab;
        if (target && target !== 'household') if(window.AppNav?.go)window.AppNav.go(target);else document.querySelector(`[data-tab="${target}"]`)?.click();
      } catch (_) {}
    });
  }

  function decodeBase64Url(value) {
    const pad = '='.repeat((4 - value.length % 4) % 4);
    const raw = atob((value + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  function paint(button, enabled, busy = false, statusError = '') {
    button.classList.toggle('is-enabled', enabled);
    button.classList.toggle('is-busy', busy);
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', statusError
      ? 'Push notification status unavailable. Activate to retry.'
      : `Toggle push notifications; currently ${enabled ? 'on' : 'off'}`);
    if (statusError) button.title = statusError;
    else button.removeAttribute('title');
    button.disabled = busy;
    const status = busy ? (enabled?'On':'Off') : statusError ? 'Status unknown' : enabled ? 'On' : 'Off';
    button.innerHTML = `
      <span class="push-toggle-copy"><strong>Alerts</strong><small>${status}</small></span>
      <span class="ios-switch" aria-hidden="true"><span></span></span>
    `;
  }

  window.PushNotifications = {
    async init() {
      const host = document.querySelector('.header-more-popover');
      if (!host || document.getElementById('push-enable-btn')) return;
      const button = document.createElement('button');
      button.id = 'push-enable-btn';
      button.type = 'button';
      button.className = 'push-toggle';
      button.setAttribute('aria-label', 'Toggle push notifications for this device');
      button.addEventListener('click', () => this.toggle(button));
      const logout = host.querySelector('#logout-btn');
      if (logout) host.insertBefore(button, logout);
      else host.appendChild(button);
      paint(button, false, true);
      let enabled = false;
      let statusError = '';
      try {
        const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker not ready')), 5000))]);
        enabled = !!(await reg.pushManager.getSubscription());
      } catch (error) {
        statusError = 'Could not check notification status. Activate Alerts to retry.';
        console.warn('Could not read notification subscription:', error);
      }
      paint(button, enabled, false, statusError);
    },
    async toggle(button) {
      if (button.dataset.busy === 'true') return;
      button.dataset.busy = 'true';
      try { return await this.toggleOnce(button); }
      finally { delete button.dataset.busy; }
    },
    async toggleOnce(button) {
      const cfg = window.APP_CONFIG || {};
      const db = window.DB;
      const client = db?.client?.();
      if (!client || !db?.currentUser?.id || !db?.currentHouseholdId) {
        window.UI.notify('Please sign in first.');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          paint(button, true, true);
          const { error } = await client.rpc('unregister_my_push_subscription', {
            p_endpoint: existing.endpoint
          });
          if (error) throw error;
          const unsubscribed = await existing.unsubscribe();
          if (!unsubscribed) throw new Error('The browser could not turn notifications off.');
          paint(button, false);
          return;
        }

        const key = cfg.VAPID_PUBLIC_KEY;
        if (!key || key.includes('PASTE_')) throw new Error('Add the VAPID public key to js/config.js first.');
        paint(button, false, true);
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('Notification permission was not granted.');
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeBase64Url(key)
        });
        const json = sub.toJSON();
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
          await sub.unsubscribe();
          throw new Error('Incomplete push subscription.');
        }
        const { error } = await client.rpc('register_my_push_subscription', {
          p_endpoint: json.endpoint,
          p_p256dh: json.keys.p256dh,
          p_auth: json.keys.auth,
          p_user_agent: navigator.userAgent
        });
        if (error) {
          await sub.unsubscribe();
          throw error;
        }
        paint(button, true);
      } catch (error) {
        console.error('Notification toggle failed:', error);
        const reg = await navigator.serviceWorker.ready.catch(() => null);
        const active = !!(await reg?.pushManager.getSubscription().catch(() => null));
        paint(button, active);
        window.UI.notify(error?.message || 'Could not update notifications for this device.');
      }
    }
  };
})();
