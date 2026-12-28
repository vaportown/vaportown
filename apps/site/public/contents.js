// Keep the current section in view in the index. A scroll never moves
// keyboard focus, changes the address, or adds to the reader's history.
const index = document.querySelector('#sections');
const links = [...index.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
// Filter the links only. A deep link, browser Find and copy always see the full guide.
const search = document.querySelector('.find-section input');
const status = document.querySelector('.contents .matches');
// Add the more specific destinations only while filtering. Keep the ordinary
// index short and keep the headings in the guide available to browser Find.
const entries = [...document.querySelectorAll('.chapters > :is(h2,h3)[id]')].map(heading => {
  let link = links[sections.indexOf(heading)];
  if (!link) {
    link = document.createElement('a');
    link.href = '#' + heading.id;
    link.textContent = heading.textContent;
  }
  const parts = [heading.textContent];
  const flags = new Set();
  for (let el = heading.nextElementSibling; el && !el.matches('h2, h3'); el = el.nextElementSibling) {
    parts.push(el.textContent);
    for (const code of el.querySelectorAll('code')) {
      if (code.closest('pre')) continue;
      const flag = code.textContent.split(/\s+/, 1)[0];
      if (flag.startsWith('--')) flags.add(flag.toLowerCase());
    }
  }
  return { link, flags, title: parts[0].toLowerCase(), terms: parts.join(' ').toLowerCase().replace(/\s+/g, ' ') };
});
function filter() {
  const query = search.value.trim().toLowerCase().replace(/\s+/g, ' ');
  // A flag explained in prose comes before an example that uses it.
  const rank = item => item.title.includes(query) ? 2 : Number(item.flags.has(query));
  const matches = query ? entries.filter(item => item.terms.includes(query))
    .sort((a, b) => rank(b) - rank(a))
    .map(item => item.link) : links;
  index.replaceChildren(...matches);
  index.scrollTop = 0;
  const count = matches.length;
  status.textContent = !query ? '' : count === 1 ? '1 section' : count ? count + ' sections' : 'No matching sections';
}
function reset() {
  search.value = '';
  filter();
}
search.addEventListener('input', filter);
search.addEventListener('keydown', event => {
  if (event.key === 'Escape') reset();
  if (event.key === 'Enter' && !event.isComposing) {
    const link = index.querySelector('a');
    if (link) {
      search.blur();
      link.click();
    }
  }
});
index.addEventListener('click', event => {
  if (event.target.closest('a') && search.value && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) reset();
});
search.parentElement.hidden = false;
filter();
let scheduled = false;
let current;
function mark() {
  scheduled = false;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
  let next;
  if (atEnd) {
    // Several short sections can share the same final scroll position.
    // Follow the chosen anchor even when there was no scroll event.
    const id = location.hash.slice(1);
    const target = sections.findIndex(h => {
      if (h.id !== id) return false;
      const top = h.getBoundingClientRect().top;
      return top >= -1 && top < innerHeight;
    });
    next = links[target] ?? links.at(-1);
  } else {
    const line = Math.min(160, innerHeight / 3);
    next = links[sections.findLastIndex(h => h.getBoundingClientRect().top <= line)];
  }
  if (next === current) return;
  current?.removeAttribute('aria-current');
  current = next;
  if (!current) return;
  current.setAttribute('aria-current', 'location');
  if (search.value || index.scrollHeight <= index.clientHeight || index.matches(':focus-within')) return;
  const top = current.offsetTop;
  if (top < index.scrollTop || top + current.offsetHeight > index.scrollTop + index.clientHeight) {
    index.scrollTop = top - index.clientHeight / 2;
  }
}
function update() {
  if (!scheduled) requestAnimationFrame(mark);
  scheduled = true;
}
for (const event of ['scroll', 'resize', 'pageshow', 'hashchange']) window.addEventListener(event, update);
document.fonts.ready.then(update);
