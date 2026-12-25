// One-tap category choices, taken from the household's remembered categories. Text only.
(() => {
  const LIMIT = 8;
  function enhance(root) {
    const input = root.querySelector('#expense-category');
    if (!input || input.dataset.quickChoices === 'ready') return;
    input.dataset.quickChoices = 'ready';
    const names = [...root.querySelectorAll('#expense-category-suggestions option')].map(option => option.value).filter(Boolean).slice(0, LIMIT);
    const wrap = document.createElement('div');
    wrap.className = 'expense-category-choices';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Quick categories');
    const sync = () => wrap.querySelectorAll('button').forEach(button =>
      button.setAttribute('aria-pressed', String(button.textContent.toLowerCase() === input.value.trim().toLowerCase())));
    for (const name of names) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'expense-category-choice';
      button.textContent = name;
      button.addEventListener('click', event => {
        event.preventDefault();
        input.value = name;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      wrap.appendChild(button);
    }
    input.insertAdjacentElement('afterend', wrap);
    input.addEventListener('input', sync);
    input.addEventListener('change', sync);
    sync();
  }
  const root = document.getElementById('view-expenses');
  if (!root) return;
  new MutationObserver(() => enhance(root)).observe(root, { childList: true, subtree: true });
  enhance(root);
})();
