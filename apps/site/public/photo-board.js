// Search the rendered records so the sample works without a service or a second copy of the data.
const board = document.getElementById('field-sample');
const search = board.querySelector('input');
const rows = [...board.querySelectorAll('li')];
const buttons = board.querySelectorAll('[aria-pressed]');
const reset = board.querySelector('.reset');
const matches = board.querySelector('.field-matches');

function highlight(node, query) {
  const text = node.textContent;
  const start = query ? text.toLowerCase().indexOf(query) : -1;
  if (start < 0) {
    node.textContent = text;
    return false;
  }
  const mark = document.createElement('mark');
  mark.textContent = text.slice(start, start + query.length);
  node.replaceChildren(text.slice(0, start), mark, text.slice(start + query.length));
  return true;
}

function filter(topic) {
  const query = search.value.trim().toLowerCase();
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === topic));
  for (const row of rows) {
    const hits = [...row.querySelectorAll('p,code,small')].map(node => highlight(node, query));
    row.hidden = topic ? row.dataset.scene !== topic.textContent : query !== '' && !hits.includes(true);
  }
  const found = rows.filter(row => !row.hidden);
  board.dataset.scene = found[0]?.dataset.scene ?? '';
  matches.scrollTop = 0;
  matches.querySelector('[role=status]').textContent = found.length + ' of ' + rows.length + ' records';
  matches.querySelector('.field-empty').textContent = found.length ? '' : 'No matches. Try “crop” or reset.';
  reset.disabled = !search.value && !topic;
}
for (const button of buttons) button.onclick = () => {
  search.value = '';
  filter(button.getAttribute('aria-pressed') === 'true' ? null : button);
};
search.oninput = () => filter();
reset.onclick = () => { search.value = ''; filter(); search.focus(); };
filter(search.value ? null : buttons[0]);
