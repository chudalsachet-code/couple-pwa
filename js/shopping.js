(() => {
  async function render() {
    const container = document.getElementById('view-shopping');
    if (!container) return;
    let items = [];
    let loadError = '';
    try { items = await window.DB.listShopping(); }
    catch (error) { loadError = error?.message || 'Could not sync the shopping list. Please try again.'; }
    container.innerHTML = `
      <div class="card shopping-card">
        <div class="shopping-heading"><div class="page-heading"><span class="page-heading-icon">${window.UIIcons?.cart?.(22) || ''}</span><div><h3>Shopping list</h3><p class="muted">A simple list of things you need.</p></div></div><span class="shopping-count">${items.length} ${items.length === 1 ? 'item' : 'items'}</span></div>
        <form id="shop-form" class="inline-form shopping-add-form" style="margin-bottom:14px;">
          <input id="shop-input" type="text" placeholder="Add milk, bread…" required />
          <button type="submit" class="btn-primary" style="width:auto;">Add</button>
        </form>
        <div class="shopping-items">
          ${loadError ? `<div class="shopping-empty" role="alert"><strong>Shopping list could not be synced</strong><p>${escapeHtml(loadError)}</p><button type="button" id="shop-retry" class="btn-ghost">Try again</button></div>` : items.length ? items.map(item => `
            <div class="shop-row ${item.checked ? 'done' : ''}">
              <label class="shop-item-main"><input type="checkbox" class="shop-check" data-id="${String(item.id).replace(/[^a-zA-Z0-9-]/g,'')}" ${item.checked ? 'checked' : ''}/><span class="shop-item-text">${escapeHtml(item.name)}</span></label>
              <button type="button" class="shop-delete" data-delete-id="${String(item.id).replace(/[^a-zA-Z0-9-]/g,'')}" aria-label="Delete ${escapeHtml(item.name)}" title="Delete item">×</button>
            </div>`).join('') : '<div class="shopping-empty"><span class="shopping-empty-icon">' + (window.UIIcons?.cart?.(34) || '') + '</span><strong>Your list is clear</strong><p>Add something you need and it will appear on both devices.</p></div>'}
        </div>
        ${items.some(i => i.checked) ? '<button type="button" id="shop-clear" class="btn-ghost shop-clear">Remove ticked items</button>' : ''}
      </div>`;
    container.querySelector('#shop-clear')?.addEventListener('click', async e => {
      const done = items.filter(i => i.checked);
      if (!confirm(`Remove ${done.length} ticked item${done.length === 1 ? '' : 's'}?`)) return;
      e.currentTarget.disabled = true;
      try { for (const item of done) await window.DB.deleteShopping(item.id); } catch (err) { alert(err.message || 'Could not remove every item.'); }
      await render();
    });
    container.querySelector('#shop-retry')?.addEventListener('click', render);
    container.querySelector('#shop-form')?.addEventListener('submit', async e => {
      e.preventDefault(); const input=container.querySelector('#shop-input'); const name=input.value.trim(); if(!name)return;
      try { await window.DB.addShopping(name); await render(); if(window.HistoryView) await window.HistoryView.render(); } catch(err) { alert(err.message || 'Could not add item.'); }
    });
    container.querySelectorAll('.shop-check').forEach(cb => cb.addEventListener('change', async () => {
      try { await window.DB.toggleShopping(cb.dataset.id, cb.checked); await render(); } catch(err) { alert(err.message || 'Could not update item.'); await render(); }
    }));
    container.querySelectorAll('[data-delete-id]').forEach(btn => btn.addEventListener('click', async () => {
      const item=items.find(x => String(x.id)===btn.dataset.deleteId); if(!item)return;
      if(!confirm(`Delete “${item.name}” from the shopping list?`))return;
      btn.disabled=true; try { await window.DB.deleteShopping(item.id); await render(); if(window.HistoryView) await window.HistoryView.render(); } catch(err) { btn.disabled=false; alert(err.message || 'Could not delete item.'); }
    }));
  }
  function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  window.ShoppingView = { render };
})();
