(() => {
  async function render() {
    const container = document.getElementById('view-shopping');
    if (!container) return;

    const items = await window.DB.listShopping();
    container.innerHTML = `
      <div class="card">
        <h3 style="margin:0 0 10px;font-size:1rem;">Shared Shopping List</h3>
        <form id="shop-form" class="inline-form" style="margin-bottom:12px;">
          <input id="shop-input" type="text" placeholder="Add item (e.g. Milk, Bread)" required />
          <button type="submit" class="btn-primary" style="width:auto;">Add</button>
        </form>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${
            items.length
              ? items.map((item) => `
                  <label class="shop-row ${item.checked ? 'done' : ''}">
                    <span style="display:flex;align-items:center;gap:10px;">
                      <input type="checkbox" class="shop-check" data-id="${item.id}" ${item.checked ? 'checked' : ''} />
                      <span>${item.name}</span>
                    </span>
                  </label>
                `).join('')
              : '<p style="margin:0;color:#64748b;font-size:0.9rem;">Your shopping list is empty.</p>'
          }
        </div>
      </div>
    `;

    container.querySelector('#shop-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = container.querySelector('#shop-input');
      const name = input.value.trim();
      if (!name) return;
      await window.DB.addShopping(name);
      await render();
      if (window.HistoryView) window.HistoryView.render();
    });

    container.querySelectorAll('.shop-check').forEach((cb) => {
      cb.addEventListener('change', async () => {
        await window.DB.toggleShopping(cb.dataset.id, cb.checked);
        await render();
      });
    });
  }

  window.ShoppingView = { render };
})();
