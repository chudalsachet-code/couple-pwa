// Family map: opt-in location sharing + household-owner-only map.
// Privacy: a member shares only after turning the toggle on; the database
// (RLS) lets only the household owner read other members' rows. Turning the
// toggle off deletes the row. Sharing runs while the app is open.
(() => {
  const esc = (v) => String(v ?? '').replace(/[&<>\"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MIN_GAP_MS = 30000; // at most one upload every 30s…
  const MIN_MOVE_M = 25;    // …unless moved 25m+ (still capped by MIN_GAP_MS/2)
  let watchId = null;
  let lastSent = null; // {lat,lng,at}
  let map = null;
  let markers = new Map();
  let pollTimer = null;
  let leafletPromise = null;

  function distanceM(a, b) {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  // Throttle: first fix always; then send if 30s passed, or moved 25m+ after 15s.
  function shouldSend(prev, next, now) {
    if (!prev) return true;
    const gap = now - prev.at;
    if (gap >= MIN_GAP_MS) return true;
    return gap >= MIN_GAP_MS / 2 && distanceM(prev, next) >= MIN_MOVE_M;
  }
  function timeAgo(iso, now = Date.now()) {
    const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
  }
  const isOwner = (members, uid) => (members || []).some((m) => m.user_id === uid && m.role === 'admin');
  const notSetUp = (e) => /member_locations|schema cache|does not exist|42P01|PGRST205/i.test(`${e?.code || ''} ${e?.message || e || ''}`);
  const prefKey = () => `share_location_${window.DB?.currentUser?.id || 'anon'}`;

  function setStatus(text) {
    const el = document.querySelector('[data-location-status]');
    if (el) el.textContent = text;
  }
  function syncToggle() {
    const t = document.querySelector('[data-location-toggle]');
    if (t) t.checked = watchId !== null;
    const btn = document.querySelector('[data-open-location]');
    if (btn) btn.hidden = !isOwner(window.DB?.members, window.DB?.currentUser?.id);
  }

  async function send(pos) {
    if (!window.DB?.currentUser?.id || !window.DB?.currentHouseholdId) return;
    const now = Date.now();
    const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    if (!shouldSend(lastSent, next, now)) return;
    lastSent = { ...next, at: now };
    const { error } = await window.supabaseClient.from('member_locations').upsert({
      user_id: window.DB.currentUser.id,
      household_id: window.DB.currentHouseholdId,
      lat: next.lat, lng: next.lng,
      accuracy: pos.coords.accuracy ?? null,
      updated_at: new Date(now).toISOString(),
    }, { onConflict: 'user_id' });
    if (error) {
      setStatus(notSetUp(error) ? 'Not set up yet — owner needs one Supabase step.' : 'Could not share. Check connection.');
      if (notSetUp(error)) stopSharing(false);
    } else {
      setStatus(`On · updated ${new Date(now).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}`);
    }
  }

  function startSharing() {
    if (watchId !== null) return;
    if (!('geolocation' in navigator)) { setStatus('Location not supported on this device.'); syncToggle(); return; }
    if (!window.DB?.currentUser?.id || !window.DB?.currentHouseholdId) { setStatus('Sign in first.'); syncToggle(); return; }
    setStatus('Asking permission…');
    watchId = navigator.geolocation.watchPosition(send, (err) => {
      if (err.code === 1) {
        setStatus('Permission denied. Allow location for this app in device Settings, then try again.');
        stopSharing(true);
      } else setStatus('Waiting for GPS…');
    }, { enableHighAccuracy: false, maximumAge: 30000, timeout: 30000 });
    try { localStorage.setItem(prefKey(), '1'); } catch (_) {}
    syncToggle();
  }

  async function stopSharing(clearPref = true) {
    if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    lastSent = null;
    if (clearPref) { try { localStorage.removeItem(prefKey()); } catch (_) {} }
    if (window.DB?.currentUser?.id) {
      await window.supabaseClient.from('member_locations').delete().eq('user_id', window.DB.currentUser.id).then(() => {}, () => {});
    }
    if (clearPref) setStatus('Off');
    syncToggle();
  }

  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletPromise) return leafletPromise;
    leafletPromise = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
      css.crossOrigin = '';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      js.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
      js.crossOrigin = '';
      js.onload = () => resolve(window.L);
      js.onerror = () => { leafletPromise = null; reject(new Error('Map could not load. Check connection.')); };
      document.head.appendChild(js);
    });
    return leafletPromise;
  }

  async function fetchRows() {
    const { data, error } = await window.supabaseClient.from('member_locations')
      .select('user_id,lat,lng,accuracy,updated_at')
      .eq('household_id', window.DB.currentHouseholdId);
    if (error) throw error;
    const names = new Map((window.DB.members || []).map((m) => [m.user_id, m.display_name || 'Member']));
    return (data || []).map((r) => ({ ...r, name: names.get(r.user_id) || 'Member' }));
  }

  async function refreshMap(fit = false) {
    const list = document.querySelector('[data-location-list]');
    const empty = document.querySelector('[data-location-empty]');
    let rows;
    try { rows = await fetchRows(); } catch (e) {
      if (empty) { empty.hidden = false; empty.textContent = notSetUp(e) ? 'Not set up yet — run the one Supabase step (docs/APPLY_LOCATION_MAP.md).' : 'Could not load locations.'; }
      if (list) list.innerHTML = '';
      return;
    }
    if (empty) { empty.hidden = rows.length > 0; empty.textContent = 'No one sharing yet'; }
    const L = window.L;
    if (L && map) {
      const seen = new Set();
      rows.forEach((r) => {
        seen.add(r.user_id);
        const label = `<strong>${esc(r.name)}</strong><br>Updated ${esc(timeAgo(r.updated_at))}${r.accuracy ? `<br>±${Math.round(r.accuracy)}m` : ''}`;
        if (markers.has(r.user_id)) markers.get(r.user_id).setLatLng([r.lat, r.lng]).setPopupContent(label);
        else {
          const icon = L.divIcon({ className: 'loc-pin', html: `<span>${esc((r.name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`, iconSize: [36, 36], iconAnchor: [18, 18] });
          markers.set(r.user_id, L.marker([r.lat, r.lng], { icon }).addTo(map).bindPopup(label));
        }
      });
      [...markers.keys()].filter((id) => !seen.has(id)).forEach((id) => { markers.get(id).remove(); markers.delete(id); });
      if (fit && rows.length === 1) map.setView([rows[0].lat, rows[0].lng], 15);
      else if (fit && rows.length > 1) map.fitBounds(rows.map((r) => [r.lat, r.lng]), { padding: [40, 40] });
    }
    if (list) {
      list.innerHTML = rows.map((r) => `<button type="button" class="loc-row" data-loc-focus="${esc(r.user_id)}"><span class="loc-avatar">${esc((r.name || '?').trim().charAt(0).toUpperCase() || '?')}</span><span class="loc-row-name">${esc(r.name)}</span><small>${esc(timeAgo(r.updated_at))}</small></button>`).join('');
      list.querySelectorAll('[data-loc-focus]').forEach((b) => b.addEventListener('click', () => {
        const r = rows.find((x) => x.user_id === b.dataset.locFocus);
        if (r && map) { map.setView([r.lat, r.lng], Math.max(map.getZoom(), 15)); markers.get(r.user_id)?.openPopup(); }
      }));
    }
  }

  function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

  async function renderMap() {
    const root = document.getElementById('view-location');
    if (!root) return;
    if (!isOwner(window.DB?.members, window.DB?.currentUser?.id)) {
      root.innerHTML = '<p class="label-hint">Family map is only for the household owner.</p>';
      stopPolling();
      return;
    }
    if (!root.querySelector('[data-location-map]')) {
      root.innerHTML = `
        <div class="loc-head"><h3>Family map</h3><button type="button" class="account-btn" data-location-refresh>Refresh</button></div>
        <div class="loc-map" data-location-map aria-label="Map of sharing members"></div>
        <p class="label-hint" data-location-empty hidden>No one sharing yet</p>
        <div class="loc-list" data-location-list></div>
        <p class="label-hint">Only you can see this. Members share only if they turn it on.</p>`;
      root.querySelector('[data-location-refresh]').addEventListener('click', () => refreshMap(true));
      map = null; markers = new Map();
    }
    try {
      const L = await loadLeaflet();
      if (!map) {
        map = L.map(root.querySelector('[data-location-map]')).setView([-33.8688, 151.2093], 11);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
      }
      setTimeout(() => map.invalidateSize(), 60);
    } catch (e) {
      const empty = root.querySelector('[data-location-empty]');
      if (empty) { empty.hidden = false; empty.textContent = e.message; }
    }
    await refreshMap(true);
    stopPolling();
    pollTimer = setInterval(() => { if (!document.hidden && !root.classList.contains('hidden')) refreshMap(false); }, 30000);
  }

  function init() {
    const toggle = document.querySelector('[data-location-toggle]');
    if (toggle && !toggle.dataset.bound) {
      toggle.dataset.bound = '1';
      toggle.addEventListener('change', () => { toggle.checked ? startSharing() : stopSharing(true); });
    }
    syncToggle();
    // Resume sharing if this user left it on (permission already granted).
    try {
      if (localStorage.getItem(prefKey()) === '1' && watchId === null) startSharing();
      else if (watchId === null) setStatus('Off');
    } catch (_) {}
  }

  document.addEventListener('roster:ready', init);
  document.addEventListener('click', (e) => {
    if (e.target.closest('.header-more-menu summary')) { init(); }
  });
  window.LocationShare = { shouldSend, distanceM, timeAgo, isOwner, startSharing, stopSharing, init };
  window.LocationView = { render: renderMap, stopPolling };
})();
