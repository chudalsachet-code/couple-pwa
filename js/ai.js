(() => {
  const KEY_STORAGE = 'couple_pwa_gemini_key';
  const MSG_STORAGE = 'couple_pwa_ai_messages';
  const INTERACTION_ID_STORAGE = 'couple_pwa_gemini_interaction_id';
  const MODEL_STORAGE = 'couple_pwa_gemini_model';
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

  const QUICK_PROMPTS = [
    'Add Rose Lodge tomorrow 6am to 2pm',
    'How many hours did I work this month?',
    'Add milk and bread to shopping list',
    'When are we both off next?',
    'Estimate my pay this month'
  ];

  const state = {
    showKeyBox: false,
    busy: false,
    messages: loadMessages()
  };

  function loadMessages() {
    try {
      const raw = localStorage.getItem(MSG_STORAGE);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return [
      {
        role: 'assistant',
        text: 'Hi! I can add/delete shifts, add shopping items, check when you are both off, and calculate hours & pay using your real synced data.'
      }
    ];
  }

  function saveMessages() {
    try {
      localStorage.setItem(MSG_STORAGE, JSON.stringify(state.messages.slice(-30)));
    } catch (_) {}
  }

  function getApiKey() {
    try {
      return localStorage.getItem(KEY_STORAGE) || '';
    } catch (_) {
      return '';
    }
  }

  function setApiKey(key) {
    try {
      if (key) localStorage.setItem(KEY_STORAGE, key.trim());
      else localStorage.removeItem(KEY_STORAGE);
    } catch (_) {}
  }

  function getModel() {
    try {
      return (localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
    } catch (_) {
      return DEFAULT_MODEL;
    }
  }

  function setModel(model) {
    try {
      const clean = String(model || '').trim().replace(/^models\\//i, '');
      if (clean) localStorage.setItem(MODEL_STORAGE, clean);
      else localStorage.removeItem(MODEL_STORAGE);
    } catch (_) {}
  }

  function getPreviousInteractionId() {
    try {
      return localStorage.getItem(INTERACTION_ID_STORAGE) || '';
    } catch (_) {
      return '';
    }
  }

  function setPreviousInteractionId(id) {
    try {
      if (id) localStorage.setItem(INTERACTION_ID_STORAGE, id);
      else localStorage.removeItem(INTERACTION_ID_STORAGE);
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function extractInteractionText(data) {
    if (!data || typeof data !== 'object') return '';
    if (typeof data.output_text === 'string' && data.output_text.trim()) {
      return data.output_text.trim();
    }

    const chunks = [];
    const seen = new Set();

    function walk(node) {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);

      if (node.type === 'thought') return;

      if (typeof node.text === 'string' && node.text.trim()) {
        chunks.push(node.text);
      }
      if (Array.isArray(node.content)) {
        node.content.forEach(walk);
      }
      if (Array.isArray(node.parts)) {
        node.parts.forEach(walk);
      }
      if (Array.isArray(node.outputs)) {
        node.outputs.forEach(walk);
      }
    }

    walk(data);
    return chunks.join('\\n').trim();
  }

  function extractGenerateContentText(data) {
    const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
    const parts = [];
    for (const c of candidates) {
      const cParts = c?.content?.parts;
      if (Array.isArray(cParts)) {
        for (const p of cParts) {
          if (p && !p.thought && typeof p.text === 'string' && p.text.trim()) {
            parts.push(p.text);
          }
        }
      }
    }
    return parts.join('\\n').trim();
  }

  async function callInteractions(apiKey, model, systemInstruction, userText, usePreviousId) {
    const body = {
      model,
      system_instruction: systemInstruction,
      input: userText,
      store: true
    };
    const prevId = usePreviousId ? getPreviousInteractionId() : '';
    if (prevId) {
      body.previous_interaction_id = prevId;
    }

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(body)
    });

    const data = await res.json().catch(() => ({}));
    console.debug('Gemini interaction response:', data);

    if (!res.ok) {
      throw new Error(data?.error?.message || `Interactions API error (${res.status})`);
    }
    if (data?.status === 'failed') {
      setPreviousInteractionId('');
      throw new Error(data?.error?.message || 'Interaction failed.');
    }
    if (data?.id) {
      setPreviousInteractionId(data.id);
    }
    return extractInteractionText(data);
  }

  async function callGenerateContentFallback(apiKey, model, systemInstruction, userText) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: userText }] }]
      })
    });
    const data = await res.json().catch(() => ({}));
    console.debug('Gemini generateContent fallback response:', data);
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini API error (${res.status})`);
    }
    return extractGenerateContentText(data);
  }

  async function callGemini(userText) {
    const apiKey = getApiKey();
    if (!apiKey) {
      throw new Error('Please tap "API Key" above and paste your free Gemini API key from Google AI Studio.');
    }

    const model = getModel();
    const shifts = await window.DB.listShifts();
    const shopping = await window.DB.listShopping();
    const payRates = window.DB.getPayRates ? window.DB.getPayRates() : {};
    const myName = window.DB.currentPersonName || 'Sachet';
    const today = new Date().toISOString().slice(0, 10);
    const weekday = new Date().toLocaleDateString('en-AU', { weekday: 'long' });

    const systemInstruction = `You are the private AI assistant for Sachet and Sandhya's home roster PWA in Australia.
Today is ${weekday}, ${today}. The currently signed-in user is "${myName}".

Current Shifts (JSON):
${JSON.stringify(shifts.slice(-120))}

Current Shopping List (JSON):
${JSON.stringify(shopping)}

Saved Company Hourly Pay Rates (JSON, lowercase company name -> $/hr):
${JSON.stringify(payRates)}

When the user asks a question, answer clearly, concisely, and accurately using the JSON above.
When the user asks you to make a change, include a JSON action array inside your reply wrapped in \`\`\`action ... \`\`\` tags.
Supported actions:
1. Add a shift: { "type": "add_shift", "shift_date": "YYYY-MM-DD", "company": "Rose Lodge", "start_time": "6:00 AM", "end_time": "2:00 PM", "entry_type": "Shift", "label": "" }
2. Add a shopping item: { "type": "add_shopping", "name": "Milk" }
3. Delete one of ${myName}'s shifts by id: { "type": "delete_shift", "id": "..." }
4. Set a company hourly pay rate: { "type": "set_pay_rate", "company": "Rose Lodge", "rate": 32.5 }

Example action block:
\`\`\`action
[{"type":"add_shopping","name":"Eggs"}]
\`\`\`
Always keep your visible text friendly and short.`;

    let rawReply = '';
    try {
      rawReply = await callInteractions(apiKey, model, systemInstruction, userText, true);
      if (!rawReply && getPreviousInteractionId()) {
        setPreviousInteractionId('');
        rawReply = await callInteractions(apiKey, model, systemInstruction, userText, false);
      }
    } catch (err) {
      if (getPreviousInteractionId()) {
        setPreviousInteractionId('');
        try {
          rawReply = await callInteractions(apiKey, model, systemInstruction, userText, false);
        } catch (_) {}
      }
      if (!rawReply) {
        try {
          rawReply = await callGenerateContentFallback(apiKey, model, systemInstruction, userText);
        } catch (fallbackErr) {
          throw new Error(fallbackErr?.message || err?.message || 'Gemini request failed.');
        }
      }
    }

    if (!rawReply) {
      throw new Error('Gemini returned an empty response. Try New Chat or check your API key/model.');
    }

    const actionMatch = rawReply.match(/```action\\s*([\\s\\S]*?)```/i);
    const cleanReply = rawReply.replace(/```action[\\s\\S]*?```/gi, '').trim();
    const executed = [];

    if (actionMatch && actionMatch[1]) {
      try {
        const actions = JSON.parse(actionMatch[1].trim());
        if (Array.isArray(actions)) {
          for (const act of actions) {
            if (act.type === 'add_shift' && act.shift_date && act.company) {
              const color =
                (window.DB.getSavedColorForCompany &&
                  window.DB.getSavedColorForCompany(act.company, shifts)) ||
                (myName === 'Sandhya' ? '#db2777' : '#2563eb');
              await window.DB.addShift({
                shift_date: act.shift_date,
                company: act.company,
                start_time: act.start_time || '',
                end_time: act.end_time || '',
                entry_type: act.entry_type || 'Shift',
                label: act.label || '',
                color
              });
              executed.push(`Added shift: ${act.company} on ${act.shift_date}`);
            } else if (act.type === 'add_shopping' && act.name) {
              await window.DB.addShopping(act.name);
              executed.push(`Added to shopping: ${act.name}`);
            } else if (act.type === 'delete_shift' && act.id) {
              const target = shifts.find((s) => s.id === act.id);
              if (target) {
                const ok = await window.DB.deleteShift(target);
                if (ok) executed.push(`Deleted shift on ${target.shift_date}`);
              }
            } else if (act.type === 'set_pay_rate' && act.company && act.rate) {
              window.DB.setPayRate(act.company, act.rate);
              executed.push(`Saved pay rate: ${act.company} = $${act.rate}/hr`);
            }
          }
        }
      } catch (_) {}
    }

    if (executed.length) {
      if (window.RosterView) window.RosterView.render();
      if (window.PayView) window.PayView.render();
      if (window.ShoppingView) window.ShoppingView.render();
      if (window.HistoryView) window.HistoryView.render();
    }

    return { cleanReply: cleanReply || 'Done!', executed };
  }

  async function render() {
    const container = document.getElementById('view-ai');
    if (!container) return;

    const hasKey = Boolean(getApiKey());
    if (!hasKey) state.showKeyBox = true;

    container.innerHTML = `
      <div class="ai-hero">
        <div>
          <h3>AI Roster Assistant</h3>
          <p>Ask about shifts, pay, days off — or tell it to add items for you.</p>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" id="ai-new-chat" class="ai-key-btn">New Chat</button>
          <button type="button" id="ai-toggle-key" class="ai-key-btn">
            ${hasKey ? 'Key Saved' : 'API Key'}
          </button>
        </div>
      </div>

      ${
        state.showKeyBox
          ? `
            <div class="ai-setup-card">
              <p>Paste your free <strong>Gemini API key</strong> (stored only on this device). You can also override the model name if needed.</p>
              <div class="ai-key-row" style="margin-bottom:8px;">
                <input id="ai-api-key-input" type="password" value="${escapeHtml(getApiKey())}" placeholder="AIza..." />
                <button type="button" id="ai-save-key" class="btn-primary">Save</button>
              </div>
              <div class="ai-key-row">
                <input id="ai-model-input" type="text" value="${escapeHtml(getModel())}" placeholder="${DEFAULT_MODEL}" />
                <button type="button" id="ai-reset-model" class="btn-ghost">Reset</button>
              </div>
            </div>
          `
          : ''
      }

      <div class="ai-chips">
        ${QUICK_PROMPTS.map(
          (q) => `<button type="button" class="ai-chip" data-prompt="${escapeHtml(q)}">${escapeHtml(q)}</button>`
        ).join('')}
      </div>

      <div class="ai-chat-box" id="ai-chat-box">
        ${state.messages
          .map(
            (m) => `<div class="ai-msg ${escapeHtml(m.role)}">${escapeHtml(m.text)}</div>`
          )
          .join('')}
        ${state.busy ? '<div class="ai-msg assistant">Thinking...</div>' : ''}
      </div>

      <form id="ai-form" class="ai-input-bar">
        <input id="ai-prompt-input" type="text" placeholder="Ask or give a command..." autocomplete="off" ${state.busy ? 'disabled' : ''} />
        <button type="submit" class="btn-primary" ${state.busy ? 'disabled' : ''}>Send</button>
      </form>
    `;

    const chatBox = container.querySelector('#ai-chat-box');
    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;

    container.querySelector('#ai-new-chat')?.addEventListener('click', () => {
      setPreviousInteractionId('');
      state.messages = [
        {
          role: 'assistant',
          text: 'Started a fresh chat. Ask about shifts, pay, days off, or tell me what to update.'
        }
      ];
      saveMessages();
      render();
    });

    container.querySelector('#ai-toggle-key')?.addEventListener('click', () => {
      state.showKeyBox = !state.showKeyBox;
      render();
    });

    container.querySelector('#ai-save-key')?.addEventListener('click', () => {
      const keyVal = container.querySelector('#ai-api-key-input')?.value || '';
      const modelVal = container.querySelector('#ai-model-input')?.value || DEFAULT_MODEL;
      setApiKey(keyVal);
      setModel(modelVal);
      setPreviousInteractionId('');
      state.showKeyBox = false;
      render();
    });

    container.querySelector('#ai-reset-model')?.addEventListener('click', () => {
      setModel(DEFAULT_MODEL);
      setPreviousInteractionId('');
      render();
    });

    async function handleSend(text) {
      const prompt = String(text || '').trim();
      if (!prompt || state.busy) return;
      state.messages.push({ role: 'user', text: prompt });
      state.busy = true;
      saveMessages();
      render();

      try {
        const { cleanReply, executed } = await callGemini(prompt);
        state.messages.push({ role: 'assistant', text: cleanReply });
        for (const msg of executed) {
          state.messages.push({ role: 'action', text: msg });
        }
      } catch (err) {
        state.messages.push({ role: 'error', text: err?.message || 'Something went wrong.' });
      } finally {
        state.busy = false;
        saveMessages();
        render();
      }
    }

    container.querySelectorAll('.ai-chip').forEach((chip) => {
      chip.addEventListener('click', () => handleSend(chip.dataset.prompt));
    });

    container.querySelector('#ai-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = container.querySelector('#ai-prompt-input');
      handleSend(input?.value || '');
    });
  }

  window.AIView = { render };
})();