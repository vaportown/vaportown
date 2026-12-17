// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import "./checkout-sheet.css";

export type Sheet = "Mobile" | "Desktop";

// Two local fixtures. The selected cell, formula bar, and answer all use
// the same test result. The illustration never loads a document or sign-in.
const checks = [
  ["Add an item", "Cart", "Item count updates"],
  ["Apply a coupon", "Cart", "Discount applied"],
  ["Choose delivery", "Shipping", "Total includes shipping"],
  ["Enter card details", "Payment", "Card number accepted"],
  ["Tap Pay", "Payment", "Pay stays visible"],
  ["Send receipt", "Email", "Receipt delivered"],
] as const;

function results(sheet: Sheet) {
  return checks.map(([name, area, note]) => {
    const failed = name === "Tap Pay" && sheet === "Mobile";
    return {
      name, area, failed,
      device: sheet === "Mobile" ? "iPhone" : "Mac",
      note: failed ? "The keyboard covers Pay on iPhone." : note,
    };
  });
}

export function sheetResult(sheet: Sheet) {
  const rows = results(sheet);
  const issue = rows.find(row => row.failed);
  return {
    failed: Boolean(issue),
    answer: issue ? issue.note : "All " + rows.length + " checkout tests passed on Mac.",
  };
}

const icons = {
  star: "m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.5-5.6-3-5.6 3 1.2-6.5L3 9.6l6.3-.8Z",
  folder: "M2.5 6h7l2 2H21v11H2.5Zm7.5 5-3 2.5L10 16m-3-2.5h9",
  saved: "M7.5 18H6a4.5 4.5 0 0 1-.3-9 6.5 6.5 0 0 1 12.3 1 4 4 0 0 1 0 8h-2m-7-5 2.5 2.5L16 11",
  clock: "M3 10a9 9 0 1 1 .8 6M3 5v5h5m4-3v5l4 2",
  comment: "M3 4h18v13H8l-5 4zM7 8h10M7 12h7",
  video: "M3 6h12v12H3zM15 11l6-4v10l-6-4",
  lock: "M6 10h12v10H6zM8.5 10V7a3.5 3.5 0 0 1 7 0v3M12 14v2",
  search: "M16 16l5 5M4 10.5a6.5 6.5 0 1 1 13 0 6.5 6.5 0 1 1-13 0Z",
  undo: "m9 5-5 5 5 5M4 10h10a5 5 0 1 1 0 10h-3",
  redo: "m15 5 5 5-5 5m5-5H10a5 5 0 1 0 0 10h3",
  print: "M7 8V4h10v4M6 16H3V9h18v7h-3m-11-3h10v7H7zm10-2h1",
  paint: "M4 3h13v5H4zM17 5h3v6h-9v3m-1 0h2v7h-2z",
  fill: "m3 12 8-8 8 8-8 8zM7 3l6 6m-9 3h14m2 3 1 2a1.3 1.3 0 1 1-2 0z",
  border: "M4 4h16v16H4zM4 12h16M12 4v16",
  align: "M3 5h18M3 10h12M3 15h18M3 20h12",
  link: "M8 7H7a5 5 0 1 0 0 10h1m8 0h1A5 5 0 0 0 17 7h-1M8 12h8",
  filter: "M3 6h18m-15 6h12m-9 6h6",
  plus: "M12 4v16M4 12h16",
  list: "M4 6h16M4 12h16M4 18h16",
  down: "m7 10 5 5 5-5",
} as const;

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function SheetChrome({ work }: { work: boolean }) {
  return <>
    <div className="gs-title" aria-hidden="true">
      <svg viewBox="0 0 40 40" width="40" height="40" fill="none">
        <rect x="2" y="8" width="31" height="25" rx="4" fill="#12ba65" />
        <rect x="8" y="11" width="30" height="20" rx="4" fill="#008c4d" />
        <path d="M4 16h29M12 10v21" stroke="#fff" strokeWidth="2.8" />
      </svg>
      <div className="gs-file">
        <div>{work ? "Checkout tests" : "Untitled spreadsheet"} <Icon name="star" /><Icon name="folder" /><Icon name="saved" /></div>
        <div>File　Edit　View　Insert　Format　Data　Tools　Extensions　Help</div>
      </div>
      <Icon name="clock" /><Icon name="comment" /><Icon name="video" />
      <div className="gs-share"><Icon name="lock" />Share<i /></div>
      <span className="gs-avatar" data-work={work || undefined}>{work ? "W" : "M"}</span>
    </div>
    <div className="gs-toolbar" aria-hidden="true">
      <div><Icon name="search" /><Icon name="undo" /><Icon name="redo" /><Icon name="print" /><Icon name="paint" /></div>
      <div>100% <i /></div>
      <div><b /> $　%　.0　.00　123</div>
      <div><b /> Arial　<i /><b /> − <span>10</span> +</div>
      <div><b /><strong>B</strong> <em>I</em> <s>S</s> <u>A</u></div>
      <div><b /><Icon name="fill" /><Icon name="border" /></div>
      <div><b /><Icon name="align" /><i /><Icon name="link" /><Icon name="comment" /><Icon name="filter" /></div>
    </div>
  </>;
}

export function CheckoutSheet({ sheet, choose, answered, choosing, onChooseWork, cursor }: {
  readonly sheet: Sheet;
  readonly choose: (sheet: Sheet) => void;
  readonly answered: boolean;
  readonly choosing: boolean;
  readonly onChooseWork: () => void;
  readonly cursor: boolean;
}) {
  const rows = results(sheet);
  const failure = rows.findIndex(test => test.failed);
  const focus = answered && failure >= 0 ? failure : 0;
  return (
    <div className="gs-sheet" data-sample-site="sheets">
      <SheetChrome work={!choosing} />
      <div className="gs-formula" aria-hidden="true">
        <span>A{choosing ? 1 : focus + 2} <i /></span><em>fx</em>{!choosing && rows[focus]!.name}
      </div>
      <div className="gs-cells">
        <table aria-label={choosing ? "Blank spreadsheet" : sheet + " checkout tests"}>
          <colgroup><col /><col /><col /><col /><col /><col /></colgroup>
          <thead>
            <tr className="gs-letters" aria-hidden="true">
              <td /><th data-selected>A</th><th>B</th><th>C</th><th>D</th><th>E</th>
            </tr>
            {!choosing && <tr><td aria-hidden="true">1</td>
              {["Test", "Result", "Step", "Device", "Notes"].map(h => (
                <th key={h} scope="col">{h}<Icon name="down" /></th>
              ))}
            </tr>}
          </thead>
          <tbody>
            {choosing ? Array.from({ length: rows.length + 1 }, (_, i) => (
              <tr key={i}>
                <td data-selected={i === 0 || undefined}>{i + 1}</td>
                <td data-active={i === 0 || undefined} /><td /><td /><td /><td />
              </tr>
            )) : rows.map(({ name, area, failed, device, note }, i) => (
              <tr key={name} data-found={answered && (failure < 0 || failed) || undefined}>
                <td aria-hidden="true" data-selected={i === focus || undefined}>{i + 2}</td>
                <th scope="row" data-active={i === focus || undefined}>{name}</th>
                <td><span className="gs-chip" data-failed={failed || undefined}>{failed ? "Failed" : "Passed"}<i /></span></td>
                <td>{area}</td><td>{device}</td><td>{note}</td>
              </tr>
            ))}
            {[8, 9].map(n => (
              <tr key={n} className="gs-empty" aria-hidden="true">
                <td>{n}</td><td /><td /><td /><td /><td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="gs-tabs" role="group" aria-label="Test sheets">
        <Icon name="plus" /><Icon name="list" />
        {choosing ? <button type="button" disabled aria-pressed="true">Sheet1<i /></button> : (["Mobile", "Desktop"] as const).map(name => (
          <button type="button" key={name} aria-pressed={name === sheet} data-next={name === sheet && !answered ? "" : undefined}
            onClick={() => choose(name)}>{name}<i /></button>
        ))}
      </div>
      {choosing && (
        <div className="gs-chooser">
          <div>Demo profile</div>
          <span className="gs-avatar" aria-hidden="true">M</span>
          <strong>Hi, Maya!</strong>
          <button type="button" onClick={onChooseWork} aria-label="Choose Work" data-next>
            <span className="gs-avatar" aria-hidden="true">W</span>
            <span>Work<small>maya@work.example</small></span>
            {cursor && <DemoCursor />}
          </button>
        </div>
      )}
    </div>
  );
}

export function DemoCursor() {
  return <svg className="bh-cursor" aria-hidden="true" viewBox="0 0 26 30" width="26" height="30">
    <path d="M2 2v21l6-6 5 10 4-2-5-10h9Z" fill="#111" stroke="white" strokeWidth="1.5" />
  </svg>;
}
