// Forecast loading with a local cache, so the roster neither refetches nor asks for location on every draw.
(() => {
  'use strict';

  const TTL = 30 * 60 * 1000;                 // how long a forecast is reused
  const POSITION_TTL = 6 * 60 * 60 * 1000;    // how long a position is reused before reading it again
  const CACHE_KEY = 'couple_pwa_weather';     // cleared at sign-out with the other account data
  const DENIED_KEY = 'roster_weather_denied';
  const PLACE_KEY = 'couple_pwa_weather_place'; // sessionStorage only: display labels, never coordinates
  let sessionPlace = null; // { key, line1, line2 } for this tab session only

  const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (_) {} };

  const readSession = () => { try { return JSON.parse(sessionStorage.getItem(PLACE_KEY) || 'null'); } catch (_) { return null; } };
  const writeSession = place => { sessionPlace = place; try { if (place) sessionStorage.setItem(PLACE_KEY, JSON.stringify(place)); else sessionStorage.removeItem(PLACE_KEY); } catch (_) {} };

  function cached() {
    try { return JSON.parse(read(CACHE_KEY) || 'null'); } catch (_) { return null; }
  }

  const round = value => Math.round(value * 100) / 100;   // about 1 km
  const keyOf = (lat, lon) => `${round(lat)},${round(lon)}`;

  const icon = code => code===0?'☀️':code<=2?'🌤️':code===3?'☁️':code<=48?'🌫️':code<=67||code>=80&&code<=82?'🌧️':(code<=77||code===85||code===86)?'🌨️':code>=95?'⛈️':'🌤️';
  // Colour mood for the weather card: condition first, then night/hot/cold.
  const condition = (code, temp, isDay = true) => {
    code = Number(code); temp = Number(temp);
    if (code >= 95) return 'storm';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
    if (code === 45 || code === 48) return 'fog';
    if (!isDay && code <= 2) return 'night';
    if (Number.isFinite(temp) && temp >= 32) return 'hot';
    if (Number.isFinite(temp) && temp <= 5) return 'cold';
    if (code === 0) return 'sunny';
    if (code <= 2) return 'partly';
    return 'cloudy';
  };
  const describe = code => code===0?'Sunny':code<=2?'Partly cloudy':code===3?'Cloudy':code<=48?'Foggy':code<=67||code>=80&&code<=82?'Rain':(code<=77||code===85||code===86)?'Snow':code>=95?'Thunderstorms':'Mixed';

  async function fetchForecast(lat, lon) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Invalid location.');
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=16`;
    const res = await fetch(url, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(15000) } : undefined);
    if (!res.ok) throw new Error('Forecast service unavailable.');
    const payload = await res.json();
    const daily = payload.daily || {};
    const days = {};
    (daily.time || []).forEach((date, i) => {
      const code = Number(daily.weather_code[i] ?? 3);
      const description = describe(code);
      days[date] = { code, icon: icon(code), description, kind: /rain|thunder/i.test(description) ? 'rainy' : /sunny|partly/i.test(description) ? 'sunny' : 'cloudy',
        temp: daily.temperature_2m_max?.[i], min: daily.temperature_2m_min?.[i], feels: daily.apparent_temperature_max?.[i], rain: daily.precipitation_probability_max?.[i], rainMm: daily.precipitation_sum?.[i], wind: daily.wind_speed_10m_max?.[i], uv: daily.uv_index_max?.[i], sunrise: daily.sunrise?.[i], sunset: daily.sunset?.[i] };
    });
    return { days, timezone: payload.timezone || '' };
  }


  const STATE_ABBR = { 'Victoria':'VIC', 'New South Wales':'NSW', 'Queensland':'QLD', 'South Australia':'SA', 'Western Australia':'WA', 'Tasmania':'TAS', 'Northern Territory':'NT', 'Australian Capital Territory':'ACT' };
  const clean = v => String(v || '').trim();

  // Precise place for display only. Exact coordinates go to the geocoder for
  // this one lookup and are never written to storage; only the two display
  // lines are kept, in sessionStorage, keyed by the ~1 km rounded spot.
  async function reversePlace(lat, lon) {
    const key = keyOf(lat, lon);
    const hit = sessionPlace?.key === key ? sessionPlace : readSession();
    if (hit?.key === key && hit.line1) { sessionPlace = hit; return hit; }
    let place = null;
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`;
      const res = await fetch(url, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } } : undefined);
      if (res.ok) {
        const data = await res.json();
        const a = data.address || {};
        const suburb = clean(a.suburb || a.city_district || a.town || a.village || a.city || a.municipality);
        const state = STATE_ABBR[clean(a.state)] || clean(a.state);
        const street = [clean(a.house_number), clean(a.road || a.pedestrian || a.footway)].filter(Boolean).join(' ');
        const exact = street || clean(a.amenity || a.building || a.neighbourhood || a.quarter) || suburb;
        if (exact) place = { key, line1: exact, line2: [suburb !== exact ? suburb : clean(a.city), state].filter(Boolean).join(', ') };
      }
    } catch (_) { /* fall through to the keyless fallback */ }
    if (!place) {
      try {
        const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
        const res = await fetch(url, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(6000) } : undefined);
        if (res.ok) {
          const data = await res.json();
          const suburb = clean(data.locality || data.city);
          const state = STATE_ABBR[clean(data.principalSubdivision)] || clean(data.principalSubdivisionCode).replace(/^AU-/, '') || clean(data.principalSubdivision);
          const info = data.localityInfo?.informative || [];
          const exact = clean([...info].reverse().find(x => x?.name && clean(x.name) !== suburb)?.name) || suburb;
          if (exact) place = { key, line1: exact, line2: [suburb !== exact ? suburb : clean(data.city), state].filter(Boolean).join(', ') };
        }
      } catch (_) { /* place stays null; card shows the timezone fallback */ }
    }
    if (place) writeSession(place);
    return place;
  }

  // Permission denied / geocoder down: suburb-ish fallback from the forecast
  // timezone (e.g. Australia/Melbourne -> Melbourne, VIC). No coordinates.
  function timezonePlace(timezone) {
    const city = clean(String(timezone || '').split('/').pop()).replace(/_/g, ' ');
    if (!city) return null;
    const state = { Melbourne:'VIC', Sydney:'NSW', Brisbane:'QLD', Adelaide:'SA', Perth:'WA', Hobart:'TAS', Darwin:'NT', Canberra:'ACT' }[city] || '';
    return { line1: city, line2: state };
  }

  async function locationGranted() {
    try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch (_) { return false; }
  }

  function position() {
    if (!navigator.geolocation) return Promise.reject(new Error('Weather needs location access, which this browser does not support.'));
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 12000, maximumAge: 3600000 }));
  }

  // `manual` means the person tapped for weather, the only time a blocked permission is tried again.
  // Returns { days, at }. Throws with .denied set when location is blocked.
  async function load({ manual = false, now = Date.now() } = {}) {
    if (manual) write(DENIED_KEY, null);
    else if (read(DENIED_KEY)) throw Object.assign(new Error('Location is blocked.'), { denied: true });

    const saved = cached();
    if (saved && saved.days && !manual && saved.at <= now && now - saved.at < TTL) {
      const place = (sessionPlace?.key === saved.key ? sessionPlace : readSession());
      return { days: saved.days, at: saved.at, place: place?.key === saved.key ? place : timezonePlace(saved.timezone) };
    }

    let lat = saved?.lat, lon = saved?.lon, positionedAt = saved?.positionedAt, exactLat = null, exactLon = null;
    const needPosition = manual || lat === undefined || (now - positionedAt >= POSITION_TTL && await locationGranted());
    if (needPosition) {
      try {
        const { coords } = await position();
        exactLat = coords.latitude; exactLon = coords.longitude; // transient: geocode only, never stored
        lat = round(coords.latitude); lon = round(coords.longitude); positionedAt = now;
      } catch (error) {
        if (error?.code !== 1) throw error;
        write(DENIED_KEY, '1'); write(CACHE_KEY, null); writeSession(null);
        throw Object.assign(new Error('Allow location access to show your local forecast.'), { denied: true });
      }
    }
    // A fresh forecast for the same spot is still good, even after reading the position again.
    const reuse = saved && saved.days && saved.key === keyOf(lat, lon) && saved.at <= now && now - saved.at < TTL;
    const forecast = reuse ? { days: saved.days, timezone: saved.timezone || '' } : await fetchForecast(lat, lon);
    const at = reuse ? saved.at : now;
    // Exact spot when we just read the position; otherwise the ~1 km rounded
    // spot still resolves suburb/state. Labels only, session cache only.
    const place = await reversePlace(exactLat ?? lat, exactLon ?? lon).catch(() => null)
      || timezonePlace(forecast.timezone);
    write(CACHE_KEY, JSON.stringify({ key: keyOf(lat, lon), lat, lon, positionedAt, at, days: forecast.days, timezone: forecast.timezone }));
    return { days: forecast.days, at, place };
  }

  window.Weather = Object.freeze({ load, TTL, reversePlace, timezonePlace, condition });
})();
