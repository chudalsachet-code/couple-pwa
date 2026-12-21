(() => {
  'use strict';

  function formatDateAU(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
  }

  function createHistoryRow(entry) {
    const row = document.createElement('div');
    row.className = 'history-row';

    const message = document.createElement('span');
    // History messages are user-controlled database content. Never parse them as HTML.
    message.textContent = String(entry?.message ?? '');

    const date = document.createElement('small');
    date.style.color = '#64748b';
    date.textContent = formatDateAU(entry?.created_at);

    row.append(message, date);
    return row;
  }

  async function render() {
    const container = document.getElementById('view-history');
    if (!container) return;

    const entries = await window.DB.listHistory();

    const card = document.createElement('div');
    card.className = 'card';

    const heading = document.createElement('h3');
    heading.style.margin = '0 0 10px';
    heading.style.fontSize = '1rem';
    heading.textContent = 'Recent Activity';

    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '8px';

    if (entries.length) {
      entries.forEach(entry => list.appendChild(createHistoryRow(entry)));
    } else {
      const empty = document.createElement('p');
      empty.style.margin = '0';
      empty.style.color = '#64748b';
      empty.style.fontSize = '0.9rem';
      empty.textContent = 'No history entries yet.';
      list.appendChild(empty);
    }

    card.append(heading, list);
    container.replaceChildren(card);
  }

  window.HistoryView = { render };
})();
