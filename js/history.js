(() => {
  async function render() {
    const container = document.getElementById('view-history');
    if (!container) return;

    const entries = await window.DB.listHistory();
    container.innerHTML = `
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:1rem;">Recent Activity</h3>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${
            entries.length
              ? entries.map((e) => `
                  <div class="history-row">
                    <span>${e.message}</span>
                    <small style="color:#64748b;">${new Date(e.created_at).toLocaleDateString('en-AU')}</small>
                  </div>
                `).join('')
              : '<p style="margin:0;color:#64748b;font-size:0.9rem;">No history entries yet.</p>'
          }
        </div>
      </div>
    `;
  }

  window.HistoryView = { render };
})();
