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

  // Keeps the code and HTTP status so the offline queue can tell temporary failures from refusals.
  const writeError = (error, status) => Object.assign(new Error(error.message), { code: error.code, status });
  function uuid() { return globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => { const r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); }); }

  // Dates follow the device's calendar day, not UTC (which is "yesterday" on Australian mornings).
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
      return color && !this.colorOwner(color, entry?.person) ? color : this.memberColor(entry?.person);
    },

    get memberColors() { return MEMBER_COLORS; },

    async deleteAccount(password, confirmation) {
      if (confirmation !== 'DELETE') throw new Error('Type DELETE to confirm.');
      const client = window.supabaseClient;
      let { error } = await client.functions.invoke('delete-account', { body: { password, confirm: confirmation } });
      if (error?.context?.status === 404) {
        // The function is not deployed yet: the database routine does the same job.
        ({ error } = await client.rpc('delete_my_account', { p_password: password }));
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
          rows.push(...(data || []).map(({ household_id: _h, owner_id: _o, created_by: _c, ...row }) => row));
          if (!data || data.length < 1000) return rows;
        }
      };
      const [shifts, expenses, shopping, reminders] = await Promise.all(['shifts', 'household_expenses', 'shopping_items', 'reminders'].map(readAll));
      // These financial ledgers are part of the deployed schema; fail rather than
      // silently produce an incomplete financial export.
      const [recurring, loans, loan_repayments] = await Promise.all([
        readAll('recurring_expenses'), readAll('household_loans'), readAll('household_loan_repayments')
      ]);
      await this.loadMembers();
      const colors = this.getCompanyColors();
      const names = [...new Set([...Object.keys(colors), ...shifts.map((s) => String(s.company || '').trim().toLowerCase())])].filter(Boolean).sort();
      return {
        exported_at: new Date().toISOString(),
        members: this.members.map((m) => ({ id: m.user_id, name: m.display_name, role: m.role, colour: MEMBER_COLORS[m.color_index] || null })),
        labels: names.map((name) => ({ name, colour: colors[name] || null })),
        shifts, expenses, recurring_expenses: recurring, loans, loan_repayments, shopping, reminders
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
      ({data:created,error:createError}=await client.from('households').insert({name:String(householdName||'My household').trim(),created_by:userId}).select('id').single());
      if(createError && /created_by|column/i.test(createError.message||'')) ({data:created,error:createError}=await client.from('households').insert({name:String(householdName||'My household').trim()}).select('id').single());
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

    getPaySchedules() { return readLocal('pay_schedules', {}); },
    async setPaySchedule(person,company,frequency,anchorDate) {
      const key=`${String(person||'').trim().toLowerCase()}|${String(company||'').trim().toLowerCase()}`;
      if(!key.includes('|') || !company) throw new Error('Choose a company first.');
      if(!['daily','weekly','fortnightly','monthly'].includes(frequency)) throw new Error('Choose a valid pay frequency.');
      const map=this.getPaySchedules(); map[key]={person,company,frequency,anchorDate:anchorDate||localToday()};
      await this.syncSetting('pay_schedules',map); return map[key];
    },

    getCompanyColors() {
      return readLocal('company_colors', {});
    },

    setCompanyColor(company, color) {
      if (!company || !color) return;
      const map = this.getCompanyColors();
      map[company.trim().toLowerCase()] = color;
      writeLocal('company_colors', map);
    },

    getSavedColorForCompany(company, shiftsList = []) {
      const key = (company || '').trim().toLowerCase();
      if (!key) return null;
      const localMap = this.getCompanyColors();
      if (localMap[key]) return localMap[key];
      const match = shiftsList.find(
        (s) => (s.company || '').trim().toLowerCase() === key && s.color
      );
      return match ? match.color : null;
    },

    getPayRates() {
      return readLocal('pay_rates', {});
    },

    getRateForCompany(company, dayType = 'weekday') {
      const key = (company || '').trim().toLowerCase();
      if (!key) return 0;
      const entry = this.getPayRates()[key];
      if (!entry) return 0;
      if (typeof entry === 'number') return entry;
      const val = Number(entry[dayType] ?? entry.weekday ?? 0);
      return Number.isFinite(val) ? val : 0;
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
      writeLocal(key, value);
      const client = window.supabaseClient;
      if (!client) return;
      const household_id = await this.requireHousehold();
      const { error } = await client.from('app_settings').upsert({
        household_id, key, value, updated_at: new Date().toISOString()
      }, { onConflict: 'household_id,key' });
      if (error) throw new Error(`Could not sync ${key}: ${error.message}`);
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

    getTaxPercent() {
      const val = Number(readLocal('tax_percent', 0));
      return Number.isFinite(val) ? Math.min(100, Math.max(0, val)) : 0;
    },

    async setTaxPercent(pct) {
      const val = Math.min(100, Math.max(0, Number(pct) || 0));
      await this.syncSetting('tax_percent', val);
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
      if(status==='pending' || status==='rejected') {
        await window.supabaseClient.auth.signOut({ scope: 'local' });
        this.currentUser=null; this.currentHouseholdId=null;
        throw new Error(status==='pending'?'Your account is awaiting admin approval. You will be able to sign in after it is approved.':'Your account request was not approved. Please contact the app administrator.');
      }
    },

    async getSession() {
      const client = window.supabaseClient;
      if (!client) return null;
      const { data } = await client.auth.getSession();
      const session = data?.session || null;
      this.currentUser = session?.user || null;
      this.currentPersonName = resolvePersonName(this.currentUser);
      this.currentHouseholdId = null;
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
      const client = window.supabaseClient;
      if (client) {
        try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
      }
      this.unsubscribeRealtime();
      this.unsubscribeHouseholdChat();
      this.currentUser = null;
      this.currentHouseholdId = null;
      this.currentHouseholdMemberCount = 1;
      this.members = [];
      // Remove the session and every cached copy of household data (pay rates, shifts, chat) from this
      // device so the next person to use it cannot read it.
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith('sb-') || k.includes('supabase') || k.startsWith('couple_pwa_'))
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
        const tables = { shifts: 'shifts', shopping_items: 'shopping', household_expenses: 'expenses', recurring_expenses: 'recurring', household_loans: 'loans', household_loan_repayments: 'loans', shift_history: 'history', app_settings: 'settings', reminders: 'reminders' };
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

    async failedWrites() {
      try { return (await this.offlineQueue()?.failures?.(this.queueOwner())) || []; } catch (_) { return []; }
    },

    async retryFailedWrites() {
      await this.offlineQueue()?.retry(this.queueOwner());
      return this.flushQueue();
    },

    async discardFailedWrites() {
      await this.offlineQueue()?.discard(this.queueOwner());
      await this.announcePending();
    },

    async announcePending() {
      const failed = await this.failedWrites();
      window.dispatchEvent(new CustomEvent('sync:pending', { detail: { count: await this.pendingCount(), failed: failed.length, reason: failed[0]?.dead?.message || '' } }));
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

    async sendQueued({ kind, op, id, data, correlationId }) {
      if (kind === 'expenses') {
        const rows = window.supabaseClient.from('household_expenses');
        if (op === 'add') {
          const { error, status } = await rows.insert(data);
          if (error && error.code !== '23505') throw writeError(error, status);
        } else if (op === 'update') {
          const { data: changed, error, status } = await rows.update({ ...data, updated_at: new Date().toISOString() })
            .eq('id', id).eq('household_id', this.currentHouseholdId).select('id');
          if (error || (changed && !changed.length)) {
            const failure = error ? writeError(error, status) : new Error('That expense no longer exists, so the edit was not saved.');
            // A transient transport failure must remain retryable. Compensate only
            // permanent server rejection; otherwise a later successful retry could
            // be followed by a stale queued delete of the recurring row.
            if (correlationId && !window.OfflineQueue?.isNetworkError?.(failure) && !window.OfflineQueue?.isTransientError?.(failure)) {
              await this.rollbackExpenseConversion(correlationId);
              failure.discard = true;
            }
            throw failure;
          }
        }
        return;
      }
      if (kind === 'categories') {
        const { error, status } = await window.supabaseClient.from('household_expense_categories')
          .upsert(data, { onConflict: 'household_id,category_key' });
        if (error) throw writeError(error, status);
        return;
      }
      if (kind === 'recurring') {
        const rows = window.supabaseClient.from('recurring_expenses');
        if (op === 'add') {
          const { error, status } = await rows.insert(data);
          if (error && error.code !== '23505') throw writeError(error, status);
        } else if (op === 'delete') {
          const { error, status } = await rows.delete().eq('id', id).eq('household_id', this.currentHouseholdId);
          if (error) throw writeError(error, status);
        } else if (op === 'cover') {
          const { error, status } = await rows.update({ covered_amount: data.covered_amount }).eq('id', id).eq('household_id', this.currentHouseholdId);
          if (error) throw writeError(error, status);
        } else if (op === 'pay') {
          const { old_due, next_due, ...expense } = data;
          const billId = data.recurring_id || id;
          const { error: insertError, status: insertStatus } = await window.supabaseClient.from('household_expenses').insert(expense);
          if (insertError && insertError.code !== '23505') throw writeError(insertError, insertStatus);
          const { data: updated, error, status } = await rows.update({ next_due, covered_amount: 0, last_paid_on: old_due })
            .eq('id', billId).eq('household_id', this.currentHouseholdId).eq('next_due', old_due).select('id');
          if (error) throw writeError(error, status);
          if (!updated?.length) {
            const { data: current, error: checkError } = await rows.select('next_due').eq('id', billId).eq('household_id', this.currentHouseholdId).single();
            if (checkError || current?.next_due !== next_due) throw new Error(checkError?.message || 'The due date changed. Refresh before marking paid.');
          }
        }
        return;
      }
      const table = kind === 'shopping' ? 'shopping_items' : 'reminders';
      const rows = window.supabaseClient.from(table);
      let error, status;
      if (op === 'add') ({ error, status } = await rows.insert(data));
      else if (op === 'toggle') ({ error, status } = await rows.update({ checked: data.checked }).eq('id', id).eq('household_id', this.currentHouseholdId));
      else ({ error, status } = await rows.delete().eq('id', id).eq('household_id', this.currentHouseholdId));
      if (error && !(op === 'add' && error.code === '23505')) throw writeError(error, status);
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
        rows = readLocal(cacheName, []);
      }
      const queue = this.offlineQueue();
      try { return queue ? await queue.overlay(this.queueOwner(), kind, rows) : rows; } catch (_) { return rows; }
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
      const requestedPerson = String(reminder.person || this.currentPersonName || '').trim();
      const for_person = ['both', 'all', 'everyone'].includes(requestedPerson.toLowerCase()) ? 'both' : requestedPerson;
      const record = {
        id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
        household_id,
        created_by: this.currentUser.id,
        title: String(reminder.title || '').trim(),
        description: String(reminder.description || ''),
        remind_at: new Date(reminder.remind_at).toISOString(),
        for_person,
        status: 'pending'
      };
      if (!record.title) throw new Error('Please enter a reminder title.');
      if (!record.for_person || record.for_person.length > 40) throw new Error('Choose a household member name (up to 40 characters) or Everyone.');
      record.for_person = await this.validateHouseholdPersonName(record.for_person, { allowBoth: true });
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
      await this.sendOrQueue({ kind: 'reminders', op: 'delete', id }, async () => {
        const { data, error } = await client.from('reminders').delete()
          .eq('id', id).eq('household_id', household_id).select('id');
        if (error) throw new Error(error.message || 'Could not delete the reminder.');
        if (!data?.length) throw new Error('Reminder was not deleted.');
      });
      writeLocal('reminders', readLocal('reminders', []).filter(item => item.id !== id));
      return true;
    },

    async markReminderNotified(id) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected.');
      const household_id = await this.requireHousehold();
      const { error } = await client.from('reminders')
        .update({ notified_at: new Date().toISOString() })
        .eq('id', id).eq('household_id', household_id).is('notified_at', null);
      if (error) throw new Error(error.message || 'Could not update reminder notification status.');
    },

    async listShifts() {
      const client = window.supabaseClient;
      const local = readLocal('shifts', []);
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
      const local = readLocal('shifts', []);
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
      const local = readLocal('shifts', []);
      writeLocal('shifts', local.map(s => s.id === id ? data : s));
      if (data.company && data.color && (data.entry_type || 'Shift') === 'Shift') this.setCompanyColor(data.company, data.color);
      await this.addHistorySafe(`${this.currentPersonName} updated ${data.company || data.label} on ${data.shift_date}`);
      return data;
    },

    async deleteShift(shift) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected.');
      if (!this.currentUser?.id || shift.owner_id !== this.currentUser.id) {
        throw new Error('You can only delete your own shifts.');
      }
      const household_id = await this.requireHousehold();
      const { data, error } = await client.from('shifts').delete()
        .eq('id', shift.id).eq('owner_id', this.currentUser.id)
        .eq('household_id', household_id).select('id');
      if (error) throw new Error(error.message || 'Could not delete the shift.');
      if (!data?.length) throw new Error('Shift was not deleted. You can only delete your own shifts.');
      writeLocal('shifts', readLocal('shifts', []).filter(s => s.id !== shift.id));
      await this.addHistorySafe(`${this.currentPersonName} deleted ${shift.company || shift.label} on ${shift.shift_date}`);
      return true;
    },

    async listShopping() {
      const client = window.supabaseClient;
      if (!client) return readLocal('shopping', []);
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
      const local = readLocal('shopping', []);
      const item = {
        household_id,
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        name: String(name || '').trim(),
        checked: false,
        created_at: new Date().toISOString()
      };
      if (!item.name) throw new Error('Enter a shopping item first.');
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
      const local = readLocal('shopping', []).map(item => item.id === id ? { ...item, checked: Boolean(checked) } : item);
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
      writeLocal('shopping', readLocal('shopping', []).filter(item => item.id !== id));
      if (!queued) await this.addHistorySafe(`${this.currentPersonName} deleted a shopping item`);
      return true;
    },

    async listExpenses() {
      const client = window.supabaseClient;
      if (!client) throw new Error('Sign in to view shared expenses.');
      const household_id = await this.requireHousehold();
      const rows = await this.withQueued('expenses', 'expenses', async () => {
        const { data, error } = await client.from('household_expenses').select('*')
          .eq('household_id', household_id).order('spent_on', { ascending: false }).order('created_at', { ascending: false });
        if (error) throw new Error(`Could not load expenses: ${error.message}`);
        return data || [];
      });
      // A queued recurring payment is also a pending expense until its two-step
      // insert/next_due update has synced successfully.
      let queued = [];
      try { queued = await this.offlineQueue()?.list(this.queueOwner()) || []; } catch (_) {}
      const pendingPaymentKeys = new Set(queued.filter(entry => entry.kind === 'recurring' && entry.op === 'pay')
        .map(entry => entry.data?.idempotency_key).filter(Boolean));
      const visibleRows = rows.map(row => pendingPaymentKeys.has(row.idempotency_key) ? { ...row, pending: true } : row);
      const pendingPayments = queued.filter(entry => entry.kind === 'recurring' && entry.op === 'pay')
        .filter(entry => !rows.some(row => row.idempotency_key && row.idempotency_key === entry.data?.idempotency_key))
        .map(entry => {
          const { old_due, next_due, ...expense } = entry.data || {};
          return { ...expense, id: 'pending-' + String(entry.id), pending: true, expense_type: 'fixed' };
        });
      return [...pendingPayments, ...visibleRows].sort((a,b) => String(b.spent_on||'').localeCompare(String(a.spent_on||'')));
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
        // Category memory is a convenience: failing here must not make a saved expense look unsaved.
        console.warn('Could not remember the expense category:', error.message);
        return false;
      }
    },

    async saveExpense(expense) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Sign in to save an expense.');
      const household_id = await this.requireHousehold();
      const record = {
        id: expense.id || expense.client_id || uuid(), household_id, created_by: this.currentUser.id,
        description: String(expense.description || '').trim(),
        category: String(expense.category || 'General').trim(),
        amount: Math.round(Number(expense.amount) * 100) / 100,
        paid_by: String(expense.paid_by || '').trim(),
        spent_on: expense.spent_on || localToday(),
        notes: String(expense.notes || '').trim(),
        expense_type: expense.expense_type === 'fixed' ? 'fixed' : 'variable',
        idempotency_key: expense.idempotency_key || (expense.id ? undefined : expense.client_id || uuid())
      };
      if (expense.recurring_id) record.recurring_id = expense.recurring_id;
      if (!record.description || record.description.length > 180) throw new Error('Enter a description (up to 180 characters).');
      if (!Number.isFinite(record.amount) || record.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!record.category || record.category.length > 40) throw new Error('Enter a category (up to 40 characters).');
      if (!record.paid_by || record.paid_by.length > 40) throw new Error('Choose a household member name (up to 40 characters) for who paid.');
      record.paid_by = await this.validateHouseholdPersonName(record.paid_by);
      if (expense.split_between) record.split_between = expense.split_between.length ? expense.split_between : null;
      const update = Boolean(expense.id);
      const data = { ...record };
      if (update) delete data.created_by;
      const queued = await this.sendOrQueue({ kind: 'expenses', op: update ? 'update' : 'add', id: record.id, idempotencyKey: update ? undefined : record.idempotency_key, correlationId: expense.conversion_id || undefined, data }, async () => {
        if (update) {
          const { data: changed, error } = await client.from('household_expenses').update({ ...data, updated_at: new Date().toISOString() })
            .eq('id', record.id).eq('household_id', household_id).select('id');
          if (error) throw new Error(`Could not update expense: ${error.message}`);
          if (changed && !changed.length) throw new Error('Expense was not updated. Refresh and try again.');
        } else {
          const { error } = await client.from('household_expenses').insert(record);
          // 23505: an earlier attempt with this same id already reached the server.
          if (error && error.code !== '23505') throw new Error(`Could not save expense: ${error.message}`);
        }
      });
      await this.rememberExpenseCategory(record.category);
      if (!update) await this.addHistorySafe(`${this.currentPersonName} added household expense: ${record.description}`);
      return { ...record, pending: queued };
    },

    async deleteExpense(id) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Sign in to delete an expense.');
      const household_id = await this.requireHousehold();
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
            throw new Error(`Could not load recurring expenses: ${error.message}`);
          }
          return data || [];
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
        id: item.id || uuid(), household_id, created_by: this.currentUser.id,
        description: String(item.description || '').trim(),
        category: String(item.category || 'Rent & bills').trim(),
        amount: Math.round(Number(item.amount) * 100) / 100,
        paid_by: await this.validateHouseholdPersonName(item.paid_by),
        split_between: item.split_between?.length ? item.split_between : null,
        day_of_month: Number(String(item.anchor_date || item.next_due).slice(8, 10)),
        anchor_date: item.anchor_date || item.next_due, next_due: item.next_due, billing_cycle: frequency, is_active: true,
        owner_id: item.owner_id || null, covered_amount: Math.max(0, Number(item.covered_amount) || 0),
        amount_type: item.amount_type === 'variable' ? 'variable' : 'fixed'
      };
      if (!record.description || record.description.length > 180) throw new Error('Enter a description (up to 180 characters).');
      if (!record.category || record.category.length > 40) throw new Error('Enter a category (up to 40 characters).');
      if (!Number.isFinite(record.amount) || record.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.next_due || '')) throw new Error('Choose the next due date.');
      if (record.covered_amount > record.amount) throw new Error('The amount set aside cannot exceed the bill amount.');
      const queued = await this.sendOrQueue({ kind: 'recurring', op: 'add', id: record.id, correlationId: item.conversion_id || undefined, data: record }, async () => {
        const { error } = await window.supabaseClient.from('recurring_expenses').insert(record);
        if (error) {
          if (error.code === '23505') {
            const { data: existing, error: lookupError } = await window.supabaseClient.from('recurring_expenses').select('id,household_id,created_by,description,amount,anchor_date,next_due,billing_cycle').eq('id', record.id).eq('household_id', household_id).maybeSingle();
            if (!lookupError && existing && existing.created_by === record.created_by && existing.description === record.description && Number(existing.amount) === Number(record.amount) && existing.anchor_date === record.anchor_date && existing.billing_cycle === record.billing_cycle) return;
          }
          throw new Error(`Could not save the recurring expense: ${error.message}`);
        }
      });
      await this.rememberExpenseCategory(record.category);
      if (!item.conversion_id && !queued && record.next_due > localToday()) await this.remindDue(record, record.next_due);
      if (!item.conversion_id) await this.addHistorySafe(`${this.currentPersonName} added a recurring bill: ${record.description}`);
      return { ...record, pending: queued };
    },

    async updateRecurring(id, item) {
      const household_id = await this.requireHousehold();
      const record = {
        description: String(item.description || '').trim(),
        category: String(item.category || '').trim(),
        amount: Math.round(Number(item.amount) * 100) / 100,
        amount_type: item.amount_type === 'variable' ? 'variable' : 'fixed',
        paid_by: await this.validateHouseholdPersonName(item.paid_by),
        split_between: item.split_between?.length ? item.split_between : null,
        billing_cycle: ['daily','weekly','fortnightly','monthly','quarterly','yearly'].includes(item.billing_cycle) ? item.billing_cycle : 'monthly',
        next_due: item.next_due
      };
      if (!record.description || record.description.length > 180) throw new Error('Enter a name (up to 180 characters).');
      if (!record.category || record.category.length > 40) throw new Error('Enter a category (up to 40 characters).');
      if (!Number.isFinite(record.amount) || record.amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.next_due || '')) throw new Error('Choose the next due date.');
      // Only a new due date moves the day of the month the bill repeats on.
      if (record.next_due !== item.old_next_due) Object.assign(record, { anchor_date: record.next_due, day_of_month: Number(record.next_due.slice(8, 10)) });
      record.covered_amount = Math.min(record.amount, Math.max(0, Number(item.covered_amount) || 0));
      const { data, error } = await window.supabaseClient.from('recurring_expenses').update(record)
        .eq('id', id).eq('household_id', household_id).select('id');
      if (error) throw new Error(`Could not update the bill: ${error.message}`);
      if (!data?.length) throw new Error('The bill was not updated. Refresh and try again.');
      await this.rememberExpenseCategory(record.category);
    },

    async setRecurringActive(id, active) {
      const household_id = await this.requireHousehold();
      const { error } = await window.supabaseClient.from('recurring_expenses').update({ is_active: Boolean(active) })
        .eq('id', id).eq('household_id', household_id);
      if (error) throw new Error(`Could not update recurring bill: ${error.message}`);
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

    async markRecurringPaid(item) {
      const household_id = await this.requireHousehold();
      if (!item?.id || !item.next_due || item.is_active === false) throw new Error('This recurring bill is not active.');
      const next_due = window.Settle.nextRecurring(item.next_due, item.billing_cycle || 'monthly', item.day_of_month);
      const data = {
        household_id, created_by: this.currentUser.id, description: item.description, category: item.category || 'Rent & bills',
        amount: item.amount, paid_by: await this.validateHouseholdPersonName(item.paid_by),
        split_between: item.split_between?.length ? item.split_between : null, spent_on: item.next_due,
        notes: 'Recurring bill marked paid', recurring_id: item.id, old_due: item.next_due, next_due,
        expense_type: 'fixed', idempotency_key: `recurring:${item.id}:${item.next_due}`
      };
      data.recurring_id = item.id;
      const queued = await this.sendOrQueue({ kind: 'recurring', op: 'pay', id: item.id + ':' + item.next_due, idempotencyKey: data.idempotency_key, data }, async () => this.sendQueued({ kind: 'recurring', op: 'pay', id: item.id, data }));
      await this.addHistorySafe(`${this.currentPersonName} marked ${item.description} paid`);
      return { queued, next_due };
    },

    async listLoans() {
      const household_id = await this.requireHousehold();
      const { data, error } = await window.supabaseClient.from('household_loans').select('*')
        .eq('household_id', household_id).order('lent_on', { ascending: false });
      if (error) throw new Error(`Could not load loans given: ${error.message}`);
      const loans = data || [];
      if (!loans.length) return [];
      const { data: repayments, error: repaymentError } = await window.supabaseClient.from('household_loan_repayments')
        .select('id,loan_id,created_by,amount,paid_on,created_at')
        .eq('household_id', household_id).in('loan_id', loans.map(loan => loan.id))
        .order('paid_on', { ascending: false });
      if (repaymentError) throw new Error(`Could not load loan repayments: ${repaymentError.message}`);
      return loans.map(loan => ({ ...loan, repayments: (repayments || []).filter(row => row.loan_id === loan.id) }));
    },

    async createLoan(input) {
      const household_id = await this.requireHousehold();
      const borrower_name = String(input.borrower_name || '').trim();
      const amount = Math.round(Number(input.amount) * 100) / 100;
      const lent_on = input.lent_on || localToday();
      const due_on = input.due_on || null;
      if (!borrower_name || borrower_name.length > 80) throw new Error('Enter the borrower name (up to 80 characters).');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero.');
      if (!['friend','family'].includes(input.relationship)) throw new Error('Choose Friend or Family.');
      if (!['household','private'].includes(input.privacy_scope)) throw new Error('Choose a loan privacy setting.');
      if (due_on && due_on < lent_on) throw new Error('The due date cannot be before the date lent.');
      const record = { household_id, created_by: this.currentUser.id, borrower_name, relationship: input.relationship, amount, lent_on, due_on, privacy_scope: input.privacy_scope };
      const { data, error } = await window.supabaseClient.from('household_loans').insert(record).select('*').single();
      if (error) throw new Error(`Could not save loan: ${error.message}`);
      if (record.privacy_scope !== 'private') await this.addHistorySafe(`${this.currentPersonName} recorded a household loan`);
      return { ...data, repayments: [] };
    },

    async recordLoanRepayment(loanId, amount, paidOn = localToday(), idempotencyKey = uuid()) {
      const household_id = await this.requireHousehold();
      const value = Math.round(Number(amount) * 100) / 100;
      if (!Number.isFinite(value) || value <= 0) throw new Error('Enter a repayment greater than zero.');
      const loans = await this.listLoans();
      const loan = loans.find(row => row.id === loanId);
      if (!loan) throw new Error('That loan is not available in this household.');
      const balance = window.Settle.loanRecovery(loan);
      if (value * 100 > balance.outstandingCents) throw new Error('The repayment cannot exceed the outstanding balance.');
      const record = { household_id, loan_id: loanId, created_by: this.currentUser.id, amount: value, paid_on: paidOn || localToday(), idempotency_key: idempotencyKey };
      const { data, error } = await window.supabaseClient.from('household_loan_repayments').insert(record).select('*').single();
      if (error) {
        if (error.code === '23505') {
          const { data: existing, error: lookupError } = await window.supabaseClient.from('household_loan_repayments').select('*')
            .eq('household_id', household_id).eq('idempotency_key', idempotencyKey).single();
          if (!lookupError && existing) return existing;
        }
        throw new Error(`Could not record repayment: ${error.message}`);
      }
      if (loan.privacy_scope !== 'private') await this.addHistorySafe(`${this.currentPersonName} recorded a household loan repayment`);
      return data;
    },

    async recoverLoan(loanId) {
      const loans = await this.listLoans();
      const loan = loans.find(row => row.id === loanId);
      if (!loan) throw new Error('That loan is not available in this household.');
      const balance = window.Settle.loanRecovery(loan);
      if (!balance.outstandingCents) throw new Error('This loan is already fully recovered.');
      return this.recordLoanRepayment(loanId, balance.outstandingCents / 100, undefined, `recover:${loanId}:${balance.outstandingCents}`);
    },

    async undoLoanRepayment(repaymentId) {
      const household_id = await this.requireHousehold();
      const { data, error } = await window.supabaseClient.from('household_loan_repayments').delete()
        .eq('id', repaymentId).eq('household_id', household_id).eq('created_by', this.currentUser.id).select('id');
      if (error) throw new Error(`Could not undo repayment: ${error.message}`);
      if (!data?.length) throw new Error('Only the person who recorded this repayment can undo it.');
      return true;
    },

    async deleteRecurring(id) {
      const household_id = await this.requireHousehold();
      const queued = await this.sendOrQueue({ kind: 'recurring', op: 'delete', id }, async () => {
        const { error } = await window.supabaseClient.from('recurring_expenses').delete().eq('id', id).eq('household_id', household_id);
        if (error) throw new Error(`Could not stop the recurring expense: ${error.message}`);
      });
      return { queued };
    },

    // If the linked expense update fails after its recurring row was created,
    // remove that row. A network failure is itself queued as an ordered delete.
    async rollbackExpenseConversion(correlationId) {
      if (!correlationId) return;
      const household_id = await this.requireHousehold();
      try {
        await this.deleteRecurring(correlationId);
      } catch (rollbackError) {
        throw new Error(`The expense update failed and its recurring bill could not be rolled back: ${rollbackError.message}. Conversion reference: ${correlationId}`);
      }
    },

    async convertExpenseToRecurring(expense, billingCycle = 'monthly', correlationId = uuid()) {
      await this.requireHousehold();
      const conversionId = correlationId;
      // The expense being converted is already recorded, so the bill is next due one cycle later.
      const next_due = window.Settle.nextRecurring(expense.spent_on, billingCycle, Number(String(expense.spent_on).slice(8, 10)));
      const recurring = await this.addRecurring({
        ...expense, id: conversionId, conversion_id: conversionId,
        anchor_date: expense.spent_on, next_due,
        billing_cycle: billingCycle
      });
      try {
        const updated = await this.saveExpense({ ...expense, conversion_id: conversionId, recurring_id: conversionId, expense_type: 'fixed' });
        await this.addHistorySafe(`${this.currentPersonName} converted ${expense.description} to a recurring bill`);
        return { recurring, expense: updated, pending: Boolean(recurring.pending || updated.pending), conversion_id: conversionId };
      } catch (error) {
        try {
          const rollback = await this.deleteRecurring(conversionId);
          if (rollback?.queued) error.rollbackQueued = true;
        } catch (rollbackError) {
          throw new Error(`The expense update failed and its recurring bill could not be rolled back: ${rollbackError.message}. Conversion reference: ${conversionId}`);
        }
        throw error;
      }
    },

    async remindDue(item, date) {
      try {
        await this.saveReminder({ title: `${item.description} is due`, description: window.Region.money(item.amount), remind_at: `${date}T09:00:00`, person: 'both' });
      } catch (error) { console.warn('Could not create the due-date reminder:', error); }
    },

    // Bills are no longer silently recorded as paid on their due date. Members mark payment explicitly.
    async addDueRecurring() { return 0; },

    // Records that one member paid another. Once nobody owes anything, shared items are marked settled.
    async recordSettlement({ from, to, cents }) {
      const household_id = await this.requireHousehold();
      const name = id => String(this.members.find(m => m.user_id === id)?.display_name || '').trim();
      if (!name(from) || !name(to) || !(cents > 0)) throw new Error('That balance has changed. Refresh and try again.');
      const client = window.supabaseClient;
      const { error } = await client.from('household_expenses').insert({
        household_id, created_by: this.currentUser.id, description: `${name(from)} paid ${name(to)}`, category: 'Settlement',
        amount: cents / 100, paid_by: name(from), split_between: [to], is_settlement: true, spent_on: localToday(), notes: ''
      });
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
      const { data, error } = await window.supabaseClient.from('weekly_briefing_optouts').select('user_id').eq('user_id', this.currentUser.id);
      return error ? null : !data?.length;
    },

    async setBriefingEnabled(enabled) {
      const table = window.supabaseClient.from('weekly_briefing_optouts');
      const { error } = enabled ? await table.delete().eq('user_id', this.currentUser.id) : await table.insert({ user_id: this.currentUser.id });
      if (error && error.code !== '23505') throw new Error(`Could not save that choice: ${error.message}`);
    },

    async listHistory() {
      const client = window.supabaseClient;
      const local = readLocal('history', []);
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
      writeLocal('shifts', readLocal('shifts', []).map(s => byId.get(s.id) || s));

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
      const local = readLocal('history', []);
      writeLocal('history', [data || entry, ...local].slice(0, 100));
    }
  };
})();
