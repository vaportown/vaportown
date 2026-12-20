// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../components/CodeBlock";
import { withInlineCode } from "../components/InlineCode";
import { ModelMark } from "../components/ModelCostChart";
import { BENCHMARK_PROBLEMS, HARNESS_META, costPerPass, hasTrialPrices, priceCoverage, formatPct, formatShortUsd } from "../data/model-comparison";
import { RUN_HEADERS, RUN_NOTE, antigravityId, runCells, type ChoiceGuide } from "../data/model-guides";
import { MODEL_DOWNLOADS } from "../data/model-nav";

// spec[impl ui.design.site-and-app]
export function ModelChoiceGuide({ guide }: { guide: ChoiceGuide }) {
  const { first, second } = guide;
  return (
    <article className="vt-choice">
      <section className="panel t-paper vt-models">
        <div className="panel-inner">
          <div className="vt-models-meta">
            <Link to="/models" className="sl-link">← All models</Link>
            <span className="eyebrow-quiet"><ModelMark harnessId={guide.agent} /> {guide.category}</span>
            <nav aria-label="Guide">
              <time>{guide.verifiedAt}</time>
              <a className="sl-link" href={guide.mdPath}>Markdown</a>
            </nav>
          </div>
          <div className="vt-choice-lead">
            <header>
              <h1 className="section-title">{harnessText(guide.title)}</h1>
              <p>{harnessText(guide.answer)}</p>
            </header>
            <div>
              <div className="vt-model-pair">
                {[first, second].map(model => (
                  <div key={model.slug}>
                    <strong>{harnessText(model.name)}</strong>
                    <span>{formatPct(model.terminalBenchPct)} pass rate</span>
                    <span>{formatShortUsd(costPerPass(model))} per pass</span>
                    {!hasTrialPrices(model) && <span>Partial · {priceCoverage(model)} prices</span>}
                    <div className="vt-solved-bar" aria-hidden="true">
                      <i style={{ width: formatPct(100 * model.solvedInFive / BENCHMARK_PROBLEMS), background: HARNESS_META[guide.agent].token }} />
                    </div>
                    <span>{model.solvedInFive}/{BENCHMARK_PROBLEMS} solved</span>
                  </div>
                ))}
              </div>
              <Link className="btn btn-primary" to="/models"
                search={{ model: first.slug, vs: second.slug, harness: guide.agent }}>
                Compare these models →
              </Link>
            </div>
          </div>
          <section className="vt-choice-data" id="results">
            <h2>{harnessText(guide.category)} on Terminal-Bench</h2>
            <p>{harnessText(guide.method)}</p>
            <table aria-label={guide.category + " benchmark submissions"}>
              <thead><tr>
                {RUN_HEADERS.map(label => <th key={label} scope="col">{label}</th>)}
              </tr></thead>
              <tbody>
                {guide.rows.map(model => (
                  <tr key={model.slug}>
                    <th scope="row">
                      <a href={model.terminalBenchSourceUrl} className="sl-link">{harnessText(model.name)}</a>
                      {guide.agent === "antigravity" && <small> {antigravityId(model)}</small>}
                    </th>
                    {runCells(model).slice(1).map((value, i) => (
                      <td key={i} data-label={RUN_HEADERS[i + 1]}>{i === 0
                        ? <a href={model.gradeUrl} className="sl-link">{value}</a> : value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p>{RUN_NOTE}</p>
            <div className="vt-sources">
              {MODEL_DOWNLOADS.map(file => (
                <a className="sl-link" href={file.path} key={file.path} download>All runs in {file.label}</a>
              ))}
            </div>
          </section>
        </div>
      </section>
      <section className="panel t-light vt-models-section">
        <div className="panel-inner vt-setup-panel">
          <div>
            <h2 className="section-title">{harnessText(guide.question)}</h2>
            {guide.explanation.map(text => <p key={text}>{harnessText(text)}</p>)}
            <Link className="sl-link" to="/models/$slug" params={{ slug: guide.price.slug }}>
              {harnessText(guide.price.navLabel)}
            </Link>
          </div>
          <div>
            <h2 className="section-title">{harnessText(guide.launch)}</h2>
            <p>{withInlineCode(guide.instruction)}</p>
            {guide.commands.map(({ name, command }) => (
              <CodeBlock key={name} title={name} lang="bash" code={command} />
            ))}
            <a href={guide.source[1]} className="sl-link">{harnessText(guide.source[0] ?? "")}</a>
          </div>
        </div>
      </section>
    </article>
  );
}
