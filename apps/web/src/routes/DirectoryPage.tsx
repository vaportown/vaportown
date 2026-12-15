// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useRef, useState } from "react";
import { DIRECTORY_SECTIONS } from "../data/directory-markdown";

function normalize(value: string) {
  return value.toLowerCase().replace(/[-./_]+/g, " ");
}

const index = DIRECTORY_SECTIONS.map(group => ({
  ...group,
  entries: group.entries.map(item => ({
    ...item,
    keywords: normalize([group.label, group.title, item.title, item.navLabel, item.path].join(" ")),
  })),
}));

export function DirectoryPage({ interactive = true }: { readonly interactive?: boolean }) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const sections = terms.length === 0 ? index : index.map(group => ({
    ...group, entries: group.entries.filter(item => terms.every(term => item.keywords.includes(term))),
  })).filter(group => group.entries.length > 0);
  const count = sections.reduce((total, group) => total + group.entries.length, 0);
  function clear() {
    setQuery("");
    input.current?.focus();
  }

  return (
    <section className="panel t-paper directory">
      <link rel="stylesheet" href="/styles/directory.css" precedence="page" />
      <div className="panel-inner">
        <header id="directory-top">
          <h1>Vapor site directory</h1>
          <nav aria-label="Directory formats">
            <a href="/directory.md">Markdown</a>
            <a href="/llms.txt">llms.txt</a>
            <a href="/sitemap.xml">Sitemap</a>
          </nav>
        </header>
        <div className="directory-bar">
          {interactive && (
            <div className="directory-search" role="search">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="10" cy="10" r="7" /><path d="m16 16 5 5" />
              </svg>
              <input type="search" aria-label="Find a page" placeholder="Find a page" autoComplete="off"
                ref={input} value={query} onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === "Escape" && query) { e.preventDefault(); clear(); } }} />
              {query && <button type="button" onClick={clear}>Clear</button>}
            </div>
          )}
          <span role="status">{count === 1 ? "1 page" : `${count} pages`}</span>
          <label><input type="checkbox" id="directory-summaries" /> Show summaries</label>
        </div>
        {sections.length > 0 ? (
          <nav className="directory-jumps" aria-label="Directory sections">
            {sections.map(group => <a key={group.id} href={`#${group.id}`}>{group.label}</a>)}
          </nav>
        ) : (
          <div className="directory-empty">
            <h2>No matching pages</h2>
            <p>Try a shorter name or <button type="button" onClick={clear}>show all pages</button>.</p>
          </div>
        )}
        {sections.map(({ id, title, href, entries }) => (
          <section className="directory-section" key={id} aria-labelledby={id}>
            <h2 id={id}>
              {href ? <a href={href}>{title} <span aria-hidden="true">→</span></a> : title}
              <small>{entries.length}</small>
            </h2>
            <ul>
              {entries.map(item => (
                <li key={item.path}>
                  <a className="directory-entry" href={item.path}>{item.navLabel ?? item.title}</a>
                  <p>{item.description}{" "}
                    <a href={item.mdPath} aria-label={`${item.title} in Markdown`}>Markdown</a>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {sections.length > 1 && <a className="directory-back" href="#directory-top">Back to top ↑</a>}
      </div>
    </section>
  );
}
