(() => {
  const $ = (id, root = document) => root.querySelector(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => window.Region.money(value);
  const localDate = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); };
  const dateLabel = value => { const d = value ? new Date(value+'T00:00:00') : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-AU',{day:'numeric',month:'short'}) : ''; };
  const cents = value => { const n = Number(value); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
  const sum = rows => rows.reduce((total, r) => total + cents(r.amount), 0) / 100;

  const BILL_CATEGORIES = ['Afterpay', 'Electricity', 'Gas', 'Insurance', 'Internet', 'Rent', 'SIM / mobile', 'Subscriptions', 'Water'];
  const EVERYDAY_CATEGORIES = ['Eating out', 'Entertainment', 'General', 'Groceries', 'Health', 'Home', 'Shopping', 'Transport'];
  const HOW_OFTEN = [['daily','Daily'], ['weekly','Weekly'], ['fortnightly','Fortnightly'], ['monthly','Monthly'], ['quarterly','Quarterly'], ['yearly','Yearly']];
  const howOftenLabel = value => (HOW_OFTEN.find(([v]) => v === value) || [,'Monthly'])[1];
  const isVariable = bill => bill.amount_type === 'variable';

  let editingId = null;        // everyday expense being edited
  let editingBillId = null;    // regular bill being edited
  let formKind = 'everyday';   // 'everyday' | 'regular' | 'installment' — survives re-renders
  let addStep = 'chooser';     // 'chooser' | 'form' — Add transaction sheet step
  let viaChooser = true;       // form reached through the chooser (back arrow + no type switcher)
  let resetExpenseFormFn = null; // assigned each render; Home quick-add resets through it
  const KIND_TITLES = { installment: 'Add installment', regular: 'Add regular bill', everyday: 'Add one-time' };
  let loansOpen = false;       // Money lent Show/Hide — survives re-renders
  let loanFormOpen = false;
  let editingLoanId = null;  // recorded loan being edited (Money lent)
  let memorizedCategories = [];
  let moneyPeriod = 'fortnight'; // Money in, money out period — survives re-renders
  let incomeFormOpen = false;
  let incomeMode = null; // null = auto (collapsed once set), 'shown', 'editing'
  const incomePref = () => { try { return localStorage.getItem('couple_pwa_income_view'); } catch { return null; } };
  const setIncomePref = v => { try { localStorage.setItem('couple_pwa_income_view', v); } catch {} };
  let moneyOpen = null; // null = saved preference, default collapsed
  const moneyPref = () => { try { return localStorage.getItem('couple_pwa_money_view'); } catch { return null; } };
  const setMoneyPref = v => { try { localStorage.setItem('couple_pwa_money_view', v); } catch {} };

  function billStatus(bill, today) {
    if (bill.is_active === false) return { badge: '', label: 'Paused' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(bill.next_due || '')) return { badge: '', label: 'Upcoming' };
    if (bill.next_due < today) return { badge: 'is-overdue', label: 'Overdue' };
    if (bill.next_due === today) return { badge: 'is-due-soon', label: 'Due today' };
    // Paid this cycle: last payment is recent enough for how often it repeats.
    const cycleDays = { daily: 1, weekly: 7, fortnightly: 14, monthly: 31, quarterly: 92, yearly: 366 }[bill.billing_cycle] || 31;
    if (bill.last_paid_on) {
      const age = Math.round((new Date(today + 'T00:00:00Z') - new Date(bill.last_paid_on + 'T00:00:00Z')) / 86400000);
      if (age >= 0 && age <= cycleDays) return { badge: 'is-paid', label: 'Paid' };
    }
    const days = Math.round((new Date(bill.next_due + 'T00:00:00Z') - new Date(today + 'T00:00:00Z')) / 86400000);
    if (days <= 3) return { badge: 'is-due-soon', label: `Due in ${days}d` };
    if (days <= 7) return { badge: 'is-due', label: `Due in ${days}d` };
    return { badge: '', label: 'Upcoming' };
  }

  // Money in, money out is rebuilt from the last full render's data.
  // Period taps / Show / Hide / income toggles replace ONLY this section:
  // no DB refetch, no whole-page re-render, no listener rebinding elsewhere.
  let moneyCtx = null;
  const moneyCache = new Map(); // period -> summarize() for current data
  function buildMoneyHtml() {
    if (!moneyCtx) return '';
    const { spending, members, incomes, bills, today } = moneyCtx;
    // Money in, money out: fortnightly income vs spending + savings.
    const myId = String(window.DB.currentUser?.id || '');
    const myIncome = incomes.find(i => String(i.user_id) === myId) || null;
    const incomeSet = !!(myIncome && Number(myIncome.amount) > 0);
    const incMode = incomeFormOpen ? 'editing' : (!incomeSet ? 'shown' : (incomeMode || (incomePref() === 'shown' ? 'shown' : 'collapsed')));
    const billKind = new Map(bills.map(b => [b.id, window.Settle.isInstallment(b) ? 'installment' : 'regular']));
    const summarizeCached = period => {
      if (!window.Money) return null;
      if (!moneyCache.has(period)) moneyCache.set(period, window.Money.summarize({
        rows: spending, members, incomes, actualPays: window.LifeView?.load?.().actualPay||[], period, today,
        anchor: myIncome?.anchor_date || today,
        kindOf: r => r.recurring_id ? (billKind.get(r.recurring_id) || 'regular') : 'everyday'
      }));
      return moneyCache.get(period);
    };
    const moneyDash = summarizeCached(moneyPeriod);
    // Phase 2 Overview "safe": saved this period minus bills still due
    // before the period ends (overdue counts — it still has to be paid).
    const dueRestCents = moneyDash ? bills.filter(b => b.is_active !== false && b.next_due && b.next_due <= moneyDash.end)
      .reduce((n, b) => n + (window.Settle?.isInstallment?.(b)
        ? (window.Settle.installmentInfo(b, today).nextAmountCents || 0) : cents(b.amount)), 0) : 0;
    const safeCents = moneyDash ? moneyDash.savedCents - dueRestCents : 0;
    const periodLabel = { week: 'this week', fortnight: 'this fortnight', month: 'this month' }[moneyPeriod] || 'this fortnight';
    const moneyYear = summarizeCached('year');
    const moneyShown = moneyOpen !== null ? moneyOpen : moneyPref() === 'shown';
    const incomeRow = m => {
      const inc = incomes.find(i => String(i.user_id) === String(m.user_id));
      const mine = String(m.user_id) === myId;
      return `<div class="money-person"><span class="money-person-main"><strong>${esc(mine ? 'My income' : m.display_name)}</strong>
        <small>${inc && Number(inc.amount) > 0 ? `${money(inc.amount)} / fortnight${inc.anchor_date ? ` · pay day ${dateLabel(inc.anchor_date)}` : ''}` : 'Not added yet'}</small></span>
        ${mine ? `<button type="button" class="btn-ghost money-edit" id="income-edit" aria-expanded="${incomeFormOpen}">${inc && Number(inc.amount) > 0 ? 'Edit' : 'Add'}</button>` : ''}</div>`;
    };
    const moneyHtml = moneyDash ? `<section class="card mini-section money-dash p2-sec p2-sec--money" id="p2-money" data-p2-group="overview">
        <div class="mini-head money-head"><h3>Money in, money out</h3>${moneyShown ? `<span>${dateLabel(moneyDash.start)} – ${dateLabel(moneyDash.end)}</span><button type="button" class="btn-ghost money-toggle" id="money-hide" aria-expanded="true">Hide</button>` : `<button type="button" class="btn-ghost money-toggle" id="money-show" aria-expanded="false">Show</button>`}</div>
        ${moneyShown ? `
        <div class="cal-segmented money-period" data-slide-pill role="tablist" aria-label="Period">
          ${[['week','Weekly'],['fortnight','Fortnightly'],['month','Monthly']].map(([v,l]) => `<button type="button" data-money-period="${v}" class="${moneyPeriod===v?'is-on':''}" aria-selected="${moneyPeriod===v}">${l}</button>`).join('')}
        </div>
        ${incMode === 'collapsed'
          ? `<div class="money-person"><span class="money-person-main"><strong>My income</strong><small>Set and locked</small></span><button type="button" class="btn-ghost money-edit" id="income-show">Show</button></div>`
          : `${members.length ? members.map(incomeRow).join('') : incomeRow({ user_id: myId, display_name: 'My income' })}
        ${incMode === 'shown' && incomeSet ? '<div class="lock-actions-row"><button type="button" class="btn-ghost lock-toggle" id="income-hide">Hide</button></div>' : ''}
        <form id="income-form" class="expense-form money-form" ${incomeFormOpen ? '' : 'hidden'}>
          <div class="expense-form-grid">
            <label class="expense-field"><span>Income / fortnight</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="income-amount" type="number" min="0" step="0.01" inputmode="decimal" enterkeyhint="next" placeholder="0.00" value="${myIncome && Number(myIncome.amount) > 0 ? esc(myIncome.amount) : ''}" required /></div></label>
            <label class="expense-field"><span>Pay day</span><input id="income-anchor" type="date" value="${esc(myIncome?.anchor_date || today)}" required /></label>
          </div>
          <p class="expense-feedback" id="income-feedback" role="status" aria-live="polite"></p>
          <div class="expense-form-actions"><button type="button" class="btn-ghost" id="income-cancel">Cancel</button><button type="submit" class="btn-primary" id="income-save">Save</button></div>
        </form>`}
        ${moneyDash.hasIncome ? `
        <div class="money-hero-row">
          <span class="dash-ring money-ring ${moneyDash.savedCents < 0 ? 'is-over' : ''}" style="--pct:${Math.max(0, Math.min(100, moneyDash.rate || 0))}" role="img" aria-label="${moneyDash.rate}% saved"><span>${moneyDash.rate}%</span></span>
          <span class="money-hero-main"><small>Saved ${periodLabel} · day ${moneyDash.daysElapsed} of ${moneyDash.totalDays}</small>
            <strong class="${moneyDash.savedCents < 0 ? 'is-over' : ''}">${money(moneyDash.savedCents / 100)}</strong>
            <small>${moneyDash.spentDeltaCents === 0 ? 'Same spending as last period' : `${money(Math.abs(moneyDash.spentDeltaCents) / 100)} ${moneyDash.spentDeltaCents > 0 ? 'more' : 'less'} spent than last period`}</small></span>
        </div>
        <div class="p2-safe ${safeCents < 0 ? 'is-over' : ''}" data-p2-safe><span>Safe to spend</span><strong>${money(safeCents / 100)}</strong><small>after ${money(dueRestCents / 100)} of bills due ${periodLabel}</small></div>
        <div class="mini-stats dash-stats money-stats">
          <div class="dash-tile p2-actual-pay" data-p2-actual-pay="${esc((moneyDash.incomeSource||'Estimate').toLowerCase())}"><span>Income · ${moneyDash.incomeSource === 'Actual' ? 'Actual pay' : 'Estimate'}</span><strong>${money(moneyDash.incomeCents / 100)}</strong><small>${periodLabel}</small></div>
          <div class="dash-tile"><span>Spent</span><strong>${money(moneyDash.spentCents / 100)}</strong><small>${moneyDash.spentPct}% of income</small></div>
          <div class="dash-tile"><span>Regular bills</span><strong>${money(moneyDash.byKind.regular / 100)}</strong><small>paid ${periodLabel}</small></div>
          <div class="dash-tile"><span>Everyday</span><strong>${money(moneyDash.byKind.everyday / 100)}</strong><small>one-time ${periodLabel}</small></div>
          <div class="dash-tile"><span>Installments</span><strong>${money(moneyDash.byKind.installment / 100)}</strong><small>paid ${periodLabel}</small></div>
          <div class="dash-tile"><span>Saved</span><strong>${money(moneyDash.savedCents / 100)}</strong><small>${moneyDash.rate}% of income</small></div>
        </div>
        ${moneyDash.categories.length ? `<h4 class="money-sub">Where it went</h4>${moneyDash.categories.map(c => `
          <div class="money-cat"><span class="money-cat-name"><span class="money-cat-symbol" aria-hidden="true">${window.UI.expenseSymbol(c.name, c.name)}</span> ${esc(c.name)}</span>
            <span class="money-bar" aria-hidden="true"><i style="width:${moneyDash.spentCents ? Math.max(2, Math.round(c.cents / moneyDash.spentCents * 100)) : 0}%"></i></span>
            <strong>${money(c.cents / 100)}</strong><small>${c.pct}%</small></div>`).join('')}` : '<p class="mini-empty">No spending yet this period.</p>'}
        ${moneyDash.people.length > 1 ? `<h4 class="money-sub">Each person</h4>${moneyDash.people.map(pp => `
          <div class="money-person"><span class="money-person-main"><strong>${esc(pp.name)}</strong>
            <small>Spent ${money(pp.spentCents / 100)} of ${money(pp.incomeCents / 100)}</small></span>
            <strong class="${pp.savedCents < 0 ? 'is-over' : ''}">${money(pp.savedCents / 100)} saved</strong></div>`).join('')}` : ''}
        ` : `<p class="mini-empty">Add your fortnightly income to see how much you save.</p>`}
        ${moneyYear && moneyYear.hasIncome ? `<div class="money-year"><strong>This year</strong><span>Income ${money(moneyYear.incomeCents / 100)}</span><span>Spent ${money(moneyYear.spentCents / 100)}</span><span class="${moneyYear.savedCents < 0 ? 'is-over' : ''}">Saved ${money(moneyYear.savedCents / 100)}${moneyYear.rate !== null ? ` · ${moneyYear.rate}%` : ''}</span></div>` : ''}
        ` : ''}
      </section>` : '';

    return moneyHtml;
  }
  function updateMoneySection() {
    const root = $('#view-expenses');
    const old = root?.querySelector('.money-dash');
    if (!root || !old || !moneyCtx) { render(); return; }
    const tpl = document.createElement('template');
    tpl.innerHTML = buildMoneyHtml().trim();
    const next = tpl.content.firstElementChild;
    if (!next) { render(); return; }
    // v267: Show/Hide/period swaps keep the section head at the same
    // viewport offset — replacing the node must not scroll the page.
    const headTop = old.getBoundingClientRect().top;
    old.replaceWith(next);
    const delta = next.getBoundingClientRect().top - headTop;
    if (Math.abs(delta) > 1) { const sc = window.PageScroll.scroller();
      if (sc) sc.scrollTop = Math.max(0, sc.scrollTop + delta);
      else window.PageScroll.to(Math.max(0, window.PageScroll.y() + delta)); }
    bindMoneyControls(root);
  }
  function bindMoneyControls(root) {
    root.querySelectorAll('[data-money-period]').forEach(btn => btn.addEventListener('click', () => {
      if (moneyPeriod === btn.dataset.moneyPeriod) return;
      moneyPeriod = btn.dataset.moneyPeriod;
      root.querySelectorAll('[data-money-period]').forEach(b => {
        const on = b.dataset.moneyPeriod === moneyPeriod;
        b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
      });
      updateMoneySection();
    }));
    $('#money-show',root)?.addEventListener('click', () => { moneyOpen = true; setMoneyPref('shown'); updateMoneySection(); });
    $('#money-hide',root)?.addEventListener('click', () => { moneyOpen = false; setMoneyPref('collapsed'); incomeFormOpen = false; updateMoneySection(); });
    $('#income-show',root)?.addEventListener('click', () => { incomeMode = 'shown'; setIncomePref('shown'); updateMoneySection(); });
    $('#income-hide',root)?.addEventListener('click', () => { incomeMode = 'collapsed'; setIncomePref('collapsed'); incomeFormOpen = false; updateMoneySection(); });
    $('#income-edit',root)?.addEventListener('click', () => { incomeFormOpen = !incomeFormOpen; incomeMode = incomeFormOpen ? 'editing' : 'shown'; updateMoneySection(); });
    $('#income-cancel',root)?.addEventListener('click', () => { incomeFormOpen = false; incomeMode = 'shown'; updateMoneySection(); });
    $('#income-form',root)?.addEventListener('submit', async event => {
      event.preventDefault();
      const amount = Number($('#income-amount',root).value);
      const anchor = $('#income-anchor',root).value;
      const feedback = $('#income-feedback',root);
      if (!Number.isFinite(amount) || amount < 0) { feedback.textContent = 'Enter your fortnightly income.'; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) { feedback.textContent = 'Pick your pay day.'; return; }
      try {
        const saved = await window.DB.saveIncome(amount, anchor);
        incomeFormOpen = false; incomeMode = 'collapsed'; setIncomePref('collapsed');
        window.UI.notify(saved?.shared ? 'Income saved and locked.' : 'Income saved on this device and locked.');
        const myId = String(window.DB.currentUser?.id || '');
        if (moneyCtx) {
          moneyCtx.incomes = [...moneyCtx.incomes.filter(i => String(i.user_id) !== myId),
            { user_id: myId, amount, anchor_date: anchor }];
          moneyCache.clear();
        }
        updateMoneySection();
      } catch (err) { feedback.textContent = err.message; }
    });
  }

  let renderSeq = 0;
  async function render() {
    const root = $('#view-expenses');
    if (!root) return;
    const seq = ++renderSeq;
    if (!root.querySelector('.bills-dash')) root.innerHTML = '<div class="expense-loading">Loading…</div>'; // background refresh keeps current content, no spinner blink
    // All independent reads in ONE batch: these used to run sequentially
    // (8+ Supabase round-trips back to back), so every Bills render --
    // including a Weekly/Fortnightly/Monthly tap -- waited on each in turn.
    const settle = promise => promise.then(v => ({ v }), e => ({ e }));
    const [expR, recR, loanR, catR, incR, memR, shiftR] = await Promise.all([
      settle(window.DB.listExpenses()),
      settle(window.DB.listRecurring()),
      settle(window.DB.listLoans ? window.DB.listLoans() : Promise.resolve(null)),
      settle(window.DB.listExpenseCategories()),
      settle(window.DB.listIncome ? window.DB.listIncome() : Promise.resolve([])),
      settle(window.DB.listHouseholdMembers()),
      settle(window.DB.listShifts()),
    ]);
    if (seq !== renderSeq) return;
    if (expR.e) { root.innerHTML = `<section class="card expense-error"><strong>Could not load</strong><p>${esc(expR.e.message)}</p><button type="button" class="btn-ghost" id="expense-retry">Try again</button></section>`; $('#expense-retry',root)?.addEventListener('click',render); return; }
    let rows = expR.v;
    let recurring = recR.e ? null : recR.v;
    if (recR.e) { console.warn('Regular bills:', recR.e); window.UI.notify(recR.e.message); }
    // Bills are never auto-recorded as paid; members use Mark paid.
    if (seq !== renderSeq) return;
    // Money lent is optional: null (tables not applied yet) hides the section.
    const loans = loanR.e ? [] : loanR.v;
    const loansError = loanR.e ? loanR.e.message : '';
    memorizedCategories = catR.e ? [] : catR.v;
    const incomes = incR.e ? [] : incR.v;
    const freshMembers = memR.e ? [] : memR.v;
    const rosterPeople = shiftR.e ? [] : shiftR.v.map(x => String(x.person || '').trim()).filter(Boolean);
    const memberSource = freshMembers.length ? freshMembers : (window.DB.members || []);
    // Split choices: current household members only, never stale names.
    const members = memberSource.filter(m => m && m.user_id
      && (!m.household_id || !window.DB.currentHouseholdId || m.household_id === window.DB.currentHouseholdId));
    const shared = members.length > 1;
    // Split is optional and only ever with OTHER household members: the
    // bill is already in the payer's name, so they never tick themselves.
    const otherMembers = members.filter(m => String(m.user_id) !== String(window.DB.currentUser?.id || ''));
    const isMine = r => window.DB.isOwnRecord ? window.DB.isOwnRecord(r)
      : String(r?.created_by || r?.paid_by_id || '') === String(window.DB.currentUser?.id || '');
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
    const memberNames = freshMembers.map(m => String(m.display_name || '').trim()).filter(Boolean);
    const payerName=r=>(r.paid_by_id&&(window.DB.members||[]).find(m=>m.user_id===r.paid_by_id)?.display_name)||String(r.paid_by||'').trim();
    const people=[...new Set([window.DB.currentPersonName,...memberNames,...rosterPeople,...allRows.map(payerName).filter(Boolean)])].filter(Boolean).sort((a,b)=>a.localeCompare(b));
    const regularAvailable = Array.isArray(recurring);
    if (!regularAvailable && formKind !== 'everyday' && !editingBillId) formKind = 'everyday';
    const editing = Boolean(editingId || editingBillId);
    const categoryOptions = kind => [...new Set([...memorizedCategories.map(x=>x.category), ...(kind === 'regular' ? BILL_CATEGORIES : EVERYDAY_CATEGORIES)])].sort((a,b)=>a.localeCompare(b))
      .map(value=>`<option value="${esc(value)}"></option>`).join('');

    const watchByName = new Map((window.LifeView?.priceWatch?.(spending) || [])
      .map(w => [String(w.name).trim().toLowerCase(), w]));
    const priceBadge = name => { const w = watchByName.get(String(name || '').trim().toLowerCase());
      return w ? `<span class="p2-price-badge" title="Price watch: ${money(w.prev)} → ${money(w.last)}">↑ ${w.pct}%</span>` : ''; };
    const splitBadge = r => Array.isArray(r.split_between) && r.split_between.length
      ? ` <span class="p2-split-badge">Split ${r.split_between.length} ways</span>` : '';
    const billCard = bill => {
      const status = billStatus(bill, today);
      const variable = isVariable(bill);
      const covered = Math.min(cents(bill.amount), Math.max(0, cents(bill.covered_amount)));
      const progress = cents(bill.amount) ? Math.round(covered / cents(bill.amount) * 100) : 0;
      const pill = bill.is_active === false ? 'Paused' : status.badge === 'is-overdue' ? 'Overdue' : status.label === 'Due today' ? 'Due today' : status.label.startsWith('Due in') ? status.label : 'Due';
      return `<article class="bill-card mini-card ${status.badge === 'is-overdue' || status.badge === 'is-due-soon' ? status.badge : '' }">
        <button type="button" class="mini-row" data-expand aria-expanded="false" aria-label="${esc(bill.description)}, ${money(bill.amount)}">
          <span class="expense-row-icon" aria-hidden="true">${window.UI.expenseSymbol(bill.description, bill.category)}</span>
          <span class="mini-main"><strong>${esc(bill.description)}</strong><small>Due ${dateLabel(bill.next_due)} · ${variable ? 'Varies' : 'Fixed'}</small></span>
          <span class="mini-end"><strong>${variable ? '~' : ''}${money(bill.amount)}</strong><span class="p2-badges">${priceBadge(bill.description)}<span class="bill-badge ${status.badge === 'is-paid' ? '' : status.badge}">${pill}</span></span></span>
          <span class="mini-chevron" aria-hidden="true">›</span>
        </button>
        <div class="mini-actions" hidden>
          <small>${esc(howOftenLabel(bill.billing_cycle))} · ${esc(bill.paid_by || 'Household')}${bill.pending ? ' · Syncing' : ''}${splitBadge(bill)}</small>
          ${isMine(bill) ? `<label class="recurring-cover"><span>Saved for this bill</span><input type="number" min="0" max="${Number(bill.amount)}" step="0.01" inputmode="decimal" enterkeyhint="done" value="${Number(bill.covered_amount||0)}" data-covered="${esc(bill.id)}" aria-label="Saved for ${esc(bill.description)}" /><small>${progress}% of ${money(bill.amount)}</small></label>` : ''}
          ${variable && bill.is_active !== false ? `<label class="recurring-cover"><span>Paid</span><input type="number" min="0.01" step="0.01" inputmode="decimal" value="${Number(bill.amount)}" data-actual-amount="${esc(bill.id)}" enterkeyhint="done" aria-label="Amount paid for ${esc(bill.description)}" /></label>` : ''}
          <div class="mini-btns">
            <button type="button" class="btn-primary mini-pay" data-pay-recurring="${esc(bill.id)}" ${bill.is_active===false?'disabled':''}>Mark paid</button>
            ${isMine(bill) ? `<button type="button" class="btn-ghost" data-edit-bill="${esc(bill.id)}">Edit</button>
            <button type="button" class="btn-ghost" data-pause-recurring="${esc(bill.id)}">${bill.is_active===false?'Resume':'Pause'}</button>
            <button type="button" class="btn-ghost danger" data-stop="${esc(bill.id)}">Remove</button>` : '<small>View only</small>'}
          </div>
        </div>
      </article>`;
    };
    const billGroup = (title, list) => list.length ? `<div class="bill-group"><h4>${esc(title)}</h4>${list.map(billCard).join('')}</div>` : '';
    const isInst = b => window.Settle.isInstallment(b);
    const plans = bills.filter(isInst);
    const activePlans = plans.filter(b => b.is_active !== false && !window.Settle.installmentInfo(b, today).complete)
      .sort((a,b) => String(a.next_due).localeCompare(String(b.next_due)));
    const donePlans = plans.filter(b => !activePlans.includes(b));
    const nextPlan = activePlans[0] || null;
    const nextPlanInfo = nextPlan ? window.Settle.installmentInfo(nextPlan, today) : null;
    const plainBills = bills.filter(b => !isInst(b));
    const dueNow = activeBills.filter(b => !isInst(b) && b.next_due <= today);
    const comingUp = activeBills.filter(b => !isInst(b) && b.next_due > today);
    const paused = plainBills.filter(b => b.is_active === false);
    const planCard = plan => {
      const info = window.Settle.installmentInfo(plan, today);
      const done = info.complete || plan.is_active === false;
      return `<article class="bill-card mini-card inst-card ${done ? '' : window.Settle.urgency(plan.next_due, today)}">
        <button type="button" class="mini-row" data-expand aria-expanded="false" aria-label="${esc(plan.description)}, ${money(info.remainingCents/100)} left">
          <span class="expense-row-icon" aria-hidden="true">${window.UI.expenseSymbol(plan.description, plan.category)}</span>
          <span class="mini-main"><strong>${esc(plan.description)}</strong><small>${done ? 'Finished' : `Next ${money(info.nextAmountCents/100)} · ${dateLabel(plan.next_due)} · ${esc(info.relative)}`}</small></span>
          <span class="mini-end"><strong>${money(info.remainingCents/100)}</strong><span class="bill-badge ${done ? '' : window.Settle.urgency(plan.next_due, today)}">${done ? 'Done' : window.Settle.urgency(plan.next_due, today) ? info.relative : `${info.paymentsMade}/${info.paymentsTotal}`}</span></span>
          <span class="mini-chevron" aria-hidden="true">›</span>
        </button>
        <div class="loan-progress inst-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${info.progress}" aria-label="Paid"><span style="width:${info.progress}%"></span></div>
        <div class="mini-actions" hidden>
          <small>Paid ${info.paymentsMade} of ${info.paymentsTotal} · ${money(info.paidCents/100)} of ${money(info.totalCents/100)} · ${esc(howOftenLabel(plan.billing_cycle))}${done ? '' : ` · ends ${dateLabel(info.finishDate)}`} · ${esc(plan.paid_by || 'Household')}${plan.pending ? ' · Syncing' : ''}</small>
          <div class="mini-btns">
            ${done ? '' : `<button type="button" class="btn-primary mini-pay" data-pay-recurring="${esc(plan.id)}">Mark paid ${money(info.nextAmountCents/100)}</button>`}
            ${isMine(plan) ? `<button type="button" class="btn-ghost" data-edit-bill="${esc(plan.id)}">Edit</button>
            <button type="button" class="btn-ghost danger" data-stop="${esc(plan.id)}">Delete</button>` : '<small>View only</small>'}
          </div>
        </div>
      </article>`;
    };

    const loanCard = loan => {
      const repaid = Number(loan.repaid_amount || 0);
      const remaining = Math.max(0, Number(loan.remaining_amount ?? Math.max(0, Number(loan.amount) - repaid)) || 0);
      const progress = cents(loan.amount) ? Math.min(100, Math.max(0, Math.round(cents(repaid) / cents(loan.amount) * 100))) : 0;
      const recovered = Boolean(loan.recovered_at) || remaining <= 0;
      const overdue = !recovered && loan.due_on && loan.due_on < today;
      return `<article class="loan-card mini-card">
        <button type="button" class="mini-row" data-expand aria-expanded="false" aria-label="${esc(loan.borrower_name)}, ${money(remaining)} left">
          <span class="mini-main"><strong>${esc(loan.borrower_name)}</strong><small>${recovered ? 'Recovered' : overdue ? 'Overdue' : loan.due_on ? `Due ${dateLabel(loan.due_on)}` : 'No due date'}</small></span>
          <span class="mini-end"><strong>${money(remaining)}</strong><small>left</small></span>
          <span class="mini-chevron" aria-hidden="true">›</span>
        </button>
        <div class="loan-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="Repaid"><span style="width:${progress}%"></span></div>
        <div class="mini-actions" hidden>
          <small>Lent ${money(loan.amount)} · ${dateLabel(loan.lent_on)} · ${loan.relationship === 'family' ? 'Family' : 'Friend'} · ${loan.privacy_scope === 'private' ? 'Just me' : 'Household'}</small>
          ${!loan.created_by || String(loan.created_by) === String(window.DB.currentUser?.id) ? `<div class="mini-btns"><button type="button" class="btn-ghost" data-edit-loan="${esc(loan.id)}">Edit</button>
          <button type="button" class="btn-ghost danger" data-delete-loan="${esc(loan.id)}">Delete</button></div>` : '<small>View only</small>'}
          ${recovered || (loan.created_by && String(loan.created_by) !== String(window.DB.currentUser?.id)) ? '' : `<div class="loan-repay">
            <label class="recurring-cover"><span>Repaid</span><input type="number" min="0.01" max="${remaining}" step="0.01" inputmode="decimal" placeholder="0.00" data-repay-amount="${esc(loan.id)}" enterkeyhint="done" aria-label="Repayment from ${esc(loan.borrower_name)}" /></label>
            <div class="mini-btns"><button type="button" class="btn-primary" data-repay="${esc(loan.id)}">Record repayment</button>
            <button type="button" class="btn-ghost" data-recover="${esc(loan.id)}">Mark recovered</button></div>
          </div>`}
        </div>
      </article>`;
    };
    const editingLoan = editingLoanId ? (loans || []).find(l => l.id === editingLoanId) : null;
    const loansOutstanding = Array.isArray(loans) ? loans.reduce((total, l) => total + cents(l.remaining_amount ?? l.amount), 0) / 100 : 0;

    // Dashboard: soonest payment, next-5 timeline, due-in-7/30 totals.
    const dash = window.Settle.billsDashboard(bills, today);
    window.UI.updateAppBadge?.(dash.due3.count);
    const nextPay = dash.next;
    const everydayMonth = sum(thisMonth.filter(r => !r.recurring_id));
    const monthName = new Date(today + 'T00:00:00').toLocaleDateString('en-AU', { month: 'long' });
    const dueTile = (label, due, align) => `<div class="bills-tile bills-tile--${align}"><span>${label}</span><strong>${money(due.cents / 100)}</strong><small>${due.count} payment${due.count === 1 ? '' : 's'}</small></div>`;
    const timelineRow = p => {
      const [day, mon] = dateLabel(p.date).split(' ');
      return `<div class="dash-tl-row ${p.urgency}">
        <span class="dash-tl-date" aria-hidden="true"><strong>${esc(day || '')}</strong><small>${esc(mon || '')}</small></span>
        <span class="dash-tl-main"><strong><span class="dash-tl-symbol" aria-hidden="true">${window.UI.expenseSymbol(p.bill.description, p.bill.category)}</span> ${esc(p.bill.description)}</strong><small>${dateLabel(p.date)} · ${esc(p.relative)}</small></span>
        <span class="p2-badges">${priceBadge(p.bill.description)}<span class="dash-chip ${p.type === 'installment' ? 'is-inst' : ''}">${p.type === 'installment' ? 'Installment' : 'Regular'}</span></span>
        <strong class="dash-tl-amt">${money(p.cents / 100)}</strong>
      </div>`;
    };


    moneyCtx = { spending, members, incomes, bills, today };
    moneyCache.clear();
    const moneyHtml = buildMoneyHtml();
    if (seq !== renderSeq) return;
    const p2Head = (id, title, note) => `<div class="p2-head" id="p2-group-${id}" data-p2-anchor="${id}"><h2>${title}</h2>${note ? `<span>${note}</span>` : ''}</div>`;
    const lifePart = part => window.LifeView?.billsHtml?.(spending, part) || '';
    const __html = `
      ${p2Head('overview', 'Overview', esc(monthName))}
      <section class="expense-hero money-hero mini-hero bills-dash p2-sec p2-sec--hero" id="p2-hero" data-p2-group="overview">
        <div class="dash-top">
          <div><span class="mini-hero-label">This month · ${esc(monthName)}</span>
          <div class="expense-total">${money(sum(thisMonth))}</div></div>
          <span class="dash-top-chip">${dash.due30.count ? `${dash.due30.count} due in 30 days` : 'Nothing due soon'}</span>
        </div>
        ${nextPay ? `<div class="dash-next ${nextPay.urgency}">
          ${nextPay.info ? `<span class="dash-ring" style="--pct:${nextPay.info.progress}" role="img" aria-label="${nextPay.info.progress}% paid"><span>${nextPay.info.progress}%</span></span>`
            : `<span class="expense-row-icon dash-next-icon" aria-hidden="true">${window.UI.expenseSymbol(nextPay.bill.description, nextPay.bill.category)}</span>`}
          <span class="dash-next-main"><small>Next payment · ${nextPay.type === 'installment' ? 'Installment' : 'Regular bill'}</small>
            <strong>${esc(nextPay.bill.description)}</strong>
            <small>${dateLabel(nextPay.date)} · <span class="dash-when">${esc(nextPay.relative)}</span>${nextPay.info ? ` · ${nextPay.info.paymentsMade}/${nextPay.info.paymentsTotal} paid` : ''}</small></span>
          <span class="dash-next-end"><strong>${money(nextPay.cents / 100)}</strong>
          ${isMine(nextPay.bill) ? `<button type="button" class="btn-primary dash-pay" data-pay-recurring="${esc(nextPay.bill.id)}">Mark paid</button>` : ''}</span>
        </div>` : '<p class="dash-next-none">No payments coming up.</p>'}
        <div class="bills-tiles">
          ${dueTile('Due in 7 days', dash.due7, 'left')}
          ${dueTile('Due in 30 days', dash.due30, 'right')}
          <div class="bills-tile bills-tile--left"><span>Everyday</span><strong>${money(everydayMonth)}</strong><small>one-time spending this month</small></div>
          ${Array.isArray(loans)
            ? `<div class="bills-tile bills-tile--right"><span>Money lent</span><strong>${money(loansOutstanding)}</strong><small>left to come back</small></div>`
            : `<div class="bills-tile bills-tile--right"><span>Bills due</span><strong>${money(billsDueThisMonth)}</strong><small>this month</small></div>`}
        </div>
      </section>
      ${moneyHtml}${lifePart('overview')}
      <section class="card expense-form-card p2-sec p2-sec--add" id="expense-form-card" data-p2-group="add">
        <div class="expense-section-title"><div><h3 id="expense-form-title">${editing ? 'Edit' : 'Add transaction'}</h3></div></div>
        <div class="add-chooser" id="expense-chooser" role="group" aria-label="What are you adding?" ${editing || addStep !== 'chooser' ? 'hidden' : ''}>
          <button type="button" class="add-option" data-choose-kind="installment" ${regularAvailable ? '' : 'disabled'}>
            <span class="add-option-icon" aria-hidden="true">${window.UIIcons?.pay?.(24) || ''}</span>
            <span class="add-option-main"><strong>Installment</strong><small>Split payments, next payment tracked</small></span>
            <span class="add-option-chev" aria-hidden="true">›</span>
          </button>
          <button type="button" class="add-option" data-choose-kind="regular" ${regularAvailable ? '' : 'disabled'}>
            <span class="add-option-icon" aria-hidden="true">${window.UIIcons?.refresh?.(24) || ''}</span>
            <span class="add-option-main"><strong>Regular bill</strong><small>Rent, SIM, repeats</small></span>
            <span class="add-option-chev" aria-hidden="true">›</span>
          </button>
          <button type="button" class="add-option" data-choose-kind="everyday">
            <span class="add-option-icon" aria-hidden="true">${window.UIIcons?.cart?.(24) || ''}</span>
            <span class="add-option-main"><strong>One-time</strong><small>Groceries, today</small></span>
            <span class="add-option-chev" aria-hidden="true">›</span>
          </button>
        </div>
        <form id="expense-form" class="expense-form" ${!editing && addStep === 'chooser' ? 'hidden' : ''}>
          <fieldset class="type-picker expense-wide" ${editing ? 'hidden' : ''}>
            <legend class="sr-only">Type</legend>
            <label class="type-option"><input type="radio" name="expense-kind" id="expense-kind-regular" value="regular" ${formKind==='regular'?'checked':''} ${regularAvailable?'':'disabled'} /><strong>Regular</strong></label>
            <label class="type-option"><input type="radio" name="expense-kind" id="expense-kind-installment" value="installment" ${formKind==='installment'?'checked':''} ${regularAvailable?'':'disabled'} /><strong>Installment</strong></label>
            <label class="type-option"><input type="radio" name="expense-kind" id="expense-kind-everyday" value="everyday" ${formKind==='everyday'?'checked':''} /><strong>One-off</strong></label>
            ${regularAvailable ? '' : ''}
          </fieldset>
          <label class="expense-field expense-wide"><span>Name</span><input id="expense-description" maxlength="180" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="${formKind==='regular' ? 'e.g. Electricity, Rent, Internet' : formKind==='installment' ? 'e.g. Afterpay, Fridge, Phone plan' : 'e.g. Groceries, Fuel, Eating out'}" required /></label>
          <div class="expense-form-grid">
            <label class="expense-field"><span id="expense-amount-label">Amount (${window.Region.currency()})</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="expense-amount" type="number" min="0.01" step="0.01" inputmode="decimal" enterkeyhint="next" placeholder="0.00" required /></div></label>
            <label class="expense-field"><span id="expense-date-label">${formKind==='regular' ? 'Next due date' : formKind==='installment' ? 'Next payment' : 'Date'}</span><input id="expense-date" type="date" value="${today}" required /></label>
            <label class="expense-field"><span>Category</span><input id="expense-category" list="expense-category-suggestions" maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="next" value="${formKind==='regular' ? 'Rent' : formKind==='installment' ? 'Afterpay' : 'Groceries'}" placeholder="Pick or type a category" required /><datalist id="expense-category-suggestions">${categoryOptions(formKind)}</datalist></label>
            <div class="expense-field"><span>Paid by</span><div class="expense-payer-locked" id="expense-payer" aria-label="Paid by you">${esc(window.DB.currentPersonName || 'You')}</div></div><div class="cat-chips expense-wide" id="expense-cat-chips"></div>
          </div>
          <div id="expense-regular-options" class="expense-recurring-options expense-wide" ${formKind==='everyday'?'hidden':''}>
            <div id="expense-installment-fields" class="expense-form-grid" ${formKind==='installment'?'':'hidden'}>
              <label class="expense-field"><span>Total amount</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="expense-total-amount" type="number" min="0.01" step="0.01" inputmode="decimal" enterkeyhint="next" placeholder="0.00" /></div></label>
              <label class="expense-field"><span>Already paid</span><input id="expense-payments-made" type="number" min="0" step="1" inputmode="numeric" enterkeyhint="next" value="0" /></label>
            </div>
            <fieldset class="type-picker" id="expense-amount-type-picker" ${formKind==='installment'?'hidden':''}>
              <legend class="sr-only">Amount type</legend>
              <label class="type-option"><input type="radio" name="amount-type" id="expense-amount-fixed" value="fixed" checked /><strong>Fixed</strong></label>
              <label class="type-option"><input type="radio" name="amount-type" id="expense-amount-variable" value="variable" /><strong>Varies</strong></label>
            </fieldset>
            <label class="expense-field"><span>Repeats</span><select id="expense-cadence">${HOW_OFTEN.map(([value,label])=>`<option value="${value}" ${value==='monthly'?'selected':''}>${label}</option>`).join('')}</select></label>
            <p class="expense-cadence-preview" id="expense-next-preview"></p>
          </div>
          ${otherMembers.length ? `<fieldset class="expense-split-pick expense-wide"><legend>Split with (optional)</legend>${otherMembers.map(m=>`<label><input type="checkbox" name="split" value="${esc(m.user_id)}" /> ${esc(m.display_name)}</label>`).join('')}</fieldset>` : ''}
          <p class="expense-split-preview expense-wide" id="expense-split-preview" role="status" aria-live="polite"></p>
          <label class="expense-field expense-wide" id="expense-notes-wrap" ${formKind!=='everyday' && !editingId ? 'hidden' : ''}><span>Note</span><input id="expense-notes" maxlength="1000" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Optional" /></label>
          <p class="expense-feedback" id="expense-feedback" role="status" aria-live="polite"></p>
          <div class="expense-form-actions"><button type="button" id="expense-cancel" class="btn-ghost" ${editing?'':'hidden'}>Cancel</button><button type="submit" class="btn-primary" id="expense-save">${editing ? 'Update' : 'Save'}</button></div>
        </form>
      </section>
      ${p2Head('bills', 'Bills & Loans', dash.due30.count ? `${dash.due30.count} due in 30 days` : '')}
      ${dash.upcoming.length ? `<section class="card mini-section dash-upcoming p2-sec p2-sec--upcoming" id="p2-upcoming" data-p2-group="bills">
        <div class="mini-head"><h3>Upcoming</h3><span>Next ${dash.upcoming.length} payment${dash.upcoming.length === 1 ? '' : 's'}</span></div>
        <div class="dash-timeline">${dash.upcoming.map(timelineRow).join('')}</div>
      </section>` : ''}
      ${regularAvailable ? `<section class="card recurring-card mini-section inst-section p2-sec p2-sec--installments" id="p2-installments" data-p2-group="bills">
        <div class="mini-head"><h3>Installments</h3><span>${nextPlan ? `Next ${money(nextPlanInfo.nextAmountCents/100)} · ${dateLabel(nextPlan.next_due)}` : ''}</span></div>
        ${plans.length ? activePlans.map(planCard).join('') + donePlans.map(planCard).join('') : '<p class="mini-empty">No installments yet.</p>'}
      </section>
      <section class="card recurring-card mini-section p2-sec p2-sec--regular" id="p2-regular" data-p2-group="bills">
        <div class="mini-head"><h3>Regular bills</h3><span>${money(sum(plainBills.filter(b=>b.is_active!==false && b.next_due <= new Date(new Date(today+'T00:00:00Z').getTime()+30*86400000).toISOString().slice(0,10))))} due in 30 days</span></div>
        ${plainBills.length ? billGroup('Due now', dueNow) + billGroup('Coming up', comingUp) + billGroup('Paused', paused)
          : '<p class="mini-empty">No bills yet.</p>'}
        ${billPayments.length ? `<div class="bill-group"><h4>Paid</h4>${billPayments.slice(0,5).map(r=>{const nm=r.description || bills.find(b=>b.id===r.recurring_id)?.description || r.category || 'Bill payment';return `<div class="mini-paid-row"><span>${esc(nm)} · ${dateLabel(r.spent_on)}</span><strong>${money(r.amount)}</strong>${isMine(r) ? `<button type="button" class="expense-edit" data-edit="${esc(r.id)}">Edit</button><button type="button" class="expense-delete swipe-source" tabindex="-1" aria-hidden="true" data-delete="${esc(r.id)}" aria-label="Delete ${esc(nm)}">Delete</button>` : ''}</div>`;}).join('')}</div>` : ''}
      </section>` : ''}
      ${Array.isArray(loans) ? `<section class="card loan-section mini-section p2-sec p2-sec--lent" id="p2-lent" data-p2-group="bills">
        <div class="mini-head"><h3>Money lent</h3><span>${loans.length ? `${money(loansOutstanding)} left` : ''}</span>
        <button type="button" class="btn-ghost loan-toggle" id="loan-toggle" aria-expanded="${loansOpen}" aria-controls="loan-body">${loansOpen ? 'Hide' : 'Show'}</button></div>
        <div id="loan-body" ${loansOpen ? '' : 'hidden'}>
          ${loansError ? `<p class="muted">Could not load money lent: ${esc(loansError)}</p>` : ''}
          ${loans.length ? loans.map(loanCard).join('') : '<p class="mini-empty">Nothing lent.</p>'}
          <button type="button" class="btn-ghost" id="loan-add-toggle" aria-expanded="${loanFormOpen}" aria-controls="loan-form">${loanFormOpen ? 'Hide' : '+ Lend'}</button>
          <form id="loan-form" class="expense-form" ${loanFormOpen ? '' : 'hidden'}>
            <p class="expense-feedback">${editingLoan ? `Edit loan · repaid ${money(editingLoan.repaid_amount || 0)} of ${money(editingLoan.amount)}` : ''}</p>
            <div class="expense-form-grid">
              <label class="expense-field"><span>Name</span><input id="loan-borrower" maxlength="80" autocomplete="off" autocapitalize="words" enterkeyhint="next" placeholder="e.g. Sam" value="${editingLoan ? esc(editingLoan.borrower_name) : ''}" required /></label>
              <label class="expense-field"><span>Who</span><select id="loan-relationship"><option value="family" ${editingLoan?.relationship === 'family' ? 'selected' : ''}>Family</option><option value="friend" ${editingLoan?.relationship !== 'family' ? 'selected' : ''}>Friend</option></select></label>
              <label class="expense-field"><span>Amount (${window.Region.currency()})</span><div class="expense-money-input"><span>${esc(window.Region.currencySymbol())}</span><input id="loan-amount" type="number" min="${editingLoan ? Math.max(0.01, Number(editingLoan.repaid_amount || 0)) : 0.01}" step="0.01" inputmode="decimal" placeholder="0.00" enterkeyhint="done" value="${editingLoan ? Number(editingLoan.amount) : ''}" required /></div></label>
              <label class="expense-field"><span>Date lent</span><input id="loan-lent-on" type="date" value="${editingLoan ? esc(editingLoan.lent_on) : today}" required /></label>
              <label class="expense-field"><span>Due back</span><input id="loan-due-on" type="date" value="${editingLoan?.due_on ? esc(editingLoan.due_on) : ''}" /></label>
              <label class="expense-field"><span>Seen by</span><select id="loan-privacy"><option value="household" ${editingLoan?.privacy_scope !== 'private' ? 'selected' : ''}>Household</option><option value="private" ${editingLoan?.privacy_scope === 'private' ? 'selected' : ''}>Just me</option></select></label>
            </div>
            <div class="expense-form-actions"><button type="button" class="btn-ghost" id="loan-cancel" ${editingLoan ? '' : 'hidden'}>Cancel</button><button type="submit" class="btn-primary" id="loan-save">${editingLoan ? 'Update' : 'Save'}</button></div>
            <p class="expense-feedback" id="loan-feedback" role="status" aria-live="polite"></p>
          </form>
        </div>
      </section>` : ''}
      ${lifePart('bills')}
      ${p2Head('ledger', 'Ledger', esc(monthName))}
      ${lifePart('ledger')}
      <section class="card expense-history-card mini-section p2-sec p2-sec--everyday" id="p2-everyday" data-p2-group="ledger">
        <div class="mini-head"><h3>Everyday</h3><span>${money(sum(everydayRows.filter(r=>String(r.spent_on).startsWith(monthKey))))}</span></div>
        <div class="expense-list">${everydayRows.length ? everydayRows.map(r=>`<article class="expense-row mini-card" ${r.settled_at ? 'data-swipe-locked="1"' : ''}>
          <button type="button" class="mini-row" data-expand aria-expanded="false" aria-label="${esc(r.description)}, ${money(r.amount)}">
            <span class="expense-row-icon" aria-hidden="true">${window.UI.expenseSymbol(r.description, r.category)}</span>
            <span class="mini-main"><strong>${esc(r.description)}</strong><small>${esc(r.category)} · ${dateLabel(r.spent_on)}</small></span>
            <span class="mini-end"><strong>${money(r.amount)}</strong></span>
            <span class="mini-chevron" aria-hidden="true">›</span>
          </button>
          <div class="mini-actions" hidden><small>${esc(r.paid_by)}${r.settled_at?' · Squared':''}${splitBadge(r)}${r.notes?` · ${esc(r.notes)}`:''}</small>
            ${isMine(r) ? `<div class="mini-btns"><button type="button" class="btn-ghost" data-edit="${esc(r.id)}">Edit</button><button type="button" class="btn-ghost danger" data-delete="${esc(r.id)}">Delete</button></div>` : '<small>View only</small>'}
          </div></article>`).join(''):'<p class="mini-empty">Nothing yet.</p>'}</div>
      </section>
      ${p2Head('settle', 'Split & settle', owed.length ? `${owed.length} to settle` : 'All square')}
      <section class="card mini-section p2-sec p2-sec--settle" id="p2-settle" data-p2-group="settle">
        <div class="mini-head"><h3>Who owes who</h3><span>${shared ? 'Household only' : ''}</span></div>
        <div class="mini-owes dash-settle p2-settle-rows">${owed.length
          ? owed.map((t,i)=>`<span>${esc(memberName(t.from))} → ${esc(memberName(t.to))} <strong>${money(t.cents/100)}</strong></span>${String(t.from) === String(window.DB.currentUser?.id) ? `<button type="button" class="mini-owes-btn" data-settle="${i}">Pay</button>` : ''}`).join('')
          : `<span>${shared ? 'Everyone is square' : 'Just you here'}</span>`}</div>
        <p class="mini-empty p2-settle-note">Split is optional when you add a bill or one-time — household members only.</p>
      </section>
      ${p2Head('goals', 'Goals', '')}
      ${lifePart('goals')}`;
    if (!window.UI.setHTML(root, __html)) return;
    window.LifeView?.bind?.(root);

    bindMoneyControls(root);

    const sheet = window.UI.sheet($('#expense-form-card',root),{id:'expense',title:editing?'Edit':'Add transaction',button:'+ Add transaction',onClose:()=>{ addStep='chooser'; viaChooser=true; const wasEditing=Boolean(editingId||editingBillId); resetExpenseFormFn?.(); if(wasEditing) render(); }});

    const currentKind = () => root.querySelector('[name="expense-kind"]:checked')?.value || formKind;
    const currentAmountType = () => root.querySelector('[name="amount-type"]:checked')?.value || 'fixed';
    const updateNextPreview = () => {
      const start=$('#expense-date',root)?.value, howOften=$('#expense-cadence',root)?.value || 'monthly';
      const preview=$('#expense-next-preview',root);
      if(!preview) return;
      if (formKind === 'installment') {
        const info = window.Settle.installmentInfo({ amount: $('#expense-amount',root)?.value,
          total_amount: $('#expense-total-amount',root)?.value,
          payments_made: $('#expense-payments-made',root)?.value,
          next_due: start, billing_cycle: howOften, day_of_month: Number(String(start||'').slice(8,10)) }, localDate());
        preview.textContent = info && !info.complete
          ? `${info.paymentsTotal} payments · ${money(info.remainingCents/100)} left · ends ${dateLabel(info.finishDate)}`
          : 'Enter total + each payment.';
        return;
      }
      preview.textContent=start ? `Next: ${dateLabel(window.Settle.nextRecurring(start,howOften,Number(start.slice(8,10))))}` : '';
    };
    const applyKind = kind => {
      formKind = kind;
      const regular = kind !== 'everyday';
      const inst = kind === 'installment';
      $('#expense-regular-options',root).hidden = !regular;
      $('#expense-installment-fields',root).hidden = !inst;
      $('#expense-amount-type-picker',root).hidden = inst;
      const cadence = $('#expense-cadence',root);
      [...cadence.options].forEach(o => { o.hidden = inst && !['daily','weekly','fortnightly','monthly'].includes(o.value); });
      if (inst && !['daily','weekly','fortnightly','monthly'].includes(cadence.value)) cadence.value = 'fortnightly';
      $('#expense-date-label',root).textContent = inst ? 'Next payment' : regular ? 'Due date' : 'Date';
      $('#expense-description',root).placeholder = inst ? 'e.g. Afterpay, Fridge, Phone plan' : regular ? 'e.g. Electricity, Rent, Internet' : 'e.g. Groceries, Fuel, Eating out';
      $('#expense-category-suggestions',root).innerHTML = categoryOptions(regular ? 'regular' : kind);
      const category = $('#expense-category',root);
      if (BILL_CATEGORIES.includes(category.value) || EVERYDAY_CATEGORIES.includes(category.value)) {
        category.value = inst ? 'Afterpay' : regular ? 'Rent' : 'Groceries';
      }
      $('#expense-notes-wrap',root).hidden = regular && !editingId;
      if (!editingId && !editingBillId) $('#expense-save',root).textContent = 'Save';
      updateAmountLabel();
      updateNextPreview();
    };
    const updateAmountLabel = () => {
      const label = $('#expense-amount-label',root);
      if (!label) return;
      label.textContent = formKind === 'installment' ? 'Each payment'
        : formKind === 'regular'
        ? `${currentAmountType() === 'variable' ? 'Usual amount' : 'Amount'} (${window.Region.currency()})`
        : `Amount (${window.Region.currency()})`;
    };
    root.querySelectorAll('[name="expense-kind"]').forEach(radio=>radio.addEventListener('change',()=>applyKind(radio.value)));
    root.querySelectorAll('[name="amount-type"]').forEach(radio=>radio.addEventListener('change',updateAmountLabel));
    $('#expense-date',root)?.addEventListener('change',updateNextPreview);
    $('#expense-cadence',root)?.addEventListener('change',updateNextPreview);
    ['#expense-amount','#expense-total-amount','#expense-payments-made'].forEach(sel=>$(sel,root)?.addEventListener('input',updateNextPreview));
    applyKind(formKind);

    // --- Add transaction chooser <-> form steps (smooth, no keyboard) ---
    const card = $('#expense-form-card',root);
    const chooserEl = $('#expense-chooser',root);
    const formEl = $('#expense-form',root);
    const barTitle = $('#expense-form-card .sheet-bar strong',root);
    const backBtn = document.createElement('button');
    backBtn.type = 'button'; backBtn.className = 'sheet-back'; backBtn.textContent = '‹';
    backBtn.setAttribute('aria-label', 'Back to choices');
    barTitle.before(backBtn);
    const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const paintStep = () => {
      const editingNow = Boolean(editingId || editingBillId);
      const onChooser = !editingNow && addStep === 'chooser';
      card.scrollTop = 0;
      chooserEl.hidden = !onChooser;
      formEl.hidden = onChooser;
      card.classList.toggle('is-chooser-step', onChooser);
      backBtn.hidden = editingNow || onChooser || !viaChooser;
      barTitle.textContent = editingNow ? 'Edit' : onChooser ? 'Add transaction' : (KIND_TITLES[formKind] || 'Add transaction');
      root.querySelector('.type-picker',root).hidden = editingNow || viaChooser;
    };
    const animateStep = (toStep, focusEl) => { addStep = toStep; paintStep(); focusEl?.focus({preventScroll:true}); };
    const resetPayerSplit = () => {
      const payer = $('#expense-payer',root);
      if (payer) payer.textContent = window.DB.currentPersonName || 'You';
      root.querySelectorAll('[name="split"]').forEach(box => { box.checked = false; });
      updateSplitPreview();
    };
    // Full reset to blank defaults — after Save, Cancel, back and
    // tap-outside, so reopening Add never shows the last entry.
    // (Silent refresh preserves unsaved inputs across re-renders,
    // which is why saved values used to come back.)
    const resetExpenseForm = (kind = formKind) => {
      editingId = null; editingBillId = null;
      const set = (sel, value) => { const el = $(sel, root); if (el) el.value = value; };
      set('#expense-description', '');
      set('#expense-amount', '');
      set('#expense-total-amount', '');
      set('#expense-payments-made', '0');
      set('#expense-date', localDate());
      set('#expense-notes', '');
      set('#expense-category', kind === 'installment' ? 'Afterpay' : kind === 'regular' ? 'Rent' : 'Groceries');
      set('#expense-cadence', 'monthly');
      const fixed = $('#expense-amount-fixed', root); if (fixed) fixed.checked = true;
      const kindRadio = $(kind === 'regular' ? '#expense-kind-regular' : kind === 'installment' ? '#expense-kind-installment' : '#expense-kind-everyday', root);
      if (kindRadio && !kindRadio.disabled) kindRadio.checked = true;
      root.querySelectorAll('.cat-chip.is-selected').forEach(chip => chip.classList.remove('is-selected'));
      const feedback = $('#expense-feedback', root); if (feedback) feedback.textContent = '';
      formEl.querySelectorAll('.field-error').forEach(el => el.remove());
      formEl.querySelectorAll('.is-shaking, [aria-invalid="true"]').forEach(el => { el.classList.remove('is-shaking'); el.removeAttribute('aria-invalid'); });
      delete formEl.dataset.saving;
      const saveBtn = $('#expense-save', root);
      if (saveBtn) { saveBtn.disabled = false; saveBtn.classList.remove('is-confirming'); saveBtn.textContent = 'Save'; }
      const cancelBtn = $('#expense-cancel', root); if (cancelBtn) cancelBtn.hidden = true;
      const title = $('#expense-form-title', root); if (title) title.textContent = 'Add transaction';
      applyKind(kind); // placeholder, category default, previews, labels
      resetPayerSplit();
    };
    resetExpenseFormFn = resetExpenseForm;
    chooserEl.querySelectorAll('[data-choose-kind]').forEach(btn => btn.addEventListener('click', () => {
      const kind = btn.dataset.chooseKind;
      const radio = $(kind === 'regular' ? '#expense-kind-regular' : kind === 'installment' ? '#expense-kind-installment' : '#expense-kind-everyday', root);
      if (radio && !radio.disabled) { radio.checked = true; }
      resetExpenseForm(kind);
      viaChooser = true;
      animateStep('form', backBtn);
    }));
    backBtn.addEventListener('click', () => {
      resetExpenseForm();
      animateStep('chooser', chooserEl.querySelector(`[data-choose-kind="${formKind}"]`));
    });
    // The prominent Add transaction trigger always starts at the chooser.
    root.querySelector('[data-sheet-open="expense"]')?.addEventListener('click', () => {
      viaChooser = true;
      resetExpenseForm();
      $('#expense-cancel',root).hidden = true;
      addStep = 'chooser'; paintStep();
    });
    paintStep();

    const updateSplitPreview = () => {
      const el = $('#expense-split-preview',root); if (!el) return;
      const amount = Number($('#expense-amount',root)?.value);
      const boxes = [...root.querySelectorAll('[name="split"]:checked')];
      const n = boxes.length + 1; // payer + ticked others
      el.textContent = !Number.isFinite(amount) || amount <= 0
        ? ''
        : boxes.length
        ? `Each pays ${money(amount / n)} · split ${n} ways`
        : `Just you pay ${money(amount)}`;
    };
    $('#expense-amount',root)?.addEventListener('input', updateSplitPreview);
    root.querySelectorAll('[name="split"]').forEach(box=>box.addEventListener('change', updateSplitPreview));
    updateSplitPreview();
    $('#expense-form',root).addEventListener('submit', async e=>{
      e.preventDefault(); if (e.currentTarget.dataset.saving === 'true') return;
      e.currentTarget.dataset.saving = 'true';
      const btn=$('#expense-save',root); btn.disabled=true; btn.classList.add('is-confirming'); btn.textContent='Saving…';
      try {
        const entry={id:editingId,description:$('#expense-description',root).value,amount:$('#expense-amount',root).value,spent_on:$('#expense-date',root).value,category:$('#expense-category',root).value,paid_by:window.DB.currentPersonName,notes:$('#expense-notes',root).value};
        entry.split_between=[...root.querySelectorAll('[name="split"]:checked')].map(box=>box.value);
        let result;
        const instFields = formKind === 'installment' ? { kind:'installment',
          total_amount: $('#expense-total-amount',root)?.value,
          payments_made: $('#expense-payments-made',root)?.value } : { kind:'bill' };
        if (editingBillId) {
          result=await window.DB.updateRecurring(editingBillId,{description:entry.description,amount:entry.amount,category:entry.category,paid_by:entry.paid_by,split_between:entry.split_between,next_due:entry.spent_on,anchor_date:entry.spent_on,billing_cycle:$('#expense-cadence',root)?.value || 'monthly',amount_type:currentAmountType(),...instFields});
        } else if (!editingId && currentKind() !== 'everyday') {
          result=await window.DB.addRecurring({...entry,anchor_date:entry.spent_on,next_due:entry.spent_on,billing_cycle:$('#expense-cadence',root)?.value || 'monthly',amount_type:currentAmountType(),...instFields});
        } else result=await window.DB.saveExpense(entry);
        if(result?.pending) window.UI.notify('Saved. Will sync when online.');
        addStep='chooser'; viaChooser=true; resetExpenseForm(); window.UI.setOpen('expense',false); await render();
      } catch(err) { delete e.currentTarget.dataset.saving; $('#expense-feedback',root).textContent=err.message; btn.disabled=false; btn.textContent=editing?'Update':'Save'; }
    });

    $('#expense-cancel',root).addEventListener('click',()=>{addStep='chooser';viaChooser=true;resetExpenseForm();window.UI.setOpen('expense',false);render();});

    root.querySelectorAll('[data-covered]').forEach(input=>input.addEventListener('change',async()=>{
      try { const result=await window.DB.setRecurringCovered(input.dataset.covered,input.value,input.max); if(result.queued) window.UI.notify('Will sync when online.'); await render(); }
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
      const shown = window.Settle.isInstallment(item) ? window.Settle.installmentInfo(item).nextAmountCents/100 : actual !== undefined && actual !== '' ? Number(actual) : Number(item.amount);
      if(!Number.isFinite(shown) || shown <= 0){ window.UI.shakeFields?.([actualInput].filter(Boolean), 'Enter amount paid.'); window.UI.notify('Enter amount paid.'); return; }
      if(!await window.UI.confirm(`Mark ${item.description} (${money(shown)}) as paid for ${dateLabel(item.next_due)}?`,'Mark paid'))return;
      btn.disabled=true; try { const result=await window.DB.markRecurringPaid(item, actual); if(result.queued) window.UI.notify('Queued. Will sync when online.'); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-edit-bill]').forEach(btn=>btn.addEventListener('click',()=>{
      const bill=bills.find(x=>x.id===btn.dataset.editBill); if(!bill)return;
      editingBillId=bill.id; editingId=null;
      formKind=window.Settle.isInstallment(bill) ? 'installment' : 'regular';
      $(formKind==='installment' ? '#expense-kind-installment' : '#expense-kind-regular',root).checked=true;
      $('#expense-total-amount',root).value=bill.total_amount || '';
      $('#expense-payments-made',root).value=bill.payments_made || 0;
      $('#expense-form-title',root).textContent='Edit';
      $('#expense-description',root).value=bill.description;
      $('#expense-amount',root).value=bill.amount;
      $('#expense-date',root).value=bill.next_due;
      $('#expense-category',root).value=bill.category;
      $('#expense-payer',root).textContent = bill.paid_by || window.DB.currentPersonName || 'You';
      $('#expense-cadence',root).value=bill.billing_cycle || 'monthly';
      const typeRadio = $(isVariable(bill) ? '#expense-amount-variable' : '#expense-amount-fixed', root);
      if (typeRadio) typeRadio.checked=true;
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(bill.split_between||[]).includes(box.value); }); updateSplitPreview();
      addStep='form'; viaChooser=false;
      $('#expense-save',root).textContent='Update';
      $('#expense-cancel',root).hidden=false;
      applyKind(formKind);
      $('#expense-category',root).value=bill.category;
      paintStep();
      sheet.open();
    }));
    root.querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',()=>{
      const r=rows.find(x=>x.id===btn.dataset.edit); if(!r)return; editingId=r.id; editingBillId=null; formKind='everyday';
      $('#expense-kind-everyday',root).checked=true;
      $('#expense-form-title',root).textContent='Edit'; $('#expense-description',root).value=r.description; $('#expense-amount',root).value=r.amount; $('#expense-date',root).value=r.spent_on; $('#expense-category',root).value=r.category; $('#expense-payer',root).textContent=r.paid_by || window.DB.currentPersonName || 'You'; $('#expense-notes',root).value=r.notes||'';
      root.querySelectorAll('[name="split"]').forEach(box=>{ box.checked=(r.split_between||[]).includes(box.value); }); updateSplitPreview();
      addStep='form'; viaChooser=false;
      $('#expense-save',root).textContent='Update'; $('#expense-cancel',root).hidden=false;
      applyKind('everyday');
      $('#expense-category',root).value=r.category;
      paintStep(); sheet.open(); // no auto-focus: keyboard opens only on a tap into a field
    }));
    root.querySelectorAll('[data-delete]').forEach(btn=>btn.addEventListener('click',async()=>{
      const r=allRows.find(x=>x.id===btn.dataset.delete); if(!r||!await window.UI.confirm(`Delete “${r.description}” expense?`))return;
      btn.disabled=true; try { await window.DB.deleteExpense(r.id); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-settle]').forEach(btn=>btn.addEventListener('click',async()=>{
      const t=owed[Number(btn.dataset.settle)];
      if(!await window.UI.confirm(`Mark paid: ${memberName(t.from)} pays ${memberName(t.to)} ${money(t.cents/100)} today (${dateLabel(today)})?`,'Mark paid'))return;
      btn.disabled=true; btn.classList.add('is-confirming'); try { await window.DB.recordSettlement(t); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    root.querySelectorAll('[data-stop]').forEach(btn=>btn.addEventListener('click',async()=>{
      const target=bills.find(x=>x.id===btn.dataset.stop);
      if(!await window.UI.confirm(window.Settle.isInstallment(target) ? `Delete “${target?.description || 'this'}” installment plan? Past payments stay.` : `Remove “${target?.description || 'this'}” regular bill? Past payments stay.`,'Remove'))return;
      btn.disabled=true; try { await window.DB.deleteRecurring(btn.dataset.stop); await render(); } catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));

    // Tap a card to show its actions; tap again to hide.
    root.querySelectorAll('[data-expand]').forEach(btn=>btn.addEventListener('click',()=>{
      const actions=btn.parentElement.querySelector('.mini-actions');
      if(!actions) return;
      actions.hidden=!actions.hidden;
      btn.setAttribute('aria-expanded',String(!actions.hidden));
      btn.classList.toggle('is-open',!actions.hidden);
    }));
    // Category chips fill the category field.
    const renderCatChips = () => {
      const wrap=$('#expense-cat-chips',root); if(!wrap) return;
      const cats=formKind!=='everyday'?BILL_CATEGORIES:EVERYDAY_CATEGORIES;
      wrap.innerHTML=cats.map(c=>`<button type="button" class="cat-chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
      wrap.querySelectorAll('[data-cat]').forEach(chip=>chip.addEventListener('click',()=>{ $('#expense-category',root).value=chip.dataset.cat; wrap.querySelectorAll('[data-cat]').forEach(c=>c.classList.toggle('is-selected',c===chip)); }));
    };
    renderCatChips();
    root.querySelectorAll('[name="expense-kind"]').forEach(radio=>radio.addEventListener('change',renderCatChips));

    // Money lent Show/Hide flips in place and is remembered across re-renders.
    $('#loan-toggle',root)?.addEventListener('click',event=>{
      loansOpen=!loansOpen;
      const body=$('#loan-body',root);
      if(body) body.hidden=!loansOpen;
      event.currentTarget.textContent=loansOpen?'Hide':'Show';
      event.currentTarget.setAttribute('aria-expanded',String(loansOpen));
    });
    $('#loan-add-toggle',root)?.addEventListener('click',event=>{
      if (editingLoanId) { editingLoanId=null; loanFormOpen=false; render(); return; }
      loanFormOpen=!loanFormOpen;
      const form=$('#loan-form',root);
      if(form) form.hidden=!loanFormOpen;
      event.currentTarget.textContent=loanFormOpen?'Hide form':'+ Lend money';
      event.currentTarget.setAttribute('aria-expanded',String(loanFormOpen));
      // no auto-focus: keyboard opens only on a tap into a field
    });
    $('#loan-form',root)?.addEventListener('submit',async e=>{
      e.preventDefault(); if (e.currentTarget.dataset.saving === 'true') return; e.currentTarget.dataset.saving = 'true';
      const btn=$('#loan-save',root); btn.disabled=true; btn.textContent='Saving…';
      try {
        const fields={borrower_name:$('#loan-borrower',root).value,relationship:$('#loan-relationship',root).value,amount:$('#loan-amount',root).value,lent_on:$('#loan-lent-on',root).value,due_on:$('#loan-due-on',root).value || null,privacy_scope:$('#loan-privacy',root).value};
        const existing=editingLoanId ? (loans||[]).find(x=>x.id===editingLoanId) : null;
        if (existing) await window.DB.updateLoan(existing,fields); else await window.DB.addLoan(fields);
        editingLoanId=null; loanFormOpen=false; loansOpen=true; await render();
      } catch(err) { delete e.currentTarget.dataset.saving; $('#loan-feedback',root).textContent=err.message; btn.disabled=false; btn.textContent=editingLoanId?'Update':'Save'; }
    });
    root.querySelectorAll('[data-edit-loan]').forEach(btn=>btn.addEventListener('click',()=>{
      editingLoanId=btn.dataset.editLoan; loansOpen=true; loanFormOpen=true; render();
    }));
    root.querySelectorAll('[data-delete-loan]').forEach(btn=>btn.addEventListener('click',async()=>{
      const loan=(loans||[]).find(x=>x.id===btn.dataset.deleteLoan); if(!loan)return;
      if(!await window.UI.confirm(`Delete the loan to ${loan.borrower_name}? Repayment records go too.`,'Delete'))return;
      btn.disabled=true; try { await window.DB.deleteLoan(loan); if(editingLoanId===loan.id){editingLoanId=null;loanFormOpen=false;} await render(); }
      catch(err) { window.UI.notify(err.message); btn.disabled=false; }
    }));
    $('#loan-cancel',root)?.addEventListener('click',()=>{ editingLoanId=null; loanFormOpen=false; render(); });
    root.querySelectorAll('[data-repay]').forEach(btn=>btn.addEventListener('click',async()=>{
      const loan=(loans||[]).find(x=>x.id===btn.dataset.repay); if(!loan)return;
      const input=root.querySelector(`[data-repay-amount="${CSS.escape(loan.id)}"]`);
      const amount=Number(input?.value);
      if(!Number.isFinite(amount) || amount<=0){ window.UI.shakeFields?.([input], 'Enter repayment amount.'); window.UI.notify('Enter repayment amount.'); return; }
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
    // Home quick-add routes through the same chooser.
    openAdd:()=>{ addStep='chooser'; viaChooser=true; resetExpenseFormFn?.(); window.UI.setOpen('expense'); },
    openRecurring:()=>{ formKind='regular'; addStep='form'; viaChooser=false; resetExpenseFormFn?.('regular'); window.UI.setOpen('expense'); },
    openInstallment:()=>{ formKind='installment'; addStep='form'; viaChooser=false; resetExpenseFormFn?.('installment'); window.UI.setOpen('expense'); }};
})();
