// Profile (with account deletion) and the app owner's dashboard. Both open from the More menu.
(() => {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (v) => v ? new Date(v).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';

  function openPanel(eyebrow, title) {
    document.querySelector('#account-panel')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'account-panel';
    overlay.className = 'time-modal-backdrop';
    overlay.innerHTML = `<section class="time-modal time-sheet label-sheet account-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><span class="time-sheet-grabber" aria-hidden="true"></span><div class="time-modal-head"><div><span class="eyebrow">${esc(eyebrow)}</span><h3>${esc(title)}</h3></div><button type="button" class="time-modal-close" aria-label="Close">×</button></div><div class="account-body"><p class="label-hint">Loading…</p></div></section>`;
    document.body.appendChild(overlay);
    const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.ui-sheet-backdrop')) close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.closest('.time-modal-close')) close(); });
    return overlay.querySelector('.account-body');
  }

  const dot = (name) => `<i class="member-dot" style="background:${window.DB.memberColor(name)}"></i>`;

  async function openProfile() {
    const body = openPanel('PROFILE', 'Your account');
    const db = window.DB;
    try { await db.loadMembers(); } catch (_) {}
    const me = db.members.find((m) => m.user_id === db.currentUser?.id);
    const alone = db.members.length <= 1;
    body.innerHTML = `
      <div class="account-card account-me">${dot(db.currentPersonName)}<div><strong>${esc(db.currentPersonName)}</strong><small>${esc(db.currentUser?.email)}</small><small>${me?.role === 'admin' ? 'Household admin' : 'Household member'}</small></div></div>
      <h4>Household members</h4>
      <div class="account-card">${db.members.map((m) => `<div class="account-row">${dot(m.display_name)}<span>${esc(m.display_name || 'Member')}</span><small>${esc(m.role || 'member')}</small></div>`).join('')}</div>
      <p class="label-hint">Each member has their own colour, for up to 8 people.</p>
      <button type="button" class="account-btn is-danger" data-delete-start>Delete account</button>
      <form class="account-card account-delete hidden" novalidate>
        <strong>This can't be undone</strong>
        <p>${alone
          ? 'You are the only member, so your whole household is deleted: shifts, pay rates, expenses, shopping list, reminders and chat.'
          : 'Your login, shifts, pay details, the expenses and reminders you added, and your chat messages are deleted. Shared expense totals will change. The others keep their own entries and the shopping list.'}</p>
        <label for="delete-password">Your password</label>
        <input id="delete-password" type="password" autocomplete="current-password" />
        <label class="account-check"><input type="checkbox" data-delete-agree /> <span>I understand my data will be deleted</span></label>
        <p class="account-error" role="alert"></p>
        <button type="submit" class="account-btn is-danger-fill" disabled>Delete my account</button>
      </form>`;
    const form = body.querySelector('form');
    const pass = form.querySelector('#delete-password'), agree = form.querySelector('[data-delete-agree]');
    const submit = form.querySelector('[type=submit]'), error = form.querySelector('.account-error');
    const ready = () => { submit.disabled = !(pass.value && agree.checked); };
    form.addEventListener('input', ready);
    form.addEventListener('change', ready);
    body.querySelector('[data-delete-start]').addEventListener('click', (e) => { e.currentTarget.classList.add('hidden'); form.classList.remove('hidden'); form.scrollIntoView({ block: 'nearest' }); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true; submit.textContent = 'Deleting…'; error.textContent = '';
      try {
        await db.deleteAccount(pass.value);
        try { sessionStorage.setItem('roster_account_deleted', '1'); } catch (_) {}
        location.reload();
      } catch (err) {
        error.textContent = err.message; submit.textContent = 'Delete my account'; ready();
      }
    });
  }

  function dashboardHtml(d) {
    const c = d.counts || {};
    const tiles = [['Accounts', c.accounts], ['Households', c.households], ['Waiting approval', c.pending], ['Shifts', c.shifts], ['Expenses', c.expenses], ['Shopping items', c.shopping], ['Reminders due', c.reminders_waiting], ['Chat messages', c.chat_messages], ['Devices with alerts', c.devices_with_alerts], ['AI requests, last hour', c.ai_requests_last_hour]];
    const tally = (o) => Object.entries(o || {}).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
    const accounts = (d.accounts || []).map((a) => {
      const state = a.suspended ? 'Suspended' : a.status !== 'approved' ? (a.status === 'pending' ? 'Waiting approval' : 'Declined') : a.confirmed ? 'Active' : 'Email not confirmed';
      return `<div class="account-item"><div><strong>${esc(a.name || 'No name')}${a.owner ? ' · Owner' : ''}</strong><small>${esc(a.email)}</small><small>${esc(a.household || 'No household')}${a.role ? ` · ${esc(a.role)}` : ''}</small><small>Last sign-in: ${esc(when(a.last_sign_in_at))} · <b class="${a.suspended ? 'is-bad' : ''}">${state}</b></small></div>${a.owner ? '' : `<button type="button" class="account-btn ${a.suspended ? '' : 'is-danger'}" data-suspend="${esc(a.user_id)}" data-on="${a.suspended ? '' : '1'}" data-name="${esc(a.name || a.email)}">${a.suspended ? 'Restore' : 'Suspend'}</button>`}</div>`;
    }).join('');
    return `
      <div class="account-tiles">${tiles.map(([label, n]) => `<div><strong>${esc(n ?? 0)}</strong><small>${label}</small></div>`).join('')}</div>
      <h4>Waiting for approval</h4>
      <div class="account-card">${(d.pending || []).map((r) => `<div class="account-item"><div><strong>${esc(r.name)}</strong><small>${esc(r.email)}</small><small>${esc(r.household)} · asked ${esc(when(r.created_at))}</small></div><div class="account-actions"><button type="button" class="account-btn is-primary" data-review="approved" data-user="${esc(r.user_id)}">Approve</button><button type="button" class="account-btn" data-review="rejected" data-user="${esc(r.user_id)}" data-name="${esc(r.name)}">Decline</button></div></div>`).join('') || '<p class="label-hint">No one is waiting.</p>'}</div>
      <h4>Accounts</h4>
      <div class="account-card">${accounts}</div>
      <h4>Open invite codes</h4>
      <div class="account-card">${(d.invites || []).map((i) => `<div class="account-item"><div><strong>${esc(i.household)}</strong><small>Expires ${esc(when(i.expires_at))}</small></div><button type="button" class="account-btn is-danger" data-revoke="${esc(i.id)}">Cancel code</button></div>`).join('') || '<p class="label-hint">No unused codes.</p>'}</div>
      <h4>Background jobs</h4>
      <div class="account-card">${(d.jobs || []).map((j) => `<div class="account-item"><div><strong>${esc(String(j.name).replace(/^couple-pwa-/, '').replace(/-/g, ' '))}</strong><small>Last run: ${esc(when(j.last_run))}</small></div><b class="account-state ${j.active && j.last_status !== 'failed' ? '' : 'is-bad'}">${esc(!j.active ? 'off' : j.last_status || 'not run yet')}</b></div>`).join('')}</div>
      <h4>Alerts sent, last 7 days</h4>
      <div class="account-card"><p>Reminders: ${esc(tally(d.push?.reminders))}</p><p>Chat: ${esc(tally(d.push?.chat))}</p>${(d.push?.errors || []).map((e) => `<small class="account-error">${esc(when(e.at))}: ${esc(e.error)}</small>`).join('')}</div>
      <p class="label-hint">Updated ${esc(when(d.generated_at))}. Other households' shifts, expenses and messages are not shown.</p>
      <button type="button" class="account-btn" data-reload>Refresh</button>`;
  }

  async function openDashboard() {
    const body = openPanel('APP OWNER', 'Dashboard');
    const load = async () => {
      try { body.innerHTML = dashboardHtml(await window.DB.ownerCall('owner_overview')); }
      catch (err) { body.innerHTML = `<p class="label-hint label-error">${esc(err.message)}</p><button type="button" class="account-btn" data-reload>Try again</button>`; }
    };
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const { suspend, on, name, revoke, review, user } = b.dataset;
      try {
        if ('reload' in b.dataset) { b.disabled = true; await load(); return; }
        if (suspend) {
          if (on && !await window.UI.confirm(`Suspend ${name}? They are signed out and can't sign in until you restore them.`, 'Suspend')) return;
          b.disabled = true;
          await window.DB.ownerCall('owner_set_suspended', { p_user: suspend, p_suspended: Boolean(on) });
        } else if (revoke) {
          if (!await window.UI.confirm('Cancel this invite code? It will stop working.', 'Cancel code')) return;
          b.disabled = true;
          await window.DB.ownerCall('owner_revoke_invite', { p_invite: revoke });
        } else if (review) {
          if (review === 'rejected' && !await window.UI.confirm(`Decline ${name}?`, 'Decline')) return;
          b.disabled = true;
          await window.DB.reviewSignupRequest(user, review);
        } else return;
        await load();
      } catch (err) { b.disabled = false; window.UI.notify(err.message); }
    });
    await load();
  }

  document.addEventListener('click', async (e) => {
    const menu = e.target.closest('.header-more-menu');
    if (menu && e.target.closest('summary')) {
      // Show the owner entry only to the app owner (the database enforces this as well).
      const owner = menu.querySelector('[data-open-owner]');
      if (owner) owner.hidden = !await window.DB.isHouseholdAdmin().catch(() => false);
      return;
    }
    const profile = e.target.closest('[data-open-profile]'), owner = e.target.closest('[data-open-owner]');
    if (!profile && !owner) return;
    e.preventDefault();
    if (menu) menu.open = false;
    await (profile ? openProfile() : openDashboard());
  });

  document.addEventListener('DOMContentLoaded', () => {
    try {
      if (sessionStorage.getItem('roster_account_deleted')) {
        sessionStorage.removeItem('roster_account_deleted');
        window.UI.notify('Your account has been deleted.');
      }
    } catch (_) {}
  });
})();
