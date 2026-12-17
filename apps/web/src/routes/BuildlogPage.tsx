// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useEffect, useMemo, useState } from "react";
import type { BuildlogDataset } from "@vaportown/contracts";
import {
  buildBuildlogVelocityModel,
  buildlogProviderOf,
  createBuildlogEssayAnalysis,
  parseIsoTzOffsetMinutes,
  selectBuildlogEssayProvider,
} from "@vaportown/domain";
import type { BuildlogEssayProvider } from "@vaportown/domain";
import { VaporPlume } from "../components/VaporMark";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { EssayDistributions } from "../components/buildlog/EssayDistributions";
import { EssayTokenFlow, measuredTraffic, tokenNumber } from "../components/buildlog/EssayTokens";
import { EssayTrail } from "../components/buildlog/EssayTrail";
import {
  ALL_VELOCITY_SIGNALS,
  toggleVelocitySignal,
  type VelocitySignalId,
  type VelocitySignalState,
} from "../components/buildlog/VelocityComboChart";
import {
  VelocityDailyChart,
  formatCompactCount,
  formatUsd,
} from "../components/buildlog/VelocityDailyChart";
import { VelocityDailyLog } from "../components/buildlog/VelocityDailyLog";
import { VelocityProjectMatrix } from "../components/buildlog/VelocityProjectMatrix";
import {
  PROVIDERS,
  ProviderMark,
  clock,
  dayClock,
  duration,
  localDate,
  measured,
  number,
  utcLabel,
} from "../components/buildlog/essay";
import captureUrl from "../data/buildlog.generated.json?url";
import "../styles/buildlog.css";
import "../styles/buildlog-velocity.css";

const EMPTY_ATTRIBUTION = {
  deliveries: [],
  verifiedPullRequests: 0,
  ambiguousPullRequests: 0,
  unlinkedPullRequests: 0,
};

let cachedCapture: BuildlogDataset | null = null;
let pendingCapture: Promise<BuildlogDataset> | null = null;

function loadCapture(retry = false): Promise<BuildlogDataset> {
  if (cachedCapture) return Promise.resolve(cachedCapture);
  if (!pendingCapture) {
    pendingCapture = fetch(captureUrl, { cache: retry ? "reload" : "force-cache" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Capture unavailable");
        const value = (await response.json()) as BuildlogDataset;
        if (
          value?.schemaVersion !== 1 ||
          !value.meta ||
          !value.stats ||
          !Array.isArray(value.repos) ||
          !Array.isArray(value.chapters) ||
          (value.operator !== undefined && !Array.isArray(value.operator.events))
        ) {
          throw new Error("Capture unavailable");
        }
        cachedCapture = value;
        return value;
      })
      .catch((error) => {
        pendingCapture = null;
        throw error;
      });
  }
  return pendingCapture;
}

export function BuildlogPage() {
  const [capture, setCapture] = useState(cachedCapture);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadCapture()
      .then((value) => {
        if (active) setCapture(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (capture) return <BuildlogVelocityView dataset={capture} />;

  return (
    <article className="panel t-paper be-essay">
      <div className="be-shell be-cover be-capture-state">
        <div className="be-kicker">Vapor / Engineering log</div>
        <h1>Building Vapor</h1>
        {failed ? (
          <div role="alert">
            <p>The recorded capture could not be opened.</p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                loadCapture(true)
                  .then(setCapture)
                  .catch(() => setFailed(true));
              }}
            >
              Try the capture again
            </button>
            <a href="/buildlog.md">Read the Markdown edition</a>
            <a href="/prompts">Read the first ten days of prompts</a>
          </div>
        ) : (
          <p role="status">Opening the recorded capture…</p>
        )}
      </div>
    </article>
  );
}

function BuildlogVelocityView({ dataset: DATA }: { readonly dataset: BuildlogDataset }) {
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [signals, setSignals] = useState<VelocitySignalState>(ALL_VELOCITY_SIGNALS);
  const [activeProvider, setActiveProvider] = useState<BuildlogEssayProvider | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);

  function handleToggleSignal(signal: VelocitySignalId) {
    setSignals((current) => toggleVelocitySignal(current, signal));
  }

  const offset = parseIsoTzOffsetMinutes(DATA.stats.spanStart);
  const timezone = utcLabel(offset);

  const velocity = useMemo(
    () => buildBuildlogVelocityModel(DATA, { repo: selectedRepo, tzOffsetMinutes: offset }),
    [DATA, selectedRepo, offset],
  );
  const analysis = useMemo(
    () => createBuildlogEssayAnalysis(DATA.operator?.events ?? [], DATA.operator?.attribution ?? EMPTY_ATTRIBUTION),
    [DATA],
  );
  const selection = useMemo(
    () => selectBuildlogEssayProvider(analysis, activeProvider),
    [analysis, activeProvider],
  );

  const events = DATA.operator?.events ?? [];
  const tokenRows = DATA.operator?.tokenUsage ?? [];
  const workers = DATA.operator?.workerTokenUsage ?? [];
  const traffic = measuredTraffic([...tokenRows, ...workers]);
  const workerSessions = workers.reduce((sum, row) => sum + row.coveredSessions, 0);
  const discoveredWorkers = workers.reduce((sum, row) => sum + row.discoveredSessions, 0);
  const coveredPrompts = tokenRows.reduce((sum, row) => sum + row.coveredPrompts, 0);
  const coveredSessions = tokenRows.reduce((sum, row) => sum + row.coveredSessions, 0);
  const capturedSessions = new Set(events.map((event) => `${buildlogProviderOf(event)}:${event.sessionKey}`)).size;
  const coverage = analysis.attribution;
  const summary = selection.summary;
  const sourceTitle = activeProvider ? PROVIDERS[activeProvider].label : "All captured sources";
  const typical = [...selection.linkedOutcomes].sort(
    (a, b) => a.changedLines! - b.changedLines!,
  )[Math.floor(selection.linkedOutcomes.length / 2)];
  const focusedPromptId = selection.linkedOutcomes.some((p) => p.promptId === selectedPromptId)
    ? selectedPromptId
    : typical?.promptId ?? null;

  function jumpToDay(date: string) {
    const el = document.getElementById(`day-${date}`);
    el?.scrollIntoView({ block: "start", behavior: "instant" });
    el?.focus({ preventScroll: true });
  }

  // The router may try to restore a fragment before the capture has loaded.
  useEffect(() => {
    const date = /^#day-(\d{4}-\d{2}-\d{2})$/.exec(window.location.hash)?.[1];
    if (date) jumpToDay(date);
  }, []);

  function chooseProvider(provider: BuildlogEssayProvider | null) {
    setActiveProvider(provider);
    setSelectedPromptId(null);
  }

  const hasSpan = DATA.stats.spanStartMs > 0 && DATA.stats.spanEndMs > 0;
  const startDate = velocity.dates[0] ?? (hasSpan ? localDate(DATA.stats.spanStartMs, offset) : null);
  const endDate = velocity.dates.at(-1) ?? (hasSpan ? localDate(DATA.stats.spanEndMs, offset) : null);
  const updatedMs = Date.parse(DATA.meta.updatedAt);

  return (
    <article className="panel t-paper be-essay">
      <header className="be-cover be-shell" id="velocity">
        <div className="be-kicker be-masthead">
          <VaporPlume /> Vapor / Engineering log{" "}
          <span>
            {startDate && endDate
              ? `${startDate === endDate ? startDate : `${startDate} → ${endDate}`} · ${timezone}`
              : timezone}
          </span>
        </div>

        <div className="be-atlas-cover">
          <div>
            <h1>{DATA.meta.title}</h1>
            <a className="bv-prompts" href="/prompts">Browse prompts by topic →</a>
          </div>
          <p className="bv-cover-lead">
            {DATA.meta.subtitle} This snapshot spans {DATA.stats.totalRepos}{" "}
            {DATA.stats.totalRepos === 1 ? "repository" : "repositories"} and {velocity.dates.length}{" "}
            {velocity.dates.length === 1 ? "calendar day" : "calendar days"}. The first and last days can be partial.
          </p>
        </div>

        <dl className="be-topline" aria-label="Totals for this snapshot">
          <div data-metric="commits">
            <dt>Commits &amp; PRs</dt>
            <dd>{number(DATA.stats.totalCommits)}</dd>
            <small>
              {number(velocity.projects.grandTotal.prs)} PRs · {DATA.stats.commitsPerHour} commits/hr
            </small>
          </div>
          <div data-metric="changed-lines">
            <dt>Changed lines</dt>
            <dd>{formatCompactCount(DATA.stats.totalInsertions + DATA.stats.totalDeletions)}</dd>
            <small>
              +{formatCompactCount(DATA.stats.totalInsertions)} / −
              {formatCompactCount(DATA.stats.totalDeletions)}
            </small>
          </div>
          <div data-metric="tokens">
            <dt>
              <a href="#sources">Tokens processed ↓</a>
            </dt>
            <dd>{tokenNumber(traffic?.total ?? null)}</dd>
            <small>
              {traffic && traffic.cache !== null && traffic.total > 0
                ? `${((100 * traffic.cache) / traffic.total).toFixed(1)}% cached · ${formatCompactCount(velocity.totals.trailTokens)} Trail`
                : `${formatCompactCount(velocity.totals.trailTokens)} Trail tokens`}
            </small>
          </div>
          <div data-metric="prompts">
            <dt>Human prompts</dt>
            <dd>{number(analysis.totals.prompts)}</dd>
            <small>
              {velocity.totals.trailFuelDollars === null
                ? "No priced calls"
                : `${formatUsd(velocity.totals.trailFuelDollars)} at reference API prices`}
            </small>
          </div>
          <div data-metric="delivery">
            <dt>Prompt → merge · median</dt>
            <dd>{duration(analysis.totals.latencyMinutes.median)}</dd>
            <small>{coverage.deliveries.length} linked PRs</small>
          </div>
          <div data-metric="commit-span">
            <dt>First to last commit</dt>
            <dd>{hasSpan ? duration(DATA.stats.spanMinutes) : "—"}</dd>
            <small>
              {hasSpan
                ? `${dayClock(DATA.stats.spanStartMs, offset)} – ${dayClock(DATA.stats.spanEndMs, offset)}`
                : "No commits recorded"}
            </small>
          </div>
        </dl>

        <VelocityDailyChart
          days={velocity.daily}
          timezone={timezone}
          repoFilter={selectedRepo}
          signals={signals}
          onToggleSignal={handleToggleSignal}
          onJumpDay={jumpToDay}
        />

        <div className="bv-cover-links">
          <span>
            How we test changes{" "}
            <a href="/blog/formal-verification-and-testing">
              How we verify agent-written code across five layers
            </a>
            .
          </span>
          <a href="#sources">Definitions &amp; raw feeds ↓</a>
        </div>

        <nav className="be-contents" aria-label="Buildlog sections">
          <a href="#velocity">Daily activity</a>
          <a href="#projects">By project</a>
          <a href="#days">By day &amp; hour</a>
          <a href="#sources">Tokens &amp; methodology</a>
        </nav>
      </header>

      <section className="be-shell be-section" id="projects">
        <div className="be-story-heading">
          <h2>Which projects changed?</h2>
          <span>
            {velocity.projects.rows.length}{" "}
            {velocity.projects.rows.length === 1 ? "repository" : "repositories"} ·{" "}
            {velocity.dates.length} {velocity.dates.length === 1 ? "day" : "days"}
          </span>
        </div>
        <p className="be-lede">
          Pick a repository to filter the code changes. A single prompt can span projects, so the prompt and token counts keep their full scope.
        </p>
        <VelocityProjectMatrix
          matrix={velocity.projects}
          selectedRepo={selectedRepo}
          onSelectRepo={setSelectedRepo}
        />
      </section>

      <section className="be-shell be-section" id="days">
        <div className="be-story-heading">
          <h2>What happened that day?</h2>
          <span>
            {velocity.days.length} {velocity.days.length === 1 ? "day" : "days"} · 24-hour local clock ({timezone})
          </span>
        </div>
        <p className="be-lede">
          Select an hour to read its counts. Open a chapter below the chart to find the commits. A chapter groups related work and may span more than one day.
        </p>
        <VelocityDailyLog
          days={velocity.days}
          tzOffsetMinutes={offset}
          repoFilter={selectedRepo}
          signals={signals}
          onToggleSignal={handleToggleSignal}
          onClearRepo={() => setSelectedRepo(null)}
        />
      </section>

      <section className="be-shell be-section be-evidence" id="sources">
        <div className="be-story-heading" id="tokens">
          <h2>What the numbers count</h2>
        </div>

        <EssayTrail operator={DATA.operator} chapters={DATA.chapters} />
        <EssayTokenFlow parents={tokenRows} workers={workers} />

        <details className="be-token-ledger">
          <summary>
            Token counters by source{" "}
            <span>
              {coveredSessions}/{capturedSessions} parent sessions · {workerSessions}/
              {discoveredWorkers} linked workers
            </span>
          </summary>
          <p>
            Token readings cover {coveredPrompts} of {events.length} captured turns. Parent
            and worker counts come from session records. The daily charts use only the
            turns that Vapor Trail could match to usage.
          </p>
          <div className="be-token-table-wrap">
            <table className="be-token-table">
              <caption>Observed token counters within captured parent turns</caption>
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Input incl. cache</th>
                  <th scope="col">Cached input</th>
                  <th scope="col">Reported output</th>
                  <th scope="col">Turns covered</th>
                </tr>
              </thead>
              <tbody>
                {analysis.providers.map((source) => {
                  const usage = tokenRows.find((row) => row.provider === source.provider);
                  const providerTurns = events.filter((event) => buildlogProviderOf(event) === source.provider).length;
                  return (
                    <tr key={source.provider} data-provider={source.provider}>
                      <th scope="row">{harnessText(PROVIDERS[source.provider].label)}</th>
                      <td>{tokenNumber(usage?.inputTokens ?? null)}</td>
                      <td>{tokenNumber(usage?.cachedInputTokens ?? null)}</td>
                      <td>{tokenNumber(usage?.outputTokens ?? null)}</td>
                      <td>
                        {usage?.coveredPrompts ?? 0}/{providerTurns}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {workers.length > 0 && (
            <div className="be-token-table-wrap">
              <table className="be-token-table be-worker-table">
                <caption>Workers linked to captured conversations</caption>
                <thead>
                  <tr>
                    <th scope="col">Source</th>
                    <th scope="col">Input incl. cache</th>
                    <th scope="col">Cached input</th>
                    <th scope="col">Reported output</th>
                    <th scope="col">Workers measured / found</th>
                  </tr>
                </thead>
                <tbody>
                  {workers.map((row) => (
                    <tr data-provider={row.provider} key={row.provider}>
                      <th scope="row">{harnessText(PROVIDERS[row.provider].label)}</th>
                      <td>{tokenNumber(row.inputTokens)}</td>
                      <td>{tokenNumber(row.cachedInputTokens)}</td>
                      <td>{tokenNumber(row.outputTokens)}</td>
                      <td>
                        {row.coveredSessions}/{row.discoveredSessions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="be-caption">
            {harnessText(
              "Antigravity and Claude separate fresh input from cache reads (with Claude cache writes included once in input). " +
              "Codex includes cache reads in input and reasoning in output.",
            )}
          </p>
        </details>

        <details className="be-analysis" id="returns">
          <summary>
            From a prompt to a merge{" "}
            <span>
              {analysis.totals.linkedPrompts} linked prompts · {coverage.deliveries.length} PRs
            </span>
          </summary>
          <p className="be-analysis-intro">
            The median linked PR reaches merge in {duration(analysis.totals.latencyMinutes.median)}.
            The middle half spans {duration(analysis.totals.latencyMinutes.q25)}–
            {duration(analysis.totals.latencyMinutes.q75)}. Select a source to compare distributions
            on shared axes.
          </p>
          <div className="be-source-switch" role="group" aria-label="Explore an agent source">
            <button
              type="button"
              aria-pressed={activeProvider === null}
              onClick={() => chooseProvider(null)}
            >
              All sources <span>{analysis.totals.prompts}</span>
            </button>
            {analysis.providers.map((source) => (
              <button
                type="button"
                key={source.provider}
                aria-pressed={activeProvider === source.provider}
                data-provider={source.provider}
                onClick={() => chooseProvider(source.provider)}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <ProviderMark provider={source.provider} x={8} y={8} size={4} />
                </svg>
                {PROVIDERS[source.provider].label}
                <span>{source.prompts ? `${source.prompts} prompts` : "Ready · no capture"}</span>
              </button>
            ))}
          </div>
          <div className="be-selection-label" aria-live="polite">
            <strong>{harnessText(sourceTitle)}</strong> · {summary.prompts} prompts · {summary.sessions}{" "}
            sessions · {summary.mergedPRs} linked merged PRs
          </div>
          {summary.prompts === 0 && (
            <div className="be-source-empty" role="status">
              <strong>{harnessText(sourceTitle)} is prepared for its first captured Vapor conversation.</strong>
              <p>There is no sample to estimate yet.</p>
              <button type="button" onClick={() => chooseProvider(null)}>
                Return to all sources
              </button>
            </div>
          )}
          <dl className="be-readings" aria-label="Measurements for the selected source">
            <div>
              <dt>Prompt → merge · median</dt>
              <dd>{duration(summary.latencyMinutes.median)}</dd>
              <small>{summary.latencyMinutes.count} linked PRs</small>
            </div>
            <div>
              <dt>Changed lines / prompt · median</dt>
              <dd>{measured(summary.changedLines.median)}</dd>
              <small>{summary.changedLines.count} linked prompts</small>
            </div>
            <div>
              <dt>Prompt length · average</dt>
              <dd>
                {measured(summary.promptWords.mean)} <span>words</span>
              </dd>
              <small>{measured(summary.promptWords.median)} word median</small>
            </div>
          </dl>
          <EssayDistributions
            analysis={analysis}
            activeProvider={activeProvider}
            selectedPromptId={focusedPromptId}
            onSelectPrompt={setSelectedPromptId}
          />
        </details>

        <p className="be-caption be-coverage-line">
          Of {coverage.verifiedPullRequests} verified merged PRs, {coverage.deliveries.length} link
          to one captured turn, {coverage.ambiguousPullRequests} have competing links, and{" "}
          {coverage.unlinkedPullRequests} have no qualifying link.
        </p>

        <details className="be-methods" id="methodology">
          <summary>Sources, coverage, and measurement notes</summary>
          <div className="be-method-grid">
            <div>
              <h3>Which day gets a change?</h3>
              <p>
                Activity uses the Git author time of the indexed commit ({timezone}).
                We count distinct pull request numbers per repository in each interval.
                The prompt-to-merge clock uses GitHub’s merge time, which can fall in a different hour.
              </p>
            </div>
            <div>
              <h3>What counts as an active hour?</h3>
              <p>
                Count an hour once if it contains a commit or a prompt. When you select a project,
                only hours with commits in that repository count. A commit can take seconds to record
                or hours to prepare.
              </p>
            </div>
            <div>
              <h3>Why do the token totals differ?</h3>
              <p>
                The total at the top includes sessions and their linked workers. Each daily bar uses
                matched Vapor Trail records, grouped by the hour the prompt began. A run that crosses
                midnight can put all its tokens on the first day.
              </p>
            </div>
            <div>
              <h3>What about quality?</h3>
              <p>
                Changed lines include additions and deletions, including generated files.
                To judge a change, open the diff and the tests. For examples, read{" "}
                <a href="/blog/formal-verification-and-testing">
                  How we verify agent-written code across five layers
                </a>
                .
              </p>
            </div>
          </div>
        </details>

        <VaporSuiteCta
          compact
          kicker="Run a Mission"
          title="Schedule a review on your own machine"
          body="Give an agent a project, a schedule, and a fuel allowance. Use the result of its first pass to decide whether to keep the schedule."
        />

        <footer className="be-colophon">
          <span>
            {Number.isFinite(updatedMs)
              ? `Updated ${localDate(updatedMs, offset)} ${clock(updatedMs, offset)} · ${timezone}`
              : `Updated · ${timezone}`}
          </span>
          <div>
            <a href="/prompts">The prompts that built Vapor</a>
            <a href="/blog/formal-verification-and-testing">Verification architecture</a>
            <a href="/buildlog.json">Data JSON</a>
            <a href="/buildlog.md">Markdown edition</a>
            <a
              href="https://github.com/vaportown/vaportown/blob/main/buildlog/EDITORIAL.md"
              target="_blank"
              rel="noreferrer"
            >
              Editorial method ↗
            </a>
          </div>
        </footer>
      </section>
    </article>
  );
}
