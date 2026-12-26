// Keep the current section in view in the index. A scroll never moves
// keyboard focus, changes the address, or adds to the reader's history.
const index = document.querySelector('#sections');
const links = [...index.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
// Filter the links only. A deep link, browser Find and copy always see the full guide.
const search = document.querySelector('.find-section input');
const status = document.querySelector('.contents .matches');
const terms = sections.map(heading => {
  const parts = [heading.textContent];
  for (let el = heading.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) {
    parts.push(el.textContent);
  }
  return parts.join(' ').toLowerCase().replace(/\s+/g, ' ');
});
function filter() {
  const query = search.value.trim().toLowerCase().replace(/\s+/g, ' ');
  let count = 0;
  links.forEach((link, i) => {
    link.hidden = !terms[i].includes(query);
    if (!link.hidden) count++;
  });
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
    const link = links.find(item => !item.hidden);
    if (link) {
      search.blur();
      link.click();
    }
  }
});
index.addEventListener('click', event => {
  if (event.target.closest('a') && search.value) reset();
});
search.parentElement.hidden = false;
filter();
let scheduled = false;
let current;
function mark() {
  scheduled = false;
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
  const line = Math.min(160, innerHeight / 3);
  // Several short sections can share the same final scroll position.
  // Follow the chosen anchor even when there was no scroll event.
  const target = sections.findIndex(h => h.id === location.hash.slice(1) &&
    h.getBoundingClientRect().top >= -1 && h.getBoundingClientRect().top < innerHeight);
  const next = atEnd ? (links[target] ?? links.at(-1))
    : links[sections.findLastIndex(h => h.getBoundingClientRect().top <= line)];
  if (next === current) return;
  current?.removeAttribute('aria-current');
  current = next;
  if (!current) return;
  current.setAttribute('aria-current', 'location');
  if (index.scrollHeight <= index.clientHeight || index.matches(':focus-within')) return;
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
