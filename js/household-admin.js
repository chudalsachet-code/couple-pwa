// Household-owner member management. This module only manages membership inside the active household.
(() => {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rpc = async (name, args) => {
    const { data, error } = await window.supabaseClient.rpc(name, args);
    if (error) throw new Error(error.message || 'That household action could not be completed.');
    return data;
  };

  async function render(container, people, me) {
    if (!container || !window.DB?.currentUser?.id) return;
    let owner = false;
    try {
      const { data, error } = await window.supabaseClient.rpc('is_current_household_admin');
      if (error) throw error;
      owner = data === true;
    } catch (_) { owner = false; }
    if (!owner) { container.hidden = true; container.innerHTML = ''; return; }
    container.hidden = false;
    const others = people.filter(p => p.user_id !== me.user_id);
    container.innerHTML = `
      <h4>Household management</h4>
      <div class="account-card">
        <p class="label-hint">As household admin, you can remove people from this household or transfer household ownership. Removing someone does not delete their login or affect any other household.</p>
        ${others.map(p => `<div class="account-item" data-household-member="${esc(p.user_id)}">
          <div><strong>${esc(p.name || 'Member')}</strong><small>${esc(p.role || 'member')}</small></div>
          <div class="account-actions">
            ${p.role === 'admin' ? '' : `<button type="button" class="account-btn" data-transfer="${esc(p.user_id)}" data-name="${esc(p.name || 'Member')}">Make admin</button>`}
            <button type="button" class="account-btn is-danger" data-remove="${esc(p.user_id)}" data-name="${esc(p.name || 'Member')}">Remove</button>
          </div>
        </div>`).join('') || '<p class="label-hint">There are no other household members.</p>'}
      </div>
      <p class="label-hint">Full account deletion is separate and remains available only to the account holder or an app-wide account approver.</p>`;
    container.onclick = async (event) => {
      const button = event.target.closest('[data-remove],[data-transfer]');
      if (!button || button.disabled) return;
      const target = button.dataset.remove || button.dataset.transfer;
      const name = button.dataset.name || '';
      const isTransfer = Boolean(button.dataset.transfer);
      const verb = isTransfer ? 'transfer household admin to' : 'remove from this household';
      const typed = window.prompt(`To ${verb}, type this member's exact name: ${name}`);
      if (typed === null) return;
      if (typed.trim() !== name.trim()) { window.UI.notify('The name did not match. No changes were made.'); return; }
      button.disabled = true;
      const approved = await window.UI.confirm(
        isTransfer ? `Transfer household ownership to ${name}? You will become a regular member.` : `Remove ${name} from this household? Their global account will remain active.`,
        isTransfer ? 'Transfer ownership' : 'Remove member'
      );
      if (!approved) { button.disabled = false; return; }
      try {
        await rpc(isTransfer ? 'household_transfer_admin' : 'household_remove_member', {
          p_target_user: target, p_confirm_name: typed.trim()
        });
        window.UI.notify(isTransfer ? `Household admin transferred to ${name}.` : `${name} was removed from this household.`);
        await window.DB.loadHousehold();
        const updated = await rpc('household_profiles').catch(() => []);
        render(container, updated, updated.find(p => p.user_id === window.DB.currentUser.id) || me);
      } catch (error) {
        button.disabled = false;
        window.UI.notify(error.message);
      }
    };
  }
  window.HouseholdAdmin = { render };
})();
