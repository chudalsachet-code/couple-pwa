// Add one-tap category choices to the expense form without changing its save model.
(() => {
  const categories = [
    ['🛒', 'Groceries'], ['🏠', 'Rent & bills'], ['🚗', 'Transport'],
    ['☕', 'Eating out'], ['🪴', 'Home'], ['💊', 'Health'],
    ['🎬', 'Entertainment'], ['📦', 'General']
  ];
  function enhance(root) {
    const input = root.querySelector('#expense-category');
    if (!input || input.dataset.quickChoices === 'ready') return;
    input.dataset.quickChoices = 'ready';
    const wrap = document.createElement('div');
    wrap.className = 'expense-category-choices';
    wrap.setAttribute('aria-label', 'Quick categories');
    for (const [symbol, name] of categories) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'expense-category-choice';
      button.dataset.category = name;
      button.innerHTML = '<span aria-hidden="true"></span><span></span>';
      button.children[0].textContent = symbol;
      button.children[1].textContent = name;
      button.addEventListener('click', () => {
        input.value = name;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        wrap.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      });
      button.setAttribute('aria-pressed', String(input.value.toLowerCase() === name.toLowerCase()));
      wrap.appendChild(button);
    }
    input.insertAdjacentElement('afterend', wrap);
    input.addEventListener('change', () => {
      wrap.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category.toLowerCase() === input.value.trim().toLowerCase())));
    });
  }
  const root = document.getElementById('view-expenses');
  if (!root) return;
  new MutationObserver(() => enhance(root)).observe(root, { childList: true, subtree: true });
  enhance(root);
})();
