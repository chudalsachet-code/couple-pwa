(() => {
  const $ = (id, root = document) => root.querySelector(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => window.Region.money(value);
  const localDate = () => { const parts=new Intl.DateTimeFormat('en-CA',{timeZone:window.Region?.timeZone?.()||undefined,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const get=type=>parts.find(part=>part.type===type)?.value||''; return `${get('year')}-${get('month')}-${get('day')}`; };
  const dateLabel = value => new Date(value+'T00:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});
  let editingId = null;
  let editingOriginalType = null;
  let openRecurringForm = false;
  let memorizedCategories = [];
  let recentFilter = 'all';
  let expenseType = 'variable';
  let expenseTypeTouched = false;

  const isFixedCategory = value => /rent|water|electric|power|wi.?fi|internet|broadband|sim|mobile|phone|gas bill/i.test(String(value || ''));
  const isFixedExpense = row => row.expense_type === 'fixed' || Boolean(row.recurring_id);

  function loansHtml(loans) {
    const outstanding = loans.reduce((sum, loan) => sum + window.Settle.loanRecovery(loan).outstandingCents, 0) / 100;
    const openCount = loans.filter(loan => window.Settle.loanRecovery(loan).outstandingCents > 0).length;
    return `<section class="card loans-card" id="loans-given-card">
      <div class="expense-section-title">
        <div><span class="expense-kicker">MONEY LENT</span><h3>Loans Given</h3></div>
        <strong class="loan-outstanding-total">${money(outstanding)} outstanding</strong>
      </div>
      <button type="button" class="loans-toggle" id="loans-given-toggle" aria-expanded="false" aria-controls="loans-given-content">
        <span>Show Loans Given</span><span class="loan-count-badge" aria-label="${openCount} open loans">${openCount}</span>
      </button>
      <div id="loans-given-content" class="loans-content" hidden>
        <form id="loan-form" class="loan-form">
          <label class="expense-field"><span>Borrower name</span><input name="borrower_name" maxlength="80" placeholder="Friend or family member" required /></label>
          <div class="expense-form-grid">
            <label class="expense-field"><span>Relationship</span><select name="relationship"><option value="friend">Friend</option><option value="family">Family</option></select></label>
            <label class="expense-field"><span>Amount lent (${window.Region.currency()})</span><input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" required /></label>
            <label class="expense-field"><span>Date lent</span><input name="lent_on" type="date" value="${localDate()}" required /></label>
            <label class="expense-field"><span>Due date <small>Optional</small></span><input name="due_on" type="date" /></label>
          </div>
          <label class="expense-field"><span>Privacy</span><select name="privacy_scope"><option value="household">Household — visible to members</option><option value="private">Private to creator</option></select></label>
          <div class="expense-form-actions"><button type="submit" class="btn-primary">Record loan</button></div>
          <p class="expense-feedback" id="loan-feedback" role="status" aria-live="polite"></p>
        </form>
        <div class="loan-list">${loans.length ? loans.map(loan=>{
          const balance=window.Settle.loanRecovery(loan);
          return `<article class="loan-row">
            <div class="loan-row-head"><div><strong>${esc(loan.borrower_name)}</strong><span class="loan-tag">${loan.relationship==='family'?'Family':'Friend'}</span>${loan.privacy_scope==='private'?'<span class="loan-private-tag">Private</span>':''}</div><strong>${money(balance.outstandingCents/100)} left</strong></div>
            <div class="loan-row-meta">Lent ${dateLabel(loan.lent_on)}${loan.due_on?' · Due '+dateLabel(loan.due_on):''} · ${money(loan.amount)} lent</div>
            <div class="loan-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${balance.progress}"><span style="width:${balance.progress}%"></span></div>
            ${balance.recovered?`<p class="loan-recovered">Recovered${loan.recovered_at?' · '+dateLabel(String(loan.recovered_at).slice(0,10)):''}</p>`:`<div class="loan-repayment-actions"><form data-repay-loan="${esc(loan.id)}"><input name="amount" type="number" min="0.01" max="${(balance.outstandingCents/100).toFixed(2)}" step="0.01" placeholder="Repayment amount" aria-label="Repayment amount for ${esc(loan.borrower_name)}" required /><button type="submit" class="btn-ghost">Log repayment</button></form><button type="button" class="btn-primary" data-recover-loan="${esc(loan.id)}">Recovered</button></div>`}
            ${loan.repayments?.length?`<div class="loan-repayment-history"><small>Repayments</small>${loan.repayments.map(rep=>`<div><span>${dateLabel(rep.paid_on)} · ${money(rep.amount)}</span>${rep.created_by===window.DB.currentUser?.id?`<button type="button" data-undo-repayment="${esc(rep.id)}">Undo</button>`:''}</div>`).join('')}</div>`:''}
          </article>`;
        }).join(''):'<p class="expense-empty"><strong>No loans recorded</strong><span>Loans stay separate from your household expense totals.</span></p>'}</div>
      </div>
    </section>`;
  }

  function showLoanUndo(repayment, borrower) {
    const toast=document.createElement('div'); toast.className='loan-undo-toast';
    toast.innerHTML=`<span>Repayment from ${esc(borrower)} recorded.</span><button type="button">Undo</button>`;
    document.body.appendChild(toast);
    const button=toast.querySelector('button');
    button.addEventListener('click',async()=>{button.disabled=true;try{await window.DB.undoLoanRepayment(repayment.id);toast.remove();await render();window.UI.notify('Repayment undone.');}catch(error){window.UI.notify(error.message);button.disabled=false;}});
    setTimeout(()=>toast.remove(),9000);
  }

  async function render() {
    const root = $('#view-expenses');
    if (!root) return;
    // Do not replace a form while the user is entering or editing an expense.
    if (window.UI?.isOpen?.('expense') && root.querySelector('#expense-form-card.is-open')) return;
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
    try { memorizedCategories = await window.DB.listExpenseCategories(); } catch (_) { memorizedCategories = []; }
    let loans = null; try { loans = await window.DB.listLoans(); } catch (error) { console.info('Loans Given is available after its database migration is applied.', error.message); }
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
    const recentRows=rows.filter(r=>recentFilter==='all' || (recentFilter==='fixed' && isFixedExpense(r)) || (recentFilter==='variable' && !isFixedExpense(r)) || (recentFilter==='pending' && r.pending));
    const categorySummary=Object.entries(spending.reduce((map,row)=>{const key=row.category||'General';map[key]=(map[key]||0)+Number(row.amount||0);return map;},{})).sort((a,b)=>b[1]-a[1]).slice(0,5);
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
          <label class="expense-field expense-wide"><span>Description</span><input id="expense-description" maxlength="180" placeholder="e.g. Weekly groceries or electricity bill" required /></label>
          <div class="expense-form-grid">
            <label class="expense-field"><span>Amount (${window.Region.currency()})</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="expense-amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required /></div></label>
            <label class="expense-field"><span id="expense-date-label">Date</span><input id="expense-date" type="date" value="${localDate()}" required /></label>
            <label class="expense-field"><span>Category</span><input id="expense-category" list="expense-category-suggestions" maxlength="40" value="General" placeholder="Type or choose a category" required /><datalist id="expense-category-suggestions">${[...new Set([...memorizedCategories.map(x=>x.category),'Groceries','Rent & bills','Water','Electricity','Wi-Fi/Internet','SIM/Mobile','Transport','Eating out','Home','Health','Entertainment','General'])].map(value=>`<option value="${esc(value)}"></option>`).join('')}</datalist></label>
            <label class="expense-field"><span>Payer</span><select id="expense-payer">${people.map(person=>`<option value="${esc(person)}">${esc(person)}</option>`).join('')}</select></label>
          </div>
          <fieldset class="expense-type-toggle expense-wide"><legend>Expense type</legend>
            <label><input type="radio" name="expense-type" value="fixed" id="expense-type-fixed" ${expenseType==='fixed'?'checked':''}/> Recurring / Fixed Bill</label>
            <label><input type="radio" name="expense-type" value="variable" id="expense-type-variable" ${expenseType!=='fixed'?'checked':''}/> One-time / Variable</label>
          </fieldset>
          ${shared ? `<fieldset class="expense-split-pick expense-wide"><legend>Split equally between</legend>${members.map(m=>`<label><input type="checkbox" name="split" value="${esc(m.user_id)}" checked /> ${esc(m.display_name)}</label>`).join('')}</fieldset>` : ''}
          ${Array.isArray(recurring) ? `<div class="expense-recurring-options expense-wide" id="expense-recurring-options" ${expenseType==='fixed'?'':'hidden'}>
            <p class="expense-fixed-note" id="expense-fixed-note">Recurring bills repeat automatically. Choose their cadence below.</p>
            <div id="expense-cadence-wrap" class="expense-cadence-wrap">
              <label class="expense-field"><span>Cadence</span><select id="expense-cadence"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="fortnightly">Fortnightly</option><option value="monthly" selected>Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
              <p class="expense-cadence-preview" id="expense-next-preview">Choose an anchor date to preview the next due date.</p>
            </div>
          </div>` : ''}
          <label class="expense-field expense-wide"><span>Note <small>Optional</small></span><input id="expense-notes" maxlength="1000" placeholder="Add a little detail…" /></label>
          <div class="expense-form-actions"><button type="button" id="expense-cancel" class="btn-ghost" hidden>Cancel edit</button><button type="submit" class="btn-primary" id="expense-save">Save expense</button></div>
          <p class="expense-feedback" id="expense-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      ${Array.isArray(recurring) ? `<section class="card recurring-card">
        <div class="expense-section-title"><div><span class="expense-kicker">RECORD ONCE</span><h3>Recurring bills</h3></div><button type="button" class="btn-ghost" id="recurring-add-toggle">+ Add bill</button></div>
        ${recurring.length ? recurring.map(r=>`<div class="recurring-row">
          <div class="expense-row-icon recurring-row-icon" aria-hidden="true">${window.Settle.categorySymbol(r.category)}</div>
          <div class="recurring-row-main"><strong>${esc(r.description)}</strong><small>${esc(r.category)} · ${money(r.amount)} · ${esc(r.billing_cycle || 'monthly')} · next ${dateLabel(r.next_due)}${r.owner_id ? ' · ' + esc(members.find(m=>m.user_id===r.owner_id)?.display_name || 'Assigned owner') : ' · Household'}${r.pending?' · Waiting to sync':''}</small>
          <label class="recurring-cover"><span>Set aside</span><input type="number" min="0" max="${Number(r.amount)}" step="0.01" value="${Number(r.covered_amount||0)}" data-covered="${esc(r.id)}" aria-label="Amount set aside for ${esc(r.description)}" /></label></div>
          <div class="recurring-row-actions"><button type="button" class="btn-ghost" data-pay-recurring="${esc(r.id)}" ${r.is_active===false?'disabled':''}>Mark paid</button><button type="button" class="btn-ghost" data-pause-recurring="${esc(r.id)}">${r.is_active===false?'Resume':'Pause'}</button><button type="button" class="expense-delete" data-stop="${esc(r.id)}" aria-label="Stop ${esc(r.description)}">×</button></div>
        </div>`).join('') : '<p class="muted">No recurring bills yet. Turn on Recurring expense above to record rent, electricity, SIM or internet once.</p>'}
      </section>` : ''}
      <section class="card expense-history-card">
        <div class="expense-section-title"><div><span class="expense-kicker">ACTIVITY</span><h3>Recent expenses</h3></div><span class="expense-count">${recentRows.length} shown · ${rows.length} total</span></div>
        <div class="expense-filter-tabs" role="group" aria-label="Filter expenses">
          ${[['all','All'],['fixed','Fixed'],['variable','Variable'],['pending','Pending Sync']].map(([value,label])=>`<button type="button" data-expense-filter="${value}" class="${recentFilter===value?'active':''}">${label}</button>`).join('')}
        </div>
        <div class="expense-category-totals">${categorySummary.map(([name,value])=>`<span><small>${esc(name)}</small><strong>${money(value)}</strong></span>`).join('')}</div>
        <div class="expense-list">${recentRows.length ? recentRows.map(r=>`<article class="expense-row"><div class="expense-row-icon" aria-hidden="true">${window.Settle.categorySymbol(r.category)}</div><div class="expense-row-copy"><strong>${esc(r.description)}</strong><span>${esc(r.category)} · ${dateLabel(r.spent_on)} · ${esc(r.paid_by)} · ${isFixedExpense(r)?'Fixed':'Variable'}${r.pending?' · Pending sync':''}${r.settled_at?' · Settled':''}</span>${r.notes?`<small>${esc(r.notes)}</small>`:''}</div><div class="expense-row-end"><strong>${money(r.amount)}</strong>${r.pending?'<small>Waiting to sync</small>':`<div><button type="button" class="expense-edit" data-edit="${r.id}">Edit</button><button type="button" class="expense-delete" data-delete="${r.id}" aria-label="Delete ${esc(r.description)}">×</button></div>`}</div></article>`).join(''):'<div class="expense-empty"><strong>No matching expenses</strong><p>Try another filter or add an expense above.</p></div>'}</div>
      </section>
      ${Array.isArray(loans)?loansHtml(loans):''}`;
    $('#expense-form',root).addEventListener('submit', async e=>{
      e.preventDefault(); const btn=$('#expense-save',root); btn.disabled=true; btn.textContent='Saving…';
      try {
        const entry={id:editingId,description:$('#expense-description',root).value,amount:$('#expense-amount',root).value,spent_on:$('#expense-date',root).value,category:$('#expense-category',root).value,paid_by:$('#expense-payer',root).value,notes:$('#expense-notes',root).value,expense_type:expenseType};
        if (shared) entry.split_between=[...root.querySelectorAll('[name="split"]:checked')].map(box=>box.value);
        let result;
        if (editingId && editingOriginalType==='variable' && expenseType==='fixed') {
          // Reuse the same conversion ID if the user retries after a transient failure.
          // DB coordinates the recurring insert, expense update and compensating delete.
          const form=$('#expense-form',root);
          form.dataset.conversionId ||= (window.crypto?.randomUUID?.() || `rent-conversion-${Date.now()}-${Math.random().toString(36).slice(2)}`);
          result=await window.DB.convertExpenseToRecurring(entry,$('#expense-cadence',root)?.value || 'monthly',form.dataset.conversionId);
          delete form.dataset.conversionId;
        } else if (!editingId && expenseType==='fixed') {
          result=await window.DB.addRecurring({...entry,anchor_date:entry.spent_on,next_due:entry.spent_on,billing_cycle:$('#expense-cadence',root)?.value || 'monthly'});
        } else result=await window.DB.saveExpense(entry);
        if(result?.pending) window.UI.notify('Expense saved to the offline queue.');
        editingId=null; editingOriginalType=null; openRecurringForm=false; expenseType='variable'; expenseTypeTouched=false; window.UI.setOpen('expense',false); await render();
      } catch(err) {
        if (err.rollbackQueued) delete $('#expense-form',root).dataset.conversionId;
        $('#expense-feedback',root).textContent=err.message;
        btn.disabled=false; btn.textContent=editingId?'Update expense':'Save expense';
      }
    });
    const updateNextPreview=()=>{
      const start=$('#expense-date',root)?.value, cadence=$('#expense-cadence',root)?.value || 'monthly';
      const preview=$('#expense-next-preview',root);
      if(preview) preview.textContent=start ? `First due: ${dateLabel(start)} · next due after payment: ${dateLabel(window.Settle.nextRecurring(start,cadence,Number(start.slice(8,10))))}` : 'Choose an anchor date to preview the next due date.';
    };
    const syncExpenseType=()=>{
      const fixed=expenseType==='fixed';
      $('#expense-date-label',root).textContent=fixed?'Anchor date':'Date';
      const recurringOptions=$('#expense-recurring-options',root); if(recurringOptions) recurringOptions.hidden=!fixed;
      updateNextPreview();
    };
    root.querySelectorAll('[name="expense-type"]').forEach(radio=>radio.addEventListener('change',()=>{
      expenseType=radio.value; expenseTypeTouched=true; openRecurringForm=false;
      const repeat=$('#expense-repeat',root); if(repeat) repeat.checked=false;
      syncExpenseType();
    }));
    const autoDetectType=()=>{
      if(expenseTypeTouched)return;
      const value=[$('#expense-category',root)?.value,$('#expense-description',root)?.value].join(' ');
      expenseType=isFixedCategory(value)?'fixed':'variable';
      $('#expense-type-fixed',root).checked=expenseType==='fixed';
      $('#expense-type-variable',root).checked=expenseType!=='fixed';
      syncExpenseType();
    };
    $('#expense-category',root)?.addEventListener('input',autoDetectType);
    $('#expense-description',root)?.addEventListener('input',autoDetectType);
    $('#expense-date',root)?.addEventListener('change',updateNextPreview);
    $('#expense-cadence',root)?.addEventListener('change',updateNextPreview);
    syncExpenseType();
    $('#recurring-add-toggle',root)?.addEventListener('click',()=>{
      openRecurringForm=true; expenseType='fixed'; expenseTypeTouched=true;
      const fixed=$('#expense-type-fixed',root); if(fixed){fixed.checked=true;fixed.dispatchEvent(new Event('change',{bubbles:true}));}
      $('#expense-form-card',root).scrollIntoView({behavior:'smooth',block:'start'});
      $('#expense-description',root)?.focus();
    });
    $('#loans-given-toggle',root)?.addEventListener('click',event=>{
      const button=event.currentTarget, content=$('#loans-given-content',root), expanded=button.getAttribute('aria-expanded')==='true';
      button.setAttribute('aria-expanded',String(!expanded));
      content.hidden=expanded;
      button.querySelector('span').textContent=expanded?'Show Loans Given':'Hide Loans Given';
    });
    root.querySelectorAll('[data-covered]').forEach(input=>input.addEventListener('change',async()=>{
      try { const result=await window.DB.setRecurringCovered(input.dataset.covered,input.value,input.max); if(result.queued) window.UI.notify('Set-aside amount will sync when online.'); await render(); }
      catch(err) { window.UI.notify(err.message); await render(); }
    }));
    root.querySelectorAll('[data-pause-recurring]').forEach(btn=>btn.addEventListener('click',async()=>{
      const item=recurring.find(x=>x.id===btn.dataset.pauseRecurring); if(!item)return;
      btn.disabled=true; try { await window.DB.setRecurringActive(item.id,item.is_active===false); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-pay-recurring]').forEach(btn=>btn.addEventListener('click',async()=>{
      const item=recurring.find(x=>x.id===btn.dataset.payRecurring); if(!item || btn.disabled)return;
      if(!await window.UI.confirm(`Mark ${item.description} (${money(item.amount)}) as paid for ${dateLabel(item.next_due)}?`,'Mark paid'))return;
      btn.disabled=true; try { const result=await window.DB.markRecurringPaid(item); if(result.queued) window.UI.notify('Payment queued. It will sync when you are back online.'); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    const sheet=window.UI.sheet($('#expense-form-card',root),{id:'expense',title:editingId?'Edit expense':'Add expense',button:'+ Add expense',onClose:()=>{ if(editingId){editingId=null;editingOriginalType=null;render();} }});
    $('#expense-cancel',root).addEventListener('click',()=>{editingId=null;editingOriginalType=null;window.UI.setOpen('expense',false);render();});
    root.querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',()=>{
      const r=rows.find(x=>x.id===btn.dataset.edit); if(!r)return; editingId=r.id; editingOriginalType=isFixedExpense(r)?'fixed':'variable'; expenseType=editingOriginalType; expenseTypeTouched=true;
      $('#expense-form-title',root).textContent='Edit expense'; $('#expense-description',root).value=r.description; $('#expense-amount',root).value=r.amount; $('#expense-date',root).value=r.spent_on; $('#expense-category',root).value=r.category; $('#expense-payer',root).value=r.paid_by; $('#expense-notes',root).value=r.notes||'';
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(r.split_between||[]).includes(box.value); });
      const repeat=$('#expense-repeat',root); if(repeat){repeat.checked=false;repeat.disabled=true;}
      $('#expense-type-fixed',root).checked=expenseType==='fixed'; $('#expense-type-variable',root).checked=expenseType!=='fixed';
      // Allow a normal variable expense to be promoted to a recurring fixed bill.
      // Existing recurring payment rows keep their type to avoid orphaning schedules.
      root.querySelectorAll('[name="expense-type"]').forEach(radio=>radio.disabled=Boolean(r.recurring_id)); syncExpenseType();
      $('#expense-repeat-wrap',root)?.closest('.expense-recurring-options')?.setAttribute('hidden','');
      $('#expense-save',root).textContent='Update expense'; $('#expense-cancel',root).hidden=false;
      $('#expense-form-card .sheet-bar strong',root).textContent='Edit expense'; sheet.open();
    }));
    root.querySelectorAll('[data-expense-filter]').forEach(btn=>btn.addEventListener('click',()=>{recentFilter=btn.dataset.expenseFilter;render();}));
    $('#loan-form',root)?.addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button[type="submit"]');button.disabled=true;
      const values=Object.fromEntries(new FormData(form).entries());
      try{await window.DB.createLoan(values);await render();window.UI.notify('Loan recorded separately from expenses.');}
      catch(error){$('#loan-feedback',root).textContent=error.message;button.disabled=false;}
    });
    root.querySelectorAll('[data-repay-loan]').forEach(form=>form.addEventListener('submit',async event=>{
      event.preventDefault();const button=form.querySelector('button');button.disabled=true;const amount=form.querySelector('[name="amount"]').value;
      try{form.dataset.idempotencyKey ||= (window.crypto?.randomUUID?.() || `repayment-${Date.now()}-${Math.random().toString(36).slice(2)}`);const repayment=await window.DB.recordLoanRepayment(form.dataset.repayLoan,amount,undefined,form.dataset.idempotencyKey);delete form.dataset.idempotencyKey;const loan=loans.find(item=>item.id===form.dataset.repayLoan);await render();showLoanUndo(repayment,loan?.borrower_name||'borrower');}
      catch(error){window.UI.notify(error.message);button.disabled=false;}
    }));
    root.querySelectorAll('[data-recover-loan]').forEach(button=>button.addEventListener('click',async()=>{
      const loan=loans.find(item=>item.id===button.dataset.recoverLoan);if(!loan||button.disabled)return;
      const balance=window.Settle.loanRecovery(loan);if(!await window.UI.confirm(`Record the remaining ${money(balance.outstandingCents/100)} as recovered from ${loan.borrower_name}?`,'Confirm recovery'))return;
      button.disabled=true;try{const repayment=await window.DB.recoverLoan(loan.id);await render();showLoanUndo(repayment,loan.borrower_name);}
      catch(error){window.UI.notify(error.message);button.disabled=false;}
    }));
    root.querySelectorAll('[data-undo-repayment]').forEach(button=>button.addEventListener('click',async()=>{
      if(!await window.UI.confirm('Undo this repayment entry? The outstanding balance will increase.','Undo repayment'))return;
      button.disabled=true;try{await window.DB.undoLoanRepayment(button.dataset.undoRepayment);await render();window.UI.notify('Repayment undone.');}
      catch(error){window.UI.notify(error.message);button.disabled=false;}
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
  window.ExpensesView={render, openAdd:()=>{ editingId=null; editingOriginalType=null; expenseType='variable'; expenseTypeTouched=false; openRecurringForm=false; window.UI.setOpen('expense'); }, openRecurring:()=>{ openRecurringForm=true; expenseType='fixed'; expenseTypeTouched=true; }};
})();