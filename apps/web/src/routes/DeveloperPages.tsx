// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { AgentSetup } from "../components/AgentSetup";
import { GuideHero } from "../components/GuideHero";
import { MarkdownView } from "../components/MarkdownView";
import { cumulus } from "../data/guide-setup";
import { REPOS } from "../data/product";
import { CodeBlock } from "../components/CodeBlock";
import {
  COVERAGE_RESULT, DEMO_LEAD, DEMO_OUTPUT, DEMO_STEPS, DEMO_TEST,
  HEADING_RESULT, NOTICE_BODY, NOTICE_COMMAND, NOTICE_FILES, NOTICE_OUTPUT, NOTICE_RUN, NOTICE_TITLE,
  NOTICE_PLAN, NOTICE_PLAN_COMMAND, NOTICE_PLAN_TITLE,
  DEVELOPER_TOOLS, TOOLS_LEAD, TOOLS_TITLE, UNCOVERED_DOWNLOAD,
} from "../data/developer-tools";

export function DeveloperPage() {
  return (
    <section className="panel t-paper">
      <link rel="stylesheet" href="/styles/developer-tools.css?v=7d73f5a802ba" precedence="page" />
      <div className="panel-inner">
        <div className="eyebrow-quiet">Developer tools</div>
        <h1 className="hero-claim">{TOOLS_TITLE}</h1>
        <p className="hero-sub">{TOOLS_LEAD}</p>
        {DEVELOPER_TOOLS.map(tool => (
          <article className="dev-row" key={tool.name} id={tool.name.toLowerCase()}>
            <div>
              <div className="eyebrow-quiet">{tool.job}</div>
              <h2 className="section-title">{tool.name}</h2>
              <p className="section-lead">{tool.summary}</p>
              <div className="cta-row">
                <a className="btn" href={tool.href}>Explore {tool.name}</a>
                <a className="sl-link" href={tool.href + "#ask-your-agent"}>Ask your agent</a>
                <a className="sl-link" href={tool.source}>View source</a>
              </div>
            </div>
            <div>
              <CodeBlock code={tool.command} lang="bash" title={tool.setup} />
              <p className="ps-note">{tool.result}</p>
            </div>
          </article>
        ))}
        <p className="ps-note cta-row" data-type="ui">
          <a className="sl-link" href="/developers.md">Markdown</a>
          <a className="sl-link" href="/tools">Calculators and utilities</a>
          <a className="sl-link" href="/vocab">Design vocabulary</a>
        </p>
      </div>
    </section>
  );
}

// claim[tools.cumulus.cases]
const demoChanges = [
  { button: "Remove Linux", file: "platforms.json", diff: '- "os": ["macOS", "Linux"]\n+ "os": ["macOS"]' },
  { button: "Edit color", file: "platforms.json", diff: '- "color": "clay"\n+ "color": "sand"' },
  { button: "Vendor notice", file: "Release page", diff: NOTICE_COMMAND },
  { button: "Remove a marker", file: "install.md", diff: "- <!-- claim[cli.platforms] -->\n  Download the Linux build." },
  // watch[tools.cumulus.probe]
  { button: "Limit the download", file: "install.md", diff: "- Download the Linux build.\n+ Download the Linux build on x86-64 only." },
  // watch[tools.cumulus.coverage]
  { button: "Split a paragraph", file: "install.md", diff: "  <!-- claim[cli.platforms] -->\n+ Choose your platform.\n+\n  Download the Linux build." },
  // watch[tools.cumulus.unclaimed]
  { button: "Change a heading", file: "install.md", diff: "- # Install\n+ # Install on Linux" },
] as const;

// Keep each field together when the terminal output wraps. Retain the
// original separators in the text so copying a row preserves its bytes.
function ReportFields({ children }: { children: string }) {
  return (
    <samp className="dev-fields">
      {children.split(/(  )/).map((field, index) =>
        field === "  " ? field : <span key={index}>{field}</span>
      )}
    </samp>
  );
}

function ChangeExample() {
  const [change, setChange] = useState<(typeof demoChanges)[number]>(demoChanges[0]);
  return (
    <figure className="dev-example change-demo">
      <figcaption>Try a change <span>{change.file}</span></figcaption>
      <div className="dev-options" role="group" aria-label="Choose a sample change">
        {demoChanges.map((item) => (
          <button key={item.button} type="button" className="btn" aria-pressed={item === change}
            onClick={() => setChange(item)}>{item.button}</button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {change.button === "Vendor notice" ? (
          <CodeBlock code={change.diff} lang="bash" />
        ) : (
          <CodeBlock code={change.diff} lang="diff" copyable={false} />
        )}
        <div className="dev-result">
          {change === demoChanges[0] ? (
            <>
              {/* watch[tools.cumulus.field] */}
              <strong>Two passages need review</strong>
              <samp>{DEMO_OUTPUT}</samp>
              {/* watch[tools.cumulus.field] */}
              <a className="sl-link" href="#preview-field">Try the field edit</a>
            </>
          ) : change === demoChanges[1] ? (
            <>
              {/* watch[tools.cumulus.field] */}
              <strong>No passages need review</strong>
              {/* watch[tools.cumulus.field] */}
              <p>The claim watches <code>/os</code>. Changing the color leaves the list of operating systems intact.</p>
              {/* watch[tools.cumulus.field] */}
              <a className="sl-link" href="#preview-field">Compare the two fields</a>
            </>
          ) : change.button === "Limit the download" ? (
            <>
              <strong>A new restriction needs review</strong>
              <samp>document  cli.platforms</samp>
              <p>Readers with an Arm machine need to know which build they can use.</p>
              <a className="sl-link" href="#preview-edit">Try this edit</a>
            </>
          ) : change.button === "Split a paragraph" ? (
            <>
              {/* watch[tools.cumulus.coverage] */}
              <strong>The marker stays. The download step loses its claim.</strong>
              {/* watch[tools.cumulus.coverage] */}
              <ReportFields>{COVERAGE_RESULT}</ReportFields>
              {/* watch[tools.cumulus.coverage] */}
              <a className="sl-link" href="#lost-coverage">Compare the two folders</a>
            </>
          ) : change.button === "Change a heading" ? (
            <>
              {/* watch[tools.cumulus.unclaimed] */}
              <strong>All four tests pass. The heading makes a new promise.</strong>
              {/* watch[tools.cumulus.unclaimed] */}
              <ReportFields>{HEADING_RESULT}</ReportFields>
              {/* watch[tools.cumulus.unclaimed] */}
              <a className="sl-link" href="#unmarked-heading">Test the heading</a>
            </>
          ) : change.button === "Vendor notice" ? (
            <>
              <strong>One release affects two claims</strong>
              <samp>{NOTICE_OUTPUT}</samp>
              <a className="sl-link" href="#vendor-notice">Trace the dependency</a>
            </>
          ) : (
            <>
              <strong>The install guide drops out of the review</strong>
              <p>The test that edits the download step reports <code>missed cli.platforms</code>. A search for unmarked mentions of Linux finds the sentence.</p>
              <samp>{UNCOVERED_DOWNLOAD}</samp>
              <a className="sl-link" href="/blog/documentation-drift#lose-a-passage">Test the download sentence</a>
            </>
          )}
        </div>
      </div>
    </figure>
  );
}

export function CumulusPage() {
  return (
    <>
      <GuideHero tool="cumulus">
        <ChangeExample />
        <p className="guide-outcome">{cumulus.expectation}</p>
      </GuideHero>

      <section className="panel t-paper">
        <div className="panel-inner">
          <AgentSetup prompt={cumulus.prompt}>
            Paste this into a coding agent in your project. Start with one instruction, an edit that should flag it,
            and a nearby edit that should pass. Review the diff before deciding whether to add a pull request check.
          </AgentSetup>
          <details className="guide-alternative guide-code" data-example="signed-install">
            <summary>Install a signed binary</summary>
            <div id="install-a-pinned-release"><MarkdownView markdown={cumulus.before} /></div>
            <CodeBlock title="GitHub CLI" lang="bash" code={cumulus.binary} />
            <MarkdownView markdown={cumulus.after} />
          </details>
          <div id="compare" className="guide-compare">
            <h2 className="section-title">Which check would catch a missing download?</h2>
            <p className="section-lead">{DEMO_LEAD}</p>
            <MarkdownView markdown={cumulus.comparison} />
          </div>
        </div>
      </section>

      <section className="panel t-light" id="docs">
        <div className="panel-inner">
          <div className="guide-index">
            <div>
              <h2 className="section-title">Set up a project</h2>
              <p className="section-lead">
                Pick an instruction that could send someone to the wrong build. If a release test already
                checks the entire instruction, start with that test. Use Cumulus for the parts a person has to read.
              </p>
              <a className="btn btn-primary" href="/examples/documentation-drift.zip">Download the example (ZIP)</a>
              <CodeBlock title={DEMO_TEST.title} lang="bash" code={DEMO_TEST.command} />
              <p className="ps-note">Expect <samp>{DEMO_TEST.result}</samp>.</p>
            </div>
            <nav aria-label="Project guide">
              <a href="#first-claim">Link a passage</a>
              <a href="#preview-field">Test one field</a>
              <a href="/blog/documentation-drift#test-the-selector">Run the four tests</a>
              <a href="#review-changes">See the pull request report</a>
              <a href="#measure-review-time">Measure review time</a>
              {/* watch[tools.cumulus.coverage] */}
              <a href="#lost-coverage">Catch a paragraph split</a>
              {/* watch[tools.cumulus.unclaimed] */}
              <a href="#unmarked-heading">Find a promise in a heading</a>
              <a href="#reviewed-passages">Export reviewed passages</a>
              <a href="#vendor-notice">Trace a vendor notice</a>
            </nav>
          </div>
          {DEMO_STEPS.map(step => (
            <div className="dev-row" key={step.filename} id={"id" in step ? step.id : undefined}>
              <div>
                <h2 className="section-title">{step.title}</h2>
                <p className="section-lead">{step.body}</p>
              </div>
              <div>
                <CodeBlock title={step.filename} code={step.code} lang={step.language} />
                {"output" in step && <CodeBlock title={"outputTitle" in step ? step.outputTitle : "Review this claim"} code={step.output} lang="text" copyable={false} />}
                {"files" in step && (
                  <details className="dev-files" data-example={step.filename}>
                    <summary>{step.more}</summary>
                    {"followUp" in step && <p className="ps-note">{step.followUp}</p>}
                    {step.files.map(file => (
                      <CodeBlock key={file.filename} title={file.filename} code={file.code} lang={file.language} />
                    ))}
                  </details>
                )}
              </div>
            </div>
          ))}
          <div className="dev-row" id="vendor-notice">
            <div>
              <h2 className="section-title">{NOTICE_TITLE}</h2>
              <p className="section-lead">{NOTICE_BODY}</p>
              <p className="dev-exercise">
                <a className="sl-link" href="/examples/vendor-notice.zip">Download the vendor example (ZIP)</a>
              </p>
              <p className="section-lead">{NOTICE_RUN}</p>
            </div>
            <div>
              <CodeBlock title="From the vendor-notice folder" code={NOTICE_COMMAND} lang="bash" />
              <CodeBlock title="One direct citation and one dependency" code={NOTICE_OUTPUT} copyable={false} />
              <details className="dev-files" data-example="vendor-plan">
                <summary>{NOTICE_PLAN_TITLE}</summary>
                <p className="section-lead">{NOTICE_PLAN}</p>
                <CodeBlock title="With only cumulus.json" code={NOTICE_PLAN_COMMAND} lang="bash" />
              </details>
              <details className="dev-files" data-example="vendor-claims">
                <summary>See how the claims connect</summary>
                <CodeBlock title="cumulus.json" code={NOTICE_FILES["cumulus.json"]} lang="json" />
              </details>
            </div>
          </div>
          <div className="cta-row">
            <a className="btn" href={REPOS.cumulus + "#readme"}>Read the guide</a>
            <a className="sl-link" href="/blog/documentation-drift">Review a sample release</a>
            {/* watch[tools.spec.title] */}
            <a className="sl-link" href="/vapor-spec">Trace a requirement to its test</a>
            <a className="sl-link" href="/developers">All developer tools</a>
          </div>
        </div>
      </section>
    </>
  );
}
