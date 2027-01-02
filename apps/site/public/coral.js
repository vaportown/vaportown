// Choose a print without loading the editor. A shared recipe opens it directly.
const cover = document.querySelector('#cover');
const studio = document.querySelector('#studio');
const root = studio.querySelector('#coral-app');
const status = studio.querySelector('[role=status]');
const nav = document.querySelector('.head a[href="#studio"]');
const selected = () => cover.querySelector('input[name=sample]:checked').value;

function selectPrint() {
  const recipe = '#coral=' + selected();
  for (const link of cover.querySelectorAll('[data-open-coral]')) {
    const view = link.dataset.openCoral;
    link.setAttribute('href', recipe + (view === '0' ? '' : '&view=' + view) + (view === '2' ? '&face=4' : ''));
  }
  for (const link of cover.querySelectorAll('[data-scene-site]')) link.hash = recipe;
  if (!cover.hidden) nav.setAttribute('href', recipe);
}

async function load() {
  status.textContent = 'Loading the pattern studio…';
  const base = studio.dataset.root + '/studio/';
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = base + 'style.css';
  const style = new Promise((resolve, reject) => {
    sheet.onload = resolve;
    sheet.onerror = reject;
  });
  document.head.append(sheet);
  const [{ start }] = await Promise.all([import(base + 'controller.mjs'), style]);
  await start(root);
  status.hidden = true;
}

let instance;
async function visit() {
  const open = location.hash === '#studio' || location.hash.startsWith('#coral=');
  cover.hidden = open;
  studio.hidden = !open;
  nav.textContent = open ? 'Prints' : 'Open studio';
  nav.setAttribute('href', open ? '#cover' : '#coral=' + selected());
  if (!open) {
    root.querySelector('[data-action=play][aria-label="Pause animation"]')?.click();
    return;
  }
  if (!instance) {
    instance = load().catch(() => {
      status.textContent = 'The studio could not load. Check your connection and ';
      const retry = document.createElement('a');
      retry.href = location.href;
      retry.addEventListener('click', event => { event.preventDefault(); location.reload(); });
      retry.textContent = 'reload this print';
      status.append(retry, '.');
    });
  }
  await instance;
}

cover.addEventListener('change', selectPrint);
window.addEventListener('pageshow', selectPrint);
window.addEventListener('hashchange', () => {
  visit();
  window.scrollTo(0, 0);
  const target = cover.hidden ? root : cover;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
});
selectPrint();
visit();
