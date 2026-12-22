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
    });
  }

  function decodeBase64Url(value) {
    const pad = '='.repeat((4 - value.length % 4) % 4);
    const raw = atob((value + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  function paint(button, enabled, busy = false) {
    button.classList.toggle('is-enabled', enabled);
    button.classList.toggle('is-busy', busy);
    button.setAttribute('aria-pressed', String(enabled));
    button.disabled = busy;
    button.innerHTML = `
      <span class="push-toggle-copy"><strong>Alerts</strong><small>${busy ? 'Updating…' : enabled ? 'On' : 'Off'}</small></span>
      <span class="ios-switch" aria-hidden="true"><span></span></span>
    `;
  }

  window.PushNotifications = {
    async init() {
      const host = document.querySelector('.header-actions');
      if (!host || document.getElementById('push-enable-btn')) return;
      const button = document.createElement('button');
      button.id = 'push-enable-btn';
      button.type = 'button';
      button.className = 'push-toggle';
      button.setAttribute('aria-label', 'Toggle push notifications for this device');
      button.addEventListener('click', () => this.toggle(button));
      host.insertBefore(button, host.firstChild);
      paint(button, false, true);
      let enabled = false;
      try {
        const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => setTimeout(() => reject(new Error('Service worker not ready')), 5000))]);
        enabled = !!(await reg.pushManager.getSubscription());
      } catch (error) { console.warn('Could not read notification subscription:', error); }
      paint(button, enabled);
    },
    async toggle(button) {
      const cfg = window.APP_CONFIG || {};
      const db = window.DB;
      const client = db?.client?.();
      if (!client || !db?.currentUser?.id || !db?.currentHouseholdId) {
        alert('Please sign in first.');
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
        alert(error?.message || 'Could not update notifications for this device.');
      }
    }
  };
})();
