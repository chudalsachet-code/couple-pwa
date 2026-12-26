(() => {
  const $ = (id, root = document) => root.querySelector(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => window.Region.money(value);
  const localDate = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const dateLabel = value => value ? new Date(value+'T00:00:00').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}) : '';
  const cents = value => { const n = Number(value); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
  const sum = rows => rows.reduce((total, r) => total + cents(r.amount), 0) / 100;

  const BILL_CATEGORIES = ['Rent', 'Electricity', 'SIM / mobile', 'Internet', 'Water', 'Afterpay', 'Gas', 'Insurance', 'Subscriptions'];
  const EVERYDAY_CATEGORIES = ['Groceries', 'Eating out', 'Transport', 'Home', 'Health', 'Entertainment', 'Shopping', 'General'];
  const HOW_OFTEN = [['weekly','Weekly'], ['fortnightly','Fortnightly'], ['monthly','Monthly'], ['quarterly','Quarterly'], ['yearly','Yearly'], ['daily','Daily']];
  const howOftenLabel = value => (HOW_OFTEN.find(([v]) => v === value) || [,'Monthly'])[1];
  const isVariable = bill => bill.amount_type === 'variable';

  let editingId = null;        // everyday expense being edited
  let editingBillId = null;    // regular bill being edited
  let formKind = 'everyday';   // 'everyday' | 'regular' — survives re-renders
  let loansOpen = false;       // Money lent Show/Hide — survives re-renders
  let loanFormOpen = false;
  let memorizedCategories = [];

  function billStatus(bill, today) {
    if (bill.is_active === false) return { badge: '', label: 'Paused' };
    if (bill.next_due < today) return { badge: 'is-overdue', label: `Overdue · was due ${dateLabel(bill.next_due)}` };
    if (bill.next_due === today) return { badge: 'is-due', label: 'Due today' };
    // Paid this cycle: last payment is recent enough for how often it repeats.
    const cycleDays = { daily: 1, weekly: 7, fortnightly: 14, monthly: 31, quarterly: 92, yearly: 366 }[bill.billing_cycle] || 31;
    if (bill.last_paid_on) {
      const age = Math.round((new Date(today + 'T00:00:00Z') - new Date(bill.last_paid_on + 'T00:00:00Z')) / 86400000);
      if (age >= 0 && age <= cycleDays) return { badge: 'is-paid', label: `Paid ${dateLabel(bill.last_paid_on)}` };
    }
    const days = Math.round((new Date(bill.next_due + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
    if (days <= 7) return { badge: 'is-due', label: `Due in ${days} ${days === 1 ? 'day' : 'days'}` };
    return { badge: '', label: `Next due ${dateLabel(bill.next_due)}` };
  }

  async function render() {
    const root = $('#view-expenses');
    if (!root) return;
    root.innerHTML = '<div class="expense-loading">Loading your household money…</div>';
    let rows;
    try { rows = await window.DB.listExpenses(); }
    catch (err) { root.innerHTML = `<section class="card expense-error"><strong>Could not load expenses</strong><p>${esc(err.message)}</p><button class="btn-ghost" id="expense-retry">Try again</button></section>`; $('#expense-retry',root)?.addEventListener('click',render); return; }
    let recurring = null;
    try {
      recurring = await window.DB.listRecurring();
      if (recurring && await window.DB.addDueRecurring(recurring)) {
        [rows, recurring] = await Promise.all([window.DB.listExpenses(), window.DB.listRecurring()]);
      }
    } catch (err) { console.warn('Regular bills:', err); window.UI.notify(err.message); }
    // Money lent is optional: null (tables not applied yet) hides the section.
    let loans = null, loansError = '';
    try { loans = window.DB.listLoans ? await window.DB.listLoans() : null; }
    catch (err) { loans = []; loansError = err.message; }
    try { memorizedCategories = await window.DB.listExpenseCategories(); } catch (_) { memorizedCategories = []; }
    const members = recurring ? window.DB.members : [];
    const shared = members.length > 1;
    const memberName = id => members.find(m => m.user_id === id)?.display_name || 'Former member';
    const owed = shared ? window.Settle.transfers(window.Settle.balances(rows, members)) : [];
    const allRows = rows;
    rows = allRows.filter(r => !r.is_settlement);
    const spending = rows.filter(window.Settle.isSpending);
    const today = localDate();
    const monthKey = today.slice(0, 7);
    const monthEnd = `${monthKey}-${String(new Date(Number(today.slice(0,4)), Number(today.slice(5,7)), 0).getDate()).padStart(2,'0')}`;
    const thisMonth = spending.filter(r => String(r.spent_on).startsWith(monthKey));
    const everydayRows = rows.filter(r => !r.recurring_id);
    const billPayments = rows.filter(r => r.recurring_id);
    const bills = Array.isArray(recurring) ? recurring : [];
    const activeBills = bills.filter(b => b.is_active !== false);
    // Still to pay: active bills due by the end of this month (overdue included).
    const stillToPayBills = activeBills.filter(b => b.next_due <= monthEnd);
    const billsPaidThisMonth = sum(thisMonth.filter(r => r.recurring_id));
    const billsStillToPay = sum(stillToPayBills);
    const billsDueThisMonth = billsPaidThisMonth + billsStillToPay;
    const upcoming = [...activeBills].sort((a,b) => String(a.next_due).localeCompare(String(b.next_due))).slice(0, 3);
    const owedSummary = !shared ? 'Just you here'
      : owed.length ? owed.map(t => `${memberName(t.from)} owes ${memberName(t.to)} ${money(t.cents/100)}`).join(' · ')
      : 'Everyone is square';
    let rosterPeople=[]; try { rosterPeople=(await window.DB.listShifts()).map(s=>String(s.person||'').trim()).filter(Boolean); } catch (_) {}
    let memberNames=[]; try { memberNames=(await window.DB.listHouseholdMembers()).map(m=>String(m.display_name||'').trim()).filter(Boolean); } catch (err) { console.warn('Could not load household member names for expenses:',err); }
    const people=[...new Set([window.DB.currentPersonName,...memberNames,...rosterPeople,...allRows.map(r=>String(r.paid_by||'').trim()).filter(Boolean)])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
    const payerTotals=Object.fromEntries(people.map(person=>[person,spending.filter(r=>r.paid_by===person).reduce((total,r)=>total+Number(r.amount),0)]));
    const regularAvailable = Array.isArray(recurring);
    if (!regularAvailable && formKind === 'regular' && !editingBillId) formKind = 'everyday';
    const editing = Boolean(editingId || editingBillId);
    const categoryOptions = kind => [...new Set([...memorizedCategories.map(x=>x.category), ...(kind === 'regular' ? BILL_CATEGORIES : EVERYDAY_CATEGORIES)])]
      .map(value=>`<option value="${esc(value)}"></option>`).join('');

    const billCard = bill => {
      const status = billStatus(bill, today);
      const variable = isVariable(bill);
      const covered = Math.min(cents(bill.amount), Math.max(0, cents(bill.covered_amount)));
      const progress = cents(bill.amount) ? Math.round(covered / cents(bill.amount) * 100) : 0;
      const owner = bill.owner_id ? (members.find(m=>m.user_id===bill.owner_id)?.display_name || 'Assigned owner') : 'Household';
      return `<article class="bill-card">
        <div class="expense-row-icon recurring-row-icon" aria-hidden="true">${window.Settle.categorySymbol(bill.category)}</div>
        <div class="recurring-row-main">
          <strong>${esc(bill.description)}</strong>
          <span class="bill-badge ${variable ? 'is-variable' : 'is-fixed'}">${variable ? 'Varies each time' : 'Fixed amount'}</span>
          ${status.badge ? `<span class="bill-badge ${status.badge}">${esc(status.label)}</span>` : `<span class="bill-badge">${esc(status.label)}</span>`}
          <small>${esc(bill.category)} · ${variable ? 'usually ' : ''}${money(bill.amount)} · ${esc(howOftenLabel(bill.billing_cycle).toLowerCase())} · next due ${dateLabel(bill.next_due)} · paid by ${esc(bill.paid_by || owner)}${bill.pending?' · Waiting to sync':''}</small>
          <div class="loan-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="Set aside for ${esc(bill.description)}"><span style="width:${progress}%"></span></div>
          <label class="recurring-cover"><span>Set aside</span><input type="number" min="0" max="${Number(bill.amount)}" step="0.01" value="${Number(bill.covered_amount||0)}" data-covered="${esc(bill.id)}" aria-label="Amount set aside for ${esc(bill.description)}" /><small>of ${money(bill.amount)} (${progress}%)</small></label>
          ${variable && bill.is_active !== false ? `<label class="recurring-cover"><span>Actual amount this time</span><input type="number" min="0.01" step="0.01" inputmode="decimal" value="${Number(bill.amount)}" data-actual-amount="${esc(bill.id)}" aria-label="Actual amount paid for ${esc(bill.description)}" /></label>` : ''}
        </div>
        <div class="recurring-row-actions">
          <button type="button" class="btn-ghost" data-pay-recurring="${esc(bill.id)}" ${bill.is_active===false?'disabled':''}>Mark paid</button>
          <button type="button" class="btn-ghost" data-edit-bill="${esc(bill.id)}">Edit</button>
          <button type="button" class="btn-ghost" data-pause-recurring="${esc(bill.id)}">${bill.is_active===false?'Resume':'Pause'}</button>
          <button type="button" class="expense-delete" data-stop="${esc(bill.id)}" aria-label="Remove ${esc(bill.description)}">×</button>
        </div>
      </article>`;
    };
    const billGroup = (title, list) => list.length ? `<div class="bill-group"><h4>${esc(title)}</h4>${list.map(billCard).join('')}</div>` : '';
    const dueNow = activeBills.filter(b => b.next_due <= today);
    const comingUp = activeBills.filter(b => b.next_due > today);
    const paused = bills.filter(b => b.is_active === false);

    const loanCard = loan => {
      const repaid = Number(loan.repaid_amount || 0);
      const remaining = Number(loan.remaining_amount ?? Math.max(0, Number(loan.amount) - repaid));
      const progress = cents(loan.amount) ? Math.min(100, Math.round(cents(repaid) / cents(loan.amount) * 100)) : 0;
      const recovered = Boolean(loan.recovered_at) || remaining <= 0;
      const overdue = !recovered && loan.due_on && loan.due_on < today;
      return `<article class="loan-card">
        <div class="recurring-row-main">
          <strong>${esc(loan.borrower_name)}</strong>
          <span class="bill-badge">${loan.relationship === 'family' ? 'Family' : 'Friend'}</span>
          <span class="bill-badge">${loan.privacy_scope === 'private' ? 'Just me' : 'Household'}</span>
          ${recovered ? '<span class="bill-badge is-paid">Recovered</span>' : overdue ? '<span class="bill-badge is-overdue">Overdue</span>' : ''}
          <small>Lent ${money(loan.amount)} on ${dateLabel(loan.lent_on)}${loan.due_on ? ` · due back ${dateLabel(loan.due_on)}` : ' · no due date'} · repaid ${money(repaid)} · <strong>${money(remaining)} still to come back</strong></small>
          <div class="loan-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="Repaid by ${esc(loan.borrower_name)}"><span style="width:${progress}%"></span></div>
          ${(loan.repayments || []).slice(-3).map(r=>`<small>Repaid ${money(r.amount)} on ${dateLabel(r.paid_on)}</small>`).join('')}
          ${recovered ? '' : `<div class="loan-repay">
            <label class="recurring-cover"><span>Repayment</span><input type="number" min="0.01" max="${remaining}" step="0.01" inputmode="decimal" placeholder="0.00" data-repay-amount="${esc(loan.id)}" aria-label="Repayment amount from ${esc(loan.borrower_name)}" /></label>
            <button type="button" class="btn-ghost" data-repay="${esc(loan.id)}">Record repayment</button>
            <button type="button" class="btn-ghost" data-recover="${esc(loan.id)}">Mark recovered</button>
          </div>`}
        </div>
      </article>`;
    };
    const loansOutstanding = Array.isArray(loans) ? loans.reduce((total, l) => total + cents(l.remaining_amount ?? l.amount), 0) / 100 : 0;

    root.innerHTML = `
      <section class="expense-hero money-hero">
        <div class="expense-hero-top"><div><span class="expense-kicker">OUR HOUSEHOLD</span><h3>Money</h3><p>Regular bills, everyday spending and who owes whom.</p></div><span class="expense-hero-icon">↗</span></div>
        <div class="expense-total-label">This month so far</div><div class="expense-total">${money(sum(thisMonth))}</div>
        <div class="money-stats">
          <div class="money-stat"><span>Regular bills due this month</span><strong>${money(billsDueThisMonth)}</strong><small>${money(billsPaidThisMonth)} paid · ${money(billsStillToPay)} still to pay</small></div>
          <div class="money-stat"><span>Everyday spending this month</span><strong>${money(sum(thisMonth.filter(r=>!r.recurring_id)))}</strong><small>One-off spending, no fixed date</small></div>
          <div class="money-stat"><span>Who owes whom</span><strong>${esc(owedSummary)}</strong></div>
        </div>
        ${upcoming.length ? `<div class="money-upcoming"><span class="expense-kicker">UPCOMING BILLS</span>${upcoming.map(b=>`<div class="settle-row"><span><strong>${esc(b.description)}</strong> · ${dateLabel(b.next_due)}</span><strong>${isVariable(b) ? 'usually ' : ''}${money(b.amount)}</strong></div>`).join('')}</div>` : ''}
        <div class="expense-split">${people.map(person=>`<div><span>${esc(person)} paid</span><strong>${money(payerTotals[person]||0)}</strong></div>`).join('')}</div>
      </section>
      ${shared ? `<section class="card settle-card"><div class="expense-section-title"><div><span class="expense-kicker">WHO OWES WHOM</span><h3>Who owes whom</h3></div></div>
        ${owed.length ? owed.map((t,i)=>`<div class="settle-row"><span><strong>${esc(memberName(t.from))}</strong> owes <strong>${esc(memberName(t.to))}</strong> ${money(t.cents/100)}</span><button type="button" class="btn-ghost" data-settle="${i}">Record payment</button></div>`).join('') : '<p class="muted">Everyone is square.</p>'}
        ${allRows.filter(r=>r.is_settlement).slice(0,3).map(r=>`<div class="settle-row"><small>${esc(r.description)} · ${money(r.amount)} · ${dateLabel(r.spent_on)}</small><button type="button" class="expense-delete" data-delete="${esc(r.id)}" aria-label="Undo this payment">×</button></div>`).join('')}
      </section>` : ''}
      <section class="card expense-form-card" id="expense-form-card">
        <div class="expense-section-title"><div><span class="expense-kicker">${editing ? 'EDIT' : 'NEW ENTRY'}</span><h3 id="expense-form-title">${editingBillId ? 'Edit regular bill' : editingId ? 'Edit expense' : 'Add money'}</h3></div><span class="expense-plus">＋</span></div>
        <form id="expense-form" class="expense-form">
          <fieldset class="type-picker expense-wide" ${editing ? 'hidden' : ''}>
            <legend>What kind is it?</legend>
            <label class="type-option"><input type="radio" name="expense-kind" id="expense-kind-regular" value="regular" ${formKind==='regular'?'checked':''} ${regularAvailable?'':'disabled'} /><strong>Regular bill — repeats</strong><small>Rent, electricity, SIM, internet…</small></label>
            <label class="type-option"><input type="radio" name="expense-kind" id="expense-kind-everyday" value="everyday" ${formKind==='everyday'?'checked':''} /><strong>Everyday spending — one-off</strong><small>Groceries, eating out, transport…</small></label>
            ${regularAvailable ? '' : '<small class="muted">Regular bills are not set up in the database yet.</small>'}
          </fieldset>
          <label class="expense-field expense-wide"><span>What was it for?</span><input id="expense-description" maxlength="180" placeholder="${formKind==='regular' ? 'e.g. Electricity' : 'e.g. Weekly groceries'}" required /></label>
          <div class="expense-form-grid">
            <label class="expense-field"><span id="expense-amount-label">Amount (${window.Region.currency()})</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="expense-amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required /></div></label>
            <label class="expense-field"><span id="expense-date-label">${formKind==='regular' ? 'Next due date' : 'Date'}</span><input id="expense-date" type="date" value="${today}" required /></label>
            <label class="expense-field"><span>Category</span><input id="expense-category" list="expense-category-suggestions" maxlength="40" value="${formKind==='regular' ? 'Rent' : 'Groceries'}" placeholder="Type or choose a category" required /><datalist id="expense-category-suggestions">${categoryOptions(formKind)}</datalist></label>
            <label class="expense-field"><span>Paid by</span><select id="expense-payer">${people.map(person=>`<option value="${esc(person)}">${esc(person)}</option>`).join('')}</select></label>
          </div>
          <div id="expense-regular-options" class="expense-recurring-options expense-wide" ${formKind==='regular'?'':'hidden'}>
            <fieldset class="type-picker">
              <legend>Is the amount the same each time?</legend>
              <label class="type-option"><input type="radio" name="amount-type" id="expense-amount-fixed" value="fixed" checked /><strong>Fixed amount</strong><small>Same every time, like rent</small></label>
              <label class="type-option"><input type="radio" name="amount-type" id="expense-amount-variable" value="variable" /><strong>Varies each time</strong><small>Like electricity — enter the real amount when you pay</small></label>
            </fieldset>
            <label class="expense-field"><span>How often</span><select id="expense-cadence">${HOW_OFTEN.map(([value,label])=>`<option value="${value}" ${value==='monthly'?'selected':''}>${label}</option>`).join('')}</select></label>
            <p class="expense-cadence-preview" id="expense-next-preview">Next due date will be calculated from the due date.</p>
          </div>
          ${shared ? `<fieldset class="expense-split-pick expense-wide"><legend>Shared between</legend>${members.map(m=>`<label><input type="checkbox" name="split" value="${esc(m.user_id)}" checked /> ${esc(m.display_name)}</label>`).join('')}</fieldset>` : ''}
          <label class="expense-field expense-wide" id="expense-notes-wrap" ${formKind==='regular' && !editingId ? 'hidden' : ''}><span>Note <small>Optional</small></span><input id="expense-notes" maxlength="1000" placeholder="Add a little detail…" /></label>
          <div class="expense-form-actions"><button type="button" id="expense-cancel" class="btn-ghost" ${editing?'':'hidden'}>Cancel edit</button><button type="submit" class="btn-primary" id="expense-save">${editingBillId ? 'Update regular bill' : editingId ? 'Update expense' : formKind==='regular' ? 'Add regular bill' : 'Save expense'}</button></div>
          <p class="expense-feedback" id="expense-feedback" role="status" aria-live="polite"></p>
        </form>
      </section>
      ${regularAvailable ? `<section class="card recurring-card">
        <div class="expense-section-title"><div><span class="expense-kicker">REPEATS</span><h3>Regular bills</h3></div><button type="button" class="btn-ghost" id="recurring-add-toggle">+ Add bill</button></div>
        ${bills.length ? billGroup('Due now', dueNow) + billGroup('Coming up', comingUp) + billGroup('Paused', paused)
          : '<p class="muted">No regular bills yet. Add rent, electricity, SIM, internet, water or Afterpay once and mark each one paid as it comes due.</p>'}
        ${billPayments.length ? `<div class="bill-group"><h4>Bill payments</h4>${billPayments.slice(0,5).map(r=>`<div class="settle-row"><small>${esc(r.description)} · ${money(r.amount)} · ${dateLabel(r.spent_on)} · paid by ${esc(r.paid_by)}</small><span><button type="button" class="expense-edit" data-edit="${esc(r.id)}">Edit</button><button type="button" class="expense-delete" data-delete="${esc(r.id)}" aria-label="Delete ${esc(r.description)} payment">×</button></span></div>`).join('')}</div>` : ''}
      </section>` : ''}
      <section class="card expense-history-card">
        <div class="expense-section-title"><div><span class="expense-kicker">ONE-OFF</span><h3>Everyday spending</h3></div><span class="expense-count">${everydayRows.length} ${everydayRows.length===1?'entry':'entries'}</span><button type="button" class="btn-ghost" id="everyday-add-toggle">+ Add spending</button></div>
        <div class="expense-list">${everydayRows.length ? everydayRows.map(r=>`<article class="expense-row"><div class="expense-row-icon" aria-hidden="true">${window.Settle.categorySymbol(r.category)}</div><div class="expense-row-copy"><strong>${esc(r.description)}</strong><span>${esc(r.category)} · ${dateLabel(r.spent_on)} · paid by ${esc(r.paid_by)}${r.settled_at?' · Squared up':''}</span>${r.notes?`<small>${esc(r.notes)}</small>`:''}</div><div class="expense-row-end"><strong>${money(r.amount)}</strong><div><button type="button" class="expense-edit" data-edit="${esc(r.id)}">Edit</button><button type="button" class="expense-delete" data-delete="${esc(r.id)}" aria-label="Delete ${esc(r.description)}">×</button></div></div></article>`).join(''):'<div class="expense-empty"><span>◈</span><strong>No everyday spending yet</strong><p>Add groceries, eating out or transport above. Your entries will sync between both accounts.</p></div>'}</div>
      </section>
      ${Array.isArray(loans) ? `<section class="card loan-section">
        <div class="expense-section-title"><div><span class="expense-kicker">FRIENDS &amp; FAMILY</span><h3>Money lent</h3><p class="muted">${loans.length ? `${money(loansOutstanding)} still to come back` : 'Money you have lent, and what has come back.'}</p></div>
        <button type="button" class="btn-ghost loan-toggle" id="loan-toggle" aria-expanded="${loansOpen}" aria-controls="loan-body">${loansOpen ? 'Hide' : 'Show'}</button></div>
        <div id="loan-body" ${loansOpen ? '' : 'hidden'}>
          ${loansError ? `<p class="muted">Could not load money lent: ${esc(loansError)}</p>` : ''}
          ${loans.length ? loans.map(loanCard).join('') : '<p class="muted">Nothing lent out right now.</p>'}
          <button type="button" class="btn-ghost" id="loan-add-toggle" aria-expanded="${loanFormOpen}" aria-controls="loan-form">${loanFormOpen ? 'Hide form' : '+ Lend money'}</button>
          <form id="loan-form" class="expense-form" ${loanFormOpen ? '' : 'hidden'}>
            <div class="expense-form-grid">
              <label class="expense-field"><span>Who borrowed it?</span><input id="loan-borrower" maxlength="80" placeholder="e.g. Sam" required /></label>
              <label class="expense-field"><span>Relationship</span><select id="loan-relationship"><option value="friend">Friend</option><option value="family">Family</option></select></label>
              <label class="expense-field"><span>Amount (${window.Region.currency()})</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="loan-amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required /></div></label>
              <label class="expense-field"><span>Date lent</span><input id="loan-lent-on" type="date" value="${today}" required /></label>
              <label class="expense-field"><span>Due back <small>Optional</small></span><input id="loan-due-on" type="date" /></label>
              <label class="expense-field"><span>Who can see this?</span><select id="loan-privacy"><option value="household">Household</option><option value="private">Just me</option></select></label>
            </div>
            <div class="expense-form-actions"><button type="submit" class="btn-primary" id="loan-save">Save loan</button></div>
            <p class="expense-feedback" id="loan-feedback" role="status" aria-live="polite"></p>
          </form>
        </div>
      </section>` : ''}`;

    const sheet = window.UI.sheet($('#expense-form-card',root),{id:'expense',title:editingBillId?'Edit regular bill':editingId?'Edit expense':'Add money',button:'+ Add money',onClose:()=>{ if(editingId||editingBillId){editingId=null;editingBillId=null;render();} }});

    const currentKind = () => root.querySelector('[name="expense-kind"]:checked')?.value || formKind;
    const currentAmountType = () => root.querySelector('[name="amount-type"]:checked')?.value || 'fixed';
    const updateNextPreview = () => {
      const start=$('#expense-date',root)?.value, howOften=$('#expense-cadence',root)?.value || 'monthly';
      const preview=$('#expense-next-preview',root);
      if(preview) preview.textContent=start ? `Due ${dateLabel(start)} · after you mark it paid, next due ${dateLabel(window.Settle.nextRecurring(start,howOften,Number(start.slice(8,10))))}.` : 'Choose a due date to preview the next one.';
    };
    const applyKind = kind => {
      formKind = kind;
      const regular = kind === 'regular';
      $('#expense-regular-options',root).hidden = !regular;
      $('#expense-date-label',root).textContent = regular ? 'Next due date' : 'Date';
      $('#expense-description',root).placeholder = regular ? 'e.g. Electricity' : 'e.g. Weekly groceries';
      $('#expense-category-suggestions',root).innerHTML = categoryOptions(kind);
      const category = $('#expense-category',root);
      if (BILL_CATEGORIES.includes(category.value) || EVERYDAY_CATEGORIES.includes(category.value)) {
        category.value = regular ? 'Rent' : 'Groceries';
      }
      $('#expense-notes-wrap',root).hidden = regular && !editingId;
      if (!editingId && !editingBillId) $('#expense-save',root).textContent = regular ? 'Add regular bill' : 'Save expense';
      updateAmountLabel();
      updateNextPreview();
    };
    const updateAmountLabel = () => {
      const label = $('#expense-amount-label',root);
      if (!label) return;
      label.textContent = formKind === 'regular'
        ? `${currentAmountType() === 'variable' ? 'Usual amount (estimate)' : 'Amount each time'} (${window.Region.currency()})`
        : `Amount (${window.Region.currency()})`;
    };
    root.querySelectorAll('[name="expense-kind"]').forEach(radio=>radio.addEventListener('change',()=>applyKind(radio.value)));
    root.querySelectorAll('[name="amount-type"]').forEach(radio=>radio.addEventListener('change',updateAmountLabel));
    $('#expense-date',root)?.addEventListener('change',updateNextPreview);
    $('#expense-cadence',root)?.addEventListener('change',updateNextPreview);
    applyKind(formKind);

    $('#expense-form',root).addEventListener('submit', async e=>{
      e.preventDefault(); const btn=$('#expense-save',root); btn.disabled=true; btn.textContent='Saving…';
      try {
        const entry={id:editingId,description:$('#expense-description',root).value,amount:$('#expense-amount',root).value,spent_on:$('#expense-date',root).value,category:$('#expense-category',root).value,paid_by:$('#expense-payer',root).value,notes:$('#expense-notes',root).value};
        if (shared) entry.split_between=[...root.querySelectorAll('[name="split"]:checked')].map(box=>box.value);
        let result;
        if (editingBillId) {
          result=await window.DB.updateRecurring(editingBillId,{description:entry.description,amount:entry.amount,category:entry.category,paid_by:entry.paid_by,split_between:entry.split_between,next_due:entry.spent_on,anchor_date:entry.spent_on,billing_cycle:$('#expense-cadence',root)?.value || 'monthly',amount_type:currentAmountType()});
        } else if (!editingId && currentKind() === 'regular') {
          result=await window.DB.addRecurring({...entry,anchor_date:entry.spent_on,next_due:entry.spent_on,billing_cycle:$('#expense-cadence',root)?.value || 'monthly',amount_type:currentAmountType()});
        } else result=await window.DB.saveExpense(entry);
        if(result?.pending) window.UI.notify('Saved to the offline queue — it will sync when you are back online.');
        editingId=null; editingBillId=null; window.UI.setOpen('expense',false); await render();
      } catch(err) { $('#expense-feedback',root).textContent=err.message; btn.disabled=false; btn.textContent=editingBillId?'Update regular bill':editingId?'Update expense':currentKind()==='regular'?'Add regular bill':'Save expense'; }
    });

    const openForm = kind => {
      editingId=null; editingBillId=null;
      root.querySelector('.type-picker',root).hidden=false;
      $('#expense-cancel',root).hidden=true;
      $('#expense-form-title',root).textContent='Add money';
      const radio = $(kind === 'regular' ? '#expense-kind-regular' : '#expense-kind-everyday', root);
      if (radio && !radio.disabled) { radio.checked = true; applyKind(kind); }
      $('#expense-form-card .sheet-bar strong',root).textContent='Add money';
      sheet.open();
      $('#expense-description',root)?.focus();
    };
    $('#recurring-add-toggle',root)?.addEventListener('click',()=>openForm('regular'));
    $('#everyday-add-toggle',root)?.addEventListener('click',()=>openForm('everyday'));
    $('#expense-cancel',root).addEventListener('click',()=>{editingId=null;editingBillId=null;window.UI.setOpen('expense',false);render();});

    root.querySelectorAll('[data-covered]').forEach(input=>input.addEventListener('change',async()=>{
      try { const result=await window.DB.setRecurringCovered(input.dataset.covered,input.value,input.max); if(result.queued) window.UI.notify('Set-aside amount will sync when online.'); await render(); }
      catch(err) { window.UI.notify(err.message); await render(); }
    }));
    root.querySelectorAll('[data-pause-recurring]').forEach(btn=>btn.addEventListener('click',async()=>{
      const item=bills.find(x=>x.id===btn.dataset.pauseRecurring); if(!item)return;
      btn.disabled=true; try { await window.DB.setRecurringActive(item.id,item.is_active===false); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-pay-recurring]').forEach(btn=>btn.addEventListener('click',async()=>{
      const item=bills.find(x=>x.id===btn.dataset.payRecurring); if(!item || btn.disabled)return;
      const actualInput = root.querySelector(`[data-actual-amount="${CSS.escape(item.id)}"]`);
      const actual = actualInput ? actualInput.value : undefined;
      const shown = actual !== undefined && actual !== '' ? Number(actual) : Number(item.amount);
      if(!Number.isFinite(shown) || shown <= 0){ window.UI.notify('Enter the amount you actually paid.'); actualInput?.focus(); return; }
      if(!await window.UI.confirm(`Mark ${item.description} (${money(shown)}) as paid for ${dateLabel(item.next_due)}?`,'Mark paid'))return;
      btn.disabled=true; try { const result=await window.DB.markRecurringPaid(item, actual); if(result.queued) window.UI.notify('Payment queued. It will sync when you are back online.'); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-edit-bill]').forEach(btn=>btn.addEventListener('click',()=>{
      const bill=bills.find(x=>x.id===btn.dataset.editBill); if(!bill)return;
      editingBillId=bill.id; editingId=null; formKind='regular';
      $('#expense-kind-regular',root).checked=true;
      $('#expense-form-title',root).textContent='Edit regular bill';
      $('#expense-description',root).value=bill.description;
      $('#expense-amount',root).value=bill.amount;
      $('#expense-date',root).value=bill.next_due;
      $('#expense-category',root).value=bill.category;
      if ([...$('#expense-payer',root).options].some(o=>o.value===bill.paid_by)) $('#expense-payer',root).value=bill.paid_by;
      $('#expense-cadence',root).value=bill.billing_cycle || 'monthly';
      const typeRadio = $(isVariable(bill) ? '#expense-amount-variable' : '#expense-amount-fixed', root);
      if (typeRadio) typeRadio.checked=true;
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(bill.split_between||[]).includes(box.value); });
      root.querySelector('.type-picker',root).hidden=true;
      $('#expense-save',root).textContent='Update regular bill';
      $('#expense-cancel',root).hidden=false;
      applyKind('regular');
      $('#expense-category',root).value=bill.category;
      $('#expense-form-card .sheet-bar strong',root).textContent='Edit regular bill';
      sheet.open();
    }));
    root.querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',()=>{
      const r=rows.find(x=>x.id===btn.dataset.edit); if(!r)return; editingId=r.id; editingBillId=null; formKind='everyday';
      $('#expense-kind-everyday',root).checked=true;
      $('#expense-form-title',root).textContent='Edit expense'; $('#expense-description',root).value=r.description; $('#expense-amount',root).value=r.amount; $('#expense-date',root).value=r.spent_on; $('#expense-category',root).value=r.category; $('#expense-payer',root).value=r.paid_by; $('#expense-notes',root).value=r.notes||'';
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(r.split_between||[]).includes(box.value); });
      root.querySelector('.type-picker',root).hidden=true;
      $('#expense-save',root).textContent='Update expense'; $('#expense-cancel',root).hidden=false;
      applyKind('everyday');
      $('#expense-category',root).value=r.category;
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
      if(!await window.UI.confirm('Remove this regular bill? Past payments stay.','Remove'))return;
      btn.disabled=true; try { await window.DB.deleteRecurring(btn.dataset.stop); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));

    // Money lent Show/Hide flips in place and is remembered across re-renders.
    $('#loan-toggle',root)?.addEventListener('click',event=>{
      loansOpen=!loansOpen;
      const body=$('#loan-body',root);
      if(body) body.hidden=!loansOpen;
      event.currentTarget.textContent=loansOpen?'Hide':'Show';
      event.currentTarget.setAttribute('aria-expanded',String(loansOpen));
    });
    $('#loan-add-toggle',root)?.addEventListener('click',event=>{
      loanFormOpen=!loanFormOpen;
      const form=$('#loan-form',root);
      if(form) form.hidden=!loanFormOpen;
      event.currentTarget.textContent=loanFormOpen?'Hide form':'+ Lend money';
      event.currentTarget.setAttribute('aria-expanded',String(loanFormOpen));
      if(loanFormOpen) $('#loan-borrower',root)?.focus();
    });
    $('#loan-form',root)?.addEventListener('submit',async e=>{
      e.preventDefault(); const btn=$('#loan-save',root); btn.disabled=true; btn.textContent='Saving…';
      try {
        await window.DB.addLoan({borrower_name:$('#loan-borrower',root).value,relationship:$('#loan-relationship',root).value,amount:$('#loan-amount',root).value,lent_on:$('#loan-lent-on',root).value,due_on:$('#loan-due-on',root).value || null,privacy_scope:$('#loan-privacy',root).value});
        loanFormOpen=false; loansOpen=true; await render();
      } catch(err) { $('#loan-feedback',root).textContent=err.message; btn.disabled=false; btn.textContent='Save loan'; }
    });
    root.querySelectorAll('[data-repay]').forEach(btn=>btn.addEventListener('click',async()=>{
      const loan=(loans||[]).find(x=>x.id===btn.dataset.repay); if(!loan)return;
      const input=root.querySelector(`[data-repay-amount="${CSS.escape(loan.id)}"]`);
      const amount=Number(input?.value);
      if(!Number.isFinite(amount) || amount<=0){ window.UI.notify('Enter a repayment amount greater than zero.'); input?.focus(); return; }
      btn.disabled=true; try { await window.DB.addLoanRepayment(loan,amount); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-recover]').forEach(btn=>btn.addEventListener('click',async()=>{
      const loan=(loans||[]).find(x=>x.id===btn.dataset.recover); if(!loan)return;
      const remaining=Number(loan.remaining_amount ?? loan.amount);
      if(!await window.UI.confirm(remaining>0 ? `Mark ${loan.borrower_name}'s loan as fully recovered? This records the remaining ${money(remaining)} as repaid.` : `Mark ${loan.borrower_name}'s loan as recovered?`,'Mark recovered'))return;
      btn.disabled=true; try { await window.DB.markLoanRecovered(loan); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
  }
  window.ExpensesView={render,
    openAdd:()=>{ editingId=null; editingBillId=null; formKind='everyday'; window.UI.setOpen('expense'); },
    openRecurring:()=>{ editingId=null; editingBillId=null; formKind='regular'; window.UI.setOpen('expense'); }};
})();
