(() => {
  function formatDateAU(value) { const d=new Date(value); if(Number.isNaN(d.getTime())) return ''; return `${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`; }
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
                    <small style="color:#64748b;">${formatDateAU(e.created_at)}</small>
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
