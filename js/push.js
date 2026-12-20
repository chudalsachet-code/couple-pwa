/* Web Push registration for the Couple PWA. Requires an authenticated DB session. */
(() => {
  function decodeBase64Url(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from(raw, (char) => char.charCodeAt(0));
  }

  function setButtonState(button, text, disabled = false) {
    if (!button) return;
    button.textContent = text;
    button.disabled = disabled;
  }

  window.PushNotifications = {
    async init() {
      const host = document.querySelector('.header-actions');
      if (!host || document.getElementById('push-enable-btn')) return;

      const button = document.createElement('button');
      button.id = 'push-enable-btn';
      button.type = 'button';
      button.className = 'btn-ghost';
      button.textContent = 'Enable notifications';
      button.addEventListener('click', () => this.enable(button));
      host.insertBefore(button, host.firstChild);

      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setButtonState(button, 'Push unavailable', true);
        button.title = 'This browser or installed app does not support Web Push.';
        return;
      }

      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) setButtonState(button, 'Notifications enabled');
      } catch (error) {
        console.warn('Could not inspect push subscription:', error);
      }
    },

    async enable(button) {
      const cfg = window.APP_CONFIG || {};
      const client = window.DB?.client?.();
      const user = window.DB?.currentUser;
      const householdId = window.DB?.currentHouseholdId;
      const publicKey = cfg.VAPID_PUBLIC_KEY;

      if (!client || !user?.id || !householdId) {
        alert('Please sign in to Couple PWA before enabling notifications.');
        return;
      }
      if (!publicKey || publicKey.includes('PASTE_')) {
        alert('The VAPID public key has not been added to js/config.js yet.');
        return;
      }

      try {
        setButtonState(button, 'Enabling…', true);
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          throw new Error('Notification permission was not granted. Check iPhone Settings and try again.');
        }

        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeBase64Url(publicKey),
          });
        }

        const json = subscription.toJSON();
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
          throw new Error('The browser returned an incomplete push subscription.');
        }

        const { error } = await client.rpc('register_my_push_subscription', {
          p_endpoint: json.endpoint,
          p_p256dh: json.keys.p256dh,
          p_auth: json.keys.auth,
          p_user_agent: navigator.userAgent,
        });
        if (error) throw error;

        setButtonState(button, 'Notifications enabled');
        alert('This iPhone is now registered for Couple PWA push notifications.');
      } catch (error) {
        console.error('Push registration failed:', error);
        setButtonState(button, 'Enable notifications');
        alert(error?.message || 'Could not register this device.');
      } finally {
        if (button.textContent === 'Enabling…') {
          setButtonState(button, 'Enable notifications');
        }
        button.disabled = false;
      }
    },
  };
})();
