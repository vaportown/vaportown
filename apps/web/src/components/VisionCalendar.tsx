// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { defaultLoanWeek, hasLoanWeek, loanDays, loanReturn, loanWeekFromSearch, loanWeekParams, loanWeekPath, type LoanWeek } from "@vaportown/domain";
import { useCodeCopy } from "./CodeCopyButton";

function ShareWeek({ url }: { readonly url: string }) {
  const { copy, copied } = useCodeCopy({ text: url, lang: "text" });
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (copied === false) {
      field.current?.focus();
      field.current?.select();
    }
  }, [copied]);

  return (
    <>
      <button type="button" className="vv-copy" onClick={copy} aria-live="polite">
        {copied === false ? "Retry copy" : copied ? "Link copied" : "Copy calendar link"}
      </button>
      {copied === false && (
        <label className="vv-manual">Copy the selected link
          <textarea readOnly rows={7} ref={field} value={url} onFocus={e => e.currentTarget.select()} />
        </label>
      )}
    </>
  );
}

// The ticket works even if the separate archive request fails.
export function VisionCalendar({ interactive }: { readonly interactive: boolean }) {
  const [input, setInput] = useState<LoanWeek | undefined>(() =>
    interactive ? loanWeekFromSearch(window.location.search) : defaultLoanWeek());
  const week = input ?? defaultLoanWeek();
  const { start, closed } = week;
  const { original, due, days } = loanReturn(start, closed);
  const result = !due ? "No open day" : due;
  const loans = useRef<HTMLFieldSetElement>(null);
  const example = due === original && loanDays.find(day => !closed.has(day));
  const verdict = !due ? "The desk stays closed all week. Ask the library for a date."
    : due === original ? "Both dates match."
    : closed.has(original) ? "The eight-day rule sends you to a closed desk."
    : "The eight-day rule gives you an extra day.";

  useEffect(() => {
    function restoreSharedWeek() {
      // A plain chapter link leaves a reader’s unshared edits alone.
      const url = new URL(window.location.href);
      if (hasLoanWeek(url.searchParams)) setInput(loanWeekFromSearch(url.search));
    }
    window.addEventListener("popstate", restoreSharedWeek);
    return () => window.removeEventListener("popstate", restoreSharedWeek);
  }, []);

  function change(next: LoanWeek) {
    setInput(next);
    // An edited or reset shared week should still work after a refresh.
    const url = new URL(window.location.href);
    if (hasLoanWeek(url.searchParams)) {
      loanWeekParams(next).forEach((value, key) => url.searchParams.set(key, value));
      window.history.replaceState(window.history.state, "", url);
    }
  }

  return (
    <section className="vv-ticket" aria-labelledby="loan-test-title">
      <div className="vv-stub">
        <div>
          <span className="vv-label">Tool library</span>
          <h2 id="loan-test-title">When is the drill due?</h2>
        </div>
        <span className="vv-stamp" aria-hidden="true">
          <span>Return</span>
          <b>{due?.slice(0, 3) ?? "Hold"}</b>
        </span>
      </div>
      <p>The program adds eight days. The library promises a week, extended until the desk opens.</p>
      {!input && <p role="alert">That link has an invalid week. We’ve shown the Wednesday example.</p>}
      <div className="vv-dates">
        <fieldset ref={loans} disabled={!interactive}>
          <legend>Borrowed on</legend>
          <div>{loanDays.map(day => (
            <label key={day}>
              <input type="radio" name="borrowed" value={day} aria-label={day} checked={day === start}
                onChange={() => change({ start: day, closed })} />
              <span>{day.slice(0, 3)}</span>
            </label>
          ))}</div>
        </fieldset>
        <fieldset disabled={!interactive}>
          <legend>Return desk closed on</legend>
          <div>{loanDays.map(day => (
            <label key={day}>
              <input type="checkbox" value={day} aria-label={day} checked={closed.has(day)}
                onChange={e => {
                  const next = new Set(closed);
                  if (e.currentTarget.checked) next.add(day);
                  else next.delete(day);
                  change({ start, closed: next });
                }} />
              <span>{day.slice(0, 3)}</span>
            </label>
          ))}</div>
        </fieldset>
      </div>
      <output aria-live="polite" aria-atomic="true">
        <span>Add eight days</span><strong>{original}{closed.has(original) ? " (closed)" : ""}</strong>
        <span>First open day</span><strong>{result}{days && ` (+${days} days)`}</strong>
      </output>
      {interactive && (
        <div className="vv-hint">
          <span aria-live="polite">{verdict}</span>{" "}
          {example && <button type="button" onClick={() => {
            change({ start: example, closed });
            loans.current?.querySelector<HTMLInputElement>(`input[value="${example}"]`)?.focus();
          }}>Try {example}</button>}
        </div>
      )}
      {interactive ? (
        <div className="vv-ticket-actions">
          <ShareWeek url={window.location.origin + loanWeekPath(week)} />
          <button type="button" onClick={() => change(defaultLoanWeek())}>Reset calendar</button>
        </div>
      ) : (
        <p>This example shows a Wednesday loan. Try Monday with the <a href="/examples/loan_dates.py" download>Python calendar</a>. The answers are Tuesday and Monday.</p>
      )}
    </section>
  );
}
