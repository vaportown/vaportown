// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { BLOG_NAV_ITEMS } from "../data/blog/manifest";
import { COMPARE_NAV_ITEMS } from "../data/compare-nav";
import { DIRECTORY_CORE_ROUTES } from "../data/directory-markdown";
import { DOC_NAV_ITEMS } from "../data/doc-nav";
import { FORUM_NAV_ITEMS } from "../data/forum-nav";
import { MODEL_NAV_ITEMS } from "../data/model-nav";
import { TEMPLATE_NAV_ITEMS } from "../data/template-nav";
import { TOOL_NAV_ITEMS } from "../data/tool-nav";
import { MUSIC_STUDIO_NAV_ITEMS } from "../music-route";
import "../styles/tools.css";

export function DirectoryPage() {
  const indexablePosts = BLOG_NAV_ITEMS.filter((p) => p.indexable);

  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">
              Vapor
            </Link>{" "}
            / <span>Site Directory</span>
          </nav>
          <div className="section-head">
            <h1 className="section-title">Complete Vapor directory and technical index</h1>
            <p className="section-lead">
              Every Vapor app page, interactive calculator, model cache-pricing breakdown, portable
              AGENTS.md blueprint, documentation guide, comparison, Forum Q&amp;A thread, and
              WebAudio music instrument in one flat HTML index with paired raw Markdown twins.
            </p>
          </div>
          <div className="cta-row">
            <a href="/directory.md" className="btn btn-primary">
              Raw /directory.md
            </a>
            <a href="/llms.txt" className="btn">
              /llms.txt
            </a>
            <a href="/sitemap.xml" className="btn">
              /sitemap.xml
            </a>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">1 · Suite &amp; Engineering Blog</div>
          <div className="section-head">
            <h2 className="section-title">Products, downloads, and essays</h2>
          </div>
          <div className="cols-2">
            <div className="col-card">
              <h3>Vapor Suite</h3>
              <ul style={{ lineHeight: 1.5, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8 }}>
                {DIRECTORY_CORE_ROUTES.map((item) => (
                  <li key={item.path} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 8px" }}>
                    <Link to={item.path} className="sl-link" style={{ display: "inline-flex", alignItems: "center", minHeight: 24 }}>
                      {item.label}
                    </Link>
                    <a href={item.mdPath} style={{ fontSize: 12, opacity: 0.72, display: "inline-flex", alignItems: "center", minHeight: 24 }}>
                      [.md]
                    </a>
                  </li>
                ))}
                <li style={{ marginTop: 6 }}>
                  <Link to="/vocab" className="sl-link">
                    Vocabulary
                  </Link>{" "}
                  <a
                    href="/vocab.md"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      minHeight: 24,
                      padding: "0 4px",
                      fontSize: 12,
                      opacity: 0.72,
                    }}
                  >
                    [.md]
                  </a>
                </li>
                <li style={{ marginTop: 6 }}>
                  <Link to="/vocab/$" params={{ _splat: "skill" }} className="sl-link">
                    Vocab Skill
                  </Link>{" "}
                  <a
                    href="/vocab/skill.md"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      minHeight: 24,
                      padding: "0 4px",
                      fontSize: 12,
                      opacity: 0.72,
                    }}
                  >
                    [.md]
                  </a>
                </li>
              </ul>
            </div>
            <div className="col-card">
              <h3>
                <Link to="/blog" className="sl-link">
                  Engineering Blog ({indexablePosts.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.5, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8 }}>
                {indexablePosts.map((post) => (
                  <li key={post.slug} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 8px" }}>
                    <Link to="/blog/$slug" params={{ slug: post.slug }} className="sl-link" style={{ display: "inline-flex", alignItems: "center", minHeight: 24 }}>
                      {post.title}
                    </Link>
                    <a href={`/blog/${post.slug}.md`} style={{ fontSize: 12, opacity: 0.72, display: "inline-flex", alignItems: "center", minHeight: 24 }}>
                      [.md]
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="eyebrow-quiet" style={{ marginTop: 32 }}>
            2 · Interactive Calculators, Model Pricing &amp; Blueprints
          </div>
          <div className="cols-3" style={{ marginTop: 12 }}>
            <div className="col-card">
              <h3>
                <Link to="/tools" className="sl-link">
                  Interactive Tools ({TOOL_NAV_ITEMS.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
                {TOOL_NAV_ITEMS.map((item) => (
                  <li key={item.slug}>
                    <Link to="/tools/$slug" params={{ slug: item.slug }} className="sl-link">
                      {item.navLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-card">
              <h3>
                <Link to="/models" className="sl-link">
                  Model Token Pricing ({MODEL_NAV_ITEMS.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
                {MODEL_NAV_ITEMS.map((item) => (
                  <li key={item.slug}>
                    <Link to="/models/$slug" params={{ slug: item.slug }} className="sl-link">
                      {item.navLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-card">
              <h3>
                <Link to="/templates" className="sl-link">
                  AGENTS.md Blueprints ({TEMPLATE_NAV_ITEMS.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
                {TEMPLATE_NAV_ITEMS.map((item) => (
                  <li key={item.slug}>
                    <Link to="/templates/$slug" params={{ slug: item.slug }} className="sl-link">
                      {item.navLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="eyebrow-quiet" style={{ marginTop: 32 }}>
            3 · Documentation, Stack Comparisons &amp; Forum Q&amp;A
          </div>
          <div className="cols-3" style={{ marginTop: 12 }}>
            <div className="col-card">
              <h3>
                <Link to="/docs/$slug" params={{ slug: "getting-started" }} className="sl-link">
                  Documentation ({DOC_NAV_ITEMS.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
                {DOC_NAV_ITEMS.map((item) => (
                  <li key={item.slug}>
                    <Link to="/docs/$slug" params={{ slug: item.slug }} className="sl-link">
                      {item.navLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-card">
              <h3>
                <Link to="/compare" className="sl-link">
                  Comparisons ({COMPARE_NAV_ITEMS.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
                {COMPARE_NAV_ITEMS.map((item) => (
                  <li key={item.slug}>
                    <Link to="/compare/$slug" params={{ slug: item.slug }} className="sl-link">
                      {item.navLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-card">
              <h3>
                <Link to="/forum" className="sl-link">
                  Vapor Forum Q&amp;A ({FORUM_NAV_ITEMS.length})
                </Link>
              </h3>
              <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
                {FORUM_NAV_ITEMS.map((item) => (
                  <li key={item.slug}>
                    <Link to="/forum/$slug" params={{ slug: item.slug }} className="sl-link">
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="eyebrow-quiet" style={{ marginTop: 32 }}>
            4 · Vapor Music WebAudio Studio &amp; Theory Instruments ({MUSIC_STUDIO_NAV_ITEMS.length + 1})
          </div>
          <div className="col-card" style={{ marginTop: 12 }}>
            <h3>
              <a href="/music" className="sl-link">
                Vapor Music Score Desk &amp; Interactive Theory Guides
              </a>
            </h3>
            <ul
              style={{
                lineHeight: 1.75,
                paddingLeft: 18,
                columns: "3 240px",
                columnGap: 24,
              }}
            >
              <li>
                <a href="/music" className="sl-link">
                  Vapor Music Live 3D Score Desk
                </a>
              </li>
              {MUSIC_STUDIO_NAV_ITEMS.map((item) => (
                <li key={item.slug}>
                  <a href={item.path} className="sl-link">
                    {item.navLabel}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
