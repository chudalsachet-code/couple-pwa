(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localInput = (d) => { const x = new Date(d); const p=n=>String(n).padStart(2,'0'); return `${x.getFullYear()}-${p(x.getMonth()+1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; };
  function formatDateTimeAU(value) { const d=new Date(value); if(Number.isNaN(d.getTime())) return ''; const date=`${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`; return `${date} ${d.toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'})}`; }
  async function render() {
    const root = $('view-reminders'); if (!root) return;
    root.innerHTML = '<div class="card"><p>Loading shared reminders…</p></div>';
    try {
      const [rows, shifts] = await Promise.all([window.DB.listReminders(), window.DB.listShifts()]);
      const people = [...new Set([window.DB.currentPersonName || 'Me', ...shifts.map(s=>String(s.person||'').trim()).filter(Boolean)])];
      const now = Date.now();
      const pending = rows.filter(r => r.status === 'pending').sort((a,b)=>new Date(a.remind_at)-new Date(b.remind_at));
      root.innerHTML = `
        <div class="card reminder-card">
          <h3>Shared reminders</h3><p class="muted">Create reminders for a household member or everyone.</p>
          <form id="reminder-create-form" class="reminder-form">
            <label>Title<input name="title" maxlength="120" required placeholder="e.g. Pay electricity bill"></label>
            <label>Details<textarea name="description" rows="2" placeholder="Optional details"></textarea></label>
            <div class="reminder-datetime-field"><label for="reminder-at">Date and time</label><input id="reminder-at" name="remind_at" type="datetime-local" required value="${localInput(Date.now()+3600000)}"></div>
            <label>For<select name="person"><option value="both">Everyone</option>${people.map(person=>`<option value="${esc(person)}">${esc(person)}</option>`).join('')}</select></label>
            <button class="btn-primary" type="submit">Save reminder</button>
            <p id="reminder-form-message" role="status" aria-live="polite"></p>
          </form>
        </div>
        <div class="card"><h3>Upcoming reminders</h3>
          ${pending.length ? pending.map(r=>`<article class="reminder-row"><div><strong>${esc(r.title)}</strong><p>${esc(r.description || '')}</p><small>${formatDateTimeAU(r.remind_at)} · ${esc(r.for_person || r.person || 'both')}</small></div><button type="button" class="btn-ghost reminder-delete" data-id="${esc(r.id)}">Delete</button></article>`).join('') : '<p>No pending reminders yet.</p>'}
        </div>`;
      $('reminder-create-form')?.addEventListener('submit', async e => {
        e.preventDefault(); const f=e.currentTarget; const b=f.querySelector('button[type=submit]'); const msg=$('reminder-form-message'); b.disabled=true; msg.textContent='Saving…';
        try { const fd=new FormData(f); const date=new Date(fd.get('remind_at')); if (!Number.isFinite(date.getTime()) || date.getTime()<=Date.now()) throw new Error('Choose a future date and time.');
          await window.DB.saveReminder({title:fd.get('title'),description:fd.get('description'),remind_at:date.toISOString(),person:fd.get('person')});
          await render();
        } catch(err) { msg.textContent=err.message || 'Could not save reminder.'; b.disabled=false; }
      });
      root.querySelectorAll('.reminder-delete').forEach(btn=>btn.addEventListener('click',async()=>{ if(!confirm('Delete this reminder?')) return; btn.disabled=true; try{await window.DB.deleteReminder(btn.dataset.id); await render();}catch(e){alert(e.message);btn.disabled=false;} }));
    } catch(err) { root.innerHTML=`<div class="card"><h3>Reminders unavailable</h3><p>${esc(err.message || 'Could not load reminders.')}</p><button class="btn-ghost" id="reminder-retry">Try again</button></div>`; $('reminder-retry')?.addEventListener('click',render); }
  }
  window.RemindersView = { render };
})();
