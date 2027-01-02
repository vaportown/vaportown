// Choose a print without loading the editor. A shared recipe opens it directly.
const cover = document.querySelector('#cover');
const studio = document.querySelector('#studio');
// Keep #studio in the address. Once the router takes over, a delayed fragment
// jump in WebKit can blur the prompt and close previews as the reader types.
studio.removeAttribute('id');
const root = studio.querySelector('#coral-app');
const status = studio.querySelector('[role=status]');
const nav = document.querySelector('.head a[href="#studio"]');
const selected = () => encodeURIComponent(cover.querySelector('input[name=sample]:checked').value);

function selectPrint() {
  const recipe = '#coral=' + selected();
  for (const link of cover.querySelectorAll('[data-open-coral]')) {
    const view = Number(link.dataset.openCoral);
    link.hash = recipe + (view ? '&view=' + view : '') + (view === 2 ? '&face=4' : '');
  }
  // Assigning .hash would expand the link to an absolute HTTPS URL, which the phone header hides.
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
  suspend = await start(root);
  status.hidden = true;
}

let instance, suspend;
async function visit() {
  const open = location.hash === '#studio' || location.hash.startsWith('#coral=');
  if (!open) suspend?.();
  cover.hidden = open;
  studio.hidden = !open;
  nav.textContent = open ? 'Prints' : 'Open studio';
  nav.setAttribute('href', open ? '#cover' : '#coral=' + selected());
  if (!open) return;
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

// Keep the recipe fragment when a keyboard reader skips the header.
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  const main = document.querySelector('#main');
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.scrollIntoView();
});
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
