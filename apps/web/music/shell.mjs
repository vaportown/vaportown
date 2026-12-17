// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep the score links and the manual usable without loading the site router.
// Site pages and these two static routes import the same CSS and appearance preference.
const brand = '<span class="music-mark" aria-hidden="true"></span>Vapor';
const repo = 'https://github.com/vaportown/vapor-music';
const links = [
  ['Music', '/music'],
  ['Library', '/music#listen'],
  ['Guide', '/music/docs'],
  ['Embed', '/music/docs#embed'],
  ['Lessons', '/music/docs#lessons'],
];

export function navigation(current) {
  const destinations = links.map(([label, href]) =>
    `<a class="nav-link" href="${href}"${href === current ? ' data-active="true" aria-current="page"' : ''}>${label}</a>`
  ).join('');
  return `<a class="skip" href="#main">Skip to content</a>
    <div class="ui-sticky-header-rail">
      <header class="panel t-black nav-panel ui-sticky-header">
        <div class="panel-inner nav-bar">
          <a class="nav-brand" href="/">${brand}</a>
          <nav class="nav-links" aria-label="Vapor Music" id="destinations">${destinations}</nav>
          <div class="nav-aux">
            <button type="button" class="pill" id="appearance-button" aria-label="Appearance" title="Appearance" popovertarget="appearance" hidden>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><rect x="1.5" y="2" width="13" height="9.5" rx="1.5"/><path d="M8 12v2m-3 0h6"/></svg>
            </button>
            <a class="btn btn-primary btn-compact" href="/music/play">Open player</a>
            <button type="button" class="pill" id="menu-button" aria-controls="destinations" aria-label="Menu" aria-expanded="false" hidden>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M1 3h14M1 8h14M1 13h14"/></svg>
            </button>
          </div>
        </div>
      </header>
    </div>
    <div class="t-black" id="appearance" aria-label="Appearance" popover></div>`;
}

export const footer = `<footer class="sl-footer-wrap">
      <div class="sl-footer-bar">
        <a class="sl-footer-brand" href="/">${brand} · © 2026 XTE Industries LLC</a>
        <nav class="sl-footer-links" aria-label="Footer">
          <a href="/music/docs">Music guide</a>
          <a href="/music/skill.md">Agent skill</a>
          <a href="${repo}">GitHub ↗</a>
          <a href="/docs/getting-started">Vapor docs</a>
          <a href="/privacy">Privacy</a>
        </nav>
      </div>
    </footer>`;
