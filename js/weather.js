// Forecast loading with a local cache, so the roster neither refetches nor asks for location on every draw.
(() => {
  'use strict';

  const TTL = 30 * 60 * 1000;                 // how long a forecast is reused
  const POSITION_TTL = 6 * 60 * 60 * 1000;    // how long a position is reused before reading it again
  const CACHE_KEY = 'couple_pwa_weather';     // cleared at sign-out with the other account data
  const DENIED_KEY = 'roster_weather_denied';

  const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (_) {} };

  function cached() {
    try { return JSON.parse(read(CACHE_KEY) || 'null'); } catch (_) { return null; }
  }

  const round = value => Math.round(value * 100) / 100;   // about 1 km
  const keyOf = (lat, lon) => `${round(lat)},${round(lon)}`;

  const icon = code => code===0?'☀️':code<=2?'🌤️':code===3?'☁️':code<=48?'🌫️':code<=67||code>=80&&code<=82?'🌧️':(code<=77||code===85||code===86)?'🌨️':code>=95?'⛈️':'🌤️';
  const describe = code => code===0?'Sunny':code<=2?'Partly cloudy':code===3?'Cloudy':code<=48?'Foggy':code<=67||code>=80&&code<=82?'Rain':(code<=77||code===85||code===86)?'Snow':code>=95?'Thunderstorms':'Mixed';

  async function fetchForecast(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=16`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Forecast service unavailable.');
    const daily = (await res.json()).daily || {};
    const days = {};
    (daily.time || []).forEach((date, i) => {
      const code = Number(daily.weather_code[i] ?? 3);
      const description = describe(code);
      days[date] = { icon: icon(code), description, kind: /rain|thunder/i.test(description) ? 'rainy' : /sunny|partly/i.test(description) ? 'sunny' : 'cloudy',
        temp: daily.temperature_2m_max?.[i], min: daily.temperature_2m_min?.[i], feels: daily.apparent_temperature_max?.[i], rain: daily.precipitation_probability_max?.[i], rainMm: daily.precipitation_sum?.[i], wind: daily.wind_speed_10m_max?.[i], uv: daily.uv_index_max?.[i], sunrise: daily.sunrise?.[i], sunset: daily.sunset?.[i] };
    });
    return days;
  }

  async function locationGranted() {
    try { return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'; } catch (_) { return false; }
  }

  function position() {
    if (!navigator.geolocation) return Promise.reject(Object.assign(new Error('This browser does not support location. Enable location in device settings or use a supported browser.'), { denied: true }));
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 12000, maximumAge: 3600000 }));
  }

  // Convert the forecast coordinates into a human-readable place name.
  // This runs only when a position is first seen (or an older cache has no name).
  async function reverseGeocode(lat, lon) {
    try {
      const params = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '14', addressdetails: '1' });
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, { headers: { 'Accept-Language': 'en-AU', Accept: 'application/json' } });
      if (!response.ok) return '';
      const address = (await response.json()).address || {};
      const locality = address.suburb || address.neighbourhood || address.locality || address.city_district || address.town || address.village || address.city || address.municipality || address.county;
      return [locality, address.city && locality !== address.city ? address.city : '', address.state, address.country]
        .filter((part, index, all) => part && all.indexOf(part) === index)
        .join(', ');
    } catch (_) {
      // A geocoding outage must never prevent the weather forecast from loading.
      return '';
    }
  }

  // `manual` means the person tapped for weather, the only time a blocked permission is tried again.
  // Returns { days, at }. Throws with .denied set when location is blocked.
  async function load({ manual = false, now = Date.now() } = {}) {
    if (manual) write(DENIED_KEY, null);
    const saved = cached();
    if (!manual && read(DENIED_KEY)) {
      if (saved?.days) return { days: saved.days, at: saved.at, place: saved.place || '' };
      throw Object.assign(new Error('Location is blocked.'), { denied: true });
    }
    if (saved && !manual && now - saved.at < TTL) {
      let place = saved.place || '';
      if ((!place || saved.placePrecision !== 'suburb-v1') && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) {
        const detailedPlace = await reverseGeocode(saved.lat, saved.lon);
        if (detailedPlace) {
          place = detailedPlace;
          write(CACHE_KEY, JSON.stringify({ ...saved, place, placePrecision: 'suburb-v1' }));
        }
      }
      return { days: saved.days, at: saved.at, place };
    }

    let lat = saved?.lat, lon = saved?.lon, positionedAt = saved?.positionedAt;
    const needPosition = manual || lat === undefined || (now - positionedAt >= POSITION_TTL && await locationGranted());
    if (needPosition) {
      try {
        const { coords } = await position();
        lat = round(coords.latitude); lon = round(coords.longitude); positionedAt = now;
      } catch (error) {
        if (error?.code === 1) {
          write(DENIED_KEY, '1');
          if (saved?.days) return { days: saved.days, at: saved.at, place: saved.place || '' };
          throw Object.assign(new Error('Allow location access to show your local forecast.'), { denied: true });
        }
        if (error?.code === 3 || error?.name === 'TimeoutError') {
          if (saved?.days) return { days: saved.days, at: saved.at, place: saved.place || '' };
          throw new Error('Location is taking too long. Check your connection and try again.');
        }
        if (saved?.days) return { days: saved.days, at: saved.at, place: saved.place || '' };
        throw error;
      }
    }
    // A fresh forecast for the same spot is still good, even after reading the position again.
    const reuse = saved && saved.key === keyOf(lat, lon) && now - saved.at < TTL;
    let days, at;
    try {
      days = reuse ? saved.days : await fetchForecast(lat, lon);
      at = reuse ? saved.at : now;
    } catch (error) {
      if (!saved?.days) throw error;
      return { days: saved.days, at: saved.at, place: saved.place || '' };
    }
    const samePosition = saved && saved.key === keyOf(lat, lon);
    let place = samePosition && saved.place && saved.placePrecision === 'suburb-v1'
      ? saved.place
      : await reverseGeocode(lat, lon);
    if (!place && samePosition) place = saved.place || '';
    write(CACHE_KEY, JSON.stringify({ key: keyOf(lat, lon), lat, lon, positionedAt, at, days, place, placePrecision: 'suburb-v1' }));
    return { days, at, place };
  }

  window.Weather = Object.freeze({ load, TTL });
})();
