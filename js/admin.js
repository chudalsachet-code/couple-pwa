// The app owner's admin page. Every action is checked again by the database.
(() => {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (v) => v ? new Date(v).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';
  const rpc = (name, args) => window.DB.ownerCall(name, args);
  const SECTIONS = [['overview', 'Overview'], ['households', 'Households'], ['accounts', 'Accounts'], ['activity', 'Activity log'], ['messages', 'Messages'], ['system', 'System']];
  const state = { section: 'overview', search: '', filter: 'all', data: null, extra: null, logs: [] };

  const root = () => document.getElementById('view-admin');
  const activeSince = (at, days) => Boolean(at) && Date.now() - new Date(at).getTime() < days * 86400000;
  const tiles = (rows) => `<div class="account-tiles">${rows.map(([label, n]) => `<div><strong>${esc(n ?? 0)}</strong><small>${esc(label)}</small></div>`).join('')}</div>`;
  const card = (html, empty) => `<div class="account-card">${html || `<p class="label-hint">${empty}</p>`}</div>`;
  const bars = (rows) => {
    const num = (v) => Number.isFinite(Number(v)) ? Number(v) : 0;
    const max = Math.max(1, ...rows.map((r) => num(r[1])));
    return rows.map(([label, n]) => `<div class="admin-bar"><span>${esc(label)}</span><i><b style="width:${Math.min(100, Math.max(0, num(n) / max * 100)).toFixed(0)}%"></b></i><em>${esc(num(n))}</em></div>`).join('');
  };

  function accountState(a) {
    if (a.suspended) return 'Suspended';
    if (a.status !== 'approved') return a.status === 'pending' ? 'Waiting approval' : 'Declined';
    return a.confirmed ? 'Approved' : 'Email not confirmed';
  }

  const views = {
    overview({ data: d, extra: x }) {
      const c = d.counts || {};
      return `
        <h4>Active people</h4>${tiles([['Last 24 hours', x.active?.today], ['Last 7 days', x.active?.week], ['Last 30 days', x.active?.month]])}
        <h4>Totals</h4>${tiles([['Accounts', c.accounts], ['Households', c.households], ['Shifts', c.shifts], ['Expenses', c.expenses], ['Shopping items', c.shopping], ['Chat messages', c.chat_messages]])}
        <h4>Waiting for approval</h4>
        ${card((d.pending || []).map((r) => `<div class="account-item"><div><strong>${esc(r.name)}</strong><small>${esc(r.email)}</small><small>${esc(r.household)} · asked ${esc(when(r.created_at))}</small></div><div class="account-actions"><button type="button" class="account-btn is-primary" data-review="approved" data-user="${esc(r.user_id)}">Approve</button><button type="button" class="account-btn" data-review="rejected" data-user="${esc(r.user_id)}" data-name="${esc(r.name)}">Decline</button></div></div>`).join(''), 'No one is waiting.')}
        <h4>New accounts per week</h4>${card(bars((x.signups || []).map((s) => [new Date(s.week).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }), s.count])), 'No data yet.')}
        <h4>Households using each feature, last 30 days</h4>${card(bars((x.features || []).map((f) => [f.name, f.households])), 'No data yet.')}`;
    },
    households({ extra: x }) {
      const q = state.search.toLowerCase();
      const list = (x.households || []).filter((h) => !q || `${h.name} ${(h.people || []).map((p) => p.name).join(' ')}`.toLowerCase().includes(q));
      return list.map((h) => `<details class="account-card admin-house"><summary><strong>${esc(h.name)}</strong><small>${esc(h.members)} member${h.members === 1 ? '' : 's'} · ${esc(h.active_week)} active this week · ${esc(h.shifts_30d)} shifts added in 30 days</small></summary>
          ${(h.people || []).map((p) => `<div class="account-row"><i class="member-dot" style="background:${window.DB.memberColors[p.color_index] || '#888'}"></i><span>${esc(p.name || 'Member')} <small>${esc(p.role || '')}</small></span><small>${esc(when(p.last_seen))}</small></div>`).join('') || '<p class="label-hint">No members.</p>'}
          <small>Created ${esc(when(h.created_at))}</small><div class="account-actions"><button type="button" class="account-btn is-danger" data-delete-household="${esc(h.id)}" data-name="${esc(h.name)}">Delete household + all users</button></div></details>`).join('') || '<p class="label-hint">No households match.</p>';
    },
    accounts({ data: d, extra: x }) {
      const q = state.search.toLowerCase();
      const list = (d.accounts || []).filter((a) => {
        const seen = x.last_seen?.[a.user_id];
        if (state.filter === 'active' && !activeSince(seen, 7)) return false;
        if (state.filter === 'inactive' && activeSince(seen, 30)) return false;
        if (state.filter === 'suspended' && !a.suspended) return false;
        return !q || `${a.name} ${a.email} ${a.household}`.toLowerCase().includes(q);
      });
      return `<button type="button" class="account-btn" data-export>Export list (CSV)</button>
        ${card(list.map((a) => `<div class="account-item"><div><strong>${esc(a.name || 'No name')}${a.owner ? ' · Owner' : ''}</strong><small>${esc(a.email)}</small><small>${esc(a.household || 'No household')}${a.role ? ` · ${esc(a.role)}` : ''}</small><small>Last active: ${esc(when(x.last_seen?.[a.user_id]))} · <b class="${a.suspended ? 'is-bad' : ''}">${accountState(a)}</b></small></div>${a.owner ? '' : `<div class="account-actions"><button type="button" class="account-btn ${a.suspended ? '' : 'is-danger'}" data-suspend="${esc(a.user_id)}" data-on="${a.suspended ? '' : '1'}" data-name="${esc(a.name || a.email)}">${a.suspended ? 'Restore' : 'Suspend'}</button><button type="button" class="account-btn is-danger" data-delete-user="${esc(a.user_id)}" data-email="${esc(a.email)}" data-name="${esc(a.name || a.email)}">Delete account</button></div>`}</div>`).join(''), 'No accounts match.')}`;
    },
    activity({ logs, data: d }) {
      const names = new Map((d.accounts || []).map((a) => [a.user_id, a.name || a.email || a.user_id]));
      const label = (id) => id ? (names.get(id) || ('User ' + String(id).slice(0, 8))) : 'System';
      return '<p class="label-hint">Metadata-only activity across households. It records who changed which area and when, not chat text, expense amounts, passwords or other row contents.</p>' +
        card((logs || []).map((l) => '<div class="account-item"><div><strong>' + esc(label(l.actor_user_id)) + ' ' + esc(l.action) + ' ' + esc(l.entity) + '</strong><small>Household: ' + esc(l.household_id || '—') + ' · Record: ' + esc(l.record_id || '—') + '</small></div><small>' + esc(when(l.created_at)) + '</small></div>').join(''), 'No activity has been recorded yet.');
    },
    messages({ extra: x }) {
      const live = (x.announcements || []).find((a) => !a.ended_at);
      return `<h4>Announcement to everyone</h4>
        <form class="account-card" data-announce novalidate>
          ${live ? `<p><strong>Showing now:</strong> ${esc(live.message)}</p><button type="button" class="account-btn is-danger" data-end-announce>Stop showing</button>` : '<p class="label-hint">Nothing is showing now.</p>'}
          <label for="admin-announce">New message (shown on everyone\'s Home screen)</label><textarea id="admin-announce" name="message" maxlength="300" rows="3" autocapitalize="sentences" enterkeyhint="send"></textarea>
          <button type="submit" class="account-btn is-primary">Publish</button>
        </form>
        <h4>Feedback from users</h4>
        ${card((x.feedback || []).map((f) => `<div class="account-item"><div><strong>${esc({ idea: 'Idea', problem: 'Problem', other: 'Other' }[f.kind])}</strong><p>${esc(f.message)}</p><small>${esc(f.email)} · ${esc(when(f.created_at))}</small></div><select data-feedback="${esc(f.id)}" aria-label="Status">${['new', 'planned', 'done'].map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></div>`).join(''), 'No feedback yet.')}`;
    },
    system({ data: d, extra: x }) {
      const c = d.counts || {};
      const tally = (o) => Object.entries(o || {}).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
      return `${tiles([['Devices with alerts', c.devices_with_alerts], ['Reminders due', c.reminders_waiting], ['AI requests, last hour', c.ai_requests_last_hour]])}
        <h4>Background jobs</h4>
        ${card((d.jobs || []).map((j) => `<div class="account-item"><div><strong>${esc(String(j.name).replace(/^couple-pwa-/, '').replace(/-/g, ' '))}</strong><small>Last run: ${esc(when(j.last_run))}</small></div><b class="account-state ${j.active && j.last_status !== 'failed' ? '' : 'is-bad'}">${esc(!j.active ? 'off' : j.last_status || 'not run yet')}</b></div>`).join(''), 'No jobs.')}
        <h4>Alerts, last 7 days</h4>
        <div class="account-card"><p>Reminders: ${esc(tally(d.push?.reminders))}</p><p>Chat: ${esc(tally(d.push?.chat))}</p>${(d.push?.errors || []).map((e) => `<small class="account-error">${esc(when(e.at))}: ${esc(e.error)}</small>`).join('')}</div>
        <h4>App errors, last 30 days</h4>
        ${card((x.errors || []).map((e) => `<div class="account-item"><div><strong>${esc(e.message)}</strong><small>${esc(e.source)} · ${esc(e.version)}</small><small>${esc(e.count)} time${e.count === 1 ? '' : 's'} · ${esc(e.people)} ${e.people === 1 ? 'person' : 'people'} · last ${esc(when(e.last))}</small></div></div>`).join(''), 'No errors reported.')}
        ${(x.errors || []).length ? '<button type="button" class="account-btn is-danger" data-clear-errors>Clear error list</button>' : ''}
        <h4>Open invite codes</h4>
        ${card((d.invites || []).map((i) => `<div class="account-item"><div><strong>${esc(i.household)}</strong><small>Expires ${esc(when(i.expires_at))}</small></div><button type="button" class="account-btn is-danger" data-revoke="${esc(i.id)}">Cancel code</button></div>`).join(''), 'No unused codes.')}
        <h4>App versions in use</h4>
        ${card(Object.entries(x.versions || {}).map(([v, n]) => `<p>${esc(v)}: ${esc(n)} ${n === 1 ? 'person' : 'people'}</p>`).join(''), 'Not recorded yet.')}`;
    }
  };

  function paint() {
    const el = root();
    if (!el || !state.data) return;
    const searchable = state.section === 'households' || state.section === 'accounts';
    el.querySelector('[data-tools]').innerHTML = !searchable ? '' : `<input type="search" data-search autocomplete="off" enterkeyhint="search" placeholder="Search ${state.section}" aria-label="Search ${state.section}" value="${esc(state.search)}" />${state.section === 'accounts' ? `<select data-filter aria-label="Filter accounts">${[['all', 'All'], ['active', 'Active this week'], ['inactive', 'Away 30 days'], ['suspended', 'Suspended']].map(([v, l]) => `<option value="${v}" ${state.filter === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}`;
    el.querySelectorAll('[data-section]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.section === state.section)));
    paintBody();
    el.querySelector('[data-updated]').textContent = `Updated ${when(state.data.generated_at)}. Activity records metadata only; it does not expose message or expense contents.`;
  }
  // Redraws only the list, so the search box keeps the keyboard open.
  function paintBody() { const body = root()?.querySelector('[data-body]'); if (body && state.data) body.innerHTML = views[state.section](state); }

  let loadSeq = 0;
  async function load() {
    const body = root()?.querySelector('[data-body]');
    if (!body) return;
    const seq = ++loadSeq;
    try {
      const [data, extra] = await Promise.all([rpc('owner_overview'), rpc('owner_insights')]);
      const logs = await rpc('owner_activity_log', { p_limit: 250, p_before: null }).catch(() => []);
      if (seq !== loadSeq) return;
      state.data = data; state.extra = extra; state.logs = logs;
      paint();
    } catch (err) {
      if (seq !== loadSeq) return;
      body.innerHTML = `<p class="label-hint label-error">${esc(err.message)}</p><button type="button" class="account-btn" data-reload>Try again</button>`;
    }
  }

  function exportAccounts() {
    // Cells starting with = + - @ are prefixed so a spreadsheet never runs them as formulas.
    const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
    const rows = [['Name', 'Email', 'Household', 'Role', 'Status', 'Created', 'Last active'], ...state.data.accounts.map((a) => [a.name, a.email, a.household, a.role, accountState(a), a.created_at, state.extra.last_seen?.[a.user_id]])];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
    link.download = 'accounts.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // Password re-auth sheet for account deletion (masked input, unlike
  // window.prompt). Resolves the password, or null when cancelled.
  function askPassword(message) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'ui-sheet-backdrop';
      back.innerHTML = '<div class="ui-confirm" role="alertdialog" aria-modal="true"><p></p>'
        + '<input type="password" autocomplete="current-password" aria-label="Your password" placeholder="Your password" '
        + 'style="min-height:50px;border:1px solid var(--line);border-radius:var(--r-pill);padding:0 16px;font-size:16px;background:var(--fill);color:var(--text)" />'
        + '<button type="button" data-ok>Delete account</button><button type="button" data-cancel>Cancel</button></div>';
      back.querySelector('p').textContent = message;
      const input = back.querySelector('input');
      const done = (value) => { document.removeEventListener('keydown', key, true); window.UI?.spatialClose ? window.UI.spatialClose(back, () => back.remove()) : back.remove(); resolve(value); };
      const key = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); done(null); }
        else if (e.key === 'Enter' && document.activeElement === input) { e.preventDefault(); done(input.value || null); }
      };
      back.addEventListener('click', (e) => {
        if (e.target.closest('[data-ok]')) done(input.value || null);
        else if (e.target === back || e.target.closest('[data-cancel]')) done(null);
      });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(back); // no auto-focus: keyboard opens only on a tap into the field
    });
  }

  async function act(button) {
    const { section, suspend, on, name, revoke, review, user, deleteHousehold, deleteUser, email } = button.dataset;
    const sure = (message, action) => window.UI.confirm(message, action);
    if (section) { state.section = section; state.search = ''; paint(); return; }
    if ('export' in button.dataset) { exportAccounts(); return; }
    if (deleteHousehold) {
      const typed = window.prompt('This permanently deletes the household, ALL its data, and EVERY member account in it (their logins too, even if they are in another household). This cannot be undone. Type the exact household name to continue: ' + name);
      if (typed === null) return;
      if (typed.trim() !== String(name || '').trim()) { window.UI.notify('Household name confirmation did not match.'); return; }
      const password = await askPassword('Enter your password to confirm deleting household ' + name + ' and all its users.');
      if (!password) return;
      button.disabled = true;
      try {
        const { data, error } = await window.supabaseClient.functions.invoke('owner-delete-household', { body: { household_id: deleteHousehold, confirm_name: typed.trim(), password } });
        if (error) {
          const detail = await error.context?.json?.().catch(() => null);
          if (!detail && /404|not found|failed to send/i.test(error.message || '')) throw new Error('Household deletion is not set up in Supabase yet (owner-delete-household function). Nothing was deleted — see docs/APPLY_OWNER_DELETE_HOUSEHOLD.md.');
          throw new Error(detail?.error || error.message || 'Household deletion failed.');
        }
        window.UI.notify(data?.error || `Household and ${data?.users_deleted ?? 0} user account(s) deleted.`);
        await load();
      } catch (err) { button.disabled = false; window.UI.notify(err.message); }
      return;
    }
    if (deleteUser) {
      const typed = window.prompt('This permanently deletes the sign-in account for ' + name + '. Their household ownership must be transferred first. Every bill, reminder and shift they added is deleted too, including shared bills. Type their exact email address to continue: ' + email);
      if (typed === null) return;
      if (typed.trim().toLowerCase() !== String(email || '').trim().toLowerCase()) { window.UI.notify('Email confirmation did not match.'); return; }
      const password = await askPassword('Enter your password to confirm deleting ' + name + "'s account.");
      if (!password) return;
      button.disabled = true;
      try {
        const { error } = await window.supabaseClient.functions.invoke('owner-delete-user', { body: { user_id: deleteUser, confirm_email: typed, password } });
        if (error) { const detail = await error.context?.json?.().catch(() => null); throw new Error(detail?.error || error.message || 'Account deletion failed.'); }
        await load();
      } catch (err) { button.disabled = false; window.UI.notify(err.message); }
      return;
    }
    if ('reload' in button.dataset) { button.disabled = true; await load(); button.disabled = false; return; }
    let call;
    if (suspend) {
      if (on && !await sure(`Suspend ${name}? They are signed out and can't sign in until you restore them.`, 'Suspend')) return;
      call = () => rpc('owner_set_suspended', { p_user: suspend, p_suspended: Boolean(on) });
    } else if (revoke) {
      if (!await sure('Cancel this invite code? It will stop working.', 'Cancel code')) return;
      call = () => rpc('owner_revoke_invite', { p_invite: revoke });
    } else if (review) {
      if (review === 'rejected' && !await sure(`Decline ${name}?`, 'Decline')) return;
      call = () => window.DB.reviewSignupRequest(user, review);
    } else if ('clearErrors' in button.dataset) {
      if (!await sure('Clear the whole error list?', 'Clear')) return;
      call = () => rpc('owner_clear_errors');
    } else if ('endAnnounce' in button.dataset) {
      call = () => rpc('owner_announce', { p_message: '' });
    } else return;
    button.disabled = true;
    try { await call(); await load(); } catch (err) { button.disabled = false; window.UI.notify(err.message); }
  }

  function build(el) {
    el.innerHTML = `
      <div class="admin-head"><button type="button" class="account-btn" data-back>‹ Home</button><button type="button" class="account-btn" data-reload>Refresh</button></div>
      <div class="admin-tabs" role="tablist">${SECTIONS.map(([id, label]) => `<button type="button" role="tab" data-section="${id}">${label}</button>`).join('')}</div>
      <div class="admin-tools" data-tools></div>
      <div class="account-body" data-body><p class="label-hint">Loading…</p></div>
      <p class="label-hint" data-updated></p>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled || b.type === 'submit') return;
      if ('back' in b.dataset) { document.querySelector('.nav-item[data-tab="home"]')?.click(); return; }
      act(b);
    });
    el.addEventListener('input', (e) => { if (e.target.matches('[data-search]')) { state.search = e.target.value; paintBody(); } });
    el.addEventListener('change', async (e) => {
      if (e.target.matches('[data-filter]')) { state.filter = e.target.value; paintBody(); return; }
      if (!e.target.matches('[data-feedback]')) return;
      try { await rpc('owner_feedback_status', { p_id: e.target.dataset.feedback, p_status: e.target.value }); await load(); }
      catch (err) { window.UI.notify(err.message); }
    });
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = new FormData(e.target).get('message').trim();
      if (message.length < 3) { window.UI.notify('Please write a short message first.'); return; }
      if (!await window.UI.confirm('Show this message to every user?', 'Publish')) return;
      try { await rpc('owner_announce', { p_message: message }); await load(); }
      catch (err) { window.UI.notify(err.message); }
    });
  }

  async function render() {
    const el = root();
    if (!el) return;
    if (!await window.DB.isHouseholdAdmin().catch(() => false)) { el.innerHTML = '<p class="label-hint">This page is only for the app owner.</p>'; return; }
    if (!el.querySelector('[data-body]')) build(el);
    await load();
  }

  window.AdminView = { render, exportAccounts: () => { if (!state.data?.accounts?.length) return false; exportAccounts(); return true; } };
})();
