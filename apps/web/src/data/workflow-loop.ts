// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A local worked example, separate from the four pinned diagrams and the host.
// Only a faster passing result changes the baseline for the next attempt.
export const BASELINE_MS = 240;
export const TARGET_MS = 150;
export const samples = [
  { ms: 205, passes: true },
  { ms: 138, passes: false },
  { ms: 219, passes: true },
  { ms: 146, passes: true },
] as const;
export interface Attempt { ms: number; passes: boolean }
export function scoreAttempts(attempts: readonly Attempt[]) {
  let best = BASELINE_MS;
  const rows = [];
  for (const { ms, passes } of attempts) {
    if (best <= TARGET_MS || rows.length === samples.length) break;
    if (!Number.isSafeInteger(ms) || ms < 1 || ms > 9999) throw new RangeError("Expected 1 to 9,999 ms");
    const keep = passes && ms < best;
    const verdict = !passes ? "Tests failed" : !keep ? "No improvement" : "Kept";
    if (keep) best = ms;
    rows.push({ ms, best, verdict });
  }
  const reason = best <= TARGET_MS ? "Target reached" : rows.length === samples.length ? "Attempt limit reached" : "";
  return { rows, best, reason };
}

export const loopTitle = "Keep the fastest passing change";
export const loopRule = `Start at ${BASELINE_MS} ms. Try one change at a time. Run the same benchmark and tests after each edit. Keep only a faster result that passes. Stop at ${TARGET_MS} ms or after ${samples.length} attempts.`;
export const loopBrief = `Improve the response time in a disposable checkout. Measure the baseline with the project’s benchmark. Use the same inputs and compare medians. Make one small change at a time. Run the tests and the benchmark again. Keep a change only when the tests pass and the median improves. Otherwise return to the last passing version without touching unrelated work. Record each measurement, the revision, and the reason. Stop at ${TARGET_MS} ms or after ${samples.length} attempts. If a check is missing or unreliable, pause and ask me before continuing. Show me the evidence before publishing anything.`;
export const loopLesson = "A 138 ms run with failing tests loses to a passing 205 ms run. A checkpoint tells the next session which revision to keep and how many tries remain.";
export const loopMarkdown = `## ${loopTitle}

${loopRule}

${loopLesson}

[Try the sample measurements](/workflows#improve)

### Brief to adapt

${loopBrief}`;

export function loopHtml() {
  const { rows, reason } = scoreAttempts(samples);
  const results = rows.map((row, i) => `<li><span>${i + 1}. ${row.ms} ms</span>
    <strong data-kept="${row.verdict === "Kept"}">${row.verdict}</strong></li>`).join("");
  return `<section class="wf-loop" id="improve" aria-labelledby="loop-title">
    <div>
      <span class="wf-kicker">Practice · Improving a score</span>
      <h2 id="loop-title">${loopTitle}</h2><p>${loopRule}</p>
      <p>${loopLesson}</p>
      <details class="wf-brief"><summary>Ask your agent</summary>
        <p data-workflow-brief>${loopBrief}</p>
      </details>
    </div>
    <div class="wf-trial" data-practice="loop">
      <div class="wf-trial-meta"><strong>Sample results</strong><span>${reason}</span></div>
      <ol aria-label="Sample attempts" data-type="ui">${results}</ol>
    </div>
  </section>`;
}
