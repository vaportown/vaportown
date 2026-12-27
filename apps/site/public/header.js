// The page follows the system unless the reader chooses a theme.
const root = document.documentElement;
const picker = document.querySelector('.theme');
const colors = [...document.querySelectorAll('meta[name="theme-color"]')].map(meta => [meta, meta.media]);

function apply(theme) {
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
  for (const [meta, media] of colors) {
    meta.media = !root.dataset.theme ? media : media.includes(theme) ? 'all' : 'not all';
  }
  for (const option of picker.querySelectorAll('input')) {
    option.checked = option.value === (root.dataset.theme ?? 'system');
  }
  window.dispatchEvent(new Event('themechange'));
}

apply(root.dataset.theme);
picker.addEventListener('change', event => {
  const theme = event.target.value;
  apply(theme);
  try {
    if (theme === 'system') localStorage.removeItem('vapor-theme');
    else localStorage.setItem('vapor-theme', theme);
  } catch { /* Storage can be disabled. Keep the choice on this page. */ }
});
window.addEventListener('storage', event => {
  if (event.key === 'vapor-theme' || event.key === null) apply(event.newValue);
});

for (const menu of document.querySelectorAll('.head details')) {
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
}

// Announce each copy result to a screen reader.
const buttons = document.querySelectorAll('[data-copy]');
if (buttons.length) {
  const say = document.body.appendChild(document.createElement('p'));
  say.className = 'unseen'; say.setAttribute('role', 'status');
  for (const button of buttons) {
    const code = button.previousElementSibling;
    const label = button.querySelector('[data-copy-result] > span');
    const original = label.textContent;
    let timer;
    button.onclick = async () => {
      try { await navigator.clipboard.writeText(code.textContent); say.textContent = label.textContent = 'Copied'; }
      catch { getSelection().selectAllChildren(code); say.textContent = label.textContent = 'Selected'; }
      clearTimeout(timer);
      timer = setTimeout(() => { label.textContent = original; say.textContent = ''; }, 2000);
    };
  }
}
