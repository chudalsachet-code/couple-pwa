(() => {
  function decodeBase64Url(value) {
    const pad='='.repeat((4-value.length%4)%4); const raw=atob((value+pad).replace(/-/g,'+').replace(/_/g,'/'));
    return Uint8Array.from(raw,c=>c.charCodeAt(0));
  }
  window.PushNotifications = {
    async init() {
      const host=document.querySelector('.header-actions'); if(!host || document.getElementById('push-enable-btn')) return;
      const b=document.createElement('button'); b.id='push-enable-btn'; b.type='button'; b.className='btn-ghost'; b.textContent='Enable notifications';
      b.addEventListener('click',()=>this.enable(b)); host.insertBefore(b,host.firstChild);
      try { const reg=await navigator.serviceWorker.ready; if(await reg.pushManager.getSubscription()) b.textContent='Notifications enabled'; } catch(e){console.warn(e);}
    },
    async enable(button) {
      const cfg=window.APP_CONFIG||{}; const db=window.DB; const client=db?.client?.(); const key=cfg.VAPID_PUBLIC_KEY;
      if(!client || !db?.currentUser?.id || !db?.currentHouseholdId) { alert('Please sign in first.'); return; }
      if(!key || key.includes('PASTE_')) { alert('Add the VAPID public key to js/config.js first.'); return; }
      try {
        button.disabled=true; button.textContent='Enabling…';
        const permission=await Notification.requestPermission(); if(permission!=='granted') throw new Error('Notification permission was not granted.');
        const reg=await navigator.serviceWorker.ready; let sub=await reg.pushManager.getSubscription();
        if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeBase64Url(key)});
        const j=sub.toJSON(); if(!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) throw new Error('Incomplete push subscription.');
        const {error}=await client.rpc('register_my_push_subscription',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_user_agent:navigator.userAgent}); if(error) throw error;
        button.textContent='Notifications enabled'; alert('This device is registered for push notifications.');
      } catch(e) { console.error(e); button.textContent='Enable notifications'; alert(e.message||'Could not register this device.'); }
      finally { button.disabled=false; }
    }
  };
})();
