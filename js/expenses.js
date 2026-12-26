(() => {
  const $ = (id, root = document) => root.querySelector(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => window.Region.money(value);
  const localDate = () => { const parts=new Intl.DateTimeFormat('en-CA',{timeZone:window.Region?.timeZone?.()||undefined,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); const get=type=>parts.find(part=>part.type===type)?.value||''; return `${get('year')}-${get('month')}-${get('day')}`; };
  const dateLabel = value => new Date(value+'T00:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});
  let editingId = null;
  let editingOriginalType = null;
  let memorizedCategories = [];
  let recentFilter = 'all';
  let expenseType = 'variable';
  let activeTab = 'overview';
  let historyMonth = '';
  let editingBillId = null;

  const isFixedExpense = row => row.expense_type === 'fixed' || Boolean(row.recurring_id);

  function loansHtml(loans) {
    const balanceOf = loan => window.Settle.loanRecovery(loan);
    const outstanding = loans.reduce((n, loan) => n + balanceOf(loan).outstandingCents, 0) / 100;
    const open = loans.filter(loan => balanceOf(loan).outstandingCents > 0), done = loans.filter(loan => !open.includes(loan));
    const row = loan => {
      const balance = balanceOf(loan);
      return `<article class="card xp-loan">
        <div class="xp-head"><div><strong>${esc(loan.borrower_name)}</strong><small>${loan.relationship==='family'?'Family':'Friend'}${loan.privacy_scope==='private'?' · Only you can see this':''}</small></div>
          <div class="xp-amount"><strong>${money(balance.outstandingCents/100)}</strong><small>still owed of ${money(loan.amount)}</small></div></div>
        <div class="xp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${balance.progress}"><span style="width:${balance.progress}%"></span></div>
        <small>Lent ${dateLabel(loan.lent_on)}${loan.due_on?' · Pay back by '+dateLabel(loan.due_on):''}</small>
        ${balance.recovered?'<p class="xp-chip good">Paid back in full</p>':`<form class="xp-pay" data-repay-loan="${esc(loan.id)}"><label>Money received <input name="amount" type="number" min="0.01" max="${(balance.outstandingCents/100).toFixed(2)}" step="0.01" inputmode="decimal" placeholder="0.00" required /></label><button type="submit" class="btn-ghost">Add</button></form>
          <button type="button" class="btn-primary xp-wide" data-recover-loan="${esc(loan.id)}">Paid back in full</button>`}
        ${loan.repayments?.length?`<details class="xp-history"><summary>Payments received (${loan.repayments.length})</summary>${loan.repayments.map(rep=>`<div class="xp-line"><span>${dateLabel(rep.paid_on)} · ${money(rep.amount)}</span>${rep.created_by===window.DB.currentUser?.id?`<button type="button" class="btn-ghost" data-undo-repayment="${esc(rep.id)}">Undo</button>`:''}</div>`).join('')}</details>`:''}
      </article>`;
    };
    return `<section class="xp-hero"><span>People owe you</span><strong>${money(outstanding)}</strong><small>${open.length} unpaid · not counted as spending</small></section>
      ${open.length?open.map(row).join(''):'<section class="card"><p class="muted">Nobody owes you money right now.</p></section>'}
      ${done.length?`<details class="xp-history"><summary>Paid back (${done.length})</summary>${done.map(row).join('')}</details>`:''}`;
  }

  function loanFormHtml() {
    return `<section class="card xp-loan-form" id="loan-form-card">
      <form id="loan-form" class="expense-form">
        <label class="expense-field"><span>Who did you lend to?</span><input name="borrower_name" maxlength="80" placeholder="Their name" required /></label>
        <div class="expense-form-grid">
          <label class="expense-field"><span>Amount (${window.Region.currency()})</span><input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" required /></label>
          <label class="expense-field"><span>They are</span><select name="relationship"><option value="friend">A friend</option><option value="family">Family</option></select></label>
          <label class="expense-field"><span>Date lent</span><input name="lent_on" type="date" value="${localDate()}" required /></label>
          <label class="expense-field"><span>Pay back by <small>Optional</small></span><input name="due_on" type="date" /></label>
        </div>
        <label class="expense-field"><span>Who can see it</span><select name="privacy_scope"><option value="household">Everyone in our household</option><option value="private">Only me</option></select></label>
        <div class="expense-form-actions"><button type="submit" class="btn-primary">Save</button></div>
        <p class="expense-feedback" id="loan-feedback" role="status" aria-live="polite"></p>
      </form>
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

  const CYCLES = { daily:'Every day', weekly:'Weekly', fortnightly:'Fortnightly', monthly:'Monthly', quarterly:'Every 3 months', yearly:'Yearly' };
  const PER_MONTH = { daily:365/12, weekly:52/12, fortnightly:26/12, monthly:1, quarterly:1/3, yearly:1/12 };
  const sum = list => list.reduce((n,r)=>n+Math.round(Number(r.amount||0)*100),0)/100;
  const daysUntil = date => Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(localDate()+'T00:00:00Z'))/86400000);
  const monthName = month => new Date(month+'-01T00:00:00').toLocaleDateString('en-AU',{month:'long',year:'numeric'});
  const shiftMonth = (month, step) => { const [y,m]=month.split('-').map(Number); return new Date(Date.UTC(y,m-1+step,1)).toISOString().slice(0,7); };
  function dueChip(bill) {
    if (bill.is_active===false) return '<span class="xp-chip">Paused</span>';
    const days=daysUntil(bill.next_due);
    const [tone,text]=days<0?['bad',`Overdue by ${-days} day${days===-1?'':'s'}`]:days===0?['bad','Due today']:days<=7?['warn',`Due in ${days} day${days===1?'':'s'}`]:['',`Due ${dateLabel(bill.next_due)}`];
    return `<span class="xp-chip ${tone}">${text}</span>`;
  }

  function overviewHtml(spending, recurring) {
    const month=localDate().slice(0,7), inMonth=m=>spending.filter(r=>String(r.spent_on).startsWith(m));
    const now=inMonth(month), total=sum(now), last=sum(inMonth(shiftMonth(month,-1)));
    const bills=sum(now.filter(isFixedExpense));
    const change=Math.round((total-last)*100)/100;
    const categories=Object.entries(now.reduce((map,r)=>{const k=r.category||'General';map[k]=(map[k]||0)+Number(r.amount);return map;},{})).sort((a,b)=>b[1]-a[1]).slice(0,6);
    const due=window.Settle.dueSummary(recurring||[], localDate(), 30);
    const payers=Object.entries(now.reduce((map,r)=>{map[r.paid_by]=(map[r.paid_by]||0)+Number(r.amount);return map;},{})).sort((a,b)=>b[1]-a[1]);
    return `<section class="xp-hero"><span>Spent in ${monthName(month)}</span><strong>${money(total)}</strong>
        <small>${last?`${money(Math.abs(change))} ${change>0?'more':'less'} than last month`:'Nothing recorded last month'}</small></section>
      <div class="xp-stats">
        <div><span>Regular bills paid</span><strong>${money(bills)}</strong></div>
        <div><span>One-off spending</span><strong>${money(Math.round((total-bills)*100)/100)}</strong></div>
      </div>
      <section class="card"><div class="xp-head"><h3>Bills due in 30 days</h3><strong>${money(due.totalCents/100)}</strong></div>
        ${due.upcoming.length?`<p class="muted">${money(due.coveredCents/100)} set aside · ${money(due.neededCents/100)} still needed</p>
          <div class="xp-bar"><span style="width:${due.progress}%"></span></div>
          ${due.upcoming.slice(0,4).map(b=>`<div class="xp-line"><span>${esc(b.description)} ${dueChip(b)}</span><strong>${money(b.amount)}</strong></div>`).join('')}
          <button type="button" class="btn-ghost xp-wide" data-go-tab="bills">See all bills</button>`:'<p class="muted">Nothing due. Add rent, phone or electricity as a regular bill to see it here.</p>'}
      </section>
      <section class="card"><div class="xp-head"><h3>Where the money went</h3></div>
        ${categories.length?categories.map(([name,value])=>`<div class="xp-category"><div class="xp-line"><span>${esc(name)}</span><strong>${money(value)}</strong></div><div class="xp-bar"><span style="width:${Math.round(value/categories[0][1]*100)}%"></span></div></div>`).join(''):'<p class="muted">Nothing spent yet this month.</p>'}
      </section>
      ${payers.length>1?`<section class="card"><div class="xp-head"><h3>Who paid this month</h3></div>${payers.map(([name,value])=>`<div class="xp-line"><span>${esc(name)}</span><strong>${money(value)}</strong></div>`).join('')}</section>`:''}`;
  }

  function billsHtml(recurring, members) {
    if (!Array.isArray(recurring)) return '<section class="card"><p class="muted">Regular bills could not be loaded.</p></section>';
    const active=recurring.filter(b=>b.is_active!==false);
    const monthly=active.reduce((n,b)=>n+Number(b.amount)*(PER_MONTH[b.billing_cycle]||1),0);
    const row=b=>{
      const varies=b.amount_type==='variable', paused=b.is_active===false;
      return `<article class="card xp-bill">
        <div class="xp-head"><div><strong>${esc(b.description)}</strong><small>${esc(b.category)} · ${CYCLES[b.billing_cycle]||'Monthly'}${b.pending?' · Waiting to sync':''}</small></div>
          <div class="xp-amount"><strong>${varies?'≈ ':''}${money(b.amount)}</strong><small>${varies?'Amount varies':'Same every time'}</small></div></div>
        <div class="xp-line">${dueChip(b)}<label class="xp-aside">Set aside <input type="number" min="0" max="${Number(b.amount)}" step="0.01" inputmode="decimal" value="${Number(b.covered_amount||0)}" data-covered="${esc(b.id)}" aria-label="Money set aside for ${esc(b.description)}" /></label></div>
        <div class="xp-actions"><button type="button" class="btn-primary" data-pay-recurring="${esc(b.id)}" ${paused?'disabled':''}>Mark paid</button>
          <button type="button" class="btn-ghost" data-edit-bill="${esc(b.id)}">Edit</button>
          <button type="button" class="btn-ghost" data-pause-recurring="${esc(b.id)}">${paused?'Resume':'Pause'}</button>
          <button type="button" class="btn-ghost xp-danger" data-stop="${esc(b.id)}">Delete</button></div>
        ${varies&&!paused?`<form class="xp-pay" data-pay-form="${esc(b.id)}" hidden><label>Amount on this bill <input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" value="${Number(b.amount)}" required /></label><button type="submit" class="btn-primary">Confirm payment</button></form>`:''}
      </article>`;
    };
    const groups=[['Needs attention',active.filter(b=>daysUntil(b.next_due)<=7)],['Coming later',active.filter(b=>daysUntil(b.next_due)>7)],['Paused',recurring.filter(b=>b.is_active===false)]];
    return `<section class="xp-hero"><span>Regular bills cost about</span><strong>${money(monthly)}</strong><small>a month · ${active.length} active bill${active.length===1?'':'s'}</small></section>
      ${recurring.length?groups.filter(([,list])=>list.length).map(([title,list])=>`<h4 class="xp-group">${title}</h4>${list.map(row).join('')}`).join(''):'<section class="card"><p class="muted">No regular bills yet. Tap “+ Add expense” and choose Regular bill.</p></section>'}`;
  }

  function historyHtml(rows) {
    const current=localDate().slice(0,7), month=historyMonth||current;
    const list=rows.filter(r=>recentFilter==='pending'?r.pending:String(r.spent_on).startsWith(month)&&(recentFilter==='all'||(recentFilter==='fixed')===isFixedExpense(r)))
      .sort((a,b)=>String(b.spent_on).localeCompare(String(a.spent_on)));
    return `<div class="xp-month"><button type="button" class="btn-ghost" data-month-step="-1" aria-label="Previous month">‹</button><strong>${monthName(month)}</strong><button type="button" class="btn-ghost" data-month-step="1" aria-label="Next month" ${month>=current?'disabled':''}>›</button></div>
      <div class="xp-filters" role="group" aria-label="Filter history">${[['all','Everything'],['variable','One-off'],['fixed','Bill payments'],['pending','Waiting to sync']].map(([value,label])=>`<button type="button" data-expense-filter="${value}" class="${recentFilter===value?'active':''}" aria-pressed="${recentFilter===value}">${label}</button>`).join('')}</div>
      <section class="card"><div class="xp-head"><h3>${list.length} payment${list.length===1?'':'s'}</h3><strong>${money(sum(list))}</strong></div>
        ${list.length?list.map(r=>`<article class="xp-entry"><div class="xp-line"><strong><span aria-hidden="true">${window.Settle.categorySymbol(r.category)}</span> ${esc(r.description)}</strong><strong>${money(r.amount)}</strong></div>
          <small>${dateLabel(r.spent_on)} · ${esc(r.category)} · paid by ${esc(r.paid_by)}${isFixedExpense(r)?' · Regular bill':''}${r.settled_at?' · Settled':''}${r.pending?' · Waiting to sync':''}</small>${r.notes?`<small>${esc(r.notes)}</small>`:''}
          ${r.pending?'':`<div class="xp-actions"><button type="button" class="btn-ghost" data-edit="${esc(r.id)}">Edit</button><button type="button" class="btn-ghost xp-danger" data-delete="${esc(r.id)}" aria-label="Delete ${esc(r.description)}">Delete</button></div>`}</article>`).join(''):'<p class="muted">Nothing here for this month.</p>'}
      </section>`;
  }

  async function render() {
    const root = $('#view-expenses');
    if (!root) return;
    // Do not replace a form while the user is entering or editing an expense.
    if ((window.UI?.isOpen?.('expense') && root.querySelector('#expense-form-card.is-open')) || root.querySelector('#loan-form-card.is-open')) return;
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
    let rosterPeople=[]; try { rosterPeople=(await window.DB.listShifts()).map(s=>String(s.person||'').trim()).filter(Boolean); } catch (_) {}
    let memberNames=[]; try { memberNames=(await window.DB.listHouseholdMembers()).map(m=>String(m.display_name||'').trim()).filter(Boolean); } catch (err) { console.warn('Could not load household member names for expenses:',err); }
    const people=[...new Set([window.DB.currentPersonName,...memberNames,...rosterPeople,...allRows.map(r=>String(r.paid_by||'').trim()).filter(Boolean)])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
    const tabs=[['overview','Overview'],['bills','Bills'],['history','History'],...(Array.isArray(loans)?[['lent','Lent']]:[])];
    if (!tabs.some(([id])=>id===activeTab)) activeTab='overview';
    const settleHtml = shared ? `<section class="card"><div class="xp-head"><h3>Settle up between you</h3></div>
        ${owed.length ? owed.map((t,i)=>`<div class="xp-line"><span><strong>${esc(memberName(t.from))}</strong> owes <strong>${esc(memberName(t.to))}</strong> ${money(t.cents/100)}</span><button type="button" class="btn-ghost" data-settle="${i}">Settle</button></div>`).join('') : '<p class="muted">You are all square.</p>'}
        ${allRows.filter(r=>r.is_settlement).slice(0,3).map(r=>`<div class="xp-line"><small>${esc(r.description)} · ${money(r.amount)} · ${dateLabel(r.spent_on)}</small><button type="button" class="btn-ghost" data-delete="${esc(r.id)}">Undo</button></div>`).join('')}
      </section>` : '';
    const panels={ overview:overviewHtml(spending,recurring)+settleHtml, bills:billsHtml(recurring,members), history:historyHtml(rows), lent:Array.isArray(loans)?loansHtml(loans):'' };
    root.innerHTML = `
      <div class="xp-tabs" role="tablist" aria-label="Expenses">${tabs.map(([id,label])=>`<button type="button" role="tab" data-xp-tab="${id}" aria-selected="${activeTab===id}">${label}</button>`).join('')}</div>
      <section class="card expense-form-card" id="expense-form-card">
        <div class="expense-section-title"><div><h3 id="expense-form-title">Add an expense</h3></div></div>
        <form id="expense-form" class="expense-form">
          <fieldset class="expense-type-toggle expense-wide"><legend>What kind is it?</legend>
            <label><input type="radio" name="expense-type" value="variable" id="expense-type-variable" ${expenseType!=='fixed'?'checked':''}/> <span><strong>One-off</strong><small>Groceries, food, fuel</small></span></label>
            <label><input type="radio" name="expense-type" value="fixed" id="expense-type-fixed" ${expenseType==='fixed'?'checked':''}/> <span><strong>Regular bill</strong><small>Rent, power, phone</small></span></label>
          </fieldset>
          <label class="expense-field expense-wide"><span id="expense-description-label">What was it?</span><input id="expense-description" maxlength="180" required /></label>
          <div class="expense-form-grid">
            <label class="expense-field"><span id="expense-amount-label">Amount</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="expense-amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required /></div></label>
            <label class="expense-field"><span id="expense-date-label">Date</span><input id="expense-date" type="date" value="${localDate()}" required /></label>
          </div>
          ${Array.isArray(recurring) ? `<div class="expense-recurring-options expense-wide" id="expense-recurring-options" ${expenseType==='fixed'?'':'hidden'}>
            <div class="expense-form-grid">
              <label class="expense-field"><span>How often?</span><select id="expense-cadence">${Object.entries(CYCLES).map(([value,label])=>`<option value="${value}" ${value==='monthly'?'selected':''}>${label}</option>`).join('')}</select></label>
              <label class="expense-field"><span>Amount</span><select id="expense-amount-type"><option value="fixed">Same every time</option><option value="variable">Changes each time</option></select></label>
            </div>
            <p class="expense-cadence-preview" id="expense-next-preview"></p>
          </div>` : ''}
          <div class="expense-form-grid">
            <label class="expense-field"><span>Category</span><input id="expense-category" list="expense-category-suggestions" maxlength="40" value="General" placeholder="Type or choose" required /><datalist id="expense-category-suggestions">${[...new Set([...memorizedCategories.map(x=>x.category),'Groceries','Eating out','Transport','Rent','Electricity','Water','Internet','Phone/SIM','Afterpay','Home','Health','Entertainment','General'])].map(value=>`<option value="${esc(value)}"></option>`).join('')}</datalist></label>
            <label class="expense-field"><span>Who pays?</span><select id="expense-payer">${people.map(person=>`<option value="${esc(person)}">${esc(person)}</option>`).join('')}</select></label>
          </div>
          ${shared ? `<fieldset class="expense-split-pick expense-wide"><legend>Split equally between</legend>${members.map(m=>`<label><input type="checkbox" name="split" value="${esc(m.user_id)}" checked /> ${esc(m.display_name)}</label>`).join('')}</fieldset>` : ''}
          <label class="expense-field expense-wide"><span>Note <small>Optional</small></span><input id="expense-notes" maxlength="1000" /></label>
          <div class="expense-form-actions"><button type="button" id="expense-cancel" class="btn-ghost" hidden>Cancel</button><button type="submit" class="btn-primary" id="expense-save">Save expense</button></div>
          <p class="expense-feedback" id="expense-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      ${Array.isArray(loans)?loanFormHtml():''}
      ${tabs.map(([id])=>`<div class="xp-panel" role="tabpanel" data-xp-panel="${id}" ${activeTab===id?'':'hidden'}>${panels[id]}</div>`).join('')}`;
    $('#expense-form',root).addEventListener('submit', async e=>{
      e.preventDefault(); const btn=$('#expense-save',root); btn.disabled=true; btn.textContent='Saving…';
      try {
        const entry={id:editingId,description:$('#expense-description',root).value,amount:$('#expense-amount',root).value,spent_on:$('#expense-date',root).value,category:$('#expense-category',root).value,paid_by:$('#expense-payer',root).value,notes:$('#expense-notes',root).value,expense_type:expenseType};
        const amountType=$('#expense-amount-type',root)?.value || 'fixed';
        if (shared) entry.split_between=[...root.querySelectorAll('[name="split"]:checked')].map(box=>box.value);
        let result;
        // Kept until the save succeeds, so pressing Save again cannot create a second copy.
        const clientId = editingId || editingBillId ? undefined : $('#expense-form',root).dataset.entryId || window.crypto?.randomUUID?.();
        if (clientId) { entry.client_id=clientId; $('#expense-form',root).dataset.entryId=clientId; }
        if (editingBillId) {
          const bill=recurring.find(x=>x.id===editingBillId);
          await window.DB.updateRecurring(editingBillId,{...entry,next_due:entry.spent_on,old_next_due:bill.next_due,covered_amount:bill.covered_amount,amount_type:amountType,billing_cycle:$('#expense-cadence',root)?.value});
        } else if (editingId && editingOriginalType==='variable' && expenseType==='fixed') {
          // Reuse the same conversion ID if the user retries after a transient failure.
          // DB coordinates the recurring insert, expense update and compensating delete.
          const form=$('#expense-form',root);
          form.dataset.conversionId ||= (window.crypto?.randomUUID?.() || `rent-conversion-${Date.now()}-${Math.random().toString(36).slice(2)}`);
          result=await window.DB.convertExpenseToRecurring(entry,$('#expense-cadence',root)?.value || 'monthly',form.dataset.conversionId);
          delete form.dataset.conversionId;
        } else if (!editingId && expenseType==='fixed') {
          result=await window.DB.addRecurring({...entry,id:clientId,amount_type:amountType,anchor_date:entry.spent_on,next_due:entry.spent_on,billing_cycle:$('#expense-cadence',root)?.value || 'monthly'});
        } else result=await window.DB.saveExpense(entry);
        if(result?.pending) window.UI.notify('Expense saved to the offline queue.');
        delete $('#expense-form',root).dataset.entryId;
        editingId=null; editingBillId=null; editingOriginalType=null; expenseType='variable'; window.UI.setOpen('expense',false); await render();
      } catch(err) {
        if (err.rollbackQueued) delete $('#expense-form',root).dataset.conversionId;
        $('#expense-feedback',root).textContent=err.message;
        btn.disabled=false; btn.textContent=editingId||editingBillId?'Save changes':'Save expense';
      }
    });
    const updateNextPreview=()=>{
      const start=$('#expense-date',root)?.value, cadence=$('#expense-cadence',root)?.value || 'monthly';
      const preview=$('#expense-next-preview',root);
      if(preview) preview.textContent=start ? `After ${dateLabel(start)}, the next one is ${dateLabel(window.Settle.nextRecurring(start,cadence,Number(start.slice(8,10))))}.` : '';
    };
    const syncExpenseType=()=>{
      const fixed=expenseType==='fixed';
      $('#expense-date-label',root).textContent=fixed?'Next due date':'Date paid';
      $('#expense-description-label',root).textContent=fixed?'Bill name':'What was it?';
      const varies=fixed && $('#expense-amount-type',root)?.value==='variable';
      $('#expense-amount-label',root).textContent=varies?'Usual amount':'Amount';
      $('#expense-description',root).placeholder=fixed?'e.g. Home rent, electricity, Afterpay':'e.g. Weekly groceries';
      const recurringOptions=$('#expense-recurring-options',root); if(recurringOptions) recurringOptions.hidden=!fixed;
      updateNextPreview();
    };
    root.querySelectorAll('[name="expense-type"]').forEach(radio=>radio.addEventListener('change',()=>{
      expenseType=radio.value;
      syncExpenseType();
    }));
    $('#expense-date',root)?.addEventListener('change',updateNextPreview);
    $('#expense-cadence',root)?.addEventListener('change',updateNextPreview);
    $('#expense-amount-type',root)?.addEventListener('change',syncExpenseType);
    syncExpenseType();
    let loanSheet=null;
    const showTab=id=>{
      activeTab=id;
      root.querySelectorAll('[data-xp-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.xpTab===id)));
      root.querySelectorAll('[data-xp-panel]').forEach(panel=>{panel.hidden=panel.dataset.xpPanel!==id;});
      root.querySelectorAll('[data-sheet-open]').forEach(b=>{b.hidden=(b.dataset.sheetOpen==='loan')!==(id==='lent');});
    };
    root.querySelectorAll('[data-xp-tab],[data-go-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.xpTab||b.dataset.goTab)));
    root.querySelectorAll('[data-month-step]').forEach(b=>b.addEventListener('click',()=>{historyMonth=shiftMonth(historyMonth||localDate().slice(0,7),Number(b.dataset.monthStep));render();}));
    root.querySelectorAll('[data-covered]').forEach(input=>input.addEventListener('change',async()=>{
      try { const result=await window.DB.setRecurringCovered(input.dataset.covered,input.value,input.max); if(result.queued) window.UI.notify('Set-aside amount will sync when online.'); await render(); }
      catch(err) { window.UI.notify(err.message); await render(); }
    }));
    root.querySelectorAll('[data-pause-recurring]').forEach(btn=>btn.addEventListener('click',async()=>{
      const item=recurring.find(x=>x.id===btn.dataset.pauseRecurring); if(!item)return;
      btn.disabled=true; try { await window.DB.setRecurringActive(item.id,item.is_active===false); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    const pay=async(item,button)=>{
      try { const result=await window.DB.markRecurringPaid(item); if(result.queued) window.UI.notify('Payment queued. It will sync when you are back online.'); await render(); } catch(err) { window.UI.notify(err.message); button.disabled=false; }
    };
    root.querySelectorAll('[data-pay-form]').forEach(form=>form.addEventListener('submit',async event=>{
      event.preventDefault(); const item=recurring.find(x=>x.id===form.dataset.payForm), button=form.querySelector('button'); if(!item||button.disabled)return;
      button.disabled=true; await pay({...item,amount:Math.round(Number(form.elements.amount.value)*100)/100},button);
    }));
    root.querySelectorAll('[data-pay-recurring]').forEach(btn=>btn.addEventListener('click',async()=>{
      const item=recurring.find(x=>x.id===btn.dataset.payRecurring); if(!item || btn.disabled)return;
      // A bill that varies asks for this time's amount first.
      const amountForm=root.querySelector(`[data-pay-form="${item.id}"]`);
      if(amountForm){amountForm.hidden=!amountForm.hidden;if(!amountForm.hidden)amountForm.elements.amount.focus();return;}
      btn.disabled=true;
      if(!await window.UI.confirm(`Mark ${item.description} (${money(item.amount)}) as paid for ${dateLabel(item.next_due)}?`,'Mark paid')){btn.disabled=false;return;}
      await pay(item,btn);
    }));
    const sheet=window.UI.sheet($('#expense-form-card',root),{id:'expense',title:editingId||editingBillId?'Edit expense':'Add expense',button:'+ Add expense',onClose:()=>{
      if(editingId||editingBillId){editingBillId=null;editingId=null;editingOriginalType=null;expenseType='variable';render();return;}
      expenseType='variable'; const variable=$('#expense-type-variable',root); if(variable){variable.checked=true;syncExpenseType();}
    }});
    if (Array.isArray(loans)) loanSheet=window.UI.sheet($('#loan-form-card',root),{id:'loan',title:'Money you lent',button:'+ Lend money',onClose:()=>render()});
    showTab(activeTab);
    root.querySelectorAll('[data-edit-bill]').forEach(btn=>btn.addEventListener('click',()=>{
      const b=recurring.find(x=>x.id===btn.dataset.editBill); if(!b)return; editingBillId=b.id; editingId=null; expenseType='fixed';
      $('#expense-description',root).value=b.description; $('#expense-amount',root).value=b.amount; $('#expense-date',root).value=b.next_due; $('#expense-category',root).value=b.category; $('#expense-payer',root).value=b.paid_by; $('#expense-cadence',root).value=b.billing_cycle||'monthly'; $('#expense-amount-type',root).value=b.amount_type||'fixed';
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(b.split_between||[]).includes(box.value); });
      $('#expense-type-fixed',root).checked=true; root.querySelectorAll('[name="expense-type"]').forEach(radio=>radio.disabled=true); syncExpenseType();
      $('#expense-notes',root).closest('label').hidden=true;
      $('#expense-save',root).textContent='Save changes'; $('#expense-cancel',root).hidden=false;
      $('#expense-form-card .sheet-bar strong',root).textContent='Edit bill'; sheet.open();
    }));
    $('#expense-cancel',root).addEventListener('click',()=>{editingBillId=null;editingId=null;editingOriginalType=null;expenseType='variable';window.UI.setOpen('expense',false);render();});
    root.querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',()=>{
      const r=rows.find(x=>x.id===btn.dataset.edit); if(!r)return; editingId=r.id; editingOriginalType=isFixedExpense(r)?'fixed':'variable'; expenseType=editingOriginalType;
      $('#expense-form-title',root).textContent='Edit expense'; $('#expense-description',root).value=r.description; $('#expense-amount',root).value=r.amount; $('#expense-date',root).value=r.spent_on; $('#expense-category',root).value=r.category; $('#expense-payer',root).value=r.paid_by; $('#expense-notes',root).value=r.notes||'';
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(r.split_between||[]).includes(box.value); });
      $('#expense-type-fixed',root).checked=expenseType==='fixed'; $('#expense-type-variable',root).checked=expenseType!=='fixed';
      // Allow a normal variable expense to be promoted to a recurring fixed bill.
      // Existing recurring payment rows keep their type to avoid orphaning schedules.
      root.querySelectorAll('[name="expense-type"]').forEach(radio=>radio.disabled=Boolean(r.recurring_id)); syncExpenseType();
      $('#expense-save',root).textContent='Save changes'; $('#expense-cancel',root).hidden=false;
      $('#expense-form-card .sheet-bar strong',root).textContent='Edit expense'; sheet.open();
    }));
    root.querySelectorAll('[data-expense-filter]').forEach(btn=>btn.addEventListener('click',()=>{recentFilter=btn.dataset.expenseFilter;render();}));
    $('#loan-form',root)?.addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button[type="submit"]');button.disabled=true;
      const values=Object.fromEntries(new FormData(form).entries());
      try{await window.DB.createLoan(values);await render();window.UI.notify('Saved. Money lent is not counted as spending.');}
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
      if(!await window.UI.confirm('Delete this regular bill? Payments you already made stay in History.','Delete'))return;
      btn.disabled=true; try { await window.DB.deleteRecurring(btn.dataset.stop); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
  }
  window.ExpensesView={render, openAdd:()=>{ editingId=null; editingBillId=null; editingOriginalType=null; expenseType='variable'; window.UI.setOpen('expense'); }, openRecurring:()=>{ editingId=null; editingBillId=null; editingOriginalType=null; expenseType='fixed'; window.UI.setOpen('expense'); }};
})();
