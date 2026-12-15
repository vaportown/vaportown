// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { CodeBlock } from "../components/CodeBlock";
import {
  COVERAGE_RESULT, CUMULUS_LEAD, CUMULUS_PLATFORMS, CUMULUS_TITLE, DEMO_COMMAND, DEMO_LEAD, DEMO_OUTPUT, DEMO_STEPS,
  HEADING_RESULT, NOTICE_BODY, NOTICE_COMMAND, NOTICE_FILES, NOTICE_OUTPUT, NOTICE_RUN, NOTICE_TITLE,
  NOTICE_PLAN, NOTICE_PLAN_COMMAND, NOTICE_PLAN_TITLE,
  DEVELOPER_TOOLS, TOOLS_LEAD, TOOLS_TITLE, UNCOVERED_DOWNLOAD,
} from "../data/developer-tools";
import { CUMULUS_RELEASE, REPOS } from "../data/product";

export function DeveloperPage() {
  return (
    <section className="panel t-paper">
      <link rel="stylesheet" href="/styles/developer-tools.css" precedence="page" />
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
                <a className="sl-link" href={tool.source}>View source</a>
              </div>
            </div>
            <div>
              <CodeBlock code={tool.command} lang="bash" title={tool.setup} />
              <p className="ps-note">{tool.result}</p>
            </div>
          </article>
        ))}
        <p className="ps-note cta-row">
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

function ChangeExample() {
  const [change, setChange] = useState<(typeof demoChanges)[number]>(demoChanges[0]);
  return (
    <figure className="dev-example">
      <figcaption>Sample release · {change.file}</figcaption>
      <div className="dev-options" role="group" aria-label="Choose a sample change">
        {demoChanges.map((item) => (
          <button key={item.button} type="button" className="btn" aria-pressed={item === change}
            onClick={() => setChange(item)}>{item.button}</button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <samp>{change.diff}</samp>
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
              <samp>{COVERAGE_RESULT}</samp>
              {/* watch[tools.cumulus.coverage] */}
              <a className="sl-link" href="#lost-coverage">Compare the two folders</a>
            </>
          ) : change.button === "Change a heading" ? (
            <>
              {/* watch[tools.cumulus.unclaimed] */}
              <strong>All four tests pass. The heading makes a new promise.</strong>
              {/* watch[tools.cumulus.unclaimed] */}
              <samp>{HEADING_RESULT}</samp>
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
      <link rel="stylesheet" href="/styles/developer-tools.css" precedence="page" />
      <section className="panel t-dark">
        <div className="panel-inner hero-grid">
          <div className="hero-claim-col">
            <a className="eyebrow-quiet sl-link" href="/developers">Developer tools</a> · Cumulus
            <h1 className="hero-claim">{CUMULUS_TITLE}</h1>
            <p className="hero-sub">{CUMULUS_LEAD}</p>
            <div className="cta-row">
              <a href="#example" className="btn btn-primary">Run the example</a>
              <a href={REPOS.cumulus} className="btn">View on GitHub</a>
            </div>
            <p className="ps-note">{CUMULUS_PLATFORMS} · <a className="sl-link" href={CUMULUS_RELEASE}>Download binaries</a> · <a className="sl-link" href="/cumulus.md">Markdown</a></p>
          </div>
          <div className="hero-term-col"><ChangeExample /></div>
        </div>
      </section>
      <section className="panel t-paper" id="example">
        <div className="panel-inner">
          <div className="dev-row">
            <div>
              <h2 className="section-title">Try a change that affects two guides</h2>
              <p className="section-lead">{DEMO_LEAD}</p>
              <p className="dev-exercise">
                <a className="sl-link" href="/examples/documentation-drift.zip">Download the example (ZIP)</a>
                <a className="sl-link" href="#review-changes">See the pull request report</a>
                <a className="sl-link" href="/blog/documentation-drift#test-the-selector">Run the four tests</a>
                {/* watch[tools.cumulus.coverage] */}
                <a className="sl-link" href="#lost-coverage">Catch a paragraph split</a>
                {/* watch[tools.cumulus.unclaimed] */}
                <a className="sl-link" href="#unmarked-heading">Find a promise in a heading</a>
                <a className="sl-link" href="#reviewed-passages">Export reviewed passages</a>
              </p>
            </div>
            <CodeBlock title="Install with Homebrew" code={DEMO_COMMAND} lang="bash" />
          </div>
          {DEMO_STEPS.map(step => (
            <div className="dev-row" key={step.filename} id={"id" in step ? step.id : undefined}>
              <div>
                <h2 className="section-title">{step.title}</h2>
                <p className="section-lead">{step.body}</p>
              </div>
              <div>
                <CodeBlock title={step.filename} code={step.code} lang={step.language} />
                {"output" in step && <CodeBlock title={"outputTitle" in step ? step.outputTitle : "Review this claim"} code={step.output} lang="text" />}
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
