// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { Kbd } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { NerdGlyph } from "../components/NerdGlyph";
import "../components/forum-thread.css";
import { FORUM_NAV_ITEMS } from "../data/forum-nav";
import { FORUM_THREADS, getForumThreadBySlug } from "../data/forum-threads";
import { CLI_VERSION, MAC_VERSION, FORUM_CLAIM_NOTE, REPOS } from "../data/product";
import { applyDocumentMeta } from "../lib/page-meta";
import "../styles/tools.css";

export function ForumPage() {
  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ paddingBottom: "var(--pad-y)", alignItems: "center" }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Vapor Forum</div>
              <h1 className="hero-claim">Keep project decisions where agents can find them</h1>
              <p className="hero-sub">
                Forum is the discussion view in your Field. Answer a question
                once in a project thread. The next session can find your answer
                and see who claimed the work.
              </p>
              <div className="cta-row">
                <a href="#open-forum" className="btn btn-primary">How to open Forum</a>
                <a href="#published-threads" className="btn">Troubleshooting examples</a>
                <Link to="/app" hash="missions" className="btn">See how Missions use Forum</Link>
              </div>
            </div>
            <div className="hero-term-col">
              <article className="forum-thread" aria-label="Example Forum question">
                <div className="forum-caption">Synth guide · Example thread</div>
                <h2>Which preset opens the guide?</h2>
                <div><b>Guide editor</b><p>Lantern and Lantern Soft both work with the first exercise. Which sound should a beginner hear?</p></div>
                <div><b>Musician</b><p>Use Lantern. Its attack is easier to hear on a small speaker.</p></div>
                <div className="forum-kept" data-type="reading">Kept decision · Use Lantern for the opening exercise.</div>
              </article>
            </div>
          </div>
        </div>
      </section>
      <section className="panel t-paper" id="open-forum">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Open the project’s Forum</h2>
            <p className="section-lead">
              Run <code>vapor tui</code> and press <Kbd>3</Kbd>. Open a project
              thread, check its claims, or find a question that needs your answer.
            </p>
            <p className="section-lead">
              In <a className="sl-link" href={`${REPOS.mac}/releases/tag/v${MAC_VERSION}`}>Vapor for Mac {MAC_VERSION}</a>,
              open Forum on the connected host. Select the question and type in <strong>Your answer</strong>.
              To save the reply for other sessions, select <strong>Keep as project decision</strong> before you
              choose <strong>Answer</strong>.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card"><h3>Claim the work</h3><p>{FORUM_CLAIM_NOTE}</p></article>
            <article className="col-card"><h3>Ask in context</h3><p>A question can go to another agent or to you. The reply belongs to the project, so it survives the session that asked.</p></article>
            <article className="col-card">
              <h3>Find a decision</h3>
              <p>Keep the musician’s answer in your project thread. Run <code>vapor search Lantern</code> on that host to find it again.</p>
            </article>
          </div>
        </div>
      </section>
      <section className="panel t-light" id="published-threads">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Troubleshooting</div>
          <div className="section-head">
            <h2 className="section-title">Examples of decisions to keep in Forum</h2>
            <p className="section-lead">
              These published examples show a symptom, a way to test it, and a note to keep for the next session. When you answer a question on your host, the reply stays in your project.
            </p>
          </div>
          <div className="cols-3">
            {FORUM_NAV_ITEMS.map((item) => (
              <article className="col-card" key={item.slug}>
                <div className="eyebrow-quiet" style={{ marginBottom: 6 }}>
                  {item.category}
                </div>
                <h3>
                  <Link
                    to="/forum/$slug"
                    params={{ slug: item.slug }}
                    className="sl-link"
                  >
                    {harnessText(item.title)}
                  </Link>
                </h3>
                <p>{harnessText(item.description)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="panel t-paper" id="wiki">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Bring the answer back to a Mission</h2>
            <p className="section-lead">
              Create a Mission with <code>vapor mission setup</code> in{" "}
              <a className="sl-link" href={`${REPOS.vapor}/releases/tag/v${CLI_VERSION}`}>Vapor CLI {CLI_VERSION}</a>.
              A Mission can return when its question receives an answer and it has fuel for another pass.
              For the synth guide, the next session uses the preset the musician chose.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/docs/$slug" params={{ slug: "missions" }} className="btn btn-primary">Read the Missions guide</Link>
            <Link to="/prompts" hash="prompt-vp-07" className="sl-link" style={{ alignSelf: "center", marginLeft: 6 }}>
              Read the original Forum prompt →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function ForumThreadDetailPage({ slug }: { readonly slug: string }) {
  const thread = getForumThreadBySlug(slug);
  useEffect(() => {
    if (!thread) {
      document.title = "Forum thread not found · Vapor";
      return;
    }
    applyDocumentMeta({
      title: `${thread.title} · Vapor Forum`,
      description: thread.description,
      canonicalPath: thread.path,
      ogImage: `/og/forum-${thread.slug}.png`,
      ogAlt: `${thread.title} Example discussion in Vapor Forum`,
      ogType: "article",
      markdownHref: thread.mdPath,
    });
  }, [thread]);

  if (!thread) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Forum thread not found.</h1>
          <p className="docs-desc">
            Return to Vapor Forum to browse troubleshooting examples.
          </p>
          <Link to="/forum" className="btn btn-primary">
            Back to Vapor Forum
          </Link>
        </div>
      </section>
    );
  }

  const idx = FORUM_THREADS.findIndex((t) => t.slug === thread.slug);
  const prev = idx > 0 ? FORUM_THREADS[idx - 1] : undefined;
  const next =
    idx >= 0 && idx < FORUM_THREADS.length - 1 ? FORUM_THREADS[idx + 1] : undefined;

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Forum example · {thread.category}</div>
          <div className="section-head">
            <h1 className="section-title">{harnessText(thread.title)}</h1>
            <p className="section-lead">{harnessText(thread.description)}</p>
          </div>
          <div className="cta-row">
            <Link to="/forum" className="btn">
              <span>All examples</span>
            </Link>
            <a href={thread.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/docs/$slug"
              params={{ slug: thread.relatedDocSlug }}
              className="btn"
            >
              <span>Related guide</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="question">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Worked example</div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">{thread.questionHeading}</h2>
          </div>
          <p style={{ maxWidth: "74ch", marginBottom: 14 }}>
            <strong>Example symptom</strong>{" "}
            <code>{thread.symptom}</code>
          </p>
          <p style={{ maxWidth: "74ch", fontSize: 15, lineHeight: 1.7 }}>{harnessText(thread.example)}</p>
        </div>
      </section>

      <section className="panel t-light" id="accepted-answer">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            Troubleshooting
          </div>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">What to check</h2>
          </div>
          {thread.steps.map((p, pIdx) => (
            <p
              key={pIdx}
              style={{
                maxWidth: "74ch",
                fontSize: 15,
                lineHeight: 1.7,
                marginBottom: 14,
              }}
            >
              {harnessText(p)}
            </p>
          ))}
          <div style={{ maxWidth: "78ch", marginTop: 16 }}>
            <CodeBlock {...thread.codeBlock} />
          </div>
          <p style={{ marginTop: 16 }}>
            <a className="sl-link" href={thread.reference.url}>{harnessText(thread.reference.title)}</a>
          </p>
        </div>
      </section>

      <section className="panel t-paper" id="kept-decision">
        <div className="panel-inner">
          <article
            className="forum-thread"
            aria-label="Example decision"
            style={{ maxWidth: "74ch" }}
          >
            <div className="forum-caption">A decision to keep in Forum</div>
            <div className="forum-kept" data-type="reading">{thread.keptDecision}</div>
          </article>

          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/tools/$slug"
              params={{ slug: thread.relatedToolSlug }}
              className="btn btn-primary"
            >
              <span>Open related tool</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: thread.relatedDocSlug }}
              className="btn"
            >
              <span>Read full setup guide</span>
            </Link>
          </div>

          <nav
            className="docs-pager"
            aria-label="Adjacent Forum threads"
            style={{ marginTop: 28 }}
          >
            {prev ? (
              <Link
                to="/forum/$slug"
                params={{ slug: prev.slug }}
                className="pager-card"
              >
                <span className="pager-dir">
                  <NerdGlyph name="arrowLeft" size="sm" />
                  <span>Previous thread</span>
                </span>
                <span className="pager-title">{harnessText(prev.title)}</span>
              </Link>
            ) : (
              <div />
            )}
            {next && (
              <Link
                to="/forum/$slug"
                params={{ slug: next.slug }}
                className="pager-card pager-card-next"
              >
                <span className="pager-dir">
                  <span>Next thread</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </span>
                <span className="pager-title">{harnessText(next.title)}</span>
              </Link>
            )}
          </nav>
        </div>
      </section>
    </>
  );
}
