// Push endpoints are stored from the browser, so treat them as untrusted:
// the worker must only ever POST to a real browser push service, never to an
// arbitrary URL a signed-in account planted in push_subscriptions.
// Keep in sync with supabase/functions/send-reminder-push/endpoint.mjs
// (Edge Functions deploy per-folder, so this file is duplicated on purpose).
const PUSH_HOSTS = [
  "fcm.googleapis.com", // Chrome / Edge / Brave / Android
  "updates.push.services.mozilla.com", // Firefox
  "push.services.mozilla.com",
];
const PUSH_HOST_SUFFIXES = [
  ".push.apple.com", // Safari / iOS
  ".notify.windows.com", // Edge / Windows WNS
  ".push.services.mozilla.com",
];

export function isAllowedPushEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}
