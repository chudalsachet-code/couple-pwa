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
    return `couple_pwa_${name}`;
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

  function resolvePersonName(user) {
    if (!user) return 'Sachet';
    const email = (user.email || '').toLowerCase();
    const map = cfg.USER_NAMES || {};
    if (map[email]) return map[email];
    const metaName = user.user_metadata?.name || user.user_metadata?.display_name;
    if (metaName && metaName.toLowerCase().includes('sandhya')) return 'Sandhya';
    if (metaName && metaName.toLowerCase().includes('sachet')) return 'Sachet';
    if (email.includes('sandhya')) return 'Sandhya';
    if (email.includes('sachet')) return 'Sachet';
    return 'Sachet';
  }

  window.DB = {
    isConfigured: Boolean(hasConfig),
    client: () => window.supabaseClient,
    currentUser: null,
    currentPersonName: 'Sachet',
    currentHouseholdId: null,

    async loadHousehold() {
      const client = window.supabaseClient;
      const userId = this.currentUser?.id;
      if (!client || !userId) { this.currentHouseholdId = null; return null; }
      const { data, error } = await client
        .from('household_members')
        .select('household_id')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(`Could not load household membership: ${error.message}`);
      if (!data?.household_id) throw new Error('This account is not linked to a household.');
      this.currentHouseholdId = data.household_id;
      return this.currentHouseholdId;
    },

    async requireHousehold() {
      if (!this.currentUser?.id) throw new Error('Please sign in again before saving.');
      return this.currentHouseholdId || await this.loadHousehold();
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
   return Number(entry[dayType] ?? entry.weekday ?? 0) || 0;
 },

 async setPayRate(company, rateOrObj) {
   const key = (company || '').trim().toLowerCase();
   if (!key) return;
   const map = this.getPayRates();
   const prev = typeof map[key] === 'object' && map[key] !== null
     ? map[key]
     : { weekday: Number(map[key]) || 0, weekend: Number(map[key]) || 0, holiday: Number(map[key]) || 0 };

   map[key] = typeof rateOrObj === 'object' && rateOrObj !== null
     ? {
         weekday: Math.max(0, Number(rateOrObj.weekday ?? prev.weekday) || 0),
         weekend: Math.max(0, Number(rateOrObj.weekend ?? prev.weekend) || 0),
         holiday: Math.max(0, Number(rateOrObj.holiday ?? prev.holiday) || 0)
       }
     : { weekday: Math.max(0, Number(rateOrObj) || 0), weekend: prev.weekend || Math.max(0, Number(rateOrObj) || 0), holiday: prev.holiday || Math.max(0, Number(rateOrObj) || 0) };

   writeLocal('pay_rates', map);
   await this.syncSetting('pay_rates', map);
 },

 async syncSetting(key, value) {
   writeLocal(key, value);
   const client = window.supabaseClient;
   if (!client) return;
   try {
     const household_id = await this.requireHousehold();
     const { error } = await client.from('app_settings').upsert({
       household_id,
       key,
       value,
       updated_at: new Date().toISOString()
     });
     if (error) throw error;
   } catch (err) { console.error('Supabase syncSetting error:', err); throw err; }
 },

 async pullSettings() {
   const client = window.supabaseClient;
   if (!client) return;
   try {
     const { data, error } = await client.from('app_settings').select('key, value');
     if (error || !Array.isArray(data)) return;
     for (const row of data) {
       if (row?.key) writeLocal(row.key, row.value);
     }
   } catch (_) {}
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

    setPayRate(company, rateOrObj) {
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
        map[key] = {
          weekday: num,
          weekend: prev.weekend || num,
          holiday: prev.holiday || num
        };
      }
      writeLocal('pay_rates', map);
    },

    getTaxPercent() {
      const val = Number(readLocal('tax_percent', 0));
      return Number.isFinite(val) ? Math.min(100, Math.max(0, val)) : 0;
    },

    setTaxPercent(pct) {
      const val = Math.min(100, Math.max(0, Number(pct) || 0));
      writeLocal('tax_percent', val);
    },

    async getSession() {
      const client = window.supabaseClient;
      if (!client) return null;
      const { data } = await client.auth.getSession();
      const session = data?.session || null;
      this.currentUser = session?.user || null;
      this.currentPersonName = resolvePersonName(this.currentUser);
      this.currentHouseholdId = null;
      if (this.currentUser) await this.loadHousehold();
      return session;
    },

    async signIn(email, password) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase client is not initialized.');
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      this.currentUser = data.session?.user || null;
      this.currentPersonName = resolvePersonName(this.currentUser);
      this.currentHouseholdId = null;
      if (this.currentUser) await this.loadHousehold();
      return data.session;
    },

    async signOut() {
      const client = window.supabaseClient;
      if (client) {
        try { await client.auth.signOut(); } catch (_) {}
      }
      this.currentUser = null;
      this.currentHouseholdId = null;
      Object.keys(localStorage)
        .filter((k) => k.startsWith('sb-') || k.includes('supabase'))
        .forEach((k) => localStorage.removeItem(k));
    },

    subscribeRealtime(onChange) {
      const client = window.supabaseClient;
      if (!client) return;
      try {
        client
          .channel('couple-pwa-sync')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'shifts' }, () => onChange('shifts'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, () => onChange('shopping'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'shift_history' }, () => onChange('history'))
         .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () => onChange('settings'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reminders' }, () => onChange('reminders'))
          .subscribe();
      } catch (_) {}
    },

    async listReminders() {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const { data, error } = await client
        .from('reminders')
        .select('*')
        .eq('household_id', household_id)
        .order('remind_at', { ascending: true });
      if (error) throw new Error(error.message || 'Could not load reminders.');
      return (data || []).map(row => ({
        ...row,
        person: row.for_person || 'both',
        notified: Boolean(row.notified_at)
      }));
    },

    async saveReminder(reminder) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const for_person = ['Sachet', 'Sandhya', 'both'].includes(reminder.person)
        ? reminder.person : this.currentPersonName;
      const record = {
        household_id,
        created_by: this.currentUser.id,
        title: String(reminder.title || '').trim(),
        description: String(reminder.description || ''),
        remind_at: new Date(reminder.remind_at).toISOString(),
        for_person,
        status: 'pending'
      };
      if (!record.title) throw new Error('Please enter a reminder title.');
      const { data, error } = await client.from('reminders').insert(record).select('*').single();
      if (error) throw new Error(error.message || 'Could not save the reminder.');
      return { ...data, person: data.for_person || 'both', notified: Boolean(data.notified_at) };
    },

    async deleteReminder(id) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const { data, error } = await client.from('reminders').delete()
        .eq('id', id).eq('household_id', household_id).select('id');
      if (error) throw new Error(error.message || 'Could not delete the reminder.');
      if (!data?.length) throw new Error('Reminder was not deleted.');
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

    async updateReminder(id, changes) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please sign in again.');
      const household_id = await this.requireHousehold();
      const allowed = {};
      if (['pending', 'completed', 'cancelled'].includes(changes.status)) allowed.status = changes.status;
      if (Object.prototype.hasOwnProperty.call(changes, 'title')) allowed.title = String(changes.title || '').trim();
      if (Object.prototype.hasOwnProperty.call(changes, 'description')) allowed.description = String(changes.description || '');
      allowed.updated_at = new Date().toISOString();
      const { data, error } = await client.from('reminders').update(allowed)
        .eq('id', id).eq('household_id', household_id).select('*').single();
      if (error) throw new Error(error.message || 'Could not update the reminder.');
      return { ...data, person: data.for_person || 'both', notified: Boolean(data.notified_at) };
    },

    async listShifts() {
      const client = window.supabaseClient;
      const local = readLocal('shifts', []);
      if (!client) return local;
      try {
        const { data, error } = await client
          .from('shifts')
          .select('*')
          .order('shift_date', { ascending: true });
        if (error) throw error;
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

    async addShift(shift) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected. Please check your connection and sign in again.');
      const household_id = await this.requireHousehold();
      const record = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        household_id,
        shift_date: shift.shift_date,
        person: this.currentPersonName,
        owner_id: this.currentUser.id,
        label: shift.label || '',
        company: shift.company || '',
        color: shift.color || (this.currentPersonName === 'Sandhya' ? '#db2777' : '#2563eb'),
        start_time: shift.start_time || '',
        end_time: shift.end_time || '',
        entry_type: shift.entry_type || 'Shift',
        created_at: new Date().toISOString()
      };

      const { data, error } = await client.from('shifts').insert(record).select().single();
      if (error) throw new Error(error.message || 'Could not save the shift.');
      const saved = data || record;
      const local = readLocal('shifts', []);
      writeLocal('shifts', [...local.filter(x => x.id !== saved.id), saved]);
      if (saved.company) this.setCompanyColor(saved.company, saved.color);
      const timeStr = saved.start_time && saved.end_time ? ` (${saved.start_time}–${saved.end_time})` : '';
      await this.addHistory(`${saved.person} added ${saved.entry_type}: ${saved.company || saved.label}${timeStr} on ${saved.shift_date}`);
      return saved;
    },

    async updateShift(id, patch) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase is not connected.');
      const household_id = await this.requireHousehold();
      const changes = {
        shift_date: patch.shift_date,
        company: patch.company,
        start_time: patch.start_time,
        end_time: patch.end_time,
        label: patch.label,
        color: patch.color,
        entry_type: patch.entry_type || 'Shift'
      };
      Object.keys(changes).forEach(k => changes[k] === undefined && delete changes[k]);
      const { data, error } = await client.from('shifts')
        .update(changes).eq('id', id).eq('owner_id', this.currentUser.id)
        .eq('household_id', household_id).select().maybeSingle();
      if (error) throw new Error(error.message || 'Could not update the shift.');
      if (!data) throw new Error('Shift not updated. You can only edit your own shifts.');
      const local = readLocal('shifts', []);
      writeLocal('shifts', local.map(s => s.id === id ? data : s));
      if (data.company && data.color) this.setCompanyColor(data.company, data.color);
      await this.addHistory(`${this.currentPersonName} updated ${data.company || data.label} on ${data.shift_date}`);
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
      await this.addHistory(`${this.currentPersonName} deleted ${shift.company || shift.label} on ${shift.shift_date}`);
      return true;
    },

    async listShopping() {
      const client = window.supabaseClient;
      const local = readLocal('shopping', []);
      if (!client) return local;
      try {
        const { data, error } = await client
          .from('shopping_items')
          .select('*')
          .order('created_at', { ascending: true });
        if (error) throw error;
        writeLocal('shopping', data || []);
        return data || [];
      } catch (_) {
        return local;
      }
    },

    async addShopping(name) {
      const local = readLocal('shopping', []);
      const household_id = await this.requireHousehold();
      const item = {
        household_id,
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        name,
        checked: false,
        created_at: new Date().toISOString()
      };
      const client = window.supabaseClient;
      const { data, error } = await client.from('shopping_items').insert(item).select().single();
      if (error) throw new Error(error.message);
      writeLocal('shopping', [...local, data || item]);
      await this.addHistory(`${this.currentPersonName} added shopping item: ${name}`);
      return item;
    },

    async toggleShopping(id, checked) {
      const local = readLocal('shopping', []).map((i) => (i.id === id ? { ...i, checked } : i));
      writeLocal('shopping', local);
      const client = window.supabaseClient;
      if (client) {
        try { await client.from('shopping_items').update({ checked }).eq('id', id); } catch (_) {}
      }
    },

    async listHistory() {
      const client = window.supabaseClient;
      const local = readLocal('history', []);
      if (!client) return local;
      try {
        const { data, error } = await client
          .from('shift_history')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) throw error;
        writeLocal('history', data || []);
        return data || [];
      } catch (_) {
        return local;
      }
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
