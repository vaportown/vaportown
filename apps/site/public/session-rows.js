// The form affects this sample alone. The terminal owns the saved preference.
const form = document.querySelector('#session-rows form');
const [current, preview] = form.querySelectorAll('.example-row b');
const choices = form.elements.namedItem('detail');
const apply = form.querySelector('[type=submit]');
const cancel = form.elements.namedItem('cancel');
const message = form.querySelector('output');
const initial = current.textContent;
const initialChoice = form.querySelector('input[name=detail][checked]').value;

// Let people inspect a target without applying the layout or leaving the page.
for (const row of form.querySelectorAll('.example-row')) {
  const [label, title] = row.querySelectorAll('span');
  const inspect = document.createElement('button');
  inspect.type = 'button';
  inspect.className = 'inspect';
  inspect.textContent = title.textContent;
  inspect.setAttribute('aria-label', title.textContent + ' (' + label.textContent + '). Inspect session');
  inspect.onclick = () => {
    message.textContent = label.textContent + ' points to sample session ' + row.dataset.session + '.';
  };
  title.replaceWith(inspect);
}

function compare(reason) {
  preview.textContent = choices.value;
  apply.disabled = cancel.disabled = preview.textContent === current.textContent;
  message.textContent = reason || (apply.disabled ? 'This layout is in use.' : 'Select either title to see which session would open.');
}
function discard() {
  choices.value = current.textContent;
  compare('Canceled. The sample keeps ' + current.textContent + '.');
  form.querySelector(':checked').focus();
}
form.onchange = () => compare();
form.onsubmit = event => {
  event.preventDefault();
  current.textContent = choices.value;
  compare('Applied ' + choices.value + ' to the sample only.');
  form.querySelector(':checked').focus();
};
cancel.onclick = discard;
form.onkeydown = event => {
  if (event.key === 'Escape' && !cancel.disabled) {
    event.preventDefault();
    discard();
  }
};
form.onreset = event => {
  // The native reset would restore the radio after this handler reads it.
  event.preventDefault();
  current.textContent = initial;
  choices.value = initialChoice;
  compare('The sample is back at the start.');
};
compare();
form.classList.add('ready');
