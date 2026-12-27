// Stored session? Keep the splash until the app confirms it — the
// sign-in screen must never flash for a signed-in person (update reload).
try {
  var hasSession = Object.keys(localStorage).some(function (k) { return /auth-token/.test(k); });
  if (hasSession) document.documentElement.dataset.booting = '1';
  else document.getElementById('boot-splash').remove();
} catch (_) { document.getElementById('boot-splash')?.remove(); }
