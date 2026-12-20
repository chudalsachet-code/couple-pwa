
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
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}

    return [{
      role: 'assistant',
      text: 'Hi! I can add/delete shifts, add shopping items, check when you are both off, and calculate hours & pay using your real synced data.'
    }];
  }

    function saveMessages() {
    const trimmed = state.messages.slice(-30);
    try {
      localStorage.setItem(MSG_STORAGE, JSON.stringify(trimmed));
    } catch (_) {}
    if (window.DB?.syncSetting) {
      window.DB.syncSetting('ai_messages', trimmed);
    }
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
      return (localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL)
        .trim()
        .replace(/^models\//i, '') || DEFAULT_MODEL;
    } catch (_) {
      return DEFAULT_MODEL;
    }
  }

  function setModel(model) {
    try {
      const clean = String(model || '')
        .trim()
        .replace(/^models\//i, '');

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
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLocalDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function extractGenerateContentText(data) {
    const candidates = Array.isArray(data?.candidates)
      ? data.candidates
      : [];

    const parts = [];

    for (const candidate of candidates) {
      const candidateParts = candidate?.content?.parts;

      if (!Array.isArray(candidateParts)) continue;

      for (const part of candidateParts) {
        if (
          part &&
          typeof part.text === 'string' &&
          part.text.trim() &&
          !part.thought
        ) {
          parts.push(part.text.trim());
        }
      }
    }

    return parts.join('\n').trim();
  }

  function getConversationContents(currentPrompt) {
    const history = state.messages
      .slice(0, -1)
      .filter(message =>
        ['user', 'assistant'].includes(message.role) &&
        typeof message.text === 'string' &&
        message.text.trim()
      )
      .slice(-20)
      .map(message => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.text }]
      }));

    history.push({
      role: 'user',
      parts: [{ text: currentPrompt }]
    });

    return history;
  }

  async function callGeminiAPI(apiKey, model, systemInstruction, userText) {
    const cleanModel = String(model || DEFAULT_MODEL)
      .trim()
      .replace(/^models\//i, '');

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;

    const body = {
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: getConversationContents(userText),
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 4096
      }
    };

    let response;

    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(body)
      });
    } catch (error) {
      throw new Error(
        'Could not connect to Gemini. Please check your internet connection and try again.'
      );
    }

    const data = await response.json().catch(() => ({}));

    console.debug('Gemini API response:', data);

    if (!response.ok) {
      const apiMessage =
        data?.error?.message ||
        `HTTP ${response.status}: ${response.statusText}`;

      throw new Error(`Gemini API error: ${apiMessage}`);
    }

    const reply = extractGenerateContentText(data);

    if (!reply) {
      const blockReason = data?.promptFeedback?.blockReason;
      const finishReason = data?.candidates?.[0]?.finishReason;

      if (blockReason) {
        throw new Error(`Gemini blocked the request: ${blockReason}`);
      }

      if (finishReason) {
        throw new Error(
          `Gemini did not return text. Finish reason: ${finishReason}`
        );
      }

      throw new Error(
        'Gemini returned no text. Please check your selected model and API key.'
      );
    }

    return reply;
  }

  async function callGemini(userText) {
    const apiKey = getApiKey();

    if (!apiKey) {
      throw new Error(
        'Please tap "API Key" above and paste your Gemini API key from Google AI Studio.'
      );
    }

    const model = getModel();

    if (!model) {
      throw new Error('Please enter a valid Gemini model name.');
    }

    if (!window.DB) {
      throw new Error('Database connection is unavailable. Please refresh the app.');
    }

    const shifts = await window.DB.listShifts();
    const shopping = await window.DB.listShopping();

    const safeShifts = Array.isArray(shifts) ? shifts : [];
    const safeShopping = Array.isArray(shopping) ? shopping : [];

    const payRates = window.DB.getPayRates
      ? window.DB.getPayRates()
      : {};

    const myName = window.DB.currentPersonName || 'Sachet';

    const today = getLocalDate();

    const weekday = new Date().toLocaleDateString('en-AU', {
      weekday: 'long',
      timeZone: 'Australia/Melbourne'
    });

    const systemInstruction = `You are the private AI assistant for Sachet and Sandhya's home roster PWA in Australia.

Today is ${weekday}, ${today}.
Use Australian local dates and times.
The currently signed-in user is "${myName}".

CURRENT SHIFTS (JSON):
${JSON.stringify(safeShifts.slice(-120))}

CURRENT SHOPPING LIST (JSON):
${JSON.stringify(safeShopping)}

SAVED COMPANY HOURLY PAY RATES (JSON):
${JSON.stringify(payRates)}

IMPORTANT INSTRUCTIONS:

1. Answer questions clearly, accurately and concisely using the supplied real application data.

2. When calculating working hours, use the actual shift dates, start times and end times. Do not invent missing information.

3. When asked when both people are off, compare the shifts of Sachet and Sandhya. Identify dates when neither person has a scheduled shift. Do not assume that a missing shift means a confirmed day off if the available data is incomplete.

4. Use Australian date format and Australian time conventions.

5. When the user requests a change to the application data, include a JSON action array inside your response using the exact format shown below.

SUPPORTED ACTIONS:

1. Add a shift:
{
  "type": "add_shift",
  "shift_date": "YYYY-MM-DD",
  "company": "Rose Lodge",
  "start_time": "6:00 AM",
  "end_time": "2:00 PM",
  "entry_type": "Shift",
  "label": ""
}

2. Add a shopping item:
{
  "type": "add_shopping",
  "name": "Milk"
}

3. Delete one of ${myName}'s shifts by id:
{
  "type": "delete_shift",
  "id": "..."
}

4. Set a company hourly pay rate:
{
  "type": "set_pay_rate",
  "company": "Rose Lodge",
  "rate": 32.5
}

ACTION FORMAT EXAMPLE:

\`\`\`action
[{"type":"add_shopping","name":"Eggs"}]
\`\`\`

Only produce actions when the user explicitly requests a change.
Never invent shift IDs.
Never claim an action was completed unless an action is provided.
Always keep your visible text friendly and short.`;

    const rawReply = await callGeminiAPI(
      apiKey,
      model,
      systemInstruction,
      userText
    );

    const actionMatch = rawReply.match(
      /```action\s*([\s\S]*?)```/i
    );

    const cleanReply = rawReply
      .replace(/```action[\s\S]*?```/gi, '')
      .trim();

    const executed = [];

    if (actionMatch && actionMatch[1]) {
      try {
        const actions = JSON.parse(actionMatch[1].trim());

        if (!Array.isArray(actions)) {
          throw new Error('Invalid action format.');
        }

        for (const act of actions) {
          if (!act || typeof act !== 'object') continue;

          if (
            act.type === 'add_shift' &&
            act.shift_date &&
            act.company
          ) {
            const color =
              (window.DB.getSavedColorForCompany &&
                window.DB.getSavedColorForCompany(act.company, safeShifts)) ||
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

            executed.push(
              `Added shift: ${act.company} on ${act.shift_date}`
            );

          } else if (
            act.type === 'add_shopping' &&
            act.name
          ) {
            await window.DB.addShopping(act.name);

            executed.push(`Added to shopping: ${act.name}`);

          } else if (
            act.type === 'delete_shift' &&
            act.id
          ) {
            const target = safeShifts.find(
              shift => String(shift.id) === String(act.id)
            );

            if (target) {
              const ok = await window.DB.deleteShift(target);

              if (ok) {
                executed.push(
                  `Deleted shift on ${target.shift_date}`
                );
              }
            }

          } else if (
            act.type === 'set_pay_rate' &&
            act.company &&
            Number.isFinite(Number(act.rate)) &&
            window.DB.setPayRate
          ) {
            window.DB.setPayRate(act.company, Number(act.rate));

            executed.push(
              `Saved pay rate: ${act.company} = $${Number(act.rate)}/hr`
            );
          }
        }

      } catch (error) {
        console.error('AI action processing error:', error);

        throw new Error(
          `Gemini replied, but an application action could not be processed: ${error.message}`
        );
      }
    }

    if (executed.length) {
      if (window.RosterView) window.RosterView.render();
      if (window.PayView) window.PayView.render();
      if (window.ShoppingView) window.ShoppingView.render();
      if (window.HistoryView) window.HistoryView.render();
    }

    return {
      cleanReply: cleanReply || 'Done!',
      executed
    };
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
          <button type="button" id="ai-new-chat" class="ai-key-btn">
            New Chat
          </button>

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
                <input
                  id="ai-api-key-input"
                  type="password"
                  value="${escapeHtml(getApiKey())}"
                  placeholder="AIza..."
                />

                <button type="button" id="ai-save-key" class="btn-primary">
                  Save
                </button>
              </div>

              <div class="ai-key-row">
                <input
                  id="ai-model-input"
                  type="text"
                  value="${escapeHtml(getModel())}"
                  placeholder="${DEFAULT_MODEL}"
                />

                <button type="button" id="ai-reset-model" class="btn-ghost">
                  Reset
                </button>
              </div>
            </div>
          `
          : ''
      }

      <div class="ai-chips">
        ${QUICK_PROMPTS.map(
          q => `
            <button
              type="button"
              class="ai-chip"
              data-prompt="${escapeHtml(q)}"
            >
              ${escapeHtml(q)}
            </button>
          `
        ).join('')}
      </div>

      <div class="ai-chat-box" id="ai-chat-box">
        ${state.messages.map(
          m => `
            <div class="ai-msg ${escapeHtml(m.role)}">
              ${escapeHtml(m.text)}
            </div>
          `
        ).join('')}

        ${state.busy
          ? '<div class="ai-msg assistant">Thinking...</div>'
          : ''
        }
      </div>

      <form id="ai-form" class="ai-input-bar">
        <input
          id="ai-prompt-input"
          type="text"
          placeholder="Ask or give a command..."
          autocomplete="off"
          ${state.busy ? 'disabled' : ''}
        />

        <button
          type="submit"
          class="btn-primary"
          ${state.busy ? 'disabled' : ''}
        >
          Send
        </button>
      </form>
    `;

    const chatBox = container.querySelector('#ai-chat-box');

    if (chatBox) {
      chatBox.scrollTop = chatBox.scrollHeight;
    }

    container.querySelector('#ai-new-chat')?.addEventListener(
      'click',
      () => {
        setPreviousInteractionId('');

        state.messages = [{
          role: 'assistant',
          text: 'Started a fresh chat. Ask about shifts, pay, days off, or tell me what to update.'
        }];

        saveMessages();
        render();
      }
    );

    container.querySelector('#ai-toggle-key')?.addEventListener(
      'click',
      () => {
        state.showKeyBox = !state.showKeyBox;
        render();
      }
    );

    container.querySelector('#ai-save-key')?.addEventListener(
      'click',
      () => {
        const keyVal =
          container.querySelector('#ai-api-key-input')?.value || '';

        const modelVal =
          container.querySelector('#ai-model-input')?.value || DEFAULT_MODEL;

        setApiKey(keyVal);
        setModel(modelVal);
        setPreviousInteractionId('');

        state.showKeyBox = false;
        render();
      }
    );

    container.querySelector('#ai-reset-model')?.addEventListener(
      'click',
      () => {
        setModel(DEFAULT_MODEL);
        setPreviousInteractionId('');
        render();
      }
    );

    async function handleSend(text) {
      const prompt = String(text || '').trim();

      if (!prompt || state.busy) return;

      state.messages.push({
        role: 'user',
        text: prompt
      });

      state.busy = true;

      saveMessages();
      render();

      try {
        const { cleanReply, executed } = await callGemini(prompt);

        state.messages.push({
          role: 'assistant',
          text: cleanReply
        });

        for (const msg of executed) {
          state.messages.push({
            role: 'action',
            text: msg
          });
        }

      } catch (err) {
        console.error('AI chat error:', err);

        state.messages.push({
          role: 'error',
          text: err?.message || 'Something went wrong. Please try again.'
        });

      } finally {
        state.busy = false;
        saveMessages();
        render();
      }
    }

    container.querySelectorAll('.ai-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        handleSend(chip.dataset.prompt);
      });
    });

    container.querySelector('#ai-form')?.addEventListener(
      'submit',
      event => {
        event.preventDefault();

        const input = container.querySelector('#ai-prompt-input');

        handleSend(input?.value || '');
      }
    );
  }

  window.AIView = { render };

})();
