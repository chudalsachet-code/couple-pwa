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
     await client.from('app_settings').upsert({
       key,
       value,
       updated_at: new Date().toISOString()
     });
   } catch (_) {}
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
      return session;
    },

    async signIn(email, password) {
      const client = window.supabaseClient;
      if (!client) throw new Error('Supabase client is not initialized.');
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      this.currentUser = data.session?.user || null;
      this.currentPersonName = resolvePersonName(this.currentUser);
      return data.session;
    },

    async signOut() {
      const client = window.supabaseClient;
      if (client) {
        try { await client.auth.signOut(); } catch (_) {}
      }
      this.currentUser = null;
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
          .subscribe();
      } catch (_) {}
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
      } catch (_) {
        return local;
      }
    },

    async addShift(shift) {
      const record = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        shift_date: shift.shift_date,
        person: this.currentPersonName,
        owner_id: this.currentUser?.id || null,
        label: shift.label,
        company: shift.company || '',
        color: shift.color || (this.currentPersonName === 'Sandhya' ? '#db2777' : '#2563eb'),
        start_time: shift.start_time || '',
        end_time: shift.end_time || '',
        entry_type: shift.entry_type || 'Shift',
        created_at: new Date().toISOString()
      };

      if (record.company) {
        this.setCompanyColor(record.company, record.color);
      }

      const local = readLocal('shifts', []);
      writeLocal('shifts', [...local, record]);

      const client = window.supabaseClient;
      if (client) {
        try {
          const { error } = await client.from('shifts').insert(record);
          if (error) {
            await client.from('shifts').insert({
              id: record.id,
              shift_date: record.shift_date,
              person: record.person,
              label: [record.entry_type, record.company, record.start_time && record.end_time ? `${record.start_time}-${record.end_time}` : '', record.label].filter(Boolean).join(' | '),
              created_at: record.created_at
            });
          }
        } catch (_) {}
      }
      const timeStr = record.start_time && record.end_time ? ` (${record.start_time}–${record.end_time})` : '';
      await this.addHistory(`${record.person} added ${record.entry_type}: ${record.company || record.label}${timeStr} on ${record.shift_date}`);
      return record;
    },

      async updateShift(id, patch) {
    const local = readLocal('shifts', []);
    let updated = null;
    const next = local.map((s) => {
      if (s.id !== id) return s;
      updated = { ...s, ...patch };
      return updated;
    });
    if (!updated) return null;

    if (updated.company && updated.color) {
      this.setCompanyColor(updated.company, updated.color);
    }
    writeLocal('shifts', next);

    const client = window.supabaseClient;
    if (client) {
      try {
        await client
          .from('shifts')
          .update({
            shift_date: updated.shift_date,
            company: updated.company,
            start_time: updated.start_time,
            end_time: updated.end_time,
            label: updated.label,
            color: updated.color,
            entry_type: updated.entry_type || 'Shift'
          })
          .eq('id', id);
      } catch (err) {
        console.error('Supabase updateShift error:', err);
      }
    }
    await this.addHistory(
      `${this.currentPersonName} updated ${updated.company || updated.label} on ${updated.shift_date}`
    );
    return updated;
  },

    async deleteShift(shift) {
      if (shift.person !== this.currentPersonName && (!shift.owner_id || shift.owner_id !== this.currentUser?.id)) {
        return false;
      }
      const local = readLocal('shifts', []).filter((s) => s.id !== shift.id);
      writeLocal('shifts', local);
      const client = window.supabaseClient;
      if (client) {
        try { await client.from('shifts').delete().eq('id', shift.id); } catch (_) {}
      }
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
      const item = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        name,
        checked: false,
        created_at: new Date().toISOString()
      };
      writeLocal('shopping', [...local, item]);
      const client = window.supabaseClient;
      if (client) {
        try { await client.from('shopping_items').insert(item); } catch (_) {}
      }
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
      const local = readLocal('history', []);
      const entry = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        message,
        created_at: new Date().toISOString()
      };
      writeLocal('history', [entry, ...local].slice(0, 100));
      const client = window.supabaseClient;
      if (client) {
        try { await client.from('shift_history').insert(entry); } catch (_) {}
      }
    }
  };
})();
