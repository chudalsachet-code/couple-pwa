(() => {
  const cfg = window.APP_CONFIG || {};
  const hasConfig =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_ANON_KEY.includes('PASTE_FULL_');

  if (window.supabase && hasConfig) {
    window.supabaseClient = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      { auth: { persistSession: true, autoRefreshToken: true } }
    );
  }

  function storageKey(name) {
    // Browser caches are isolated per authenticated user and household.
    const userScope = window.DB?.currentUser?.id || 'guest';
    const householdScope = window.DB?.currentHouseholdId || 'unassigned';
    return `couple_pwa_${userScope}_${householdScope}_${name}`;
  }

  function readLocal(name, fallback) {
    try {
      const raw = localStorage.getItem(storageKey(name));
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  const readLocalObject = (name) => { const v = readLocal(name, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const readLocalArray = (name) => { const v = readLocal(name, []); return Array.isArray(v) ? v : []; };
  const isRealDate = (value) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '')); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() + 1 === +m[2] && d.getUTCDate() === +m[3]; };
  const isHexColor = (value) => /^#[0-9a-f]{6}$/i.test(String(value || '').trim());
  // Installments before the migration is applied: plan data rides in a
  // hidden description suffix so the app works pre-migration and across
  // devices. listRecurring decodes + strips it; new columns win when present.
  const INST_RE = /\s*\[\[inst:(\d+):(\d+):(\d+)\]\]\s*$/;
  const encodeInst = (description, totalCents, paymentsTotal, paymentsMade) => {
    const suffix = ` [[inst:${totalCents}:${paymentsTotal}:${paymentsMade}]]`;
    return String(description || '').replace(INST_RE, '').slice(0, 180 - suffix.length).trimEnd() + suffix;
  };
  const decodeInst = (row) => {
    if (!row || typeof row !== 'object') return row;
    const m = INST_RE.exec(String(row.description || ''));
    if (!m) return row;
    const clean = { ...row, description: String(row.description).replace(INST_RE, '').trim() };
    if (clean.kind !== 'installment') {
      clean.kind = 'installment';
      clean.total_amount = Number(m[1]) / 100;
      clean.payments_total = Number(m[2]);
      clean.payments_made = Number(m[3]);
    }
    return clean;
  };
  const stripInstCols = (values) => {
    const { amount_type, kind, total_amount, payments_total, payments_made, ...rest } = values;
    if (kind === 'installment' && Number(total_amount) > 0) {
      rest.description = encodeInst(rest.description, Math.round(Number(total_amount) * 100),
        Math.max(1, Math.floor(Number(payments_total) || 1)), Math.max(0, Math.floor(Number(payments_made) || 0)));
    }
    return rest;
  };

  function writeLocal(name, value) {
    try {
      localStorage.setItem(storageKey(name), JSON.stringify(value));
    } catch (_) {}
  }

  // One reserved colour per household member, in database color_index order.
  const MEMBER_COLORS = ['#2563eb', '#db2777', '#16a34a', '#7c3aed', '#ea580c', '#0d9488', '#dc2626', '#92400e'];

  function resolvePersonName(user) {
    if (!user) return 'Member';
    const metaName = user.user_metadata?.display_name || user.user_metadata?.name;
    const cleanName = String(metaName || '').trim().slice(0, 40);
    if (cleanName) return cleanName;
    return 'Member';
  }

  // Times are stored as "h:mm AM/PM" whichever screen (or the AI) saved them.
  function toStoredTime(value) {
    const match = String(value || '').trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!match) return String(value || '').trim();
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? 'PM' : 'AM'}`;
  }

  // Dates follow the device's calendar day, not UTC (which is "yesterday" on Australian mornings).
  const DUPLICATE_BILL = 'A bill with this name and date is already saved. Edit that one, or use a different name.';
  function uuid() { return globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => { const r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); }); }

  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  window.DB = {
    isConfigured: Boolean(hasConfig),
    client: () => window.supabaseClient,
    currentUser: null,
    currentPersonName: '', // empty until the signed-in member is resolved
    members: [],
    currentHouseholdId: null,
    currentHouseholdMemberCount: 1,
    lastHistorySyncError: '',

    async loadHousehold() {
      const client = window.supabaseClient;
      const userId = this.currentUser?.id;
      if (!client || !userId) { this.currentHouseholdId = null; return null; }
      const { data, error } = await client
        .from('household_members')
        .select('household_id,display_name')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`Could not load household membership: ${error.message}`);
      if (this.currentUser?.id !== userId) throw new Error('Signed-in account changed. Please try again.');
      if (!data?.household_id) throw new Error('This account is not linked to a household.');
      this.currentHouseholdId = data.household_id;
      // Count only members visible in this household; RLS keeps other households isolated.
      const { count, error: countError } = await client.from('household_members')
        .select('display_name', { count: 'exact', head: true }).eq('household_id', data.household_id);
      this.currentHouseholdMemberCount = countError ? 1 : Math.max(1, Number(count) || 1);
      await this.loadMembers();
      const savedName = String(data.display_name || '').trim();
      this.currentPersonName = savedName && savedName.toLowerCase() !== 'member'
        ? savedName
        : resolvePersonName(this.currentUser);
      return this.currentHouseholdId;
    },

    async loadMembers() {
      const { data, error } = await window.supabaseClient.from('household_members')
        .select('user_id,display_name,role,color_index,created_at').eq('household_id', this.currentHouseholdId);
      this.members = error || !Array.isArray(data) ? [] : [...data].sort((a, b) => (a.color_index ?? 9) - (b.color_index ?? 9));
      return this.members;
    },

    // Every household member owns one colour (assigned by the database), so two people never share one.
    memberColor(name) {
      const key = String(name || '').trim().toLowerCase();
      const member = this.members.find((m) => String(m.display_name || '').trim().toLowerCase() === key);
      const index = member?.color_index ?? 0;
      return MEMBER_COLORS[index] || MEMBER_COLORS[0];
    },

    // Name of the other member who owns this colour, or ''.
    colorOwner(hex, person) {
      const index = MEMBER_COLORS.indexOf(String(hex || '').toLowerCase());
      if (index < 0) return '';
      const owner = this.members.find((m) => m.color_index === index);
      const name = String(owner?.display_name || '').trim();
      return name && name.toLowerCase() !== String(person || '').trim().toLowerCase() ? name : '';
    },

    // An entry keeps its chosen colour unless that colour is reserved by someone else.
    entryColor(entry) {
      const color = String(entry?.color || '').trim();
      return isHexColor(color) && !this.colorOwner(color, entry?.person) ? color : this.memberColor(entry?.person);
    },

    get memberColors() { return MEMBER_COLORS; },

    async deleteAccount(password, confirmation) {
      if (confirmation !== 'DELETE') throw new Error('Type DELETE to confirm.');
      const client = window.supabaseClient;
      let { error } = await client.functions.invoke('delete-account', { body: { password, confirm: confirmation } });
      if (error?.context?.status === 404) {
        // The function is not deployed yet: the database routine does the same job.
        // With the rate-limit migration it returns a status instead of raising
        // for a wrong password; before it, success is null data with no error.
        const result = await client.rpc('delete_my_account', { p_password: password });
        error = result.error
          || (result.data === 'bad_password' ? new Error('That password is not correct.') : null)
          || (result.data === 'rate_limited' ? new Error('Too many password attempts. Wait 15 minutes, then try again.') : null)
          || (result.data !== null && result.data !== 'deleted' ? new Error('Your account could not be deleted.') : null);
      } else if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        if (detail?.error) error = new Error(detail.error);
      }
      if (error) throw new Error(error.message || 'Your account could not be deleted.');
      try { const reg = await navigator.serviceWorker?.getRegistration(); await (await reg?.pushManager?.getSubscription())?.unsubscribe(); } catch (_) {}
      await this.signOut();
    },

    // Everything the household shares, for the person to keep. No login details or user ids.
    async exportHousehold() {
      const household_id = await this.requireHousehold();
      const readAll = async (table) => {
        const rows = [];
        for (let from = 0; ; from += 1000) {
          const { data, error } = await window.supabaseClient.from(table).select('*')
            .eq('household_id', household_id).order('id', { ascending: true }).range(from, from + 999);
          if (error) throw new Error(`Could not export ${table}: ${error.message}`);
          rows.push(...(data || []).map(({ household_id: _h, owner_id: _o, created_by: _c, paid_by_id: _p, ...row }) => row));
          if (!data || data.length < 1000) return rows;
        }
      };
      const [shifts, expenses, shopping, reminders] = await Promise.all(['shifts', 'household_expenses', 'shopping_items', 'reminders'].map(readAll));
      // Not there until the settle-up database update has been applied.
      const recurring = await readAll('recurring_expenses').catch(() => []);
      await this.loadMembers();
      const colors = this.getCompanyColors();
      const names = [...new Set([...Object.keys(colors), ...shifts.map((s) => String(s.company || '').trim().toLowerCase())])].filter(Boolean).sort();
      return {
        exported_at: new Date().toISOString(),
        members: this.members.map((m) => ({ name: m.display_name, role: m.role, colour: MEMBER_COLORS[m.color_index] || null })),
        labels: names.map((name) => ({ name, colour: colors[name] || null })),
        shifts, expenses, recurring_expenses: recurring, shopping, reminders
      };
    },

    async ownerCall(name, args) {
      const { data, error } = await window.supabaseClient.rpc(name, args);
      if (error) throw new Error(error.message || 'That action did not work.');
      return data;
    },

    async requireHousehold() {
      if (!this.currentUser?.id) throw new Error('Please sign in again before saving.');
      return this.currentHouseholdId || await this.loadHousehold();
    },

    async createPrivateHousehold(householdName) {
      const client=window.supabaseClient, userId=this.currentUser?.id;
      if(!client || !userId) throw new Error('Sign in before creating a household.');
      const {data:existing,error:lookupError}=await client.from('household_members').select('household_id,display_name').eq('user_id',userId).limit(1).maybeSingle();
      if(lookupError) throw new Error(`Could not check household membership: ${lookupError.message}`);
      if(existing?.household_id){
        this.currentHouseholdId=existing.household_id;
        const savedName=String(existing.display_name||'').trim();
        this.currentPersonName=savedName && savedName.toLowerCase()!=='member' ? savedName : resolvePersonName(this.currentUser);
        return existing.household_id;
      }
      const displayName=String(this.currentPersonName || resolvePersonName(this.currentUser) || '').trim();
      if(!displayName || displayName.length>40) throw new Error('Your display name must be between 1 and 40 characters.');
      let created, createError;
      ({data:created,error:createError}=await client.from('households').insert({name:String(householdName||'My household').trim().slice(0, 80) || 'My household',created_by:userId}).select('id').single());
      if(createError && /created_by|column/i.test(createError.message||'')) ({data:created,error:createError}=await client.from('households').insert({name:String(householdName||'My household').trim().slice(0, 80) || 'My household'}).select('id').single());
      if(createError) throw new Error(`Could not create your private household. Supabase setup may be required: ${createError.message}`);
      const {error:memberError}=await client.from('household_members').insert({household_id:created.id,user_id:userId,role:'admin',display_name:displayName});
      if(memberError) throw new Error(`Household was created but membership could not be added: ${memberError.message}`);
      this.currentHouseholdId=created.id; return created.id;
    },

    async createAccount(email,password,householdName,displayName,inviteCode='') {
      const client=window.supabaseClient; if(!client) throw new Error('Supabase is not configured.');
      email=String(email||'').trim().toLowerCase();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
      if(String(password||'').length<8) throw new Error('Use a password with at least 8 characters.');
      displayName=String(displayName||'').trim();
      if(!displayName || displayName.length>40) throw new Error('Your name must be between 1 and 40 characters.');
      if(['all','both','everyone','member'].includes(displayName.toLowerCase())) throw new Error('Please choose a different name.');
      const cleanInviteCode=String(inviteCode||'').trim();
      const redirectTo=`${window.location.origin}${window.location.pathname}?email-confirmed=1`;
      const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:redirectTo,data:{name:displayName,household_name:householdName,household_invite_code:cleanInviteCode}}});
      if(error) throw error;
      if(data.session) await client.auth.signOut({ scope: 'local' });
      this.currentUser=null; this.currentHouseholdId=null;
      return {needsEmailConfirmation:!data.session,needsApproval:!cleanInviteCode,joinedViaInvite:Boolean(cleanInviteCode)};
    },

    getPaySchedules() { return readLocalObject('pay_schedules'); },
    async setPaySchedule(person,company,frequency,anchorDate) {
      const key=`${String(person||'').trim().toLowerCase()}|${String(company||'').trim().toLowerCase()}`;
      if(!key.includes('|') || !company) throw new Error('Choose a company first.');
      if(!['daily','weekly','fortnightly','monthly'].includes(frequency)) throw new Error('Choose a valid pay frequency.');
      const map=this.getPaySchedules(); map[key]={person,company,frequency,anchorDate:anchorDate||localToday()};
      await this.syncSetting('pay_schedules',map); return map[key];
    },

    // Perceptual-ish RGB distance; <64 reads as the same colour family.
    colorDistance(a, b) {
      const rgb = h => { const m = String(h || '').trim().match(/^#([0-9a-f]{6})$/i); return m ? [0,2,4].map(i => parseInt(m[1].slice(i, i+2), 16)) : null; };
      const x = rgb(a), y = rgb(b);
      if (!x || !y) return Infinity;
      return Math.hypot(x[0]-y[0], x[1]-y[1], x[2]-y[2]);
    },
    // 'Rose Lodge', 'rose  lodge 🏠' and 'Rose-Lodge' are one company.
    normalizeCompanyName(name) {
      return String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
    },
    // Other company using this exact colour (or too close a shade), or null.
    // The same company (normalized) always keeps its own colour.
    companyColorConflict(hex, company, companies = []) {
      const mine = this.normalizeCompanyName(company);
      for (const c of companies) {
        const name = String(c?.name || '').trim();
        if (!name || this.normalizeCompanyName(name) === mine || !isHexColor(c.hex)) continue;
        const d = this.colorDistance(hex, c.hex);
        if (d < 64) return { name, hex: c.hex, exact: d === 0 };
      }
      return null;
    },

    getCompanyColors() {
      return readLocalObject('company_colors');
    },

    setCompanyColor(company, color) {
      if (!company || !isHexColor(color)) return;
      const map = this.getCompanyColors();
      map[String(company).trim().toLowerCase()] = String(color).trim();
      writeLocal('company_colors', map);
    },

    // Companies that truly own a colour: work-shift companies only.
    // Saved colours alone do not own one when work shifts exist — older
    // builds copied colours from events/personal entries (e.g. "Yo") into
    // company_colors, and those must never block a real company.
    knownCompanies(shiftsList = []) {
      const known = new Map();
      for (const sh of shiftsList || []) {
        if ((sh?.entry_type || 'Shift') !== 'Shift') continue;
        const name = String(sh.company || '').trim();
        const key = this.normalizeCompanyName(name);
        if (key && isHexColor(sh.color) && !known.has(key)) known.set(key, { name, hex: sh.color });
      }
      if (!known.size) {
        for (const [key, hex] of Object.entries(this.getCompanyColors() || {})) {
          const nk = this.normalizeCompanyName(key);
          if (nk && isHexColor(hex) && !known.has(nk)) known.set(nk, { name: key.replace(/\b\w/g, l => l.toUpperCase()), hex });
        }
      }
      return [...known.values()];
    },
    // An existing company (work shifts or a saved colour) must never be
    // hard-blocked by a colour clash — warn only. Only a brand-new company
    // choosing a taken colour is blocked.
    isExistingCompany(company, shiftsList = []) {
      const key = this.normalizeCompanyName(company);
      if (!key) return false;
      if ((shiftsList || []).some(sh => (sh?.entry_type || 'Shift') === 'Shift' && this.normalizeCompanyName(sh.company) === key)) return true;
      return Object.keys(this.getCompanyColors() || {}).some(k => this.normalizeCompanyName(k) === key);
    },
    companyColorDecision(company, color, shiftsList = [], alsoExclude = '') {
      const existing = this.isExistingCompany(company, shiftsList)
        || Boolean(alsoExclude && this.normalizeCompanyName(company) === this.normalizeCompanyName(alsoExclude));
      const owners = this.knownCompanies(shiftsList)
        .filter(c => this.normalizeCompanyName(c.name) !== this.normalizeCompanyName(alsoExclude));
      const clash = this.companyColorConflict(color, company, owners);
      return { existing, clash, block: Boolean(clash && !existing), warn: Boolean(clash && existing) };
    },

    getSavedColorForCompany(company, shiftsList = []) {
      const key = this.normalizeCompanyName(company);
      if (!key) return null;
      const localMap = this.getCompanyColors();
      for (const [k, v] of Object.entries(localMap)) {
        if (this.normalizeCompanyName(k) === key && isHexColor(v)) return v;
      }
      const match = shiftsList.find(
        (s) => (s.entry_type || 'Shift') === 'Shift' && this.normalizeCompanyName(s.company) === key && s.color
      );
      return match && isHexColor(match.color) ? match.color : null;
    },

    getPayRates() {
      return readLocalObject('pay_rates');
    },

    getRateForCompany(company, dayType = 'weekday') {
      const key = (company || '').trim().toLowerCase();
      if (!key) return 0;
      const entry = this.getPayRates()[key];
      if (!entry) return 0;
      const val = Number(typeof entry === 'number' ? entry : (entry[dayType] ?? entry.weekday ?? 0));
      return Number.isFinite(val) && val > 0 ? val : 0;
    },

    async setPayRate(company, rateOrObj) {
      const key = (company || '').trim().toLowerCase();
      if (!key) return;
      const map = this.getPayRates();
      const prev = typeof map[key] === 'object' && map[key] !== null
        ? map[key]
        : { weekday: Number(map[key]) || 0, weekend: Number(map[key]) || 0, holiday: Number(map[key]) || 0 };
      if (typeof rateOrObj === 'object' && rateOrObj !== null) {
        map[key] = {
          weekday: Math.max(0, Number(rateOrObj.weekday ?? prev.weekday) || 0),
          weekend: Math.max(0, Number(rateOrObj.weekend ?? prev.weekend) || 0),
          holiday: Math.max(0, Number(rateOrObj.holiday ?? prev.holiday) || 0)
        };
      } else {
        const num = Math.max(0, Number(rateOrObj) || 0);
        map[key] = { weekday: num, weekend: prev.weekend || num, holiday: prev.holiday || num };
      }
      await this.syncSetting('pay_rates', map);
    },

    async syncSetting(key, value) {
      this._settingChains = this._settingChains || {};
      const run = async () => {
        const previous = readLocal(key, undefined);
        writeLocal(key, value);
        const client = window.supabaseClient;
        if (!client) return;
        try {
          const household_id = await this.requireHousehold();
          const { error } = await client.from('app_settings').upsert({
            household_id, key, value, updated_at: new Date().toISOString()
          }, { onConflict: 'household_id,key' });
          if (error) throw new Error(`Could not sync ${key}: ${error.message}`);
        } catch (err) {
          if (previous === undefined) { try { localStorage.removeItem(storageKey(key)); } catch (_) {} }
          else writeLocal(key, previous);
          throw err;
        }
      };
      const chained = (this._settingChains[key] || Promise.resolve()).catch(() => {}).then(run);
      this._settingChains[key] = chained;
      return chained;
    },

    async pullSettings() {
      const client = window.supabaseClient;
      if (!client) return;
      const household_id = await this.requireHousehold();
      const { data, error } = await client.from('app_settings')
        .select('key,value').eq('household_id', household_id);
      if (error) throw new Error(`Could not load shared settings: ${error.message}`);
      for (const row of (data || [])) if (row?.key) writeLocal(row.key, row.value);
    },

    // Fortnightly income per member. Works before the optional
    // member_income migration: own income is kept on this device,
    // and once the table exists it is shared read-only with the
    // household (RLS: only you can write your own row).
    async listIncome() {
      const mine = readLocal('my_income', null);
      const local = mine && this.currentUser?.id
        ? [{ user_id: this.currentUser.id, amount: Number(mine.amount) || 0, anchor_date: mine.anchor_date || '' }] : [];
      const client = window.supabaseClient;
      if (!client || !this.currentHouseholdId) return local;
      try {
        const { data, error } = await client.from('member_income')
          .select('user_id,amount,anchor_date').eq('household_id', this.currentHouseholdId);
        if (error || !Array.isArray(data)) return local;
        const rows = data.map(r => ({ user_id: r.user_id, amount: Number(r.amount) || 0, anchor_date: r.anchor_date || '' }));
        // Table exists but has no row for me yet (e.g. just created):
        // push my on-device income up once so my partner can see it
        // read-only without me having to re-save.
        if (local.length && !rows.some(r => r.user_id === local[0].user_id)) {
          rows.push(local[0]);
          client.from('member_income').upsert({
            household_id: this.currentHouseholdId, user_id: local[0].user_id,
            amount: local[0].amount, anchor_date: local[0].anchor_date || null,
            updated_at: new Date().toISOString()
          }, { onConflict: 'household_id,user_id' }).then(() => {}, () => {});
        }
        return rows;
      } catch (_) { return local; }
    },

    async saveIncome(amount, anchorDate) {
      const value = { amount: Math.max(0, Number(amount) || 0), anchor_date: anchorDate || '' };
      writeLocal('my_income', value);
      const client = window.supabaseClient;
      if (!client || !this.currentUser?.id || !this.currentHouseholdId) return { shared: false };
      try {
        const { error } = await client.from('member_income').upsert({
          household_id: this.currentHouseholdId, user_id: this.currentUser.id,
          amount: value.amount, anchor_date: value.anchor_date || null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'household_id,user_id' });
        return { shared: !error };
      } catch (_) { return { shared: false }; }
    },



    async createHouseholdInvite() {
      if(!this.currentUser?.id) throw new Error('Sign in before creating an invite.');
      const {data,error}=await window.supabaseClient.rpc('create_household_invite');
      if(error) throw new Error(error.message||'Could not create a household invite.');
      if(typeof data!=='string' || data.length<32) throw new Error('The invite code was not returned. Please try again.');
      return data;
    },

    async getSignupApprovalStatus(userId) {
      const client=window.supabaseClient;
      if(!client || !userId) return 'approved';
      const {data,error}=await client.from('account_signup_requests').select('status').eq('user_id',userId).maybeSingle();
      if(error) { if(error.code==='42P01' || error.code==='PGRST205' || /account_signup_requests.*(does not exist|schema cache)/i.test(error.message||'')) return 'not_configured'; throw new Error(`Could not verify account approval: ${error.message}`); }
      return data?.status || 'approved';
    },

    async listSignupRequests() {
      const client=window.supabaseClient;
      if(!client) return [];
      const {data,error}=await client.from('account_signup_requests').select('user_id,email,display_name,household_name,status,created_at').eq('status','pending').order('created_at',{ascending:true});
      if(error) throw new Error(`Could not load account requests: ${error.message}`);
      return data||[];
    },

    async reviewSignupRequest(userId,status) {
      if(!['approved','rejected'].includes(status)) throw new Error('Invalid approval decision.');
      const {error}=await window.supabaseClient.from('account_signup_requests').update({status}).eq('user_id',userId).eq('status','pending');
      if(error) throw new Error(`Could not ${status} account: ${error.message}`);
    },

    async isHouseholdAdmin() {
      if(!this.currentUser?.id) return false;
      const {data,error}=await window.supabaseClient.rpc('is_account_approver');
      if(error) return false;
      return data===true;
    },

    async assertAccountApproved() {
      if(!this.currentUser?.id) return;
      const status=await this.getSignupApprovalStatus(this.currentUser.id);
      if(status==='not_configured') {
        const {data:membership,error}=await window.supabaseClient.from('household_members').select('household_id').eq('user_id',this.currentUser.id).limit(1).maybeSingle();
        if(!error && membership?.household_id) return;
        throw new Error('Admin approval setup is required before new accounts can sign in. Run supabase/setup/ADMIN_ACCOUNT_APPROVAL.sql in Supabase.');
      }
      if(status!=='approved') {
        await window.supabaseClient.auth.signOut({ scope: 'local' });
        this.currentUser=null; this.currentHouseholdId=null;
        throw new Error(status==='pending'?'Your account is awaiting admin approval. You will be able to sign in after it is approved.':'Your account request was not approved. Please contact the app administrator.');
      }
    },

    // Asks the server whether this sign-in is still good. Only a clear "no"
    // counts: offline, slow or server errors leave the person signed in.
    async sessionStillAllowed() {
      const client = window.supabaseClient;
      if (!client?.auth?.getUser || navigator.onLine === false) return true;
      let timer;
      try {
        const { data, error } = await Promise.race([
          client.auth.getUser(),
          new Promise((resolve) => { timer = setTimeout(() => resolve({ data: null, error: null }), 4000); })
        ]);
        if (error) return !(error.name === 'AuthSessionMissingError' || [401, 403].includes(error.status) || /banned/i.test(error.message || ''));
        return !(Date.parse(data?.user?.banned_until || '') > Date.now());
      } catch (_) {
        return true;
      } finally { clearTimeout(timer); }
    },

    async getSession() {
      const client = window.supabaseClient;
      if (!client) return null;
      const { data } = await client.auth.getSession();
      const session = data?.session || null;
      this.currentUser = session?.user || null;
      this.currentPersonName = resolvePersonName(this.currentUser);
      this.currentHouseholdId = null;
      // A saved sign-in is not enough: a suspended or deleted account must not
      // get back into the app.
      if (this.currentUser && !(await this.sessionStillAllowed())) {
        await this.signOut();
        throw new Error('You have been signed out. Please sign in again.');
      }
      if (this.currentUser) { await this.assertAccountApproved(); try { await this.loadHousehold(); } catch (err) { if (/not linked to a household/i.test(err.message)) await this.createPrivateHousehold(this.currentUser?.user_metadata?.household_name || 'My household'); else throw err; } }
      return session;
    },

    async signIn(email, password) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase client is not initialized.');
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw /banned/i.test(error.message || '') ? new Error('This account is suspended. Please contact the app owner.') : error;
      this.currentUser = data.session?.user || null;
      this.currentPersonName = resolvePersonName(this.currentUser);
      this.currentHouseholdId = null;
      if (this.currentUser) { await this.assertAccountApproved(); try { await this.loadHousehold(); } catch (err) { if (/not linked to a household/i.test(err.message)) await this.createPrivateHousehold(this.currentUser?.user_metadata?.household_name || 'My household'); else throw err; } }
      return data.session;
    },

    async signOut() {
      try { await this.offlineQueue()?.clear(); } catch (_) {}
      // Upload life features first; the phone copy is removed only if that worked.
      let lifeSaved = false;
      try { lifeSaved = (await window.LifeView?.syncNow?.()) === true; } catch (_) {}
      const lifeKey = `life_v1_${this.currentHouseholdId || 'home'}_${this.currentUser?.id}`;
      if (lifeSaved) { try { localStorage.removeItem(lifeKey); } catch (_) {} }
      const client = window.supabaseClient;
      if (client) {
        try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
      }
      this.unsubscribeRealtime();
      this.unsubscribeHouseholdChat();
      this.currentUser = null;
      this.currentPersonName = '';
      this.currentHouseholdId = null;
      this.currentHouseholdMemberCount = 1;
      this.members = [];
      // Remove the session and every cached copy of household data (pay rates, shifts, chat) from this
      // device so the next person to use it cannot read it.
      try {
        Object.keys(localStorage)
          // Keep only my_income (scoped to that user+household, unreadable by
          // the next sign-in) so income survives logout until/unless the
          // member_income table exists; everything else cached is wiped.
          .filter((k) => (k.startsWith('sb-') || k.includes('supabase') || k.startsWith('couple_pwa_')) && !k.endsWith('_my_income'))
          .forEach((k) => localStorage.removeItem(k));
      } catch (_) {}
    },

    unsubscribeRealtime() {
      try { if (this._rtChannel && window.supabaseClient) window.supabaseClient.removeChannel(this._rtChannel); } catch (_) {}
      this._rtChannel = null;
    },

    // One 'household:changed' window event for every change in this household.
    // Deletes cannot be filtered by Supabase, so they are watched separately; reloading is still RLS-scoped.
    subscribeRealtime(onStatus) {
      const client = window.supabaseClient;
      const household = this.currentHouseholdId;
      if (!client || !household) return false;
      this.unsubscribeRealtime(); // never stack duplicate channels after a log out / log in
      const changed = (table) => window.dispatchEvent(new CustomEvent('household:changed', { detail: { table } }));
      try {
        const channel = client.channel('couple-pwa-sync');
        const tables = { shifts: 'shifts', shopping_items: 'shopping', household_expenses: 'expenses', recurring_expenses: 'recurring', shift_history: 'history', app_settings: 'settings', reminders: 'reminders', life_state: 'life' };
        for (const [table, name] of Object.entries(tables)) {
          for (const event of ['INSERT', 'UPDATE', 'DELETE']) {
            const filter = event === 'DELETE' ? {} : { filter: `household_id=eq.${household}` };
            channel.on('postgres_changes', { event, schema: 'public', table, ...filter }, () => changed(name));
          }
        }
        this._rtChannel = channel.subscribe((status, error) => {
          if (status === 'SUBSCRIBED') onStatus?.('connected');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.warn('Supabase Realtime subscription failed:', status, error);
            onStatus?.('error', error || new Error(status));
          }
        });
        return true;
      } catch (error) {
        console.warn('Could not start Supabase Realtime subscription:', error);
        this._rtChannel = null;
        onStatus?.('error', error);
        return false;
      }
    },

    // ---------- Offline queue (shopping and reminders) ----------
    offlineQueue() {
      if (!this._queue && window.OfflineQueue && typeof indexedDB !== 'undefined') this._queue = window.OfflineQueue.create(window.OfflineQueue.indexedStore());
      return this._queue || null;
    },

    queueOwner() { return `${this.currentUser?.id}|${this.currentHouseholdId}`; },

    async pendingCount() {
      try { return (await this.offlineQueue()?.list(this.queueOwner()))?.length || 0; } catch (_) { return 0; }
    },

    async announcePending() {
      window.dispatchEvent(new CustomEvent('sync:pending', { detail: { count: await this.pendingCount() } }));
    },

    // Runs a write now, or queues it when there is no connection. Returns true if it was queued.
    async sendOrQueue(entry, send) {
      const queue = this.offlineQueue();
      // Anything already waiting goes first, so writes keep their order.
      const waiting = queue ? await this.pendingCount() : 0;
      if (!queue || (navigator.onLine !== false && !waiting)) {
        try { await send(); return false; }
        catch (error) { if (!queue || !window.OfflineQueue.isNetworkError(error)) throw error; }
      }
      await queue.add({ ...entry, owner: this.queueOwner() });
      await this.announcePending();
      if (navigator.onLine !== false) this.flushQueue();
      return true;
    },

    async sendQueued({ kind, op, id, data }) {
      // Fail closed on corrupt/future queue entries: an unknown kind/op must
      // never fall through to a delete on the wrong table.
      const ALLOWED = { expenses: ['add', 'update'], categories: ['remember'], recurring: ['add', 'cover', 'pay'], shopping: ['add', 'toggle', 'delete'], reminders: ['add', 'toggle', 'delete'], chores: ['add','update','delete'], monitors: ['add','update','delete'], dateSpots: ['add','update','delete'] };
      if (!ALLOWED[kind]?.includes(op)) throw new Error(`Unsupported queued write: ${kind}/${op}`);
      if (kind === 'expenses') {
        // Queued writes replay as the signed-in user only: a new expense is
        // always paid by them, an edit can never change who paid.
        if (data?.created_by && String(data.created_by) !== String(this.currentUser?.id)) {
          throw new Error('Queued expense belongs to another account.');
        }
        if (op === 'add') data = { ...data, created_by: this.currentUser.id, paid_by: this.currentPersonName, paid_by_id: this.currentUser.id };
        else { const { paid_by, paid_by_id, created_by, ...rest } = data || {}; data = rest; }
        const rows = window.supabaseClient.from('household_expenses');
        const { error } = await this.writeWithPayerId(data, (values) => op === 'add'
          ? rows.insert(values)
          : rows.update({ ...values, updated_at: new Date().toISOString() })
            .eq('id', id).eq('household_id', this.currentHouseholdId));
        if (error && !(op === 'add' && error.code === '23505')) throw new Error(error.message);
        return;
      }
      if (kind === 'categories') {
        const { error } = await window.supabaseClient.from('household_expense_categories')
          .upsert(data, { onConflict: 'household_id,category_key' });
        if (error) throw new Error(error.message);
        return;
      }
      if (kind === 'recurring') {
        const rows = window.supabaseClient.from('recurring_expenses');
        if (op === 'add') {
          if (data?.created_by && String(data.created_by) !== String(this.currentUser?.id)) {
            throw new Error('Queued bill belongs to another account.');
          }
          data = { ...data, created_by: this.currentUser.id, paid_by: this.currentPersonName, paid_by_id: this.currentUser.id };
          const { error } = await this.writeWithPayerId(data, async (values) => {
            let result = await rows.insert(values);
            if (result.error && ['PGRST204', '42703'].includes(result.error.code)) {
              result = await rows.insert(stripInstCols(values));
            }
            return result;
          });
          if (error && error.code !== '23505') throw new Error(error.message);
        } else if (op === 'cover') {
          const { error } = await rows.update({ covered_amount: data.covered_amount }).eq('id', id).eq('household_id', this.currentHouseholdId);
          if (error) throw new Error(error.message);
        } else if (op === 'pay') {
          const { old_due, next_due, installment, ...rawExpense } = data;
          const expense = { ...rawExpense, created_by: this.currentUser.id, paid_by: this.currentPersonName, paid_by_id: this.currentUser.id };
          const billId = data.recurring_id || id;
          const { error: insertError } = await this.writeWithPayerId(expense,
            (values) => window.supabaseClient.from('household_expenses').insert(values));
          if (insertError && insertError.code !== '23505') throw new Error(insertError.message);
          const patch = { next_due, covered_amount: 0, last_paid_on: old_due };
          if (installment) {
            patch.payments_made = installment.payments_made;
            if (installment.complete) patch.is_active = false;
          }
          let { data: updated, error } = await rows.update(patch)
            .eq('id', billId).eq('household_id', this.currentHouseholdId).eq('next_due', old_due).select('id');
          if (error && installment && ['PGRST204', '42703'].includes(error.code)) {
            // Pre-migration: advance the encoded plan in the description.
            const legacy = { next_due, covered_amount: 0, last_paid_on: old_due,
              description: encodeInst(installment.description, installment.total_cents, installment.payments_total, installment.payments_made) };
            if (installment.complete) legacy.is_active = false;
            ({ data: updated, error } = await rows.update(legacy)
              .eq('id', billId).eq('household_id', this.currentHouseholdId).eq('next_due', old_due).select('id'));
          }
          if (error) throw new Error(error.message);
          if (!updated?.length) {
            const { data: current, error: checkError } = await rows.select('next_due').eq('id', billId).eq('household_id', this.currentHouseholdId).single();
            if (checkError || current?.next_due !== next_due) throw new Error(checkError?.message || 'The due date changed. Refresh before marking paid.');
          }
        }
        return;
      }
      if (['chores','monitors','dateSpots'].includes(kind)) {
        const t = { chores:'household_chores', monitors:'household_monitors', dateSpots:'household_date_spots' }[kind];
        const rows2 = window.supabaseClient.from(t);
        const q = op === 'add' ? rows2.upsert({ ...data, household_id: this.currentHouseholdId, created_by: this.currentUser.id })
          : op === 'update' ? rows2.update({ ...data, updated_at: new Date().toISOString() }).eq('id', id).eq('household_id', this.currentHouseholdId)
          : rows2.delete().eq('id', id).eq('household_id', this.currentHouseholdId);
        const { error } = await q; if (error && error.code !== '23505') throw new Error(error.message); return;
      }
      const table = kind === 'shopping' ? 'shopping_items' : 'reminders';
      const rows = window.supabaseClient.from(table);
      if (op === 'add') {
        if (kind === 'reminders') data = { ...data, created_by: this.currentUser.id, for_person: this.currentPersonName };
        const { error } = await rows.insert(data);
        if (error && error.code !== '23505') throw new Error(error.message);
        return;
      }
      // Check affected rows: an RLS-denied zero-row write is not "sent".
      const query = op === 'toggle'
        ? rows.update({ checked: data.checked }).eq('id', id).eq('household_id', this.currentHouseholdId)
        : rows.delete().eq('id', id).eq('household_id', this.currentHouseholdId);
      const { data: affected, error } = await query.select('id');
      if (error) throw new Error(error.message);
      if (!affected?.length) throw new Error('Queued change no longer applies (record missing or not permitted).');
    },

    async flushQueue() {
      const queue = this.offlineQueue();
      if (!queue || !this.currentHouseholdId || navigator.onLine === false) return { sent: 0, failed: [] };
      const result = await queue.flush(this.queueOwner(), (entry) => this.sendQueued(entry));
      await this.announcePending();
      if (result.sent) window.dispatchEvent(new CustomEvent('household:changed', { detail: { table: 'shopping' } }));
      if (result.sent) window.dispatchEvent(new CustomEvent('household:changed', { detail: { table: 'reminders' } }));
      if (result.sent) window.dispatchEvent(new CustomEvent('household:changed', { detail: { table: 'recurring' } }));
      if (result.sent) window.dispatchEvent(new CustomEvent('household:changed', { detail: { table: 'expenses' } }));
      if (result.sent) window.dispatchEvent(new CustomEvent('household:changed', { detail: { table: 'categories' } }));
      return result;
    },

    // The server list (or the last copy of it when offline) with queued writes applied.
    async withQueued(kind, cacheName, load) {
      let rows;
      try { rows = await load(); writeLocal(cacheName, rows); }
      catch (error) {
        if (!window.OfflineQueue?.isNetworkError(error)) throw error;
        rows = readLocalArray(cacheName);
      }
      const queue = this.offlineQueue();
      try { return queue ? await queue.overlay(this.queueOwner(), kind, rows) : rows; } catch (_) { return rows; }
    },


    // Today/Date Spots tables (optional migration; local-first fallback in life blob)
    async _todayTable(kind, op, id, data) {
      const t = { chores:'household_chores', monitors:'household_monitors', dateSpots:'household_date_spots' }[kind];
      const client = window.supabaseClient; if (!client) return { local: true };
      const household_id = await this.requireHousehold();
      try {
        const queued = await this.sendOrQueue({ kind, op, id, data, idempotencyKey: `${kind}:${op}:${id}` }, async () => {
          const rows = client.from(t);
          const q = op === 'add' ? rows.upsert({ ...data, id, household_id, created_by: this.currentUser.id })
            : op === 'update' ? rows.update({ ...data, updated_at: new Date().toISOString() }).eq('id', id).eq('household_id', household_id)
            : rows.delete().eq('id', id).eq('household_id', household_id);
          const { error } = await q; if (error) throw error;
        });
        return { queued };
      } catch (e) { if (/PGRST205|42P01/.test(e?.code||'') || /does not exist|schema cache/i.test(e?.message||'')) return { local: true }; throw e; }
    },
    async listTodayRows(kind) {
      const t = { chores:'household_chores', monitors:'household_monitors', dateSpots:'household_date_spots' }[kind];
      try { const { data, error } = await window.supabaseClient.from(t).select('*').eq('household_id', await this.requireHousehold());
        if (error) throw error; return data || []; } catch (_) { return null; }
    },
    async saveChore(c) { return this._todayTable('chores', c._new ? 'add' : 'update', c.id, c); },
    async deleteChore(id) { return this._todayTable('chores', 'delete', id, {}); },
    async completeChoreRow(c, names, today) { const done = window.TodaySpots.completeChore(c, names, today);
      await this._todayTable('chores', 'update', c.id, { last_done_at: new Date().toISOString(), next_due_date: done.nextDueDate }); return done; },
    async saveMonitor(m) { return this._todayTable('monitors', m._new ? 'add' : 'update', m.id, m); },
    async deleteMonitor(id) { return this._todayTable('monitors', 'delete', id, {}); },
    async saveDateSpot(x) { return this._todayTable('dateSpots', x._new ? 'add' : 'update', x.id, x); },
    async deleteDateSpot(id) { return this._todayTable('dateSpots', 'delete', id, {}); },
    async fetchTodayDashboard(date) {
      try { const { data, error } = await window.supabaseClient.rpc('get_today_dashboard',
        { p_household_id: await this.requireHousehold(), p_date: date });
        if (error) throw error; return data; } catch (_) { return null; }
    },
    async snoozeReminder(id, untilIso) {
      const { error } = await window.supabaseClient.from('reminders')
        .update({ remind_at: untilIso }).eq('id', id).eq('household_id', await this.requireHousehold());
      if (error) throw new Error(error.message);
    },
    async listHouseholdChatMessages() {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const { data, error } = await client.from('household_chat_messages')
        .select('id,household_id,sender_id,message,created_at')
        .eq('household_id', household_id)
        .gte('created_at', new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString())
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message || 'Could not load household chat.');
      return (data || []).reverse();
    },

    async listHouseholdMembers() {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const { data, error } = await client.from('household_members')
        .select('user_id,display_name')
        .eq('household_id', household_id);
      if (error) throw new Error(error.message || 'Could not load household members.');
      return data || [];
    },

    async validateHouseholdPersonName(value, { allowBoth = false } = {}) {
      const clean = String(value || '').trim();
      if (allowBoth && ['both', 'all', 'everyone'].includes(clean.toLowerCase())) return 'both';
      if (!clean || clean.length > 40) throw new Error('Choose a valid household member name (1–40 characters).');
      // The members loaded at sign-in also work without a connection.
      const members = this.members.length ? this.members : await this.listHouseholdMembers();
      const allowed = new Map(
        members
          .map(member => String(member.display_name || '').trim())
          .filter(Boolean)
          .map(name => [name.toLowerCase(), name])
      );
      // loadHousehold() resolves this from the signed-in member's membership row,
      // with a legacy fallback only for that same signed-in user.
      const currentName = String(this.currentPersonName || '').trim();
      if (currentName) allowed.set(currentName.toLowerCase(), currentName);
      const canonical = allowed.get(clean.toLowerCase());
      if (!canonical) throw new Error('Choose a name belonging to this household.');
      return canonical;
    },

    // Current household members, freshly read when possible so split choices
    // can never include someone from another household or a former member.
    async householdMembers() {
      try {
        const rows = await this.listHouseholdMembers();
        if (Array.isArray(rows) && rows.length) return rows;
      } catch (_) {}
      return this.members || [];
    },

    // A record is the signed-in user's own when they created it or are its
    // payer/owner. Legacy rows with no ids fall back to the payer name.
    isOwnRecord(row) {
      if (!row || !this.currentUser?.id) return false;
      const uid = String(this.currentUser.id);
      if ([row.created_by, row.paid_by_id, row.owner_id].some(id => id && String(id) === uid)) return true;
      if (row.created_by || row.paid_by_id || row.owner_id) return false;
      return String(row.paid_by || row.person || '').trim().toLowerCase()
        === String(this.currentPersonName || '').trim().toLowerCase();
    },

    // Split is optional: no choice means just the payer. Ticked ids are
    // the OTHER household members sharing it; the payer is always first.
    // Outsiders/former members are rejected.
    async validateSplitBetween(ids, { payerId } = {}) {
      const members = await this.householdMembers();
      const memberIds = new Set(members.map(m => String(m.user_id)));
      const clean = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean))];
      if (memberIds.size && clean.some(id => !memberIds.has(id))) {
        throw new Error('Split choices must be people in this household. Refresh and try again.');
      }
      const payer = String(payerId || this.currentUser?.id || '');
      const others = clean.filter(id => id !== payer);
      const result = payer ? [payer, ...others] : others;
      return result.length ? result : null;
    },

    // Best-effort read of an existing row for ownership checks. Returns null
    // when it cannot be read (offline/queued), so callers can fail safe
    // without blocking a legitimate queued write; RLS/migration is the
    // server-side backstop.
    async readOwnRow(table, id, household_id) {
      try {
        const { data, error } = await window.supabaseClient.from(table)
          .select('*').eq('id', id).eq('household_id', household_id).maybeSingle();
        return error ? null : data;
      } catch (_) { return null; }
    },

    // Member id for a payer, or null when the name is unknown or shared by
    // two members. paid_by_id is authoritative when present; the paid_by
    // name stays for display and as fallback for older rows.
    async resolvePayerId(name, explicitId) {
      const key = String(name || '').trim().toLowerCase();
      const members = this.members.length ? this.members : await this.listHouseholdMembers().catch(() => []);
      if (!members.length) {
        if (explicitId) return explicitId;
        return key && key === String(this.currentPersonName || '').trim().toLowerCase()
          ? this.currentUser?.id || null : null;
      }
      if (explicitId && members.some(m => String(m.user_id) === String(explicitId))) return explicitId;
      const matches = members.filter(m => String(m.display_name || '').trim().toLowerCase() === key);
      return matches.length === 1 ? matches[0].user_id : null;
    },

    // A write carrying paid_by_id retries once without it when the
    // paid_by_id migration has not been applied yet (or that member is
    // gone), so the row still saves with the payer name.
    async writeWithPayerId(record, write) {
      let result = await write(record);
      if (result?.error && 'paid_by_id' in record && ['PGRST204', '42703', '23503'].includes(result.error.code)) {
        const { paid_by_id, ...withoutId } = record;
        result = await write(withoutId);
      }
      return result;
    },

    async listHouseholdChatMembers() {
      return this.listHouseholdMembers();
    },

    async sendHouseholdChatMessage(message) {
      const client = window.supabaseClient;
      if (!client || !this.currentUser?.id) throw new Error('Please sign in again before sending a message.');
      const household_id = await this.requireHousehold();
      const clean = String(message || '').trim();
      if (!clean || clean.length > 2000) throw new Error('Messages must be between 1 and 2,000 characters.');
      const { data, error } = await client.from('household_chat_messages')
        .insert({ household_id, sender_id: this.currentUser.id, message: clean })
        .select('id,household_id,sender_id,message,created_at')
        .single();
      if (error) throw new Error(error.message || 'Could not send household message.');
      return data;
    },

    unsubscribeHouseholdChat() {
      try {
        if (this._householdChatChannel && window.supabaseClient) window.supabaseClient.removeChannel(this._householdChatChannel);
      } catch (_) {}
      this._householdChatChannel = null;
    },

    subscribeHouseholdChat(onInsert) {
      const client = window.supabaseClient;
      const household_id = this.currentHouseholdId;
      if (!client || !this.currentUser?.id || !household_id) return false;
      this.unsubscribeHouseholdChat();
      try {
        this._householdChatChannel = client
          .channel('couple-pwa-household-chat-' + household_id)
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'household_chat_messages',
            filter: 'household_id=eq.' + household_id
          }, payload => {
            if (payload?.new?.household_id === household_id) onInsert?.(payload);
          })
          .subscribe();
        return true;
      } catch (error) {
        console.warn('Household chat realtime subscription failed:', error);
        this._householdChatChannel = null;
        return false;
      }
    },

    async listReminders() {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
      const rows = await this.withQueued('reminders', 'reminders', async () => {
      const { error: cleanupError } = await client.from('reminders')
        .delete().eq('household_id', household_id).lt('remind_at', cutoff);
      if (cleanupError) console.warn('Reminder cleanup deferred:', cleanupError.message);
      const { data, error } = await client.from('reminders')
        .select('*').eq('household_id', household_id)
        .order('remind_at', { ascending: true });
      if (error) throw new Error(error.message || 'Could not load reminders.');
      return data || [];
      });
      return rows.map(row => ({
        ...row,
        person: row.for_person || 'both',
        notified: Boolean(row.notified_at)
      }));
    },

    async saveReminder(reminder) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      // Reminders are only ever created for the signed-in user.
      const for_person = String(this.currentPersonName || '').trim();
      const record = {
        id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
        household_id,
        created_by: this.currentUser.id,
        title: String(reminder.title || '').trim().slice(0, 120),
        description: String(reminder.description || '').slice(0, 1000),
        remind_at: (() => { const d = new Date(reminder.remind_at); if (Number.isNaN(d.getTime())) throw new Error('Choose a valid reminder date and time.'); return d.toISOString(); })(),
        for_person,
        status: 'pending'
      };
      if (!record.title) throw new Error('Please enter a reminder title.');
      if (!record.for_person || record.for_person.length > 40) throw new Error('Please sign in again before saving a reminder.');
      let saved = record;
      await this.sendOrQueue({ kind: 'reminders', op: 'add', id: record.id, data: record }, async () => {
        const { data, error } = await client.from('reminders').insert(record).select('*').single();
        if (error) throw new Error(error.message || 'Could not save the reminder.');
        saved = data;
      });
      return { ...saved, person: saved.for_person || 'both', notified: Boolean(saved.notified_at) };
    },

    async deleteReminder(id) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const existing = await this.readOwnRow('reminders', id, household_id);
      if (existing?.created_by && String(existing.created_by) !== String(this.currentUser?.id)) {
        throw new Error('You can only delete your own reminders.');
      }
      await this.sendOrQueue({ kind: 'reminders', op: 'delete', id }, async () => {
        const { data, error } = await client.from('reminders').delete()
          .eq('id', id).eq('household_id', household_id).select('id');
        if (error) throw new Error(error.message || 'Could not delete the reminder.');
        if (!data?.length) throw new Error('Reminder was not deleted.');
      });
      writeLocal('reminders', readLocalArray('reminders').filter(item => item.id !== id));
      return true;
    },


    async listShifts() {
      const client = window.supabaseClient;
      const local = readLocalArray('shifts');
      if (!client) return local;
      try {
        const household_id = await this.requireHousehold();
        const { data, error } = await client
          .from('shifts')
          .select('*')
          .eq('household_id', household_id)
          .order('shift_date', { ascending: true });
        if (error) throw error;
        (data || []).forEach((s) => { if (s.color && !/^#[0-9a-f]{6}$/i.test(s.color)) s.color = ''; });
        writeLocal('shifts', data || []);
        // Sync remembered company colors from existing records
        const colorMap = this.getCompanyColors();
        (data || []).forEach((s) => {
          if ((s.entry_type || 'Shift') !== 'Shift') return;
          const k = (s.company || '').trim().toLowerCase();
          if (k && s.color && !colorMap[k]) {
            colorMap[k] = s.color;
          }
        });
        writeLocal('company_colors', colorMap);
        return data || [];
      } catch (err) {
        console.error('Supabase listShifts error:', err);
        throw err;
      }
    },

    async assertNoShiftOverlap(shift, excludeId = null) {
      if ((shift.entry_type || 'Shift') !== 'Shift') return true;
      const parse = value => window.PayUtils?.parseTimeMinutes?.(value);
      const start = parse(shift.start_time), end = parse(shift.end_time);
      if (start === null || end === null || start === undefined || end === undefined || start === end) {
        throw new Error('Shift times are invalid. Enter different valid start and end times.');
      }
      const date = String(shift.shift_date || '');
      const parsedDate = new Date(date + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10) !== date) {
        throw new Error('Shift date is invalid.');
      }
      const existing = await this.listShifts();
      const candidate = { ...shift, entry_type: 'Shift', person: shift.person || this.currentPersonName };
      const conflicts = window.PayUtils.findOverlaps([
        candidate,
        ...existing.filter(item => String(item.id) !== String(excludeId || ''))
      ]);
      const conflict = conflicts.find(item => item.first === candidate)?.second || null;
      if (conflict) {
        throw new Error(`Shift conflict: this overlaps ${conflict.company || 'an existing shift'} on ${conflict.shift_date} (${conflict.start_time}–${conflict.end_time}). No changes were saved.`);
      }
      return true;
    },

    async addShift(shift, { id = '', history = true } = {}) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please check your connection and sign in again.');
      const household_id = await this.requireHousehold();
      if ((shift.entry_type || 'Shift') === 'Shift') await this.assertNoShiftOverlap(shift);
      const record = {
        id: id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
        household_id,
        shift_date: shift.shift_date,
        person: this.currentPersonName,
        owner_id: this.currentUser.id,
        label: shift.label || '',
        company: shift.company || '',
        color: shift.color && !this.colorOwner(shift.color, shift.person || this.currentPersonName) ? shift.color : this.memberColor(shift.person || this.currentPersonName),
        start_time: toStoredTime(shift.start_time),
        end_time: toStoredTime(shift.end_time),
        entry_type: shift.entry_type || 'Shift',
        created_at: new Date().toISOString()
      };

      const { data, error } = await client.from('shifts').insert(record).select().single();
      if (error) throw new Error(error.message || 'Could not save the shift.');
      const saved = data || record;
      const local = readLocalArray('shifts');
      writeLocal('shifts', [...local.filter(x => x.id !== saved.id), saved]);
      if (saved.company && (saved.entry_type || 'Shift') === 'Shift') this.setCompanyColor(saved.company, saved.color);
      const timeStr = saved.start_time && saved.end_time ? ` (${saved.start_time}–${saved.end_time})` : '';
      if (history) await this.addHistorySafe(`${saved.person} added ${saved.entry_type}: ${saved.company || saved.label}${timeStr} on ${saved.shift_date}`);
      return saved;
    },

    // Adds calendar-file entries to the signed-in person's roster. Entries already there are skipped,
    // and shifts that clash are left out, exactly as when adding by hand.
    async importShifts(entries) {
      if (entries.length > 300) throw new Error('That calendar has more than 300 entries. Export a shorter period and try again.');
      const household_id = await this.requireHousehold();
      const existing = new Set((await this.listShifts()).map(s => String(s.id)));
      const result = { added: 0, duplicates: 0, skipped: [] };
      for (const entry of entries) {
        const id = await window.ICS.rowId(entry.uid, household_id);
        if (existing.has(id)) { result.duplicates += 1; continue; }
        try { await this.addShift(entry, { id, history: false }); existing.add(id); result.added += 1; }
        catch (error) {
          if (/duplicate key/i.test(error.message)) result.duplicates += 1;
          else result.skipped.push({ date: entry.shift_date, title: entry.company, reason: error.message });
        }
      }
      if (result.added) await this.addHistorySafe(`${this.currentPersonName} imported ${result.added} calendar ${result.added === 1 ? 'entry' : 'entries'}`);
      return result;
    },

    async updateShift(id, patch) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected.');
      const household_id = await this.requireHousehold();
      const current = (await this.listShifts()).find(item => String(item.id) === String(id) && item.owner_id === this.currentUser?.id);
      if (!current) throw new Error('Shift not found or you do not have permission to edit it.');
      const proposed = { ...current, ...patch };
      if ((proposed.entry_type || 'Shift') === 'Shift') await this.assertNoShiftOverlap(proposed, id);
      const changes = {
        shift_date: patch.shift_date,
        company: patch.company,
        start_time: patch.start_time,
        end_time: patch.end_time,
        label: patch.label,
        color: patch.color,
        entry_type: patch.entry_type
      };
      Object.keys(changes).forEach(k => changes[k] === undefined && delete changes[k]);
      ['start_time', 'end_time'].forEach(k => { if (k in changes) changes[k] = toStoredTime(changes[k]); });
      const { data, error } = await client.from('shifts')
        .update(changes).eq('id', id).eq('owner_id', this.currentUser.id)
        .eq('household_id', household_id).select().maybeSingle();
      if (error) throw new Error(error.message || 'Could not update the shift.');
      if (!data) throw new Error('Shift not updated. You can only edit your own shifts.');
      const local = readLocalArray('shifts');
      writeLocal('shifts', local.map(s => s.id === id ? data : s));
      if (data.company && data.color && (data.entry_type || 'Shift') === 'Shift') this.setCompanyColor(data.company, data.color);
      await this.addHistorySafe(`${this.currentPersonName} updated ${data.company || data.label} on ${data.shift_date}`);
      return data;
    },

    async deleteShift(shift) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected.');
      const mine = shift.owner_id === this.currentUser?.id ||
        String(shift.person || '').toLowerCase() === String(this.currentPersonName || '').toLowerCase();
      if (!this.currentUser?.id || !mine) {
        throw new Error('You can only delete your own shifts.');
      }
      const household_id = await this.requireHousehold();
      const { data, error } = await client.from('shifts').delete()
        .eq('id', shift.id)
        .eq('household_id', household_id).select('id');
      if (error) throw new Error(error.message || 'Could not delete the shift.');
      if (!data?.length) throw new Error('Shift was not deleted. You can only delete your own shifts.');
      writeLocal('shifts', readLocalArray('shifts').filter(s => s.id !== shift.id));
      await this.addHistorySafe(`${this.currentPersonName} deleted ${shift.company || shift.label} on ${shift.shift_date}`);
      return true;
    },

    async listShopping() {
      const client = window.supabaseClient;
      if (!client) return readLocalArray('shopping');
      const household_id = await this.requireHousehold();
      return this.withQueued('shopping', 'shopping', async () => {
        const { data, error } = await client.from('shopping_items')
          .select('*').eq('household_id', household_id)
          .order('created_at', { ascending: true });
        if (error) throw new Error(`Could not load shopping items: ${error.message}`);
        return data || [];
      });
    },

    async addShopping(name) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Please sign in to add shopping items.');
      const household_id = await this.requireHousehold();
      const local = readLocalArray('shopping');
      const item = {
        household_id,
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        name: String(name || '').trim(),
        checked: false,
        created_at: new Date().toISOString()
      };
      if (!item.name || item.name.length > 100) throw new Error('Enter a shopping item (up to 100 characters).');
      let saved = item;
      const queued = await this.sendOrQueue({ kind: 'shopping', op: 'add', id: item.id, data: item }, async () => {
        const { data, error } = await client.from('shopping_items').insert(item).select().single();
        if (error) throw new Error(`Could not add shopping item: ${error.message}`);
        saved = data || item;
      });
      writeLocal('shopping', [...local.filter(x => x.id !== saved.id), saved]);
      if (!queued) await this.addHistorySafe(`${this.currentPersonName} added shopping item: ${saved.name}`);
      return saved;
    },

    async toggleShopping(id, checked) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Please sign in to update shopping items.');
      const household_id = await this.requireHousehold();
      await this.sendOrQueue({ kind: 'shopping', op: 'toggle', id, data: { checked: Boolean(checked) } }, async () => {
        const { data, error } = await client.from('shopping_items').update({ checked: Boolean(checked) })
          .eq('id', id).eq('household_id', household_id).select('id');
        if (error) throw new Error(`Could not update shopping item: ${error.message}`);
        if (!data?.length) throw new Error('Shopping item was not updated. Refresh and try again.');
      });
      const local = readLocalArray('shopping').map(item => item.id === id ? { ...item, checked: Boolean(checked) } : item);
      writeLocal('shopping', local);
      return true;
    },

    async deleteShopping(id) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Please sign in to delete shopping items.');
      const household_id = await this.requireHousehold();
      const queued = await this.sendOrQueue({ kind: 'shopping', op: 'delete', id }, async () => {
        const { data, error } = await client.from('shopping_items')
          .delete().eq('id', id).eq('household_id', household_id).select('id');
        if (error) throw new Error(`Could not delete shopping item: ${error.message}`);
        if (!data?.length) throw new Error('Item was not deleted. Please refresh and try again.');
      });
      writeLocal('shopping', readLocalArray('shopping').filter(item => item.id !== id));
      if (!queued) await this.addHistorySafe(`${this.currentPersonName} deleted a shopping item`);
      return true;
    },

    async listExpenses() {
      const client = window.supabaseClient;
      if (!client) throw new Error('Sign in to view shared expenses.');
      const household_id = await this.requireHousehold();
      return this.withQueued('expenses', 'expenses', async () => {
        const { data, error } = await client.from('household_expenses').select('*')
          .eq('household_id', household_id).order('spent_on', { ascending: false }).order('created_at', { ascending: false });
        if (error) throw new Error(`Could not load expenses: ${error.message}`);
        return data || [];
      });
    },

    async listExpenseCategories() {
      const household_id = await this.requireHousehold();
      try {
        return await this.withQueued('categories', 'expense-categories', async () => {
          const { data, error } = await window.supabaseClient.from('household_expense_categories')
            .select('category,category_key,last_used_at').eq('household_id', household_id)
            .order('last_used_at', { ascending: false }).limit(40);
          if (error) throw Object.assign(new Error(error.message), { code: error.code });
          return data || [];
        });
      } catch (error) {
        if (['42P01','PGRST205','42501'].includes(error.code)) return [];
        throw error;
      }
    },

    async rememberExpenseCategory(value) {
      const category = String(value || '').trim().replace(/\s+/g, ' ');
      if (!category || category.length > 40) return false;
      const household_id = await this.requireHousehold();
      const category_key = category.normalize('NFKC').toLowerCase();
      const data = { household_id, created_by: this.currentUser.id, category, category_key, last_used_at: new Date().toISOString() };
      try {
        return await this.sendOrQueue({ kind: 'categories', op: 'remember', id: category_key, data }, async () => {
          const { error } = await window.supabaseClient.from('household_expense_categories')
            .upsert(data, { onConflict: 'household_id,category_key' });
          if (error) throw Object.assign(new Error(error.message), { code: error.code });
        });
      } catch (error) {
        if (['42P01','PGRST205','42501'].includes(error.code)) { console.warn('Expense category memory needs its database migration.'); return false; }
        throw error;
      }
    },

    async saveExpense(expense, _options = {}) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Sign in to save an expense.');
      const household_id = await this.requireHousehold();
      const update = Boolean(expense.id);
      // Editing: only your own expense, and who paid can never be changed.
      let existing = null;
      if (update) {
        existing = await this.readOwnRow('household_expenses', expense.id, household_id);
        if (existing && !this.isOwnRecord(existing)) {
          throw new Error('You can only edit your own expenses.');
        }
      }
      const record = {
        id: expense.id || uuid(), household_id, created_by: this.currentUser.id,
        description: String(expense.description || '').trim(),
        category: String(expense.category || 'General').trim(),
        amount: Math.round(Number(expense.amount) * 100) / 100,
        // New expenses are always paid by the signed-in user, whatever the
        // form or caller claimed. Edits keep the original payer.
        paid_by: update && existing ? existing.paid_by : this.currentPersonName,
        paid_by_id: update && existing ? (existing.paid_by_id || null) : this.currentUser.id,
        spent_on: expense.spent_on || localToday(),
        notes: String(expense.notes || '').trim()
      };
      if (!record.description || record.description.length > 180) throw new Error('Enter a description (up to 180 characters).');
      if (!Number.isFinite(record.amount) || record.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!record.category || record.category.length > 40) throw new Error('Enter a category (up to 40 characters).');
      if (!record.paid_by) throw new Error('Please sign in again before saving.');
      if (!isRealDate(record.spent_on)) throw new Error('Choose a valid expense date.');
      if (record.notes.length > 1000) throw new Error('Keep the note under 1,000 characters.');
      // Split is optional: empty means just the payer. An edit that does
      // not mention the split keeps the existing one.
      const splitPayerId = update && existing ? (existing.paid_by_id || this.currentUser.id) : this.currentUser.id;
      record.split_between = await this.validateSplitBetween(
        expense.split_between === undefined && update && existing
          ? existing.split_between : expense.split_between,
        { payerId: splitPayerId });
      const data = { ...record };
      if (update) delete data.created_by;
      const queued = await this.sendOrQueue({ kind: 'expenses', op: update ? 'update' : 'add', id: record.id, data }, async () => {
        const { error } = await this.writeWithPayerId(data, (values) => update
          ? client.from('household_expenses').update({ ...values, updated_at: new Date().toISOString() })
            .eq('id', record.id).eq('household_id', household_id)
          : client.from('household_expenses').insert(values));
        if (error) throw new Error(`Could not ${update ? 'update' : 'save'} expense: ${error.message}`);
      });
      await this.rememberExpenseCategory(record.category);
      if (!update) await this.addHistorySafe(`${this.currentPersonName} added household expense: ${record.description}`);
      return { ...record, pending: queued };
    },

    async deleteExpense(id) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Sign in to delete an expense.');
      const household_id = await this.requireHousehold();
      const existing = await this.readOwnRow('household_expenses', id, household_id);
      if (existing && !this.isOwnRecord(existing)) throw new Error('You can only delete your own expenses.');
      const { data, error } = await client.from('household_expenses').delete()
        .eq('id', id).eq('household_id', household_id).select('id');
      if (error) throw new Error(`Could not delete expense: ${error.message}`);
      if (!data?.length) throw new Error('Expense was not deleted. Refresh and try again.');
      return true;
    },

    // Returns null when the optional recurring schema has not been applied yet.
    async listRecurring() {
      const household_id = await this.requireHousehold();
      try {
        return await this.withQueued('recurring', 'recurring', async () => {
          const { data, error } = await window.supabaseClient.from('recurring_expenses').select('*')
            .eq('household_id', household_id).order('next_due', { ascending: true });
          if (error) {
            if (['42P01', 'PGRST205', '42501'].includes(error.code)) throw Object.assign(new Error(error.message), { code: error.code });
            throw new Error(`Could not load regular bills: ${error.message}`);
          }
          return (data || []).map(decodeInst);
        });
      } catch (error) {
        if (['42P01', 'PGRST205', '42501'].includes(error.code)) return null;
        throw error;
      }
    },

    async addRecurring(item) {
      const household_id = await this.requireHousehold();
      const frequency = ['daily','weekly','fortnightly','monthly','quarterly','yearly'].includes(item.billing_cycle) ? item.billing_cycle : 'monthly';
      const record = {
        id: uuid(), household_id, created_by: this.currentUser.id,
        description: String(item.description || '').trim(),
        category: String(item.category || 'Rent & bills').trim(),
        amount: Math.round(Number(item.amount) * 100) / 100,
        paid_by: this.currentPersonName,
        paid_by_id: this.currentUser.id,
        split_between: await this.validateSplitBetween(item.split_between),
        day_of_month: Number(String(item.anchor_date || item.next_due).slice(8, 10)),
        anchor_date: item.anchor_date || item.next_due, next_due: item.next_due, billing_cycle: frequency, is_active: true,
        amount_type: item.amount_type === 'variable' ? 'variable' : 'fixed',
        kind: item.kind === 'installment' ? 'installment' : 'bill',
        total_amount: item.kind === 'installment' ? Math.round(Number(item.total_amount) * 100) / 100 : null,
        payments_total: item.kind === 'installment' ? Math.max(1, Math.floor(Number(item.payments_total) || 0)) : null,
        payments_made: item.kind === 'installment' ? Math.max(0, Math.floor(Number(item.payments_made) || 0)) : 0,
        owner_id: null, covered_amount: Math.max(0, Number(item.covered_amount) || 0)
      };
      if (!record.description || record.description.length > 180) throw new Error('Enter a description (up to 180 characters).');
      if (!record.category || record.category.length > 40) throw new Error('Enter a category (up to 40 characters).');
      if (!Number.isFinite(record.amount) || record.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!isRealDate(record.next_due) || !isRealDate(record.anchor_date)) throw new Error('Choose a valid next due date.');
      if (record.covered_amount > record.amount) throw new Error('The amount set aside cannot exceed the bill amount.');
      if (record.kind === 'installment') {
        if (!Number.isFinite(record.total_amount) || record.total_amount <= 0) throw new Error('Enter the total amount.');
        record.payments_total = Math.ceil(Math.round(record.total_amount * 100) / Math.round(record.amount * 100));
        if (record.payments_made >= record.payments_total) throw new Error('Payments already made must be less than the total payments.');
        record.amount_type = 'fixed';
      }
      const queued = await this.sendOrQueue({ kind: 'recurring', op: 'add', id: record.id, data: record }, async () => {
        const { error } = await this.writeWithPayerId(record, async (values) => {
          let result = await window.supabaseClient.from('recurring_expenses').insert(values);
          // Pre-migration databases: retry without new columns (installment
          // plan data is encoded into the description instead).
          if (result.error && ['PGRST204', '42703'].includes(result.error.code)) {
            result = await window.supabaseClient.from('recurring_expenses').insert(stripInstCols(values));
          }
          return result;
        });
        if (error?.code === '23505') throw new Error(DUPLICATE_BILL);
        if (error) throw new Error(`Could not save the regular bill: ${error.message}`);
      });
      await this.rememberExpenseCategory(record.category);
      if (!queued && record.next_due > localToday()) await this.remindDue(record, record.next_due);
      await this.addHistorySafe(`${this.currentPersonName} added ${record.kind === 'installment' ? 'an installment plan' : 'a regular bill'}: ${record.description}`);
      return { ...record, pending: queued };
    },

    async setRecurringActive(id, active) {
      const household_id = await this.requireHousehold();
      const { error } = await window.supabaseClient.from('recurring_expenses').update({ is_active: Boolean(active) })
        .eq('id', id).eq('household_id', household_id);
      if (error) throw new Error(`Could not update the regular bill: ${error.message}`);
    },

    async setRecurringCovered(id, amount, billAmount) {
      const household_id = await this.requireHousehold();
      const value = Math.max(0, Math.round(Number(amount) * 100) / 100);
      let maximum = Number(billAmount);
      if (!Number.isFinite(maximum)) {
        const { data: row, error: readError } = await window.supabaseClient.from('recurring_expenses')
          .select('amount').eq('id', id).eq('household_id', household_id).single();
        if (readError) throw new Error(readError.message);
        maximum = Number(row.amount);
      }
      if (value > maximum) throw new Error('The amount set aside cannot exceed the bill amount.');
      const queued = await this.sendOrQueue({ kind: 'recurring', op: 'cover', id, data: { covered_amount: value } }, async () => {
        const { error } = await window.supabaseClient.from('recurring_expenses').update({ covered_amount: value }).eq('id', id).eq('household_id', household_id);
        if (error) throw new Error(error.message);
      });
      return { queued, covered_amount: value };
    },

    // actualAmount lets a bill that varies each time record what was really paid;
    // omitted, the bill's usual amount is used. The queued payload shape is unchanged.
    async markRecurringPaid(item, actualAmount) {
      const household_id = await this.requireHousehold();
      if (!item?.id || !item.next_due || item.is_active === false) throw new Error('This regular bill is not active.');
      const info = window.Settle?.isInstallment?.(item) ? window.Settle.installmentInfo(item) : null;
      if (info?.complete) throw new Error('This installment plan is already finished.');
      const paidAmount = info ? info.nextAmountCents / 100
        : actualAmount === undefined || actualAmount === null || actualAmount === ''
        ? Math.round(Number(item.amount) * 100) / 100
        : Math.round(Number(actualAmount) * 100) / 100;
      if (!Number.isFinite(paidAmount) || paidAmount <= 0) throw new Error('Enter the amount you actually paid (greater than zero).');
      const next_due = window.Settle.nextRecurring(item.next_due, item.billing_cycle || 'monthly', item.day_of_month);
      const data = {
        household_id, created_by: this.currentUser.id, description: item.description, category: item.category || 'Rent & bills',
        amount: paidAmount, paid_by: this.currentPersonName,
        paid_by_id: this.currentUser.id,
        split_between: await this.validateSplitBetween(item.split_between), spent_on: item.next_due,
        notes: info ? `Installment ${info.paymentsMade + 1} of ${info.paymentsTotal}` : 'Regular bill marked paid',
        recurring_id: item.id, old_due: item.next_due, next_due,
        ...(info ? { installment: { description: item.description, total_cents: info.totalCents,
          payments_total: info.paymentsTotal, payments_made: info.paymentsMade + 1,
          complete: info.paymentsMade + 1 >= info.paymentsTotal } } : {})
      };
      data.recurring_id = item.id;
      const queued = await this.sendOrQueue({ kind: 'recurring', op: 'pay', id: item.id + ':' + item.next_due, data }, async () => this.sendQueued({ kind: 'recurring', op: 'pay', id: item.id, data }));
      if (!queued && !(info && info.paymentsMade + 1 >= info.paymentsTotal) && next_due > localToday()) {
        await this.remindDue({ ...item, amount: info ? Math.min(info.eachCents, info.remainingCents - info.nextAmountCents) / 100 : item.amount }, next_due);
      }
      await this.addHistorySafe(`${this.currentPersonName} marked ${item.description} paid`);
      return { queued, next_due, complete: Boolean(info && info.paymentsMade + 1 >= info.paymentsTotal) };
    },

    async deleteRecurring(id) {
      const household_id = await this.requireHousehold();
      const existing = await this.readOwnRow('recurring_expenses', id, household_id);
      if (existing && !this.isOwnRecord(existing)) throw new Error('You can only remove your own regular bills.');
      const { error } = await window.supabaseClient.from('recurring_expenses').delete().eq('id', id).eq('household_id', household_id);
      if (error) throw new Error(`Could not remove the regular bill: ${error.message}`);
    },

    // Edit a regular bill (amount, fixed/varies, how often, next due...).
    // Retries without amount_type on databases that do not have that column yet.
    async updateRecurring(id, item = {}) {
      const household_id = await this.requireHousehold();
      if (!id) throw new Error('That regular bill could not be found. Refresh and try again.');
      const existing = await this.readOwnRow('recurring_expenses', id, household_id);
      if (existing && !this.isOwnRecord(existing)) throw new Error('You can only edit your own regular bills.');
      const patch = {};
      if (item.description !== undefined) patch.description = String(item.description || '').trim();
      if (item.category !== undefined) patch.category = String(item.category || '').trim();
      if (item.amount !== undefined) patch.amount = Math.round(Number(item.amount) * 100) / 100;
      if (item.amount_type !== undefined) patch.amount_type = item.amount_type === 'variable' ? 'variable' : 'fixed';
      if (item.billing_cycle !== undefined) {
        patch.billing_cycle = ['daily','weekly','fortnightly','monthly','quarterly','yearly'].includes(item.billing_cycle) ? item.billing_cycle : 'monthly';
      }
      if (item.next_due !== undefined) {
        patch.next_due = item.next_due;
        patch.anchor_date = item.anchor_date || item.next_due;
        patch.day_of_month = Number(String(patch.anchor_date).slice(8, 10));
      }
      // Who paid is locked: edits never change the payer.
      if (item.split_between !== undefined) patch.split_between = await this.validateSplitBetween(item.split_between, { payerId: existing?.paid_by_id || this.currentUser.id });
      if (item.kind !== undefined) patch.kind = item.kind === 'installment' ? 'installment' : 'bill';
      if (item.total_amount !== undefined) patch.total_amount = item.total_amount === null ? null : Math.round(Number(item.total_amount) * 100) / 100;
      if (item.payments_made !== undefined) patch.payments_made = Math.max(0, Math.floor(Number(item.payments_made) || 0));
      if (patch.kind === 'installment') {
        const each = patch.amount ?? Number(item.amount);
        if (!Number.isFinite(patch.total_amount) || patch.total_amount <= 0) throw new Error('Enter the total amount.');
        patch.payments_total = Math.ceil(Math.round(patch.total_amount * 100) / Math.round(each * 100));
        if ((patch.payments_made || 0) >= patch.payments_total) throw new Error('Payments already made must be less than the total payments.');
        patch.amount_type = 'fixed'; patch.is_active = true;
      }
      if (patch.description !== undefined && (!patch.description || patch.description.length > 180)) throw new Error('Enter a description (up to 180 characters).');
      if (patch.category !== undefined && (!patch.category || patch.category.length > 40)) throw new Error('Enter a category (up to 40 characters).');
      if (patch.amount !== undefined && (!Number.isFinite(patch.amount) || patch.amount <= 0)) throw new Error('Enter an amount greater than zero.');
      if (patch.next_due !== undefined && (!isRealDate(patch.next_due) || !isRealDate(patch.anchor_date))) throw new Error('Choose a valid next due date.');
      if (!Object.keys(patch).length) return { id };
      const apply = async (values) => window.supabaseClient.from('recurring_expenses')
        .update(values).eq('id', id).eq('household_id', household_id).select('id');
      const { data, error } = await this.writeWithPayerId(patch, async (values) => {
        let result = await apply(values);
        if (result.error && ['PGRST204', '42703'].includes(result.error.code)) {
          result = await apply(stripInstCols(values));
        }
        return result;
      });
      if (error) {
        if (['42P01', 'PGRST205', '42501'].includes(error.code)) throw new Error('Regular bills are not set up in the database yet.');
        if (error.code === '23505') throw new Error(DUPLICATE_BILL);
        throw new Error(`Could not update the regular bill: ${error.message}`);
      }
      if (!data?.length) throw new Error('That regular bill was not updated. Refresh and try again.');
      if (patch.category) await this.rememberExpenseCategory(patch.category);
      return { id, ...patch };
    },

    // Money lent to friends/family. Returns null when the loans tables have not
    // been applied yet, so the section can hide instead of erroring.
    async listLoans() {
      const household_id = await this.requireHousehold();
      const missing = code => ['42P01', 'PGRST205', '42501', 'PGRST204', '42703'].includes(code);
      const { data, error } = await window.supabaseClient.from('household_loans').select('*')
        .eq('household_id', household_id).order('lent_on', { ascending: false }).order('created_at', { ascending: false });
      if (error) {
        if (missing(error.code)) return null;
        throw new Error(`Could not load money lent: ${error.message}`);
      }
      const loans = data || [];
      let repayments = [];
      if (loans.length) {
        const { data: paid, error: paidError } = await window.supabaseClient.from('household_loan_repayments').select('*')
          .eq('household_id', household_id).order('paid_on', { ascending: true }).order('created_at', { ascending: true });
        if (paidError && !missing(paidError.code)) throw new Error(`Could not load repayments: ${paidError.message}`);
        repayments = paid || [];
      }
      const cents = value => Math.round((Number(value) || 0) * 100);
      return loans.map(loan => {
        const mine = repayments.filter(r => r.loan_id === loan.id);
        const repaidCents = mine.reduce((sum, r) => sum + cents(r.amount), 0);
        return {
          ...loan,
          repayments: mine,
          repaid_amount: repaidCents / 100,
          remaining_amount: Math.max(0, cents(loan.amount) - repaidCents) / 100
        };
      });
    },

    async addLoan(item = {}) {
      const household_id = await this.requireHousehold();
      const record = {
        id: uuid(), household_id, created_by: this.currentUser.id,
        borrower_name: String(item.borrower_name || '').trim(),
        relationship: item.relationship === 'family' ? 'family' : 'friend',
        amount: Math.round(Number(item.amount) * 100) / 100,
        lent_on: item.lent_on || localToday(),
        due_on: item.due_on || null,
        privacy_scope: item.privacy_scope === 'private' ? 'private' : 'household'
      };
      if (!record.borrower_name || record.borrower_name.length > 80) throw new Error('Enter who borrowed it (up to 80 characters).');
      if (!Number.isFinite(record.amount) || record.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!isRealDate(record.lent_on)) throw new Error('Choose a valid date you lent it.');
      if (record.due_on && (!isRealDate(record.due_on) || record.due_on < record.lent_on)) {
        throw new Error('The date it is due back cannot be before the date you lent it.');
      }
      const { error } = await window.supabaseClient.from('household_loans').insert(record);
      if (error) {
        if (['42P01', 'PGRST205', '42501', 'PGRST204', '42703'].includes(error.code)) throw new Error('Money lent is not set up in the database yet.');
        throw new Error(`Could not save that loan: ${error.message}`);
      }
      await this.addHistorySafe(`${this.currentPersonName} lent money to ${record.borrower_name}`);
      return { ...record, repayments: [], repaid_amount: 0, remaining_amount: record.amount };
    },

    // Edit a recorded loan in place (same row, no duplicate). Amount may not
    // drop below what has already been repaid.
    async updateLoan(loan, item = {}) {
      const household_id = await this.requireHousehold();
      const loanId = typeof loan === 'string' ? loan : loan?.id;
      if (!loanId) throw new Error('That loan could not be found. Refresh and try again.');
      const repaid = Math.round((Number(loan?.repaid_amount) || 0) * 100) / 100;
      const patch = {
        borrower_name: String(item.borrower_name || '').trim(),
        relationship: item.relationship === 'family' ? 'family' : 'friend',
        amount: Math.round(Number(item.amount) * 100) / 100,
        lent_on: item.lent_on || localToday(),
        due_on: item.due_on || null,
        privacy_scope: item.privacy_scope === 'private' ? 'private' : 'household',
        updated_at: new Date().toISOString()
      };
      if (!patch.borrower_name || patch.borrower_name.length > 80) throw new Error('Enter who borrowed it (up to 80 characters).');
      if (!Number.isFinite(patch.amount) || patch.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (patch.amount < repaid) throw new Error(`Amount cannot be less than the ${repaid.toFixed(2)} already repaid.`);
      if (!isRealDate(patch.lent_on)) throw new Error('Choose a valid date you lent it.');
      if (patch.due_on && (!isRealDate(patch.due_on) || patch.due_on < patch.lent_on)) {
        throw new Error('The date it is due back cannot be before the date you lent it.');
      }
      if (loan?.created_by && String(loan.created_by) !== String(this.currentUser?.id)) {
        throw new Error('Only the person who recorded this loan can edit it.');
      }
      // Raising the amount above what was repaid reopens a recovered loan.
      if (patch.amount > repaid) patch.recovered_at = null;
      const { data, error } = await window.supabaseClient.from('household_loans')
        .update(patch).eq('id', loanId).eq('household_id', household_id).select('id');
      if (error) {
        if (['42P01', 'PGRST205', '42501', 'PGRST204', '42703'].includes(error.code)) throw new Error('Money lent is not set up in the database yet.');
        throw new Error(`Could not update that loan: ${error.message}`);
      }
      if (!data?.length) throw new Error('Only the person who recorded this loan can edit it.');
      return { id: loanId, ...patch };
    },

    async deleteLoan(loan) {
      const household_id = await this.requireHousehold();
      const loanId = typeof loan === 'string' ? loan : loan?.id;
      if (!loanId) throw new Error('That loan could not be found. Refresh and try again.');
      // One transaction in the database, so a failed loan delete can never
      // leave the loan behind with its repayments already gone. Only a
      // missing function (migration not applied yet) falls back to the old
      // two-step path; any other error fails closed.
      const { data: deleted, error: rpcError } = await window.supabaseClient
        .rpc('delete_loan_atomic', { p_loan_id: loanId, p_household_id: household_id });
      if (!rpcError) {
        if (!deleted) throw new Error('Only the person who recorded this loan can delete it.');
        return { id: loanId, deleted: true };
      }
      const rpcMissing = ['PGRST202', '42883'].includes(rpcError.code)
        || (/delete_loan_atomic/.test(rpcError.message || '')
          && /(does not exist|schema cache|could not find)/i.test(rpcError.message || ''));
      if (!rpcMissing) throw new Error(`Could not delete that loan: ${rpcError.message}`);
      // Repayments first (FK may not cascade), then the loan itself.
      const { error: repayError } = await window.supabaseClient.from('household_loan_repayments')
        .delete().eq('loan_id', loanId).eq('household_id', household_id);
      if (repayError && !['42P01', 'PGRST205'].includes(repayError.code)) {
        throw new Error(`Could not delete that loan: ${repayError.message}`);
      }
      const { data, error } = await window.supabaseClient.from('household_loans')
        .delete().eq('id', loanId).eq('household_id', household_id).select('id');
      if (error) throw new Error(`Could not delete that loan: ${error.message}`);
      if (!data?.length) throw new Error('Only the person who recorded this loan can delete it.');
      return { id: loanId, deleted: true };
    },

    async addLoanRepayment(loan, amount, paidOn) {
      const household_id = await this.requireHousehold();
      if (loan?.created_by && String(loan.created_by) !== String(this.currentUser?.id)) {
        throw new Error('Only the person who recorded this loan can record repayments.');
      }
      const loanId = typeof loan === 'string' ? loan : loan?.id;
      if (!loanId) throw new Error('That loan could not be found. Refresh and try again.');
      const value = Math.round(Number(amount) * 100) / 100;
      if (!Number.isFinite(value) || value <= 0) throw new Error('Enter a repayment amount greater than zero.');
      const owing = Number(loan?.remaining_amount);
      if (Number.isFinite(owing) && value > Math.round(owing * 100) / 100) throw new Error('That is more than is still owing on this loan.');
      const record = {
        id: uuid(), household_id, loan_id: loanId, created_by: this.currentUser.id,
        amount: value, paid_on: paidOn || localToday(), idempotency_key: uuid()
      };
      if (!isRealDate(record.paid_on)) throw new Error('Choose a valid repayment date.');
      const { error } = await window.supabaseClient.from('household_loan_repayments').insert(record);
      if (error) {
        if (['42P01', 'PGRST205', '42501', 'PGRST204', '42703'].includes(error.code)) throw new Error('Money lent is not set up in the database yet.');
        throw new Error(`Could not record that repayment: ${error.message}`);
      }
      return record;
    },

    // Mark a loan fully back: record whatever is still owing as a repayment
    // (the database then stamps recovered_at), or stamp it directly when the
    // repayments already cover the full amount.
    async markLoanRecovered(loan) {
      const household_id = await this.requireHousehold();
      if (!loan?.id) throw new Error('That loan could not be found. Refresh and try again.');
      let remaining = Number(loan.remaining_amount);
      if (!Number.isFinite(remaining)) {
        const { data, error } = await window.supabaseClient.from('household_loan_repayments')
          .select('amount').eq('household_id', household_id).eq('loan_id', loan.id);
        if (error && !['42P01', 'PGRST205', '42501'].includes(error.code)) throw new Error(`Could not check repayments: ${error.message}`);
        const repaid = (data || []).reduce((sum, r) => sum + Math.round((Number(r.amount) || 0) * 100), 0);
        remaining = Math.max(0, Math.round((Number(loan.amount) || 0) * 100) - repaid) / 100;
      }
      if (remaining > 0) return this.addLoanRepayment(loan, remaining);
      const { data, error } = await window.supabaseClient.from('household_loans')
        .update({ recovered_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', loan.id).eq('household_id', household_id).select('id');
      if (error) {
        if (['42P01', 'PGRST205', '42501', 'PGRST204', '42703'].includes(error.code)) throw new Error('Money lent is not set up in the database yet.');
        throw new Error(`Could not mark that as recovered: ${error.message}`);
      }
      if (!data?.length) throw new Error('Only the person who recorded this loan can mark it recovered. Record a repayment instead.');
      return { id: loan.id, recovered: true };
    },

    async remindDue(item, date) {
      try {
        const title = `${item.description} is due`, at = new Date(`${date}T09:00:00`).getTime();
        const existing = await this.listReminders().catch(() => []);
        if ((existing || []).some(r => r.title === title && new Date(r.remind_at).getTime() === at)) return;
        await this.saveReminder({ title: `${item.description} is due`, description: window.Region.money(item.amount), remind_at: `${date}T09:00:00`, person: 'both' });
      } catch (error) { console.warn('Could not create the due-date reminder:', error); }
    },


    // Records that one member paid another. Once nobody owes anything, shared items are marked settled.
    async recordSettlement({ from, to, cents }) {
      const household_id = await this.requireHousehold();
      const name = id => String(this.members.find(m => m.user_id === id)?.display_name || '').trim();
      if (!name(from) || !name(to) || from === to || !Number.isInteger(cents) || cents <= 0) throw new Error('That balance has changed. Refresh and try again.');
      if (String(from) !== String(this.currentUser?.id)) throw new Error('Only the person who paid can record this payment.');
      const client = window.supabaseClient;
      const { error } = await this.writeWithPayerId({
        household_id, created_by: this.currentUser.id, description: `${name(from)} paid ${name(to)}`, category: 'Settlement',
        amount: cents / 100, paid_by: name(from), paid_by_id: from, split_between: [to], is_settlement: true, spent_on: localToday(), notes: ''
      }, (values) => client.from('household_expenses').insert(values));
      if (error) throw new Error(`Could not record the payment: ${error.message}`);
      const rows = await this.listExpenses();
      if (!window.Settle.transfers(window.Settle.balances(rows, this.members)).length) {
        const { error: markError } = await client.from('household_expenses').update({ settled_at: new Date().toISOString() })
          .eq('household_id', household_id).not('split_between', 'is', null).is('settled_at', null);
        if (markError) console.warn('Could not mark items as settled:', markError.message);
      }
      await this.addHistorySafe(`${name(from)} paid ${name(to)} ${window.Region.money(cents / 100)}`);
    },

    // null = not available yet (database update not applied); otherwise whether the briefing is on.
    async getBriefingEnabled() {
      if (!window.supabaseClient || !this.currentUser?.id) return null;
      const { data, error } = await window.supabaseClient.from('weekly_briefing_optouts').select('user_id').eq('user_id', this.currentUser.id);
      return error ? null : !data?.length;
    },

    async setBriefingEnabled(enabled) {
      if (!window.supabaseClient || !this.currentUser?.id) throw new Error('Please sign in again.');
      const table = window.supabaseClient.from('weekly_briefing_optouts');
      const { error } = enabled ? await table.delete().eq('user_id', this.currentUser.id) : await table.insert({ user_id: this.currentUser.id });
      if (error && error.code !== '23505') throw new Error(`Could not save that choice: ${error.message}`);
    },

    async listHistory() {
      const client = window.supabaseClient;
      const local = readLocalArray('history');
      this.lastHistorySyncError = '';
      if (!client) return local;
      try {
        const { data, error } = await client
          .from('shift_history')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(300);
        if (error) throw error;
        writeLocal('history', data || []);
        return data || [];
      } catch (error) {
        this.lastHistorySyncError = error?.message || 'Could not sync activity history.';
        console.warn('Supabase history sync failed; showing cached history:', error);
        return local;
      }
    },

    async addHistorySafe(message) {
      try { await this.addHistory(message); } catch (err) { console.warn('History entry could not be saved:', err); }
    },

    // Rename one label (company / event title) across all of the signed-in person's own entries of one type.
    // RLS and the explicit owner filter mean other household members' entries are never touched.
    async renameLabel(entryType, oldName, newName) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected.');
      const household_id = await this.requireHousehold();
      const type = entryType || 'Shift';
      const oldClean = String(oldName || '').trim(), newClean = String(newName || '').trim();
      if (!newClean) throw new Error('Enter a name first.');
      if (newClean.length > 80) throw new Error('Keep the name under 80 characters.');
      if (oldClean === newClean) return { updated: 0 };
      const oldKey = oldClean.toLowerCase(), newKey = newClean.toLowerCase();
      const all = await this.listShifts();
      const mine = all.filter(s => s.owner_id === this.currentUser.id && (s.entry_type || 'Shift') === type && String(s.company || '').trim().toLowerCase() === oldKey);
      if (!mine.length) throw new Error('No entries of yours use that name any more. Refresh and try again.');
      const patch = { company: newClean };
      if (type === 'Shift') {
        const existingColor = this.getSavedColorForCompany(newClean, all.filter(s => !mine.some(m => m.id === s.id)));
        if (existingColor) patch.color = existingColor;
      }
      const { data, error } = await client.from('shifts').update(patch)
        .in('id', mine.map(s => s.id)).eq('owner_id', this.currentUser.id).eq('household_id', household_id).select();
      if (error) throw new Error(error.message || 'Could not rename the label.');
      const updated = data || [];
      const byId = new Map(updated.map(r => [r.id, r]));
      writeLocal('shifts', readLocalArray('shifts').map(s => byId.get(s.id) || s));

      // Pay rates, colours and pay cycles are keyed by company name: carry them across so nothing is lost.
      if (type === 'Shift' && oldKey !== newKey) {
        const stillUsed = (await this.listShifts()).some(s => (s.entry_type || 'Shift') === 'Shift' && String(s.company || '').trim().toLowerCase() === oldKey);
        const rates = this.getPayRates();
        if (rates[oldKey] !== undefined) {
          let changed = false;
          if (rates[newKey] === undefined) { rates[newKey] = rates[oldKey]; changed = true; }
          if (!stillUsed) { delete rates[oldKey]; changed = true; }
          if (changed) await this.syncSetting('pay_rates', rates);
        }
        const colors = this.getCompanyColors();
        if (colors[oldKey]) {
          if (!colors[newKey]) colors[newKey] = colors[oldKey];
          if (!stillUsed) delete colors[oldKey];
          writeLocal('company_colors', colors);
        }
        const schedules = this.getPaySchedules();
        const myKeyOld = `${String(this.currentPersonName).trim().toLowerCase()}|${oldKey}`;
        const myKeyNew = `${String(this.currentPersonName).trim().toLowerCase()}|${newKey}`;
        if (schedules[myKeyOld]) {
          if (!schedules[myKeyNew]) schedules[myKeyNew] = { ...schedules[myKeyOld], company: newClean };
          delete schedules[myKeyOld];
          await this.syncSetting('pay_schedules', schedules);
        }
      }
      await this.addHistorySafe(`${this.currentPersonName} renamed ${type.toLowerCase()} label "${oldClean}" to "${newClean}" (${updated.length} ${updated.length === 1 ? 'entry' : 'entries'})`);
      return { updated: updated.length };
    },

    async addHistory(message) {
      const client = window.supabaseClient;
      if (!client) return;
      const household_id = await this.requireHousehold();
      const entry = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        household_id,
        message,
        created_at: new Date().toISOString()
      };
      const { data, error } = await client.from('shift_history').insert(entry).select().single();
      if (error) throw new Error(error.message || 'Could not save household history.');
      const local = readLocalArray('history');
      writeLocal('history', [data || entry, ...local].slice(0, 100));
    }
  };

  // v228 perf: in-flight dedupe + 15s TTL for list reads. One Show/Hide
  // tap used to fire listShifts x4 and most other lists x2 with no
  // coalescing. Any write (or a realtime household:changed) busts it,
  // so a render right after saving never sees stale rows.
  (() => {
    const cache = new Map(); // name -> {at, promise}
    const LISTS = ['listIncome','listSignupRequests','listHouseholdChatMessages','listHouseholdMembers',
      'listHouseholdChatMembers','listReminders','listShifts','listShopping','listExpenses',
      'listExpenseCategories','listRecurring','listLoans','listHistory'];
    const bust = () => cache.clear();
    window.addEventListener?.('household:changed', bust);
    for (const name of LISTS) {
      const orig = window.DB[name]?.bind(window.DB);
      if (!orig) continue;
      window.DB[name] = (...args) => {
        const hit = cache.get(name);
        if (hit && Date.now() - hit.at < 15000) return hit.promise;
        const promise = Promise.race([Promise.resolve().then(() => orig(...args)), new Promise((_,rej)=>{const t=globalThis.setTimeout; if(t) t(()=>rej(new Error('Loading timed out — tap Try again')),8000);})]);
        cache.set(name, { at: Date.now(), promise });
        promise.catch(() => { if (cache.get(name)?.promise === promise) cache.delete(name); });
        return promise;
      };
    }
    const WRITE = /^(add|save|delete|update|toggle|mark|set|record|import|rename|create|review|send|sync|flush|remember|sign|load|ownerCall|remind)/;
    for (const name of Object.keys(window.DB)) {
      if (LISTS.includes(name) || !WRITE.test(name) || typeof window.DB[name] !== 'function') continue;
      const orig = window.DB[name].bind(window.DB);
      window.DB[name] = (...args) => { bust();
        window.dispatchEvent?.(new CustomEvent('db:write'));
        const out = orig(...args);
        const settle=()=>{bust();window.dispatchEvent?.(new CustomEvent('db:write'));}; if (out?.then) out.then(settle,settle); return out; };
    }
    window.DB.__bustListCache = bust;
  })();
})();
