// Every export and import, run from the "Export & import" section of the header menu.
(() => {
  const busy = new Set();
  const row = (name) => document.querySelector(`[data-transfer="${name}"]`);

  // The status slot has a fixed size, so changing state never moves the menu.
  function setState(name, state) {
    const button = row(name);
    if (!button) return;
    button.dataset.state = state;
    button.setAttribute('aria-busy', String(state === 'busy'));
    button.querySelector('.transfer-status').textContent = { done: '✓', error: '!' }[state] || '';
  }

  function toast(message) {
    document.querySelector('.app-toast')?.remove();
    const el = Object.assign(document.createElement('div'), { className: 'app-toast', textContent: message });
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function download(filename, type, content) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Each returns a success message, or '' when there was nothing to do.
  const roster = async (format) => {
    const count = await window.HomeView.exportRoster(format);
    if (!count) { window.UI.notify('There are no roster entries to export. Check the filters on Home.'); return ''; }
    return `Exported ${count} roster ${count === 1 ? 'entry' : 'entries'}.`;
  };
  const ACTIONS = {
    'roster-ics': () => roster('ics'),
    'roster-csv': () => roster('csv'),
    'pay-csv': async () => {
      const month = await window.PayView.exportMonth();
      if (!month.count) { window.UI.notify(`There are no shifts in ${month.label} to export.`); return ''; }
      return `Exported pay for ${month.label}.`;
    },
    backup: async () => {
      const data = await window.DB.exportHousehold();
      download(`household-data-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', JSON.stringify(data, null, 2));
      return 'Household data exported.';
    },
    accounts: async () => { await window.AdminView.exportAccounts(); return 'Account list exported.'; }
  };

  async function run(name, action) {
    if (busy.has(name)) return;
    busy.add(name);
    setState(name, 'busy');
    try {
      const message = await action();
      setState(name, message ? 'done' : 'idle');
      if (message) toast(message);
    } catch (error) {
      setState(name, 'error');
      window.UI.notify(error?.message || 'That did not work. Please try again.');
    } finally {
      busy.delete(name);
    }
  }

  document.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-transfer]');
    if (!button) return;
    const name = button.dataset.transfer;
    // The file picker must open inside the tap itself, or iOS blocks it.
    if (name === 'import') { if (!busy.has(name)) document.getElementById('transfer-file')?.click(); return; }
    run(name, ACTIONS[name]);
  });

  document.addEventListener('change', (e) => {
    if (e.target.id !== 'transfer-file') return;
    const input = e.target, file = input.files?.[0];
    input.value = '';
    if (file) run('import', () => window.RosterView.importCalendar(file));
  });
})();
