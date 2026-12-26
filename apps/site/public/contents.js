// Keep the current section in view in the index. A scroll never moves
// keyboard focus, changes the address, or adds to the reader's history.
const index = document.querySelector('.contents');
const links = [...index.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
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
