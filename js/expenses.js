(() => {
  const $ = (id, root = document) => root.querySelector(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => window.Region.money(value);
  const localDate = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const dateLabel = value => new Date(value+'T00:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});
  let editingId = null;

  async function render() {
    const root = $('#view-expenses');
    if (!root) return;
    root.innerHTML = '<div class="expense-loading">Loading your household expenses…</div>';
    let rows;
    try { rows = await window.DB.listExpenses(); }
    catch (err) { root.innerHTML = `<section class="card expense-error"><strong>Could not load expenses</strong><p>${esc(err.message)}</p><button class="btn-ghost" id="expense-retry">Try again</button></section>`; $('#expense-retry',root)?.addEventListener('click',render); return; }
    let recurring = null;
    try {
      recurring = await window.DB.listRecurring();
      if (recurring && await window.DB.addDueRecurring(recurring)) {
        [rows, recurring] = await Promise.all([window.DB.listExpenses(), window.DB.listRecurring()]);
      }
    } catch (err) { console.warn('Recurring expenses:', err); window.UI.notify(err.message); }
    const members = recurring ? window.DB.members : [];
    const shared = members.length > 1;
    const memberName = id => members.find(m => m.user_id === id)?.display_name || 'Former member';
    const owed = shared ? window.Settle.transfers(window.Settle.balances(rows, members)) : [];
    const allRows = rows;
    rows = allRows.filter(r => !r.is_settlement);
    const spending = rows.filter(window.Settle.isSpending);
    const total = spending.reduce((sum,r)=>sum+Number(r.amount),0);
    let rosterPeople=[]; try { rosterPeople=(await window.DB.listShifts()).map(s=>String(s.person||'').trim()).filter(Boolean); } catch (_) {}
    let memberNames=[]; try { memberNames=(await window.DB.listHouseholdMembers()).map(m=>String(m.display_name||'').trim()).filter(Boolean); } catch (err) { console.warn('Could not load household member names for expenses:',err); }
    const people=[...new Set([window.DB.currentPersonName,...memberNames,...rosterPeople,...allRows.map(r=>String(r.paid_by||'').trim()).filter(Boolean)])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
    const payerTotals=Object.fromEntries(people.map(person=>[person,spending.filter(r=>r.paid_by===person).reduce((sum,r)=>sum+Number(r.amount),0)]));
    root.innerHTML = `
      <section class="expense-hero">
        <div class="expense-hero-top"><div><span class="expense-kicker">OUR HOUSEHOLD</span><h3>Shared expenses</h3><p>Keep track of what you spend together.</p></div><span class="expense-hero-icon">↗</span></div>
        <div class="expense-total-label">Total recorded</div><div class="expense-total">${money(total)}</div>
        <div class="expense-month">This month: ${money(spending.filter(r=>String(r.spent_on).startsWith(localDate().slice(0,7))).reduce((sum,r)=>sum+Number(r.amount),0))}</div>
        <div class="expense-split">${people.map(person=>`<div><span>${esc(person)} paid</span><strong>${money(payerTotals[person]||0)}</strong></div>`).join('')}</div>
      </section>
      ${shared ? `<section class="card settle-card"><div class="expense-section-title"><div><span class="expense-kicker">SETTLE UP</span><h3>Who owes whom</h3></div></div>
        ${owed.length ? owed.map((t,i)=>`<div class="settle-row"><span><strong>${esc(memberName(t.from))}</strong> owes <strong>${esc(memberName(t.to))}</strong> ${money(t.cents/100)}</span><button type="button" class="btn-ghost" data-settle="${i}">Settle</button></div>`).join('') : '<p class="muted">Everyone is square.</p>'}
        ${allRows.filter(r=>r.is_settlement).slice(0,3).map(r=>`<div class="settle-row"><small>${esc(r.description)} · ${money(r.amount)} · ${dateLabel(r.spent_on)}</small><button type="button" class="expense-delete" data-delete="${esc(r.id)}" aria-label="Undo this payment">×</button></div>`).join('')}
      </section>` : ''}
      <section class="card expense-form-card" id="expense-form-card">
        <div class="expense-section-title"><div><span class="expense-kicker">NEW ENTRY</span><h3 id="expense-form-title">Add an expense</h3></div><span class="expense-plus">＋</span></div>
        <form id="expense-form" class="expense-form">
          <label class="expense-field expense-wide"><span>What was it for?</span><input id="expense-description" maxlength="180" placeholder="e.g. Weekly groceries" required /></label>
          <div class="expense-form-grid">
            <label class="expense-field"><span>Amount (${window.Region.currency()})</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="expense-amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required /></div></label>
            <label class="expense-field"><span>Date</span><input id="expense-date" type="date" value="${localDate()}" required /></label>
            <label class="expense-field"><span>Category</span><select id="expense-category"><option>Groceries</option><option>Rent & bills</option><option>Transport</option><option>Eating out</option><option>Home</option><option>Health</option><option>Entertainment</option><option>General</option><option>Payslip note</option></select></label>
            <label class="expense-field"><span>Paid by</span><select id="expense-payer">${people.map(person=>`<option value="${esc(person)}">${esc(person)}</option>`).join('')}</select></label>
          </div>
          ${shared ? `<fieldset class="expense-split-pick expense-wide"><legend>Shared equally between</legend>${members.map(m=>`<label><input type="checkbox" name="split" value="${esc(m.user_id)}" checked /> ${esc(m.display_name)}</label>`).join('')}</fieldset>` : ''}
          ${recurring ? '<label class="expense-repeat expense-wide"><input type="checkbox" id="expense-repeat" /> Repeat every month, with a reminder. The date above is the first due date.</label>' : ''}
          <label class="expense-field expense-wide"><span>Note <small>Optional</small></span><input id="expense-notes" maxlength="1000" placeholder="Add a little detail…" /></label>
          <div class="expense-form-actions"><button type="button" id="expense-cancel" class="btn-ghost" hidden>Cancel edit</button><button type="submit" class="btn-primary" id="expense-save">Save expense</button></div>
          <p class="expense-feedback" id="expense-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      ${recurring?.length ? `<section class="card recurring-card"><div class="expense-section-title"><div><span class="expense-kicker">EVERY MONTH</span><h3>Recurring</h3></div></div>${recurring.map(r=>`<div class="settle-row"><span><strong>${esc(r.description)}</strong> ${money(r.amount)} · next ${dateLabel(r.next_due)}</span><button type="button" class="btn-ghost" data-stop="${esc(r.id)}">Stop</button></div>`).join('')}</section>` : ''}
      <section class="card expense-history-card">
        <div class="expense-section-title"><div><span class="expense-kicker">ACTIVITY</span><h3>Recent expenses</h3></div><span class="expense-count">${rows.length} ${rows.length===1?'entry':'entries'}</span></div>
        <div class="expense-list">${rows.length ? rows.map(r=>`<article class="expense-row"><div class="expense-row-icon" aria-hidden="true">${({Groceries:'🛒','Rent & bills':'🏠',Transport:'🚗','Eating out':'☕',Home:'🪴',Health:'＋',Entertainment:'🎟️'}[r.category]||'◈')}</div><div class="expense-row-copy"><strong>${esc(r.description)}</strong><span>${esc(r.category)} · ${dateLabel(r.spent_on)} · ${esc(r.paid_by)}${r.settled_at?' · Settled':''}</span>${r.notes?`<small>${esc(r.notes)}</small>`:''}</div><div class="expense-row-end"><strong>${money(r.amount)}</strong><div><button type="button" class="expense-edit" data-edit="${r.id}">Edit</button><button type="button" class="expense-delete" data-delete="${r.id}" aria-label="Delete ${esc(r.description)}">×</button></div></div></article>`).join(''):'<div class="expense-empty"><span>◈</span><strong>No expenses yet</strong><p>Add your first shared expense above. Your entries will sync between both accounts.</p></div>'}</div>
      </section>`;
    $('#expense-form',root).addEventListener('submit', async e=>{
      e.preventDefault(); const btn=$('#expense-save',root); btn.disabled=true; btn.textContent='Saving…';
      try {
        const entry={id:editingId,description:$('#expense-description',root).value,amount:$('#expense-amount',root).value,spent_on:$('#expense-date',root).value,category:$('#expense-category',root).value,paid_by:$('#expense-payer',root).value,notes:$('#expense-notes',root).value};
        if (shared) entry.split_between=[...root.querySelectorAll('[name="split"]:checked')].map(box=>box.value);
        if (!editingId && $('#expense-repeat',root)?.checked) {
          await window.DB.addRecurring({...entry,next_due:entry.spent_on});
        } else await window.DB.saveExpense(entry);
        editingId=null; window.UI.setOpen('expense',false); await render();
      } catch(err) { $('#expense-feedback',root).textContent=err.message; btn.disabled=false; btn.textContent=editingId?'Update expense':'Save expense'; }
    });
    const sheet=window.UI.sheet($('#expense-form-card',root),{id:'expense',title:editingId?'Edit expense':'Add expense',button:'+ Add expense',onClose:()=>{ if(editingId){editingId=null;render();} }});
    $('#expense-cancel',root).addEventListener('click',()=>{editingId=null;window.UI.setOpen('expense',false);render();});
    root.querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',()=>{
      const r=rows.find(x=>x.id===btn.dataset.edit); if(!r)return; editingId=r.id;
      $('#expense-form-title',root).textContent='Edit expense'; $('#expense-description',root).value=r.description; $('#expense-amount',root).value=r.amount; $('#expense-date',root).value=r.spent_on; $('#expense-category',root).value=r.category; $('#expense-payer',root).value=r.paid_by; $('#expense-notes',root).value=r.notes||'';
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(r.split_between||[]).includes(box.value); });
      const repeat=$('#expense-repeat',root); if(repeat){repeat.checked=false;repeat.closest('label').hidden=true;}
      $('#expense-save',root).textContent='Update expense'; $('#expense-cancel',root).hidden=false;
      $('#expense-form-card .sheet-bar strong',root).textContent='Edit expense'; sheet.open();
    }));
    root.querySelectorAll('[data-delete]').forEach(btn=>btn.addEventListener('click',async()=>{
      const r=allRows.find(x=>x.id===btn.dataset.delete); if(!r||!await window.UI.confirm(`Delete “${r.description}” expense?`))return;
      btn.disabled=true; try { await window.DB.deleteExpense(r.id); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-settle]').forEach(btn=>btn.addEventListener('click',async()=>{
      const t=owed[Number(btn.dataset.settle)];
      if(!await window.UI.confirm(`Record that ${memberName(t.from)} paid ${memberName(t.to)} ${money(t.cents/100)}?`,'Record'))return;
      btn.disabled=true; try { await window.DB.recordSettlement(t); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-stop]').forEach(btn=>btn.addEventListener('click',async()=>{
      if(!await window.UI.confirm('Stop adding this every month? Past entries stay.','Stop'))return;
      btn.disabled=true; try { await window.DB.deleteRecurring(btn.dataset.stop); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
  }
  window.ExpensesView={render, openAdd:()=>{ editingId=null; window.UI.setOpen('expense'); }};
})();