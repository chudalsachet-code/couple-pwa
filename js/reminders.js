(() => {
  'use strict';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localInputValue = (d) => {
    const x = new Date(d);
    if (Number.isNaN(x.getTime())) return '';
    const local = new Date(x.getTime() - x.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0,16);
  };
  async function render() {
    const el = document.getElementById('view-reminders');
    if (!el) return;
    el.innerHTML = `<div class="reminders-page">
      <div class="reminders-heading"><div><h3>Shared reminders</h3><p>Reminders shared with your household.</p></div><button type="button" id="reminders-reload" class="btn-ghost">Refresh</button></div>
      <form id="reminder-create-form" class="reminder-form">
        <label>Reminder title<input id="reminder-title" maxlength="120" required placeholder="e.g. Pay electricity bill"></label>
        <label>Details (optional)<input id="reminder-description" placeholder="Add a note"></label>
        <label>Date and time<input id="reminder-at" type="datetime-local" required></label>
        <label>Notify
          <select id="reminder-person"><option value="both">Both of us</option><option value="Sachet">Sachet</option><option value="Sandhya">Sandhya</option></select>
        </label>
        <button type="submit" class="btn-primary">Save reminder</button>
        <p id="reminder-form-message" role="status" aria-live="polite"></p>
      </form>
      <div id="reminder-list" class="reminder-list"><p>Loading reminders…</p></div>
    </div>`;
    await loadList();
    el.querySelector('#reminder-create-form')?.addEventListener('submit', create);
    el.querySelector('#reminders-reload')?.addEventListener('click', loadList);
    el.querySelector('#reminder-list')?.addEventListener('click', handleListClick);
  }
  async function loadList() {
    const list = document.getElementById('reminder-list');
    if (!list) return;
    list.innerHTML = '<p>Loading reminders…</p>';
    try {
      const rows = await window.DB.listReminders();
      const pending = rows.filter(r => r.status !== 'completed' && r.status !== 'cancelled');
      const done = rows.filter(r => r.status === 'completed');
      const item = r => `<article class="reminder-item ${r.status === 'completed' ? 'is-completed' : ''}">
        <div class="reminder-item-main"><strong>${esc(r.title)}</strong>${r.description ? `<p>${esc(r.description)}</p>` : ''}
          <small>${esc(new Date(r.remind_at).toLocaleString('en-AU'))} · ${esc(r.person || 'both')}</small>
        </div><div class="reminder-actions">
          ${r.status === 'completed' ? '<span class="reminder-done">Completed</span>' : `<button type="button" data-reminder-action="complete" data-id="${esc(r.id)}">Complete</button>`}
          <button type="button" class="reminder-delete" data-reminder-action="delete" data-id="${esc(r.id)}">Delete</button>
        </div></article>`;
      list.innerHTML = rows.length ? `<h4>Upcoming / active</h4>${pending.length ? pending.map(item).join('') : '<p>No active reminders.</p>'}${done.length ? `<h4>Completed</h4>${done.map(item).join('')}` : ''}` : '<p>No reminders yet. Add your first shared reminder above.</p>';
    } catch (err) { list.innerHTML = `<p class="reminder-error">${esc(err.message || 'Could not load reminders.')}</p>`; }
  }
  async function create(e) {
    e.preventDefault();
    const form=e.currentTarget, msg=form.querySelector('#reminder-form-message'), btn=form.querySelector('button[type="submit"]');
    const title=form.querySelector('#reminder-title').value.trim();
    const at=form.querySelector('#reminder-at').value;
    if (!at || new Date(at) <= new Date()) { msg.textContent='Choose a future date and time.'; return; }
    btn.disabled=true; msg.textContent='Saving…';
    try {
      await window.DB.saveReminder({title,description:form.querySelector('#reminder-description').value,remind_at:new Date(at).toISOString(),person:form.querySelector('#reminder-person').value});
      form.reset(); msg.textContent='Reminder saved and shared with your household.'; await loadList();
    } catch(err) { msg.textContent=err.message || 'Could not save reminder.'; }
    finally { btn.disabled=false; }
  }
  async function handleListClick(e) {
    const btn=e.target.closest('[data-reminder-action]'); if(!btn) return;
    btn.disabled=true;
    try {
      if(btn.dataset.reminderAction==='complete') await window.DB.updateReminder(btn.dataset.id,{status:'completed'});
      if(btn.dataset.reminderAction==='delete') {
        if(!confirm('Delete this reminder for both household members?')) return;
        await window.DB.deleteReminder(btn.dataset.id);
      }
      await loadList();
    } catch(err) { alert(err.message || 'Could not update reminder.'); }
    finally { btn.disabled=false; }
  }
  window.RemindersView={render,refresh:loadList};
})();