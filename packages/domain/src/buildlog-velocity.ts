// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  BuildlogCommit,
  BuildlogDataset,
  BuildlogProvider,
  BuildlogRepoLayer,
  BuildlogTrailReceipt,
} from "@vaportown/contracts";
import { parseIsoTzOffsetMinutes } from "./buildlog.js";

const DAY_MS = 86_400_000;
const MICROFUEL_PER_DOLLAR = 100_000_000;

export interface VelocityHourSummary {
  readonly hour: number;
  readonly commits: number;
  readonly prs: number;
  readonly changedLines: number;
  readonly trailTokens: number;
}

export interface VelocityDailyBucket {
  readonly date: string;
  readonly dayNumber: number;
  readonly commits: number;
  readonly prs: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly changedLines: number;
  readonly filesChanged: number;
  readonly prompts: number;
  readonly promptWords: number;
  readonly toolCalls: number;
  readonly trailTokens: number;
  readonly trailInputTokens: number;
  readonly trailCachedTokens: number;
  readonly trailOutputTokens: number;
  readonly trailFuelDollars: number | null;
  readonly providers: Readonly<Record<BuildlogProvider, number>>;
  readonly activeHours: number;
  readonly busiestHour: VelocityHourSummary | null;
}

export interface ProjectDailyCell {
  readonly date: string;
  readonly commits: number;
  readonly prs: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly changedLines: number;
  readonly filesChanged: number;
}

export interface ProjectDailyRow {
  readonly repoId: string;
  readonly repoName: string;
  readonly github: string;
  readonly category: BuildlogRepoLayer;
  readonly totalCommits: number;
  readonly totalPrs: number;
  readonly totalInsertions: number;
  readonly totalDeletions: number;
  readonly totalChangedLines: number;
  readonly totalFilesChanged: number;
  readonly shareOfChangedLines: number;
  readonly shareOfCommits: number;
  readonly days: readonly ProjectDailyCell[];
}

export interface ProjectDailyMatrix {
  readonly dates: readonly string[];
  readonly rows: readonly ProjectDailyRow[];
  readonly totalsByDate: readonly ProjectDailyCell[];
  readonly grandTotal: {
    readonly commits: number;
    readonly prs: number;
    readonly insertions: number;
    readonly deletions: number;
    readonly changedLines: number;
    readonly filesChanged: number;
  };
}

export interface HourlyRepoBreakdown {
  readonly repoId: string;
  readonly commits: number;
  readonly prs: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly changedLines: number;
}

export interface HourlyTrafficCell {
  readonly hour: number;
  readonly commits: number;
  readonly prs: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly changedLines: number;
  readonly filesChanged: number;
  readonly prompts: number;
  readonly trailTokens: number;
  readonly trailFuelDollars: number | null;
  readonly repos: readonly HourlyRepoBreakdown[];
  readonly largestCommit: BuildlogCommit | null;
  readonly commitsList: readonly BuildlogCommit[];
}

export interface DailyChapterSummary {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly strategy: string;
  readonly narrative: readonly string[];
  readonly reposTouched: readonly string[];
  readonly commitsOnDay: number;
  readonly prsOnDay: number;
  readonly insertionsOnDay: number;
  readonly deletionsOnDay: number;
  readonly commits: readonly BuildlogCommit[];
}

export interface DailyHourlyRecord {
  readonly date: string;
  readonly dayNumber: number;
  readonly summary: VelocityDailyBucket;
  readonly hours: readonly HourlyTrafficCell[];
  readonly chapters: readonly DailyChapterSummary[];
}

export interface BuildlogVelocityModel {
  readonly tzOffsetMinutes: number;
  readonly repoFilter: string | null;
  readonly dates: readonly string[];
  readonly daily: readonly VelocityDailyBucket[];
  readonly projects: ProjectDailyMatrix;
  readonly days: readonly DailyHourlyRecord[];
  readonly totals: {
    readonly commits: number;
    readonly prs: number;
    readonly insertions: number;
    readonly deletions: number;
    readonly changedLines: number;
    readonly filesChanged: number;
    readonly prompts: number;
    readonly promptWords: number;
    readonly toolCalls: number;
    readonly trailTokens: number;
    readonly trailFuelDollars: number | null;
  };
}

export function localDateKey(timestampMs: number, tzOffsetMinutes: number): string {
  return new Date(timestampMs + tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

export function localHourOf(timestampMs: number, tzOffsetMinutes: number): number {
  return new Date(timestampMs + tzOffsetMinutes * 60_000).getUTCHours();
}

function enumerateContiguousDates(dates: Iterable<string>): string[] {
  let minDate: string | null = null;
  let maxDate: string | null = null;
  for (const d of dates) {
    if (!d) continue;
    if (minDate === null || d < minDate) minDate = d;
    if (maxDate === null || d > maxDate) maxDate = d;
  }
  if (minDate === null || maxDate === null) return [];
  const startMs = Date.parse(`${minDate}T00:00:00Z`);
  const endMs = Date.parse(`${maxDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return [minDate];
  const result: string[] = [];
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    result.push(new Date(ms).toISOString().slice(0, 10));
  }
  return result;
}

function countDistinctPrs(commits: readonly BuildlogCommit[]): number {
  const seen = new Set<string>();
  for (const c of commits) {
    if (c.prNumber != null) seen.add(`${c.repo}#${c.prNumber}`);
  }
  return seen.size;
}

function receiptTotalTokens(receipt: BuildlogTrailReceipt | undefined): number {
  if (!receipt) return 0;
  return (receipt.inputTokens ?? 0) + (receipt.outputTokens ?? 0);
}

export function buildBuildlogVelocityModel(
  dataset: BuildlogDataset,
  options: { readonly repo?: string | null; readonly tzOffsetMinutes?: number } = {},
): BuildlogVelocityModel {
  const tzOffsetMinutes =
    options.tzOffsetMinutes ?? parseIsoTzOffsetMinutes(dataset.stats.spanStart);
  const repoFilter = options.repo && options.repo.trim() ? options.repo.trim() : null;

  const allCommits = dataset.chapters.flatMap((ch) => ch.commits);
  const events = dataset.operator?.events ?? [];
  const receiptByPrompt = new Map<string, BuildlogTrailReceipt>();
  for (const receipt of dataset.operator?.trail?.receipts ?? []) {
    receiptByPrompt.set(receipt.promptId, receipt);
  }

  // Span contiguous dates across all commits, prompt events, and hourly Trail buckets so days stay aligned across filters.
  const observedDates = new Set<string>();
  for (const commit of allCommits) {
    observedDates.add(localDateKey(commit.timestampMs, tzOffsetMinutes));
  }
  for (const ev of events) {
    observedDates.add(localDateKey(ev.timestampMs, tzOffsetMinutes));
    const receipt = receiptByPrompt.get(ev.id);
    if (receipt?.hours) {
      for (const hb of receipt.hours) {
        observedDates.add(localDateKey(hb.hourMs, tzOffsetMinutes));
      }
    }
  }
  const dates = enumerateContiguousDates(observedDates);

  // Project x Day matrix always covers all repos in the dataset.
  const repoMetaById = new Map(dataset.repos.map((r) => [r.repo.id, r.repo]));
  const repoIds = new Set<string>(dataset.repos.map((r) => r.repo.id));
  for (const commit of allCommits) repoIds.add(commit.repo);

  const commitsByRepoDate = new Map<string, BuildlogCommit[]>();
  for (const commit of allCommits) {
    const date = localDateKey(commit.timestampMs, tzOffsetMinutes);
    const key = `${commit.repo}\0${date}`;
    const list = commitsByRepoDate.get(key);
    if (list) list.push(commit);
    else commitsByRepoDate.set(key, [commit]);
  }

  let grandCommits = 0;
  let grandInsertions = 0;
  let grandDeletions = 0;
  let grandFiles = 0;
  const grandPrSet = new Set<string>();

  for (const c of allCommits) {
    grandCommits += 1;
    grandInsertions += c.insertions;
    grandDeletions += c.deletions;
    grandFiles += c.filesChanged;
    if (c.prNumber != null) grandPrSet.add(`${c.repo}#${c.prNumber}`);
  }
  const grandChangedLines = grandInsertions + grandDeletions;
  const grandPrs = grandPrSet.size;

  const projectRows: ProjectDailyRow[] = [...repoIds].map((repoId) => {
    const meta = repoMetaById.get(repoId);
    let totalCommits = 0;
    let totalInsertions = 0;
    let totalDeletions = 0;
    let totalFilesChanged = 0;
    const repoPrSet = new Set<string>();

    const cells: ProjectDailyCell[] = dates.map((date) => {
      const cellCommits = commitsByRepoDate.get(`${repoId}\0${date}`) ?? [];
      let ins = 0;
      let del = 0;
      let files = 0;
      const prSet = new Set<string>();
      for (const c of cellCommits) {
        ins += c.insertions;
        del += c.deletions;
        files += c.filesChanged;
        if (c.prNumber != null) {
          prSet.add(`${c.repo}#${c.prNumber}`);
          repoPrSet.add(`${c.repo}#${c.prNumber}`);
        }
      }
      totalCommits += cellCommits.length;
      totalInsertions += ins;
      totalDeletions += del;
      totalFilesChanged += files;
      return {
        date,
        commits: cellCommits.length,
        prs: prSet.size,
        insertions: ins,
        deletions: del,
        changedLines: ins + del,
        filesChanged: files,
      };
    });

    const totalChangedLines = totalInsertions + totalDeletions;
    return {
      repoId,
      repoName: meta?.id ?? repoId,
      github: meta?.github ?? `vaportown/${repoId}`,
      category: meta?.layer ?? "tooling",
      totalCommits,
      totalPrs: repoPrSet.size,
      totalInsertions,
      totalDeletions,
      totalChangedLines,
      totalFilesChanged,
      shareOfChangedLines: grandChangedLines > 0 ? totalChangedLines / grandChangedLines : 0,
      shareOfCommits: grandCommits > 0 ? totalCommits / grandCommits : 0,
      days: cells,
    };
  });

  projectRows.sort((a, b) => {
    if (b.totalChangedLines !== a.totalChangedLines) return b.totalChangedLines - a.totalChangedLines;
    if (b.totalCommits !== a.totalCommits) return b.totalCommits - a.totalCommits;
    return a.repoId.localeCompare(b.repoId);
  });

  const totalsByDate: ProjectDailyCell[] = dates.map((date, idx) => {
    let commits = 0;
    let prs = 0;
    let insertions = 0;
    let deletions = 0;
    let filesChanged = 0;
    for (const row of projectRows) {
      const cell = row.days[idx]!;
      commits += cell.commits;
      prs += cell.prs;
      insertions += cell.insertions;
      deletions += cell.deletions;
      filesChanged += cell.filesChanged;
    }
    return {
      date,
      commits,
      prs,
      insertions,
      deletions,
      changedLines: insertions + deletions,
      filesChanged,
    };
  });

  const projects: ProjectDailyMatrix = {
    dates,
    rows: projectRows,
    totalsByDate,
    grandTotal: {
      commits: grandCommits,
      prs: grandPrs,
      insertions: grandInsertions,
      deletions: grandDeletions,
      changedLines: grandChangedLines,
      filesChanged: grandFiles,
    },
  };

  // Filtered commits (when a project is selected) for daily/hourly views.
  const activeCommits = repoFilter
    ? allCommits.filter((c) => c.repo === repoFilter)
    : allCommits;

  const commitsByDateHour = new Map<string, BuildlogCommit[]>();
  for (const commit of activeCommits) {
    const date = localDateKey(commit.timestampMs, tzOffsetMinutes);
    const hour = localHourOf(commit.timestampMs, tzOffsetMinutes);
    const key = `${date}\0${hour}`;
    const list = commitsByDateHour.get(key);
    if (list) list.push(commit);
    else commitsByDateHour.set(key, [commit]);
  }

  const eventsByDateHour = new Map<string, typeof events[number][]>();
  for (const ev of events) {
    const date = localDateKey(ev.timestampMs, tzOffsetMinutes);
    const hour = localHourOf(ev.timestampMs, tzOffsetMinutes);
    const key = `${date}\0${hour}`;
    const list = eventsByDateHour.get(key);
    if (list) list.push(ev);
    else eventsByDateHour.set(key, [ev]);
  }

  type HourTrailTotals = {
    inputTokens: number;
    cachedTokens: number;
    outputTokens: number;
    microfuel: number | null;
    hasCalls: boolean;
  };
  const trailByDateHour = new Map<string, HourTrailTotals>();
  const addTrailHour = (
    timestampMs: number,
    rIn: number,
    rCached: number,
    rOut: number,
    rFuel: number | null,
    hasCalls: boolean,
  ) => {
    const key = `${localDateKey(timestampMs, tzOffsetMinutes)}\0${localHourOf(timestampMs, tzOffsetMinutes)}`;
    const entry = trailByDateHour.get(key) ?? {
      inputTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      microfuel: null,
      hasCalls: false,
    };
    entry.inputTokens += rIn;
    entry.cachedTokens += rCached;
    entry.outputTokens += rOut;
    if (rFuel != null) {
      entry.microfuel = (entry.microfuel ?? 0) + rFuel;
    }
    if (hasCalls) entry.hasCalls = true;
    trailByDateHour.set(key, entry);
  };
  for (const ev of events) {
    const receipt = receiptByPrompt.get(ev.id);
    if (!receipt) continue;
    if (receipt.hours !== undefined) {
      for (const hb of receipt.hours) {
        addTrailHour(
          hb.hourMs,
          hb.inputTokens ?? 0,
          hb.cachedInputTokens ?? 0,
          hb.outputTokens ?? 0,
          hb.microfuel ?? null,
          (hb.calls ?? 0) > 0,
        );
      }
    } else {
      addTrailHour(
        ev.timestampMs,
        receipt.inputTokens ?? 0,
        receipt.cachedInputTokens ?? 0,
        receipt.outputTokens ?? 0,
        receipt.microfuel ?? null,
        (receipt.calls ?? 0) > 0,
      );
    }
  }

  const days: DailyHourlyRecord[] = [];
  const daily: VelocityDailyBucket[] = [];

  let totalCommits = 0;
  let totalInsertions = 0;
  let totalDeletions = 0;
  let totalFiles = 0;
  let totalPrompts = 0;
  let totalPromptWords = 0;
  let totalToolCalls = 0;
  let totalTrailTokens = 0;
  let totalTrailMicrofuel: number | null = null;
  const totalPrSet = new Set<string>();

  for (let i = 0; i < dates.length; i += 1) {
    const date = dates[i]!;
    const dayNumber = i + 1;

    let dayCommits = 0;
    let dayInsertions = 0;
    let dayDeletions = 0;
    let dayFiles = 0;
    let dayPrompts = 0;
    let dayPromptWords = 0;
    let dayToolCalls = 0;
    let dayTrailInput = 0;
    let dayTrailCached = 0;
    let dayTrailOutput = 0;
    let dayTrailMicrofuel: number | null = null;
    let activeHours = 0;
    const dayPrSet = new Set<string>();
    const providers: Record<BuildlogProvider, number> = {
      antigravity: 0,
      codex: 0,
      claude: 0,
    };

    let busiestHour: VelocityHourSummary | null = null;
    const hours: HourlyTrafficCell[] = [];

    for (let hour = 0; hour < 24; hour += 1) {
      const hourCommits = [...(commitsByDateHour.get(`${date}\0${hour}`) ?? [])].sort(
        (a, b) => a.timestampMs - b.timestampMs || a.sha.localeCompare(b.sha),
      );
      const hourEvents = eventsByDateHour.get(`${date}\0${hour}`) ?? [];

      let hIns = 0;
      let hDel = 0;
      let hFiles = 0;
      const hPrSet = new Set<string>();
      const byRepo = new Map<string, { commits: number; prs: Set<string>; ins: number; del: number }>();
      let largestCommit: BuildlogCommit | null = null;
      let largestDiff = -1;

      for (const c of hourCommits) {
        hIns += c.insertions;
        hDel += c.deletions;
        hFiles += c.filesChanged;
        if (c.prNumber != null) {
          const prKey = `${c.repo}#${c.prNumber}`;
          hPrSet.add(prKey);
          dayPrSet.add(prKey);
          totalPrSet.add(prKey);
        }
        const entry = byRepo.get(c.repo) ?? { commits: 0, prs: new Set<string>(), ins: 0, del: 0 };
        entry.commits += 1;
        if (c.prNumber != null) entry.prs.add(`${c.repo}#${c.prNumber}`);
        entry.ins += c.insertions;
        entry.del += c.deletions;
        byRepo.set(c.repo, entry);

        const diff = c.insertions + c.deletions;
        if (diff > largestDiff) {
          largestDiff = diff;
          largestCommit = c;
        }
      }

      let hPrompts = 0;
      for (const ev of hourEvents) {
        dayToolCalls += ev.toolCalls ?? 0;
        if (ev.words <= 0) continue;
        hPrompts += 1;
        dayPrompts += 1;
        dayPromptWords += ev.words;
        const provider = ev.provider ?? "antigravity";
        providers[provider] = (providers[provider] ?? 0) + 1;
      }

      const hTrail = trailByDateHour.get(`${date}\0${hour}`);
      const hTrailInput = hTrail?.inputTokens ?? 0;
      const hTrailCached = hTrail?.cachedTokens ?? 0;
      const hTrailOutput = hTrail?.outputTokens ?? 0;
      const hTrailTokens = hTrailInput + hTrailOutput;
      const hTrailMicrofuel = hTrail?.microfuel ?? null;
      dayTrailInput += hTrailInput;
      dayTrailCached += hTrailCached;
      dayTrailOutput += hTrailOutput;
      if (hTrailMicrofuel !== null) {
        dayTrailMicrofuel = (dayTrailMicrofuel ?? 0) + hTrailMicrofuel;
      }
      const hChangedLines = hIns + hDel;
      const hPrs = hPrSet.size;
      const repos: HourlyRepoBreakdown[] = [...byRepo.entries()]
        .map(([repoId, stats]) => ({
          repoId,
          commits: stats.commits,
          prs: stats.prs.size,
          insertions: stats.ins,
          deletions: stats.del,
          changedLines: stats.ins + stats.del,
        }))
        .sort((a, b) => b.changedLines - a.changedLines || b.commits - a.commits || a.repoId.localeCompare(b.repoId));

      if (
        hourCommits.length > 0 ||
        (repoFilter === null && (hourEvents.length > 0 || Boolean(hTrail?.hasCalls)))
      ) {
        activeHours += 1;
      }

      if (
        hourCommits.length > 0 &&
        (busiestHour === null ||
          hChangedLines > busiestHour.changedLines ||
          (hChangedLines === busiestHour.changedLines && hourCommits.length > busiestHour.commits))
      ) {
        busiestHour = {
          hour,
          commits: hourCommits.length,
          prs: hPrs,
          changedLines: hChangedLines,
          trailTokens: hTrailTokens,
        };
      }

      dayCommits += hourCommits.length;
      dayInsertions += hIns;
      dayDeletions += hDel;
      dayFiles += hFiles;

      hours.push({
        hour,
        commits: hourCommits.length,
        prs: hPrs,
        insertions: hIns,
        deletions: hDel,
        changedLines: hChangedLines,
        filesChanged: hFiles,
        prompts: hPrompts,
        trailTokens: hTrailTokens,
        trailFuelDollars: hTrailMicrofuel === null ? null : hTrailMicrofuel / MICROFUEL_PER_DOLLAR,
        repos,
        largestCommit,
        commitsList: hourCommits,
      });
    }

    if (busiestHour === null && repoFilter === null) {
      for (const h of hours) {
        if (h.prompts === 0 && h.trailTokens === 0) continue;
        if (
          busiestHour === null ||
          h.trailTokens > busiestHour.trailTokens ||
          (h.trailTokens === busiestHour.trailTokens && h.prompts > hours[busiestHour.hour]!.prompts)
        ) {
          busiestHour = {
            hour: h.hour,
            commits: h.commits,
            prs: h.prs,
            changedLines: h.changedLines,
            trailTokens: h.trailTokens,
          };
        }
      }
    }

    const dayTrailTokens = dayTrailInput + dayTrailOutput;
    const summary: VelocityDailyBucket = {
      date,
      dayNumber,
      commits: dayCommits,
      prs: dayPrSet.size,
      insertions: dayInsertions,
      deletions: dayDeletions,
      changedLines: dayInsertions + dayDeletions,
      filesChanged: dayFiles,
      prompts: dayPrompts,
      promptWords: dayPromptWords,
      toolCalls: dayToolCalls,
      trailTokens: dayTrailTokens,
      trailInputTokens: dayTrailInput,
      trailCachedTokens: dayTrailCached,
      trailOutputTokens: dayTrailOutput,
      trailFuelDollars: dayTrailMicrofuel === null ? null : dayTrailMicrofuel / MICROFUEL_PER_DOLLAR,
      providers,
      activeHours,
      busiestHour,
    };

    // Group chapters that have commits on this day (preserving chronological chapter index).
    const dayChapters: DailyChapterSummary[] = [];
    for (const ch of dataset.chapters) {
      const chCommits = ch.commits.filter(
        (c) =>
          localDateKey(c.timestampMs, tzOffsetMinutes) === date &&
          (repoFilter === null || c.repo === repoFilter),
      );
      if (chCommits.length === 0) continue;
      let ins = 0;
      let del = 0;
      const touched = new Set<string>();
      for (const c of chCommits) {
        ins += c.insertions;
        del += c.deletions;
        touched.add(c.repo);
      }
      dayChapters.push({
        id: ch.id,
        index: ch.index,
        title: ch.title,
        strategy: ch.strategy,
        narrative: ch.narrative,
        reposTouched: [...touched].sort(),
        commitsOnDay: chCommits.length,
        prsOnDay: countDistinctPrs(chCommits),
        insertionsOnDay: ins,
        deletionsOnDay: del,
        commits: chCommits,
      });
    }
    dayChapters.sort((a, b) => a.index.localeCompare(b.index));

    daily.push(summary);
    days.push({
      date,
      dayNumber,
      summary,
      hours,
      chapters: dayChapters,
    });

    totalCommits += dayCommits;
    totalInsertions += dayInsertions;
    totalDeletions += dayDeletions;
    totalFiles += dayFiles;
    totalPrompts += dayPrompts;
    totalPromptWords += dayPromptWords;
    totalToolCalls += dayToolCalls;
    totalTrailTokens += dayTrailTokens;
    if (dayTrailMicrofuel !== null) {
      totalTrailMicrofuel = (totalTrailMicrofuel ?? 0) + dayTrailMicrofuel;
    }
  }

  return {
    tzOffsetMinutes,
    repoFilter,
    dates,
    daily,
    projects,
    days,
    totals: {
      commits: totalCommits,
      prs: totalPrSet.size,
      insertions: totalInsertions,
      deletions: totalDeletions,
      changedLines: totalInsertions + totalDeletions,
      filesChanged: totalFiles,
      prompts: totalPrompts,
      promptWords: totalPromptWords,
      toolCalls: totalToolCalls,
      trailTokens: totalTrailTokens,
      trailFuelDollars: totalTrailMicrofuel === null ? null : totalTrailMicrofuel / MICROFUEL_PER_DOLLAR,
    },
  };
}

export function trailReceiptTokens(receipt: BuildlogTrailReceipt | undefined): number {
  return receiptTotalTokens(receipt);
}
