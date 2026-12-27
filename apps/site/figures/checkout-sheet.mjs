// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The checkout workbook from the Mac and iPhone tour. All cells are local.
// Only the outer figure has a playback control. Nothing in the drawing
// opens a document, accepts input, or sends a request to Google.
const icons = {
  star: "m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.5-5.6-3-5.6 3 1.2-6.5L3 9.6l6.3-.8Z",
  folder: "M2.5 6h7l2 2H21v11H2.5Zm7.5 5-3 2.5L10 16m-3-2.5h9",
  saved: "M7.5 18H6a4.5 4.5 0 0 1-.3-9 6.5 6.5 0 0 1 12.3 1 4 4 0 0 1 0 8h-2m-7-5 2.5 2.5L16 11",
  lock: "M6 10h12v10H6zM8.5 10V7a3.5 3.5 0 0 1 7 0v3M12 14v2",
  search: "M16 16l5 5M4 10.5a6.5 6.5 0 1 1 13 0 6.5 6.5 0 1 1-13 0Z",
  undo: "m9 5-5 5 5 5M4 10h10a5 5 0 1 1 0 10h-3",
  redo: "m15 5 5 5-5 5m5-5H10a5 5 0 1 0 0 10h3",
  print: "M7 8V4h10v4M6 16H3V9h18v7h-3m-11-3h10v7H7zm10-2h1",
  paint: "M4 3h13v5H4zM17 5h3v6h-9v3m-1 0h2v7h-2z",
  plus: "M12 4v16M4 12h16",
  list: "M4 6h16M4 12h16M4 18h16",
  down: "m7 10 5 5 5-5",
};

const icon = name => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const checks = [
  ['Add an item', 'Item count updates'],
  ['Apply a coupon', 'Discount applied'],
  ['Choose delivery', 'Total includes shipping'],
  ['Enter card details', 'Card number accepted'],
  ['Tap Pay', 'Keyboard covers Pay on iPhone'],
  ['Send receipt', 'Receipt delivered'],
];
const failed = checks.findIndex(([name]) => name === 'Tap Pay');
const result = (name, note, i) => `<tr${i === failed ? ' class="gs-issue"' : ''}>
  <td>${i + 2}</td><th><span>${name}</span>${i === failed ? '<span class="gs-after"></span>' : ''}</th>
  <td><span class="gs-chip">${i === failed ? 'Failed' : 'Passed'}<i></i></span></td>
  <td><span>${note}</span></td></tr>`;

export const sheetMark = `<svg viewBox="0 0 40 40" width="32" height="32" fill="none">
      <rect x="2" y="8" width="31" height="25" rx="4" fill="#12ba65"/>
      <rect x="8" y="11" width="30" height="20" rx="4" fill="#008c4d"/>
      <path d="M4 16h29M12 10v21" stroke="#fff" stroke-width="2.8"/>
    </svg>`;

export const sheet = `<div class="gs-sheet">
  <div class="gs-title">
    ${sheetMark}
    <div class="gs-file">
      <div>Payment tests ${icon('star')}${icon('folder')}${icon('saved')}</div>
      <div>File Edit View Insert Format Data Tools Help</div>
    </div>
    <div class="gs-share">${icon('lock')}Share<i></i></div>
    <span class="gs-avatar gs-profile"><span class="gs-work">W</span><span class="gs-personal">M</span></span>
  </div>
  <div class="gs-toolbar">
    <div>${['search', 'undo', 'redo', 'print', 'paint'].map(icon).join('')}</div>
    <div>100% <i></i></div>
    <div><b></b>$ % .0 .00 123</div>
    <div><b></b>Arial <i></i><b></b> - <span>10</span> +</div>
    <div><b></b><strong>B</strong><em>I</em><s>S</s><u>A</u></div>
  </div>
  <div class="gs-formula">
    <span><b class="gs-before">A1</b><b class="gs-after">A${failed + 2}</b><i></i></span>
    <em>fx</em><div class="gs-before">Test</div><div class="gs-after">${checks[failed][0]}</div>
  </div>
  <div class="gs-cells">
    <table>
      <colgroup><col><col><col><col></colgroup>
      <thead>
        <tr class="gs-letters"><td></td><th>A</th><th>B</th><th>C</th></tr>
        <tr><td>1</td>${['Test','Result','Notes'].map(h => `<th>${h}${icon('down')}</th>`).join('')}</tr>
      </thead>
      <tbody>${checks.map(([name,note],i) => result(name,note,i)).join('')}</tbody>
    </table>
  </div>
  <div class="gs-tabs">${icon('plus')}${icon('list')}<span>Mobile<i></i></span><span>Desktop<i></i></span></div>
  <div class="gs-chooser">
    <div>Demo profile</div>
    <span class="gs-avatar">M</span>
    <strong>Hi, Maya</strong>
    <div class="gs-choice"><span class="gs-avatar">W</span><span>Work<small>maya@work.example</small></span></div>
  </div>
</div>`;
