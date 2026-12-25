// Writes made while offline (shopping and reminders only), kept in IndexedDB until the connection returns.
// Every entry has a key that makes repeating it harmless, and entries are sent in the order they were made.
(() => {
  'use strict';

  function indexedStore() {
    const open = () => new Promise((resolve, reject) => {
      const request = indexedDB.open('roster-offline', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('writes', { keyPath: 'key' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const run = async (mode, action) => {
      const db = await open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('writes', mode);
          const request = action(tx.objectStore('writes'));
          tx.oncomplete = () => resolve(request.result);
          tx.onerror = tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    };
    return {
      all: () => run('readonly', s => s.getAll()),
      put: entry => run('readwrite', s => s.put(entry)),
      remove: key => run('readwrite', s => s.delete(key))
    };
  }

  const isNetworkError = error => (typeof navigator !== 'undefined' && navigator.onLine === false)
    || /failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(String(error?.message || error || ''));

  // Worth trying again later: no connection, an expired sign-in, throttling or a server-side fault.
  // Anything else (validation, RLS, constraints) will be refused every time.
  const isAuthError = error => error?.status === 401 || /^PGRST30[13]$/.test(error?.code || '') || /jwt (is )?expired/i.test(String(error?.message || ''));
  const isTransientError = error => isNetworkError(error) || isAuthError(error)
    || error?.status === 408 || error?.status === 429 || error?.status >= 500;
  const MAX_SERVER_ATTEMPTS = 8;

  // entry = { kind: 'shopping'|'reminders', op: 'add'|'toggle'|'delete', id, owner, data }
  function create(store) {
    const flushing = new Map();
    let lastSeq = 0;

    async function everything(owner) {
      return (await store.all()).filter(e => e.owner === owner).sort((a, b) => a.seq - b.seq);
    }
    // Waiting to be sent. Refused writes are kept apart until the person retries or discards them.
    const list = async owner => (await everything(owner)).filter(e => !e.dead);
    const failures = async owner => (await everything(owner)).filter(e => e.dead);

    async function retry(owner) {
      for (const { dead, attempts, ...entry } of await failures(owner)) await store.put(entry);
    }
    async function discard(owner) {
      for (const entry of await failures(owner)) await store.remove(entry.key);
    }

    async function add(entry) {
      const entries = await everything(entry.owner);
      if (entry.op === 'delete') {
        const same = entries.filter(e => e.kind === entry.kind && e.id === entry.id);
        for (const e of same) await store.remove(e.key);
        // Something added and deleted while offline never needs to reach the server.
        if (same.some(e => e.op === 'add') && !flushing.has(entry.owner)) return;
      }
      const key = entry.idempotencyKey
        ? `${entry.owner}|${entry.kind}:idem:${entry.idempotencyKey}`
        : `${entry.owner}|${entry.kind}:${entry.op}:${entry.id}`;
      const earlier = entries.find(e => e.key === key);
      lastSeq = Math.max(lastSeq + 1, Date.now());
      await store.put({ ...entry, key, seq: earlier && entry.op === 'add' ? earlier.seq : lastSeq });
    }

    // Sends in order. A temporary failure stops and keeps the rest; a refusal sets that one entry aside.
    function flush(owner, send) {
      if (flushing.has(owner)) return flushing.get(owner);
      const task = (async () => {
        const failed = [];
        let sent = 0;
        // Read again after each send, so writes made while sending are not missed.
        for (let [entry] = await list(owner); entry; [entry] = await list(owner)) {
          let refusal = null;
          try { await send(entry); sent += 1; }
          catch (error) {
            const attempts = (entry.attempts || 0) + (isNetworkError(error) || isAuthError(error) ? 0 : 1);
            if (isTransientError(error) && attempts < MAX_SERVER_ATTEMPTS) {
              const waiting = (await list(owner)).find(e => e.key === entry.key);
              if (waiting?.seq === entry.seq) await store.put({ ...waiting, attempts });
              break;
            }
            failed.push({ entry, error });
            refusal = error;
          }
          // Keep it if it was replaced (ticked again) while it was being sent.
          const current = (await list(owner)).find(e => e.key === entry.key);
          if (current?.seq !== entry.seq) continue;
          // `discard` marks a write that was already compensated, so retrying it would be wrong.
          if (refusal && !refusal.discard) await store.put({ ...current, dead: { message: String(refusal.message || refusal), at: Date.now() } });
          else await store.remove(entry.key);
        }
        return { sent, failed };
      })();
      const tracked = task.finally(() => {
        if (flushing.get(owner) === tracked) flushing.delete(owner);
      });
      flushing.set(owner, tracked);
      return tracked;
    }

    // What the list should look like once the queued writes have been sent.
    async function overlay(owner, kind, rows) {
      let result = [...rows];
      for (const e of await list(owner)) {
        if (e.kind !== kind) continue;
        if (e.op === 'add') result = [...result.filter(r => r.id !== e.id), { ...e.data, pending: true }];
        if (kind === 'expenses' && e.op === 'update') result = result.map(r => r.id === e.id ? { ...r, ...e.data, pending: true } : r);
        if (kind === 'categories' && e.op === 'remember') result = [...result.filter(r => r.category_key !== e.data.category_key), { ...e.data, pending: true }].sort((a,b) => String(b.last_used_at).localeCompare(String(a.last_used_at)));
        if (e.op === 'toggle') result = result.map(r => r.id === e.id ? { ...r, checked: e.data.checked, pending: true } : r);
        if (e.op === 'delete') result = result.filter(r => r.id !== e.id);
        if (kind === 'recurring' && e.op === 'delete') result = result.filter(r => r.id !== e.id);
        if (kind === 'recurring' && e.op === 'pay') result = result.map(r => r.id === (e.data.recurring_id || e.id) ? { ...r, next_due: e.data.next_due, covered_amount: 0, pending: true } : r);
        if (kind === 'recurring' && e.op === 'cover') result = result.map(r => r.id === e.id ? { ...r, covered_amount: e.data.covered_amount, pending: true } : r);
      }
      return result;
    }

    async function clear() {
      for (const e of await store.all()) await store.remove(e.key);
    }

    return { add, list, failures, retry, discard, flush, overlay, clear };
  }

  window.OfflineQueue = Object.freeze({ create, indexedStore, isNetworkError, isTransientError });
})();
