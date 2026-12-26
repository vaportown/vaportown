// Keep the page in place when someone picks a device. Swiping moves the same strip.
const strip = document.querySelector('.devices');
const links = document.querySelectorAll('.pair nav a');
function selectedDevice() {
  const onPhone = strip.scrollLeft < strip.firstElementChild.offsetWidth / 2;
  for (const link of links) {
    if ((link.hash === '#iphone') === onPhone) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
for (const link of links) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    strip.scrollTo({ left: document.querySelector(link.hash).offsetLeft });
  });
}
strip.addEventListener('scroll', selectedDevice);
selectedDevice();

// The links, including earlier bookmarks, work with CSS alone. Expose the
// active example to assistive technology on entry, back and forward.
const examples = [...document.querySelectorAll('.tour a')];
function selectedExample() {
  const step = document.querySelector('.story :target')?.closest('.step');
  const active = examples.find(link => link.hash === '#' + step?.id) ?? examples[0];
  for (const link of examples) {
    if (link === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', selectedExample);
selectedExample();
