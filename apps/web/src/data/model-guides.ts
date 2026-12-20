// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  BENCHMARK_PROBLEMS, CODING_MODELS, costPerPass, computeWarmTurnUsd, filterAndSortModels,
  formatPct, hasTrialPrices, priceCoverage, gradeHistory, formatShortUsd, formatWarmTurnUsd, type CodingModelRecord,
} from "./model-comparison";
import { COMPARISON_SNAPSHOT_DATE, MODEL_DOWNLOADS, MODEL_GUIDES, MODEL_NAV_ITEMS } from "./model-nav";

function find(slug: string) {
  const row = CODING_MODELS.find(model => model.slug === slug);
  if (!row) throw new Error("Refresh the model guide for " + slug);
  return row;
}

const passPrice = (m: CodingModelRecord) => formatShortUsd(costPerPass(m));
const warm = (m: CodingModelRecord) => formatWarmTurnUsd(computeWarmTurnUsd(m));
const trialDelta = (a: CodingModelRecord, b: CodingModelRecord) => a.successes - b.successes;

function advice(agent: typeof MODEL_GUIDES[number]["agent"]) {
  switch (agent) {
    case "claude-code": {
      const first = find("claude-opus-5-5"), second = find("claude-sonnet-5-5");
      return {
        first, second,
        answer: `Try ${first.name} for a difficult fix. On Terminal-Bench ${first.terminalBenchVersion}, it passed ${trialDelta(first, second)} more trials than ${second.name} and cost less per pass. For short follow-ups on cached code, Sonnet costs less per turn.`,
        question: "Why can Opus cost less than Sonnet?",
        explanation: [
          `Both runs used Claude Code ${first.agentVersion} at ${first.terminalBenchEffort} effort. Opus cost ${passPrice(first)} per successful trial and Sonnet cost ${passPrice(second)}. Their pass rate intervals overlap, so the small score gap alone is weak evidence for switching.`,
          `A code review with fixed token counts reverses the price order. With 90,000 cached input tokens, 10,000 fresh ones, and 1,000 output tokens, Sonnet costs ${warm(second)} and Opus costs ${warm(first)} at standard API rates. A full fix can take many turns.`,
          `The 4.1 regrade moved Opus from ${first.originalSuccesses} to ${first.successes} passes and Sonnet from ${second.originalSuccesses} to ${second.successes}. Fable and Opus tied. Try both on the same failing test in separate checkouts and count retries.`,
        ],
        launch: "Switch models in Claude Code",
        instruction: "In an open session, use `/model` to see the available choices. To start a new session, run one command below. An alias can resolve to a different version as the provider updates its models.",
        source: ["Claude Code model configuration", "https://code.claude.com/docs/en/model-config"],
      };
    }
    case "codex": {
      const first = find("gpt-6-2-sol"), second = find("gpt-6-3-astra");
      return {
        first, second,
        answer: `Try ${first.name} if a test can check your patch. ${second.name} passed ${trialDelta(second, first)} more trials. With five attempts, Astra solved ${second.solvedInFive} distinct problems and Sol solved ${first.solvedInFive}.`,
        question: "How much do retries change the choice?",
        explanation: [
          `Astra passed ${second.successes} of ${second.terminalBenchTrials} trials in Codex ${second.agentVersion}. Sol passed ${first.successes} in Codex ${first.agentVersion}. A problem counts once if any of its five attempts passed. Astra solved ${second.solvedInFive} of ${BENCHMARK_PROBLEMS} problems and Sol solved ${first.solvedInFive}.`,
          `The reported totals give ${passPrice(first)} per pass for Sol and ${passPrice(second)} for Astra. Only ${priceCoverage(first)} Sol prices and ${priceCoverage(second)} Astra prices are visible. To compare your costs, include review time and any retries.`,
          `Terminal-Bench 4.1 rescored the original Luna trials (${gradeHistory(find("gpt-6-luna"))}). For a migration, run the same test on each patch and count how often you get a fix worth reviewing.`,
        ],
        launch: "Choose a model and effort in Codex",
        instruction: "Use `/model` in Codex to see the available models and effort levels. To start a new session, choose one command below. The model flag alone does not select the effort in the benchmark.",
        source: ["Codex model and effort settings", "https://learn.chatgpt.com/docs/models"],
      };
    }
    case "antigravity": {
      const first = find("gemini-4-carbon"), second = find("gemini-4-hydrogen");
      return {
        first, second,
        answer: `Choose ${first.name} for the higher pass rate or ${second.name} for lower spend per pass. Both ran at high effort in Antigravity ${first.agentVersion}. Carbon passed ${trialDelta(first, second)} more trials.`,
        question: "Which results use the same effort?",
        explanation: [
          `On Terminal-Bench ${first.terminalBenchVersion}, Carbon cost ${passPrice(first)} per successful trial. Hydrogen cost ${passPrice(second)}. For a batch of test failures, try Hydrogen first and reserve Carbon for a failure you can reproduce.`,
          `Neon ran at xhigh effort on a different CLI version. Its board total has ${priceCoverage(find("gemini-4-neon"))} visible trial prices. Compare token rates separately.`,
          "The benchmark includes Argon, which may be missing from your model list. If the CLI omits a model, use a listed ID and record the effort with your results.",
        ],
        launch: "Find your Antigravity model IDs",
        instruction: "Run `agy models` on the signed-in computer. Check the effort suffix as well as the model name before using either example. Choose a command only if its ID appears in the list.",
        source: ["Antigravity CLI model options", "https://antigravity.google/docs/cli/headless/"],
      };
    }
  }
}

export const CHOICE_GUIDES = MODEL_GUIDES.map(nav => {
  const detail = advice(nav.agent);
  const { first, second } = detail;
  const price = MODEL_NAV_ITEMS.find(item => item.slug === nav.pricing);
  if (!price || first.harnessId !== nav.agent || second.harnessId !== nav.agent ||
      first.terminalBenchVersion !== second.terminalBenchVersion ||
      first.terminalBenchTrials !== second.terminalBenchTrials || first.terminalBenchEffort !== second.terminalBenchEffort) {
    throw new Error("Recheck the comparable runs for " + nav.slug);
  }
  const params = new URLSearchParams({ model: first.slug, vs: second.slug, harness: nav.agent });
  return {
    ...nav, ...detail, price, verifiedAt: COMPARISON_SNAPSHOT_DATE,
    pairPath: "/models?" + params.toString(),
    rows: filterAndSortModels(nav.agent, "score"),
    commands: [first, second].map(model => {
      if (!model.cliCommand) throw new Error("Recheck the launch command for " + model.slug);
      return { name: model.name, command: model.cliCommand };
    }),
    method: `Each run tested ${BENCHMARK_PROBLEMS} problems five times. Divide the reported total for all attempts, including failures, by successful trials. For ${first.name}, ${formatShortUsd(first.totalCostUsd)} ÷ ${first.successes} = ${passPrice(first)} per pass.${hasTrialPrices(first) ? "" : ` Only ${priceCoverage(first)} trial prices are visible.`}`,
  };
});

export type ChoiceGuide = typeof CHOICE_GUIDES[number];

export const RUN_NOTE = "A pass is one successful trial. A solved problem had at least one pass in five attempts. The ranges show 95% confidence intervals. All pass counts use grade 4.1. An arrow shows the original grade. An asterisk marks a total with some trial prices missing. Subscription fees are separate. Open a model for its submission or a grade for its trials.";
export const RUN_HEADERS = ["Model", "Benchmark", "Pass rate", "Passes", "Total USD", "Per pass", "Solved", "Prices visible"] as const;
// Antigravity encodes the effort in the ID. Keep it visible alongside the
// submission so a reader can compare the result with `agy models`.
export function antigravityId(model: CodingModelRecord) {
  if (model.harnessId === "antigravity") return model.cliCommand?.replace(/^agy --model /, "") ?? "Check agy models";
}

export function runCells(model: CodingModelRecord) {
  return [
    model.name,
    `${model.originalVersion === model.terminalBenchVersion ? "" : `${model.originalVersion} → `}${model.terminalBenchVersion} · ${model.terminalBenchEffort}`,
    `${formatPct(model.terminalBenchPct)} ±${model.terminalBenchCi95} pts`,
    `${model.successes}/${model.terminalBenchTrials}`, formatShortUsd(model.totalCostUsd) + (hasTrialPrices(model) ? "" : "*"),
    passPrice(model) + (hasTrialPrices(model) ? "" : "*"), `${model.solvedInFive}/${BENCHMARK_PROBLEMS}`,
    priceCoverage(model),
  ];
}

export function formatChoiceMarkdown(guide: ChoiceGuide, origin: string) {
  const base = origin.replace(/\/+$/, "");
  const { first, second } = guide;
  return [
    `# ${guide.title}`, "", guide.answer, "",
    `[${guide.category} model guide](${base}${guide.path}) · [Markdown](${base}${guide.mdPath}) · ${COMPARISON_SNAPSHOT_DATE}`,
    "", "---", "",
    `[Compare ${first.name} and ${second.name}](${base}${guide.pairPath})`,
    "", `## ${guide.question}`, "", guide.explanation.join("\n\n"),
    "", `## ${guide.category} on Terminal-Bench`, "", guide.method, "",
    `| ${RUN_HEADERS.join(" | ")} |`, `| ${RUN_HEADERS.map(() => "---").join(" | ")} |`,
    ...guide.rows.map(m => {
      const row = runCells(m);
      row[1] = `[${row[1]}](${m.gradeUrl})`;
      const id = antigravityId(m);
      row[0] = `[${m.name}](${m.terminalBenchSourceUrl})` + (id ? " " + id : "");
      return `| ${row.join(" | ")} |`;
    }),
    "", RUN_NOTE, "",
    MODEL_DOWNLOADS.map(file => `[All runs in ${file.label}](${base}${file.path})`).join(" · "),
    "", `## ${guide.launch}`, "", guide.instruction, "",
    ...guide.commands.flatMap(({ name, command }) => [`### ${name}`, "", "```sh", command, "```", ""]),
    `[${guide.source[0]}](${guide.source[1]}) · [${guide.price.navLabel}](${base}${guide.price.path}) · [Compare all coding models](${base}/models)`, "",
  ].join("\n");
}
