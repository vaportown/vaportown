// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
import { readFile } from 'node:fs/promises';
import { escape, SITE } from '../layout.mjs';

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
const mark = `<svg width="24" height="21" viewBox="0 0 24 21" fill="currentColor" aria-hidden="true"><path d="M0 19 10 2l3.5 6L7 19zm10 0 7-12 7 12z"/></svg>`;
const site = 'console.fernhill.example';
const instructions = 'Sign in to Fernhill so I can check the latest staging build.';
const demo = `<figure class="handoff" id="example" aria-label="Try a sign-in with sample data">
  <div class="vb-window">
    <div class="vb-sidebar" aria-hidden="true">
      <div class="vb-lights"><i></i><i></i><i></i></div>
      <span class="vb-group">Profiles</span>
      <span>${person} Personal</span><span class="vb-chosen">${person} work</span>
      <div class="vb-bottom"><span>${symbol('M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2')} History</span>
      <span>${symbol('M4 8h16M4 16h16M10 5v6m5 2v6')} Settings</span></div>
    </div>
    <div class="vb-main">
      <div class="vb-tabs" aria-hidden="true"><span>${mark} Fernhill</span><b>+</b></div>
      <div class="vb-url">${symbol('M6 10h12v10H6zM8 10V7a4 4 0 1 1 8 0v3')} ${site}</div>
      <div class="vb-page">
        <div class="vb-brand">${mark}Fernhill</div>
        <div data-screen="login">
          <strong>Sign in to Fernhill</strong>
          <span>dev@atlas.example</span>
          <button type="button" data-next="verify">Continue</button>
        </div>
        <template><div data-screen="verify">
          <strong>Two-step verification</strong>
          <span class="vb-digits" aria-label="Sample code">${[...'419825'].map(n => `<b>${n}</b>`).join('')}</span>
          <button type="button" data-next="build">Verify</button>
        </div>
        <div data-screen="build">
          <strong>Atlas deployments</strong>
          <span class="vb-release">Staging <b>#184</b> <em>Ready</em></span>
          <span class="vb-release">Production <b>#181</b> <em>Ready</em></span>
        </div></template>
      </div>
      <div class="vb-request">
        <div><p data-instruction>${instructions}</p><span>work · ${site}</span></div>
        <div class="vb-actions"><button type="button" data-next="cancel">Cancel</button><button type="button" data-next="return">Return to agent</button></div>
      </div>
    </div>
  </div>
  <figcaption><span role="status">Sample request · Sign in, verify the sample code, then choose Return to agent.</span>
    <button type="button" data-next="login">Try again</button></figcaption>
</figure>`;

export default {
  path: '/browser', title: 'Vapor Browser', full: true,
  description: 'Give coding agents a browser on your Mac. Sign in to a site in Vapor Browser, then return the tab to your agent to finish the work.',
  styles: await readFile(new URL('../browser.css', import.meta.url), 'utf8'),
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
        <div class="vb-prompt"><p>${escape(prompt)}</p><button type="button" aria-label="Copy sample request" data-copy>Copy</button></div>
        <p>${result}</p>
      </section>
      <section><h2>When a site asks you to sign in</h2>
        <p>${handoff.replace('Return to agent', '<strong>Return to agent</strong>')} In Vapor, choose <a href="/docs#answers"><strong>Open browser</strong></a> under <strong>Needs you</strong> to find a waiting tab.</p>
        <details id="profile"><summary>Which profile should I use?</summary><p>${profile}</p><p>${access}</p></details>
        <details id="limits"><summary>What if a site won’t let me in?</summary><p>${limits}</p></details>
        <details><summary>How do I point out part of a page?</summary><p>When your agent asks, click the element, review it, and choose <strong>Send selection</strong>. Press Esc to cancel.</p></details>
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

[Try the example](${SITE}/browser#example) with sample data. The agent asks you to sign in to Fernhill to check a staging build. Continue, verify the sample code, and return the tab to see build #184.

## Which profile should I use?

${profile}

${access}

When your agent asks you to point out part of a page, click the element, review it, and choose **Send selection**. Press Esc to cancel.

## What if a site won’t let me in?

${limits}

[Check your setup](${repository}#ask-your-agent) · [Agent tools](${repository}#commands) · [Privacy](${SITE}/privacy)`,
};
