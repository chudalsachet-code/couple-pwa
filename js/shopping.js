(() => {
  let renderSeq = 0;
  async function render() {
    const container = document.getElementById('view-shopping');
    if (!container) return;
    const seq = ++renderSeq;
    let items = [];
    let loadError = '';
    try { items = await window.DB.listShopping(); }
    catch (error) { loadError = error?.message || 'Could not sync the shopping list. Please try again.'; }
    if (seq !== renderSeq) return;
    if (!Array.isArray(items)) items = [];
    let __html = `
      <div class="card shopping-card">
        <div class="shopping-heading"><div class="page-heading"><span class="page-heading-icon">${window.UIIcons?.cart?.(22) || ''}</span><div><h3>Shopping list</h3><p class="muted">A simple list of things you need.</p></div></div><span class="shopping-count">${items.length} ${items.length === 1 ? 'item' : 'items'}</span></div>
        <form id="shop-form" class="inline-form shopping-add-form" style="margin-bottom:8px;">
          <input id="shop-input" type="text" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Add a shopping item" placeholder="Add milk, bread…" required />
          <button id="shop-add-btn" type="submit" class="btn-primary" style="width:auto;">Add</button>
        </form>
        <p id="shop-status" class="shopping-status" role="status" aria-live="polite"></p>
        <div class="shopping-items">
          ${loadError ? `<div class="shopping-empty" role="alert"><strong>Shopping list could not be synced</strong><p>${escapeHtml(loadError)}</p><button type="button" id="shop-retry" class="btn-ghost">Try again</button></div>` : items.length ? items.map(item => `
            <div class="shop-row ${item.checked ? 'done' : ''}">
              <label class="shop-item-main"><input type="checkbox" class="shop-check" data-id="${String(item.id).replace(/[^a-zA-Z0-9-]/g,'')}" ${item.checked ? 'checked' : ''}/><span class="shop-item-text">${escapeHtml(item.name)}</span></label>
              <button type="button" class="shop-delete swipe-source" tabindex="-1" aria-hidden="true" data-delete-id="${String(item.id).replace(/[^a-zA-Z0-9-]/g,'')}" aria-label="Delete ${escapeHtml(item.name)}" >Delete</button>
            </div>`).join('') : '<div class="shopping-empty"><span class="shopping-empty-icon">' + (window.UIIcons?.cart?.(34) || '') + '</span><strong>Your list is clear</strong><p>Add something you need and it will appear on both devices.</p></div>'}
        </div>
        ${items.some(i => i.checked) ? '<button type="button" id="shop-clear" class="btn-ghost shop-clear">Remove ticked items</button>' : ''}
      </div>`;
    __html += window.LifeView?.shopHtml?.() || '';
    if (!window.UI.setHTML(container, __html)) return;
    window.LifeView?.bind?.(container);
    container.querySelector('#shop-clear')?.addEventListener('click', async e => {
      const done = items.filter(i => i.checked);
      const button = e.currentTarget;
      if (!await window.UI.confirm(`Remove ${done.length} ticked item${done.length === 1 ? '' : 's'}?`, 'Remove')) return;
      button.disabled = true;
      try { for (const item of done) await window.DB.deleteShopping(item.id); } catch (err) { window.UI.notify(err.message || 'Could not remove every item.'); }
      await render();
    });
    container.querySelector('#shop-retry')?.addEventListener('click', render);
    let adding = false;
    container.querySelector('#shop-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (adding) return;
      const input = container.querySelector('#shop-input');
      const button = container.querySelector('#shop-add-btn');
      const status = container.querySelector('#shop-status');
      const name = input?.value.trim() || '';
      if (!name) return;
      adding = true;
      if (button) button.disabled = true;
      if (input) input.disabled = true;
      
      try {
        await window.DB.addShopping(name);
        await render();
        if (window.HistoryView) await window.HistoryView.render();
      } catch (error) {
        if (status) status.textContent = error?.message || 'Could not add item. Please try again.';
        if (button) { button.disabled = false; button.textContent = 'Add'; }
        if (input) input.disabled = false;
        adding = false;
      }
    });
    container.querySelectorAll('.shop-check').forEach(cb => cb.addEventListener('change', async () => {
      if (cb.disabled) return;
      cb.disabled = true;
      const status = container.querySelector('#shop-status');
      cb.closest('.shop-row')?.classList.toggle('done',cb.checked);
      try { await Promise.race([window.DB.toggleShopping(cb.dataset.id, cb.checked), new Promise((_,rej)=>setTimeout(()=>rej(new Error('Update timed out')),8000))]); }
      catch (error) { cb.checked=!cb.checked; cb.closest('.shop-row')?.classList.toggle('done',cb.checked); if (status) status.textContent = error?.message || 'Could not update item.'; }
      finally { cb.disabled=false; }
      await render(); // keeps the ticked state and "Remove ticked items" up to date
      // optimistic in place, silent background sync, no rerender blink
    }));
    container.querySelectorAll('[data-delete-id]').forEach(btn => btn.addEventListener('click', async () => {
      const item=items.find(x => String(x.id)===btn.dataset.deleteId); if(!item)return;
      if(!await window.UI.confirm(`Delete “${item.name}” from the shopping list?`))return;
      btn.disabled = true;
      const status = container.querySelector('#shop-status');
      btn.closest('.shop-row')?.remove();
      try {
        await window.DB.deleteShopping(item.id);
        await render();
        if (window.HistoryView) await window.HistoryView.render();
      } catch (error) {
        container.__html = ''; await render(); // put the row back
        window.UI.notify(error?.message || 'Could not delete item.');
      }
    }));
  }
  function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  window.ShoppingView = { render };
})();
