// Writes made while offline, kept in IndexedDB until the connection returns.
// Every entry has a key that makes repeating it harmless, and entries are sent in the order they were made.
// A queued write is only dropped when the server refuses it for good; losing
// the connection, a server error, rate limiting or an expired session keeps
// it queued (and keeps everything behind it in order) for the next flush.
(() => {
  'use strict';

  function indexedStore() {
    const open = () => new Promise((resolve, reject) => {
      const request = indexedDB.open('roster-offline', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('writes')) {
          request.result.createObjectStore('writes', { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Offline queue could not be opened.'));
      // Another tab holding the database open must not hang every write
      // forever; failing loudly beats a queue that never settles.
      request.onblocked = () => reject(new Error('Offline queue is blocked by another tab.'));
    });
    const run = async (mode, action) => {
      const db = await open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('writes', mode);
          const request = action(tx.objectStore('writes'));
          tx.oncomplete = () => resolve(request.result);
          tx.onerror = tx.onabort = () => reject(tx.error || new Error('Offline queue write failed.'));
        });
      } finally { db.close(); }
    };
    return {
      all: () => run('readonly', s => s.getAll()),
      put: entry => run('readwrite', s => s.put(entry)),
      remove: key => run('readwrite', s => s.delete(key))
    };
  }

  const errorStatus = error => {
    const status = error?.status ?? error?.response?.status ?? error?.cause?.status;
    return typeof status === 'number' ? status : null;
  };

  // Transport/server trouble that says nothing about the write itself: the
  // write may well succeed later, so it must be queued/kept, never dropped.
  // Covers the browser fetch-failure wordings, Chromium net:: codes, aborts
  // and timeouts, plus 408/429/5xx when the caller kept the HTTP status.
  const isNetworkError = error => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const status = errorStatus(error);
    if (status === 0 || status === 408 || status === 425 || status === 429 || (status !== null && status >= 500)) return true;
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') return true;
    return /failed to fetch|networkerror|load failed|fetch failed|network request failed|err_(?:internet|network|connection|timed_out|name_not_resolved|address_unreachable|empty_response|socket)|connection (?:reset|refused|closed|aborted)|timed? ?out|timeout|operation was aborted|network (?:is )?(?:offline|unreachable)/i
      .test(String(error?.message || error || ''));
  };

  // For flushing: an expired session is also not the write's fault. Keep the
  // entry queued so it can go out after sign-in/refresh instead of being
  // silently discarded. (Not folded into isNetworkError: callers use that to
  // decide whether to queue a fresh write or serve a cached list, where an
  // auth failure should surface rather than be papered over.)
  const isRetryableError = error => isNetworkError(error)
    || errorStatus(error) === 401
    || /jwt expired|invalid jwt|token (?:has )?expired|session (?:has )?expired|not authenticated|unauthorized/i
      .test(String(error?.message || error || ''));

  // entry = { kind, op, id, owner, data }
  function create(store) {
    const flushingByOwner = new Map(); // owner -> in-flight flush promise
    let lastToken = 0;
    let mutexChain = Promise.resolve();

    // Serializes the short read-modify-write sections (add, claim, remove)
    // within this tab, and across tabs where Web Locks is available, so a
    // delete cannot collapse an add that another tab is mid-send on. The
    // network send itself happens outside the lock.
    function withMutex(action) {
      const run = () => {
        const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
        return locks?.request ? locks.request('roster-offline-queue', action) : action();
      };
      const result = mutexChain.then(run, run);
      mutexChain = result.catch(() => {});
      return result;
    }

    async function list(owner) {
      return (await store.all())
        .filter(e => e && e.owner === owner)
        .sort((a, b) => ((a.seq || 0) - (b.seq || 0)) || String(a.key).localeCompare(String(b.key)));
    }

    // Sync-state UI hook: the app pill already listens for 'sync:pending'.
    // Announce from the queue itself so the count stays right during a long
    // flush (and for callers that forget), not just at add/flush boundaries.
    function announce(owner, count) {
      try {
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sync:pending', { detail: { count, owner } }));
        }
      } catch (_) { /* UI hook only; never break queueing */ }
    }

    const versionOf = entry => entry.rev ?? entry.seq;

    async function add(entry) {
      if (!entry || !entry.kind || !entry.op || !entry.owner || entry.id === undefined || entry.id === null || entry.id === '') {
        throw new TypeError('Queued write needs kind, op, id and owner.');
      }
      const count = await withMutex(async () => {
        const entries = await list(entry.owner);
        if (entry.op === 'delete') {
          const same = entries.filter(e => e.kind === entry.kind && e.id === entry.id);
          for (const e of same) await store.remove(e.key);
          // Something added and deleted while offline never needs to reach
          // the server — unless that add is already being sent (claimed, or
          // a flush for this owner is running), in which case the delete
          // must be queued behind it or the record would survive.
          if (same.some(e => e.op === 'add') && !same.some(e => e.claimed) && !flushingByOwner.has(entry.owner)) {
            return (await list(entry.owner)).length;
          }
        }
        const key = `${entry.owner}|${entry.kind}:${entry.op}:${entry.id}`;
        const earlier = entries.find(e => e.key === key);
        // Strictly increasing even across reloads and clock changes: never
        // reuse a seq/rev already in the store for this owner. `rev` changes
        // on every replacement so flush can tell "the entry I sent" apart
        // from "the same entry edited while sending" — seq alone could not,
        // because a re-add deliberately keeps its original place in line.
        const token = Math.max(
          Date.now(), lastToken + 1,
          ...entries.map(e => Math.max(e.seq || 0, e.rev || 0) + 1)
        );
        lastToken = token;
        await store.put({
          ...entry, key, rev: token,
          seq: earlier && entry.op === 'add' ? earlier.seq : token
        });
        return (await list(entry.owner)).length;
      });
      announce(entry.owner, count);
    }

    // Sends in order. A retryable failure stops and keeps the rest; a refusal drops that one entry.
    // Single-flight is per owner: flushing one account must not swallow a
    // flush for another (e.g. after an account switch mid-flush).
    function flush(owner, send) {
      const inFlight = flushingByOwner.get(owner);
      if (inFlight) return inFlight;
      const run = (async () => {
        const failed = [];
        let sent = 0;
        let deferred = false;
        const attempted = new Set();
        // Read again after each send, so writes made while sending are not missed.
        for (;;) {
          // Claim the head entry under the mutex before sending, so a
          // concurrent add-then-delete can see it is already on its way.
          const entry = await withMutex(async () => {
            const [first] = await list(owner);
            if (!first) return null;
            const claimed = { ...first, claimed: true };
            try { await store.put(claimed); } catch (_) { /* claim is advisory; still send */ }
            return claimed;
          });
          if (!entry) break;
          const attemptKey = `${entry.key}|${versionOf(entry)}`;
          if (attempted.has(attemptKey)) {
            // Sent/refused already but still at the head: removing it must
            // have failed. Stop instead of replaying it in a tight loop;
            // the next flush retries (sends are idempotent by key).
            deferred = true;
            break;
          }
          attempted.add(attemptKey);
          try { await send(entry); sent += 1; }
          catch (error) {
            if (isRetryableError(error)) {
              deferred = true;
              // Unclaim and count the attempt, but only if the entry was
              // not replaced or cleared while sending.
              const count = await withMutex(async () => {
                const current = (await list(owner)).find(e => e.key === entry.key);
                if (current && versionOf(current) === versionOf(entry)) {
                  const { claimed, ...rest } = current;
                  await store.put({ ...rest, attempts: (current.attempts || 0) + 1 });
                }
                return (await list(owner)).length;
              }).catch(() => null);
              if (count !== null) announce(owner, count);
              break;
            }
            failed.push({ entry, error });
          }
          // Keep it if it was replaced (ticked again) while it was being sent.
          const count = await withMutex(async () => {
            const current = (await list(owner)).find(e => e.key === entry.key);
            if (current && versionOf(current) === versionOf(entry)) await store.remove(entry.key);
            return (await list(owner)).length;
          });
          announce(owner, count);
        }
        const remaining = (await list(owner).catch(() => [])).length;
        return { sent, failed, remaining, deferred };
      })().finally(() => { flushingByOwner.delete(owner); });
      flushingByOwner.set(owner, run);
      return run;
    }

    // What the list should look like once the queued writes have been sent.
    async function overlay(owner, kind, rows) {
      let result = [...rows];
      for (const e of await list(owner)) {
        if (e.kind !== kind) continue;
        const data = e.data || {};
        if (e.op === 'add') result = [...result.filter(r => r.id !== e.id), { ...data, pending: true }];
        if (kind === 'expenses' && e.op === 'update') result = result.map(r => r.id === e.id ? { ...r, ...data, pending: true } : r);
        if (kind === 'categories' && e.op === 'remember') result = [...result.filter(r => r.category_key !== data.category_key), { ...data, pending: true }].sort((a,b) => String(b.last_used_at).localeCompare(String(a.last_used_at)));
        if (e.op === 'toggle') result = result.map(r => r.id === e.id ? { ...r, checked: data.checked, pending: true } : r);
        if (e.op === 'delete') result = result.filter(r => r.id !== e.id);
        if (kind === 'recurring' && e.op === 'pay') result = result.map(r => r.id === (data.recurring_id || e.id) ? { ...r, next_due: data.next_due, covered_amount: 0, pending: true, ...(data.installment ? { payments_made: data.installment.payments_made, is_active: data.installment.complete ? false : r.is_active } : {}) } : r);
        if (kind === 'recurring' && e.op === 'cover') result = result.map(r => r.id === e.id ? { ...r, covered_amount: data.covered_amount, pending: true } : r);
      }
      return result;
    }

    async function status(owner) {
      const entries = await list(owner);
      return { count: entries.length, syncing: flushingByOwner.has(owner) };
    }

    async function clear() {
      await withMutex(async () => {
        for (const e of await store.all()) await store.remove(e.key);
      });
    }

    return { add, list, flush, overlay, clear, status };
  }

  window.OfflineQueue = Object.freeze({ create, indexedStore, isNetworkError, isRetryableError });
})();
