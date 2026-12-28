// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
import { readFile } from 'node:fs/promises';
import { stageStyles } from '../figures/stage.mjs';
import { sheet, sheetMark } from '../figures/checkout-sheet.mjs';
import { copyButton, escape, SITE } from '../layout.mjs';

const version = '0.16.0';
const repository = 'https://github.com/vaportown/vapor-browser';
const download = `${repository}/releases/download/v${version}/VaporBrowser-${version}-macos.zip`;
const icon = '<img width="46" height="46" src="/browser.svg" alt="">';
const heading = 'Give your agent its own browser';
const lead = 'Your agent opens a site on your Mac. Take over the tab to sign in, then return it to the agent.';
const platform = 'Separate app · Apple silicon · macOS 14 or later';
const install = 'Unzip VaporBrowser, drag it to Applications, and open it. If the background service isn’t running, choose Connect agents in the sidebar and review the request.';
const paste = 'Paste this into Claude Code or Codex on this Mac.';
const prompt = 'Use Vapor Browser in Applications to open example.com in a temporary tab. Show me the page, wait for me to return it, then tell me the heading.';
const handoff = 'Check the site and profile. Sign in, then choose Return to agent. Choose Cancel to stop.';
const result = 'Return the tab. Expect “Example Domain” without signing in.';
const profile = 'A named profile keeps your sign-in and shares site data across its tabs. Choose a different profile for each account. Open History for past sessions or Settings for cookies.';
const access = 'While connected, local programs can use agent sign-ins and search your browsing history. Quitting the downloaded app ends this connection. An agent command can start the background service again. Closing a service window leaves the service running. Keep passwords and codes out of chat.';
const chart = 'Some charts select a point as you move over it and open its details when you click. Your agent can send both events inside the tab without moving your Mac’s cursor.';
const limits = 'Vapor Browser uses WebKit. Google may refuse sign-in. Use Chrome for sites that require Chrome or its extensions.';

const symbol = path => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
// spec[impl ui.design.site-and-app]
const profileIcons = {
  personal: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0Z',
  design: 'M12 3a9 9 0 1 0 0 18q3 0 2-3t2-3h2q4 0 3-5A9 9 0 0 0 12 3ZM7 11h.1M11 7h.1M16 9h.1M9 16h.1',
  lab: 'M9 3h6M10 3v6L4 19q-1 2 1 2h14q2 0 1-2L14 9V3M8 14h8',
  work: 'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM9 7V4h6v3M2 12q10 4 20 0M12 13v3',
};
const requestMark = `<i class="vb-signal">${symbol('M7 11V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-12 5l-4-6c-1-2 1-3 2-2l2 2z')}</i>`;
const message = (text, phase = '') => `<div class="vb-message${phase && ' vb-' + phase}"><span>${text}</span><small>Work</small></div>`;
const demo = `<figure class="handoff" id="example" aria-label="How a Google Sheets handoff works">
  <div class="vapor-stage"><div class="vb-window" aria-hidden="true">
    <div class="vb-sidebar" aria-hidden="true">
      <div class="vb-profiles">
        <div class="vb-lights"><i></i><i></i><i></i></div>
        <span class="vb-group">Profiles</span>
        <span class="vb-personal">${symbol(profileIcons.personal)} Personal</span>
        <span class="vb-design">${symbol(profileIcons.design)} Design</span>
        <span class="vb-lab">${symbol(profileIcons.lab)} Lab</span>
        <span class="vb-chosen">${symbol(profileIcons.work)} Work ${requestMark}</span>
        <span class="vb-system">${symbol('m9 6 6 6-6 6')} System profiles</span>
      </div>
      <div class="vb-bottom"><span>${symbol('M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2')} History</span>
      <span>${symbol('M4 8h16M4 16h16M10 5v6m5 2v6')} Settings</span></div>
    </div>
    <div class="vb-main">
      <div class="vb-page">
        <div class="vb-tabs"><span>${sheetMark} Google Sheets ${requestMark}</span>
          ${symbol('m6 6 12 12M6 18 18 6')}${symbol('M5 12h14M12 5v14')}</div>
        <div class="vb-url">https://docs.google.com/spreadsheets</div>
        ${sheet}
      </div>
      <div class="vb-request">
        <div class="vb-pending">
          ${requestMark}
          ${message('Choose Work so I can see which mobile test failed.', 'ask')}
          ${message('The sheet is open. Return the tab so I can check it.', 'ready')}
          <div class="vb-actions">
            <span>Cancel</span><span class="vb-return">Return to agent</span>
          </div>
        </div>
        <div class="vb-answer">
          ${symbol('m5 12 4 4L19 6')}
          ${message('Returned to agent')}
          <div class="vb-finished">Hide</div>
        </div>
      </div>
      <div class="vb-pointer">
        <span class="vb-pulse"></span>
        <svg width="20" height="26" viewBox="0 0 20 26">
          <path d="M2 2v17.6l4.6-4.4 3.35 7.5q.34.75 1.07.43l2.07-.93q.72-.32.39-1.05l-3.34-7.39h6.88Z"
            fill="#161616" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
        </svg>
      </div>
      <div class="vb-time"></div>
    </div>
  </div></div>
  <figcaption>
    <span class="vb-caption" aria-hidden="true">
      <span class="vb-sample">Google Sheets · Sample data</span>
      <span class="vb-result">“Tap Pay” failed. The keyboard covers Pay on iPhone.</span>
    </span>
    <span class="unseen">Your agent requests access. You choose Work, open the Mobile sheet, and return the tab. The agent finds that the keyboard covers Pay on iPhone.</span>
    <button type="button" aria-label="Play demo" hidden>
      ${symbol('M9 6v12M15 6v12')}${symbol('m8 5 11 7-11 7Z')}
    </button>
  </figcaption>
</figure>`;

export default {
  path: '/browser', title: 'Vapor Browser for agent browser automation on Mac', full: true,
  description: 'Automate signed-in sites on Mac with Vapor Browser. Give a coding agent a WebKit profile, take over for sign-in, and return the tab.',
  styles: stageStyles + (await Promise.all(['browser.css', 'figures/checkout-sheet.css'].map(file => readFile(new URL('../' + file, import.meta.url), 'utf8')))).join('\n'),
  script: '/browser-demo.js',
  more: '<link rel="alternate" type="text/markdown" href="/browser.md">',
  body: `<div class="page browser">
    <div class="vb-hero">
      <div class="vb-intro">
        <div class="vb-name">${icon}Vapor Browser</div>
        <h1>${heading}</h1><p>${lead}</p>
        <a class="vb-download" id="install" href="${download}">${symbol('M12 3v12M7 10l5 5 5-5M4 15v5h16v-5')}Download for Mac</a>
        <p class="vb-platform">${platform}</p>
      </div>
      ${demo}
    </div>
    <div class="vb-guide" id="guide">
      <section><h2>Try a temporary tab</h2>
        <p>${install.replace('Connect agents', '<strong>Connect agents</strong>')}</p>
        <p>${paste}</p>
        <div class="vb-prompt"><p>${escape(prompt)}</p>${copyButton('Copy prompt', 'Copy prompt')}</div>
        <p>${result}</p>
      </section>
      <section><h2>Sign in on the page</h2>
        <p>Browser works on its own. To see requests in your session, <a href="/docs#install">install Vapor</a>.</p>
        <p>In Vapor, choose <a href="/docs#answers"><strong>Open browser</strong></a> under <strong>Needs you</strong>. ${handoff.replace('Return to agent', '<strong>Return to agent</strong>')}</p>
        <details id="profile"><summary>Profiles and local access</summary><p>${profile}</p><p>${access}</p></details>
        <details id="limits"><summary>Blocked sign-ins</summary><p>${limits}</p></details>
        <details><summary>Select a page element</summary><p>When your agent asks, click the element, review it, and choose <strong>Send selection</strong>. Press Esc to cancel.</p></details>
        <details id="charts"><summary>Click a point on a chart</summary><p>${chart} <a href="/docs/vapor-browser#pointer">Use pointer events</a></p></details>
        <details id="more"><summary>Setup and privacy</summary><p><a href="${repository}#ask-your-agent">Check your setup</a> · <a href="${repository}#commands">Agent tools</a> · <a href="/privacy">Privacy</a></p></details>
        <p><a href="/docs/vapor-browser">CLI and MCP setup</a> · <a href="${repository}">GitHub</a></p>
      </section>
    </div>
  </div>`,
  markdown: `# Vapor Browser

${heading}. ${lead}

[Download for Mac](${download}) · ${platform}

${install}

## Try a temporary tab

${paste}

> ${prompt}

${result}

## Sign in on the page

Browser works on its own. To see requests in your session, [install Vapor](${SITE}/docs#install).

In Vapor, choose [Open browser](${SITE}/docs#answers) under **Needs you**. ${handoff}

[Watch the Google Sheets example](${SITE}/browser#example). You choose Work and return the tab. Your agent finds the failed mobile payment test. The animation uses sample data.

## Profiles and local access

${profile}

${access}

When your agent asks you to point out part of a page, click the element, review it, and choose **Send selection**. Press Esc to cancel.

## Click a point on a chart

${chart} [Use pointer events](${SITE}/docs/vapor-browser#pointer)

## Blocked sign-ins

${limits}

[CLI and MCP setup](/docs/vapor-browser) · [GitHub](${repository})\n\n[Check your setup](${repository}#ask-your-agent) · [Agent tools](${repository}#commands) · [Privacy](${SITE}/privacy)`,
};
