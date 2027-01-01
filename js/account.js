// Profile page, announcements, presence and error reporting.
(() => {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function openPanel(eyebrow, title) {
    document.querySelector('#account-panel')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'account-panel';
    overlay.className = 'time-modal-backdrop';
    overlay.innerHTML = `<section class="time-modal time-sheet label-sheet account-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><span class="time-sheet-grabber" aria-hidden="true"></span><div class="time-modal-head"><div><span class="eyebrow">${esc(eyebrow)}</span><h3>${esc(title)}</h3></div><button type="button" class="time-modal-close" aria-label="Close">×</button></div><div class="account-body"><p class="label-hint">Loading…</p></div></section>`;
    document.body.appendChild(overlay);
    const close = () => { document.removeEventListener('keydown', onKey); window.UI?.spatialClose ? window.UI.spatialClose(overlay, () => overlay.remove()) : overlay.remove(); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.ui-sheet-backdrop')) close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.closest('.time-modal-close')) close(); });
    return overlay.querySelector('.account-body');
  }

  const dot = (name) => `<i class="member-dot" style="background:${window.DB.memberColor(name)}"></i>`;

  const APP_VERSION = 'v267'; // keep in step with CACHE_NAME in sw.js
  window.APP_VERSION = APP_VERSION;
  const rpc = (name, args) => window.DB.ownerCall(name, args);
  const flash = (message) => { try { sessionStorage.setItem('roster_flash', message); } catch (_) {} };
  const day = (v) => { const d = v ? new Date(v + 'T12:00:00') : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long' }) : ''; };

  function memberHtml(m) {
    const lines = [
      m.job_title && `Works as: ${esc(m.job_title)}`,
      m.phone && `Phone: <a href="tel:${esc(String(m.phone).replace(/[^\d+]/g, ''))}">${esc(m.phone)}</a>`,
      m.birthday && `Birthday: ${esc(day(m.birthday))}`,
      m.emergency_contact && `Emergency contact: ${esc(m.emergency_contact)}`,
      m.about && esc(m.about)
    ].filter(Boolean);
    return `<details class="account-member"><summary>${dot(m.name)}<span>${esc(m.name || 'Member')}</span><small>${esc(m.role || 'member')}</small></summary><div>${lines.map((l) => `<p>${l}</p>`).join('') || '<p class="label-hint">No details added yet.</p>'}</div></details>`;
  }

  async function openProfile() {
    const body = openPanel('PROFILE', 'Your profile');
    const db = window.DB;
    let people;
    try { await db.loadMembers(); people = await rpc('household_profiles') || []; }
    catch (err) { body.innerHTML = `<p class="label-hint label-error">${esc(err.message)}</p>`; return; }
    const me = people.find((m) => m.user_id === db.currentUser?.id) || {};
    const alone = people.length <= 1;
    const taken = new Set(people.filter((m) => m.user_id !== me.user_id).map((m) => m.color_index));
    const field = (id, label, value, extra = '') => `<label for="pf-${id}">${label}</label><input id="pf-${id}" name="${id}" value="${esc(value)}" ${extra} />`;
    body.innerHTML = `
      <div class="account-card account-me"><span class="account-avatar" style="background:${db.memberColor(me.name)};color:${window.UI.onColor(db.memberColor(me.name))}">${esc((me.name || '?').slice(0, 1).toUpperCase())}</span><div><strong>${esc(me.name)}</strong><small>${esc(db.currentUser?.email)}</small><small>${me.role === 'admin' ? 'Household admin' : 'Household member'}${me.joined_at ? ` · joined ${esc(new Date(me.joined_at).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }))}` : ''}</small></div></div>

      <h4>Edit details</h4>
      <form class="account-card" data-profile novalidate>
        ${field('name', 'Display name', me.name, 'maxlength="40" autocomplete="nickname" autocapitalize="words" enterkeyhint="next"')}
        <label>Your colour</label>
        <div class="account-colors" role="radiogroup" aria-label="Your colour">${db.memberColors.map((hex, i) => `<label style="--c:${hex}"><input type="radio" name="color" value="${i}" ${me.color_index === i ? 'checked' : ''} ${taken.has(i) ? 'disabled' : ''} aria-label="Colour ${i + 1}${taken.has(i) ? ', taken' : ''}" /><span></span></label>`).join('')}</div>
        ${field('phone', 'Phone', me.phone, 'type="tel" inputmode="tel" maxlength="30" autocomplete="tel" enterkeyhint="next"')}
        ${field('birthday', 'Birthday', me.birthday || '', 'type="date"')}
        ${field('job', 'Job or workplace', me.job_title, 'maxlength="60" autocomplete="organization-title" autocapitalize="words" enterkeyhint="next"')}
        ${field('emergency', 'Emergency contact', me.emergency_contact, 'maxlength="100" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="Name and phone"')}
        <label for="pf-about">About me</label><textarea id="pf-about" name="about" maxlength="200" rows="3" autocapitalize="sentences" enterkeyhint="done">${esc(me.about)}</textarea>
        <p class="label-hint">Only your household can see these details.</p>
        <p class="account-error" role="alert"></p>
        <button type="submit" class="account-btn is-primary">Save profile</button>
      </form>

      <h4>Household members</h4>
      <div class="account-card">${people.map(memberHtml).join('')}</div>
      <div data-household-management></div>

      <h4>Region</h4>
      <div class="account-card">
        <label for="pf-region">Public holidays and currency</label>
        <select id="pf-region" data-region>${window.Region.options().map((o) => `<option value="${esc(o.value)}"${o.value === window.Region.id() ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
        <p class="label-hint">Saved on this device. It changes holiday dates and holiday pay rates.</p>
      </div>

      <div data-briefing hidden>
        <h4>Weekly briefing</h4>
        <div class="account-card">
          <label class="expense-repeat"><input type="checkbox" role="switch" aria-label="Sunday evening summary" data-briefing-toggle /> Send me a Sunday evening summary of the week ahead</label>
          <p class="label-hint">Arrives as a notification, so Alerts must be on for this device. It shows everyone's hours and estimated pay.</p>
          <p class="account-error" role="alert" data-briefing-error></p>
        </div>
      </div>

      <h4>Password</h4>
      <form class="account-card" data-password novalidate>
        ${field('current', 'Current password', '', 'type="password" autocomplete="current-password" enterkeyhint="next" required')}
        ${field('next', 'New password (12 or more characters)', '', 'type="password" autocomplete="new-password" minlength="12" enterkeyhint="done" required')}
        <p class="account-error" role="alert"></p>
        <button type="submit" class="account-btn">Change password</button>
      </form>

      <h4>Send feedback</h4>
      <form class="account-card" data-feedback novalidate>
        <label for="pf-kind">Type</label><select id="pf-kind" name="kind"><option value="idea">Idea</option><option value="problem">Problem</option><option value="other">Other</option></select>
        <label for="pf-message">Message to the app owner</label><textarea id="pf-message" name="message" maxlength="1000" rows="3" autocapitalize="sentences" enterkeyhint="send" required></textarea>
        <p class="account-error" role="alert"></p>
        <button type="submit" class="account-btn">Send</button>
      </form>

      <h4>Your data</h4>
      <div class="account-card">
        <p>Download the household's shifts, expenses, shopping list, reminders, members and labels as one file.</p>
        <p class="account-error" role="alert" data-export-error></p>
        <button type="button" class="account-btn" data-export>Export my household data</button>
      </div>

      <button type="button" class="account-btn is-danger" data-delete-start>Delete account</button>
      <form class="account-card account-delete hidden" data-delete novalidate>
        <strong>This can't be undone</strong>
        <p>${alone
          ? 'You are the only member, so your whole household is deleted: shifts, pay rates, expenses, shopping list, reminders and chat.'
          : 'Your login, profile, shifts, pay details, the expenses and reminders you added, and your chat messages are deleted. Shared expense totals will change. The others keep their own entries and the shopping list.'}</p>
        <label for="delete-password">Your password</label>
        <input id="delete-password" type="password" autocomplete="current-password" enterkeyhint="next" required />
        <label for="delete-confirm">Type DELETE to confirm</label>
        <input id="delete-confirm" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" required />
        <p class="account-error" role="alert"></p>
        <button type="submit" class="account-btn is-danger-fill" disabled>Delete my account</button>
      </form>`;

    // Household admin controls are rendered only after the server confirms the current role.
    if (window.HouseholdAdmin) {
      const management = body.querySelector('[data-household-management]');
      await window.HouseholdAdmin.render(management, people, me);
    }

    // One busy/error routine for every form on this page.
    const onSubmit = (selector, action) => {
      const form = body.querySelector(selector);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const button = form.querySelector('[type=submit]'), error = form.querySelector('.account-error'), label = button.textContent;
        if (button.disabled) return;
        button.disabled = true; button.textContent = 'Please wait…'; error.textContent = '';
        try { await action(Object.fromEntries(new FormData(form)), form); }
        catch (err) { error.textContent = err.message; }
        button.textContent = label; button.disabled = false;
      });
    };

    const briefing = body.querySelector('[data-briefing-toggle]');
    window.DB.getBriefingEnabled().then((enabled) => {
      if (enabled === null) return;
      briefing.checked = enabled;
      body.querySelector('[data-briefing]').hidden = false;
    }).catch((error) => console.warn('Briefing setting:', error));
    briefing.addEventListener('change', async () => {
      if (briefing.disabled) return;
      briefing.disabled = true;
      const message = body.querySelector('[data-briefing-error]');
      message.textContent = '';
      try { await window.DB.setBriefingEnabled(briefing.checked); }
      catch (error) { briefing.checked = !briefing.checked; message.textContent = error.message; }
      briefing.disabled = false;
    });

    body.querySelector('[data-region]').addEventListener('change', (e) => {
      window.Region.set(e.target.value);
      flash('Region saved.'); location.reload();
    });

    onSubmit('[data-profile]', async (v) => {
      const name = String(v.name || '').trim();
      if (!name || name.length > 40) throw new Error('Your display name must be between 1 and 40 characters.');
      if (['all', 'both', 'everyone', 'member'].includes(name.toLowerCase())) throw new Error('Please choose a different display name.');
      const renamed = name !== String(me.name || '');
      const recolored = v.color !== undefined && Number(v.color) !== me.color_index;
      await rpc('save_my_profile', { p_phone: v.phone, p_birthday: v.birthday || null, p_job: v.job, p_about: v.about, p_emergency: v.emergency });
      if (recolored) await rpc('set_my_color', { p_index: Number(v.color) });
      if (renamed) await rpc('rename_me', { p_name: name });
      if (renamed || recolored) {
        // Names and colours appear on every screen, so reload with fresh data.
        if (renamed) await window.supabaseClient.auth.refreshSession().catch(() => {});
        flash('Profile saved.'); location.reload();
      } else window.UI.notify('Profile saved.');
    });

    onSubmit('[data-password]', async (v, form) => {
      if (String(v.next).length < 12) throw new Error('The new password needs 12 or more characters.');
      const check = await window.supabaseClient.auth.signInWithPassword({ email: db.currentUser.email, password: v.current });
      if (check.error) throw new Error('The current password is not correct.');
      const { error } = await window.supabaseClient.auth.updateUser({ password: v.next });
      if (error) throw error;
      form.reset(); window.UI.notify('Password changed.');
    });

    onSubmit('[data-feedback]', async (v, form) => {
      if (String(v.message).trim().length < 3) throw new Error('Please write a short message first.');
      await rpc('send_feedback', { p_kind: v.kind, p_message: v.message });
      form.reset(); window.UI.notify('Thank you. Your feedback was sent.');
    });

    body.querySelector('[data-export]').addEventListener('click', async (e) => {
      const button = e.currentTarget, error = body.querySelector('[data-export-error]');
      button.disabled = true; error.textContent = '';
      try {
        const url = URL.createObjectURL(new Blob([JSON.stringify(await db.exportHousehold(), null, 2)], { type: 'application/json' }));
        const link = Object.assign(document.createElement('a'), { href: url, download: `household-data-${new Date().toLocaleDateString('en-CA')}.json` });
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) { error.textContent = err.message; }
      button.disabled = false;
    });

    const form = body.querySelector('[data-delete]');
    const pass = form.querySelector('#delete-password'), typed = form.querySelector('#delete-confirm');
    const submit = form.querySelector('[type=submit]'), error = form.querySelector('.account-error');
    const ready = () => { submit.disabled = !(pass.value && typed.value.trim() === 'DELETE'); };
    form.addEventListener('input', ready);
    form.addEventListener('change', ready);
    body.querySelector('[data-delete-start]').addEventListener('click', (e) => { e.currentTarget.classList.add('hidden'); form.classList.remove('hidden'); form.scrollIntoView({ block: 'nearest' }); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true; submit.textContent = 'Deleting…'; error.textContent = '';
      try {
        await db.deleteAccount(pass.value, typed.value.trim());
        flash('Your account has been deleted.');
        location.reload();
      } catch (err) {
        error.textContent = err.message; submit.textContent = 'Delete my account'; ready();
      }
    });
  }

  // Message from the app owner, shown on Home until dismissed.
  async function showAnnouncement() {
    const slot = document.getElementById('app-announcement');
    if (!slot) return;
    let a = null;
    try { a = await rpc('active_announcement'); } catch (_) {}
    let seen = '';
    try { seen = localStorage.getItem('couple_pwa_seen_announcement') || ''; } catch (_) {}
    slot.innerHTML = a?.id && a.id !== seen ? `<div class="announcement"><div><strong>Announcement</strong><p>${esc(a.message)}</p></div><button type="button" aria-label="Dismiss announcement">×</button></div>` : '';
    slot.querySelector('button')?.addEventListener('click', () => { try { localStorage.setItem('couple_pwa_seen_announcement', a.id); } catch (_) {} slot.innerHTML = ''; });
  }

  // Errors are reported so the owner can fix them: only the message and file, never what was typed.
  let reported = 0;
  function reportError(message, source) {
    if (!window.DB?.currentUser?.id || reported >= 5 || !message) return;
    reported += 1;
    Promise.resolve(window.supabaseClient?.rpc('report_error', { p_message: String(message), p_source: String(source || ''), p_version: APP_VERSION })).catch(() => {});
  }
  window.addEventListener('error', (e) => reportError(e.message, `${String(e.filename || '').split('/').pop()}:${e.lineno || 0}`));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason?.message || e.reason, 'background task'));

  document.addEventListener('roster:ready', () => {
    Promise.resolve(window.supabaseClient?.rpc('touch_presence', { p_version: APP_VERSION })).catch(() => {});
    showAnnouncement();
    try {
      const message = sessionStorage.getItem('roster_flash');
      if (message) { sessionStorage.removeItem('roster_flash'); window.UI.notify(message); }
    } catch (_) {}
  });

  document.addEventListener('click', async (e) => {
    const menu = e.target.closest('.header-more-menu');
    if (menu && e.target.closest('summary')) {
      // Show the owner entry only to the app owner (the database enforces this as well).
      const owner = menu.querySelector('[data-open-owner]');
      if (owner) owner.hidden = !await window.DB.isHouseholdAdmin().catch(() => false);
      return;
    }
    if (!e.target.closest('[data-open-profile]')) return;
    e.preventDefault();
    if (menu) menu.open = false;
    await openProfile();
  });

  document.addEventListener('DOMContentLoaded', () => {
    // Shown on the sign-in screen after an account is deleted.
    try {
      if (sessionStorage.getItem('roster_flash') === 'Your account has been deleted.') {
        sessionStorage.removeItem('roster_flash');
        window.UI.notify('Your account has been deleted.');
      }
    } catch (_) {}
  });
})();
