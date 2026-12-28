(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad2 = (n) => String(n).padStart(2, '0');
  const localDateValue = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad2(x.getMonth()+1)}-${pad2(x.getDate())}`; };
  const localTimeValue = (d) => { const x = new Date(d); return `${pad2(x.getHours())}:${pad2(x.getMinutes())}`; };
  function formatDateTimeAU(value) { const d=new Date(value); if(Number.isNaN(d.getTime())) return '';
    const date=d.toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'});
    const time=d.toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'}).replace(/\s/g,'').toLowerCase();
    return `${date} ${time}`; }
  function dedupeReminders(rows) { const seen=new Set(); return (rows||[]).filter(r=>{
    const k=[r.title,r.description||'',String(r.remind_at||'').slice(0,16),r.for_person||r.person||''].join('|').toLowerCase();
    if(seen.has(k)) return false; seen.add(k); return true; }); }
  function reminderAmount(r) { const m=String(r.description||'').match(/\$[\d,]+(?:\.\d{2})?/); return m?m[0]:''; }
  let renderSeq = 0;
  async function render() {
    const root = $('view-reminders'); if (!root) return;
    const seq = ++renderSeq;
    if (!root.querySelector('.reminder-card')) root.innerHTML = '<div class="card"><p>Loading shared reminders…</p></div>';
    try {
      const [rows, shifts] = await Promise.all([window.DB.listReminders(), window.DB.listShifts()]);
      let memberNames=[]; try { memberNames=(await window.DB.listHouseholdMembers()).map(m=>String(m.display_name||'').trim()).filter(Boolean); } catch (err) { console.warn('Could not load household member names for reminders:',err); }
      const people = [...new Set([window.DB.currentPersonName || 'Me', ...memberNames, ...shifts.map(s=>String(s.person||'').trim()).filter(Boolean)])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
      const now = Date.now();
      if (seq !== renderSeq) return;
      const pending = dedupeReminders(rows.filter(r => r.status === 'pending')).sort((a,b)=>new Date(a.remind_at)-new Date(b.remind_at));
      let __html = `
        <div class="card reminder-card" id="reminder-sheet">
          <div class="page-heading"><span class="page-heading-icon">${window.UIIcons?.bell?.(22) || ''}</span><div><h3>Shared reminders</h3><p class="muted">Reminders are for you.</p></div></div>
          <form id="reminder-create-form" class="reminder-form">
            <label>Title<input name="title" maxlength="120" autocomplete="off" autocapitalize="sentences" enterkeyhint="next" required placeholder="e.g. Pay electricity bill"></label>
            <label>Details<textarea name="description" rows="2" autocapitalize="sentences" enterkeyhint="done" placeholder="Optional details"></textarea></label>
            <div class="reminder-datetime-row">
              <div class="reminder-datetime-field"><label for="reminder-date">Date</label><input id="reminder-date" name="remind_date" type="date" required value="${localDateValue(Date.now()+3600000)}"></div>
              <div class="reminder-datetime-field"><label for="reminder-time">Time</label><input id="reminder-time" name="remind_time" type="time" required value="${localTimeValue(Date.now()+3600000)}"></div>
            </div>
            <label>For<div class="expense-payer-locked" aria-label="Reminder for you">${esc(window.DB.currentPersonName || 'You')}</div></label>
            <button class="btn-primary" type="submit">Save reminder</button>
            <p id="reminder-form-message" role="status" aria-live="polite"></p>
          </form>
        </div>
        <div class="card"><h3>Upcoming reminders</h3>
          ${pending.length ? pending.map(r=>{const amt=reminderAmount(r);const desc=amt?String(r.description||'').replace(amt,'').trim():String(r.description||'').trim();
            return `<article class="reminder-row"><div class="reminder-main"><div class="reminder-top"><strong>${esc(r.title)}</strong>${amt?`<b class="reminder-amt">${esc(amt)}</b>`:''}</div>${desc?`<p>${esc(desc)}</p>`:''}<small>${formatDateTimeAU(r.remind_at)} · ${esc(['both', 'all'].includes(r.for_person || r.person || 'both') ? 'Everyone' : (r.for_person || r.person))}</small></div>${!r.created_by || String(r.created_by) === String(window.DB.currentUser?.id) ? `<button type="button" class="btn-ghost reminder-delete" data-id="${esc(r.id)}">Delete</button>` : ''}</article>`;}).join('') : '<p>No pending reminders yet.</p>'}
        </div>`;
      __html += window.LifeView?.alertsHtml?.() || '';
      if (!window.UI.setHTML(root, __html)) return;
      window.LifeView?.bind?.(root);
      window.UI.sheet($('reminder-sheet'), { id: 'reminder', title: 'New reminder', button: '+ New reminder' });
      $('reminder-create-form')?.addEventListener('submit', async e => {
        e.preventDefault(); const f=e.currentTarget; const b=f.querySelector('button[type=submit]'); const msg=$('reminder-form-message'); b.disabled=true; msg.textContent='Saving…';
        try { const fd=new FormData(f); const date=new Date(`${fd.get('remind_date')}T${fd.get('remind_time')}`); if (!Number.isFinite(date.getTime()) || date.getTime()<=Date.now()) throw new Error('Choose a future date and time.');
          await window.DB.saveReminder({title:fd.get('title'),description:fd.get('description'),remind_at:date.toISOString(),person:window.DB.currentPersonName});
          window.UI.setOpen('reminder', false);
          await render();
        } catch(err) { msg.textContent=err.message || 'Could not save reminder.'; b.disabled=false; }
      });
      root.querySelectorAll('.reminder-delete').forEach(btn=>btn.addEventListener('click',async()=>{ const item=pending.find(r=>String(r.id)===String(btn.dataset.id)); if(!await window.UI.confirm(`Delete “${item?.title || 'this'}” reminder?`)) return; btn.disabled=true; try{await window.DB.deleteReminder(btn.dataset.id); await render();}catch(e){window.UI.notify(e.message);btn.disabled=false;} }));
    } catch(err) { root.innerHTML=`<div class="card"><h3>Reminders unavailable</h3><p>${esc(err.message || 'Could not load reminders.')}</p><button type="button" class="btn-ghost" id="reminder-retry">Try again</button></div>`; $('reminder-retry')?.addEventListener('click',render); }
  }
  window.RemindersView = { render, dedupeReminders, formatDateTimeAU, openAdd: () => window.UI.setOpen('reminder') };
})();
