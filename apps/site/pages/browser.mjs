// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
import { readFile } from 'node:fs/promises';
import { sheet } from '../figures/checkout-sheet.mjs';
import { copyButton, escape, SITE } from '../layout.mjs';

const version = '0.14.0';
const repository = 'https://github.com/vaportown/vapor-browser';
const download = `${repository}/releases/download/v${version}/VaporBrowser-${version}-macos.zip`;
const icon = '<img width="46" height="46" src="/browser.svg" alt="">';
const heading = 'Give your agent its own browser';
const lead = 'Ask your agent to check a site on your Mac. When it needs a sign-in, take over the tab, then hand it back.';
const platform = 'Apple silicon · macOS 14 or later';
const install = 'Unzip the download, drag VaporBrowser to Applications, and open it. Choose Connect agents in the sidebar and review the request. Skip this step if the background service is running.';
const prompt = 'Use Vapor Browser in Applications to open example.com in a temporary tab. Show me the page, wait for me to return it, then tell me the heading.';
const handoff = 'Check the site and profile before you type. Sign in on the page, then choose Return to agent. Choose Cancel to stop the request.';
const result = 'After you return the tab, your agent should report “Example Domain”. This page needs no sign-in.';
const profile = 'Ask your agent to use a named profile like work to keep a sign-in. Tabs in that profile share site data. Choose another profile in the sidebar for a different account. Open History to revisit a session or Settings to inspect cookies.';
const access = 'While connected, local programs can use agent sign-ins and search your browsing history. Quitting the downloaded app ends this connection. An agent command can start the background service again. Closing a service window leaves the service running. Keep passwords and codes out of chat.';
const limits = 'Vapor Browser uses WebKit. Google may refuse sign-in. Use Chrome for sites that require Chrome or its extensions.';

const symbol = path => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const person = symbol('M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0');
const demo = `<figure class="handoff" id="example" aria-label="How a Google Sheets handoff works">
  <div class="vb-window" aria-hidden="true">
    <div class="vb-sidebar" aria-hidden="true">
      <div class="vb-lights"><i></i><i></i><i></i></div>
      <span class="vb-group">Profiles</span>
      <span>${person} Personal</span><span class="vb-chosen">${person} Work</span>
      <div class="vb-bottom"><span>${symbol('M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2')} History</span>
      <span>${symbol('M4 8h16M4 16h16M10 5v6m5 2v6')} Settings</span></div>
    </div>
    <div class="vb-main">
      <div class="vb-tabs"><span>${symbol('M7 11V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-12 5l-4-6c-1-2 1-3 2-2l2 2z')} Google Sheets</span><b>+</b></div>
      <div class="vb-url">${symbol('M6 10h12v10H6zM8 10V7a4 4 0 1 1 8 0v3')} docs.google.com</div>
      ${sheet}
      <div class="vb-request">
        <div class="vb-message">
          <span class="vb-ask">Choose Work so I can see which mobile test failed.</span>
          <span class="vb-ready">The sheet is open. Return the tab so I can check it.</span>
          <span class="vb-answer">“Tap Pay” failed. The keyboard covers Pay on iPhone.</span>
          <small>Work · docs.google.com</small>
        </div>
        <div class="vb-actions">
          <span>Cancel</span><span class="vb-return">Return to agent</span>
        </div>
        <div class="vb-finished">${symbol('m5 12 4 4L19 6')} Returned</div>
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
  </div>
  <figcaption>
    <span>Google Sheets · Sample data</span>
    <span class="unseen">Your agent requests access. You choose Work, open the Mobile sheet, and return the tab. The agent finds that the keyboard covers Pay on iPhone.</span>
    <button type="button" aria-label="Play demo" hidden>
      ${symbol('M9 6v12M15 6v12')}${symbol('m8 5 11 7-11 7Z')}
    </button>
  </figcaption>
</figure>`;

export default {
  path: '/browser', title: 'Vapor Browser for agent browser automation on Mac', full: true,
  description: 'Automate signed-in sites on Mac with Vapor Browser. Give a coding agent a WebKit profile, take over for sign-in, and return the tab.',
  styles: (await Promise.all(['browser.css', 'figures/checkout-sheet.css'].map(file => readFile(new URL('../' + file, import.meta.url), 'utf8')))).join('\n'),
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
      <section><h2>Ask your agent to try it</h2>
        <p>${install} Paste this request into Claude Code, Codex, or another agent that can run commands on this Mac.</p>
        <div class="vb-prompt"><p>${escape(prompt)}</p>${copyButton('Copy sample request')}</div>
        <p>${result}</p>
      </section>
      <section><h2>When a site asks you to sign in</h2>
        <p>${handoff.replace('Return to agent', '<strong>Return to agent</strong>')} In Vapor, choose <a href="/docs#answers"><strong>Open browser</strong></a> under <strong>Needs you</strong> to find a waiting tab.</p>
        <details id="profile"><summary>Which profile should I use?</summary><p>${profile}</p><p>${access}</p></details>
        <details id="limits"><summary>What if a site won’t let me in?</summary><p>${limits}</p></details>
        <details><summary>How do I point out part of a page?</summary><p>When your agent asks, click the element, review it, and choose <strong>Send selection</strong>. Press Esc to cancel.</p></details>
        <p><a href="/docs/vapor-browser">Set up browser automation with the CLI or MCP</a></p>
        <details id="more"><summary>Where can I find more help?</summary><p>Ask your agent to <a href="${repository}#ask-your-agent">check your setup</a>, browse the <a href="${repository}#commands">agent tools</a>, or check <a href="/privacy">what the app reports</a>.</p></details>
      </section>
    </div>
  </div>`,
  markdown: `# Vapor Browser

${heading}. ${lead}

[Download for Mac](${download}) · ${platform}

${install}

## Ask your agent to try it

> ${prompt}

${result}

## When a site asks you to sign in

${handoff} In Vapor, choose [Open browser](${SITE}/docs#answers) under **Needs you** to find a waiting tab.

[Watch the Google Sheets example](${SITE}/browser#example). You choose Work and return the tab. Your agent finds the failed mobile payment test. The animation uses sample data.

## Which profile should I use?

${profile}

${access}

When your agent asks you to point out part of a page, click the element, review it, and choose **Send selection**. Press Esc to cancel.

## What if a site won’t let me in?

${limits}

[Set up browser automation with the CLI or MCP](/docs/vapor-browser)\n\n[Check your setup](${repository}#ask-your-agent) · [Agent tools](${repository}#commands) · [Privacy](${SITE}/privacy)`,
};
