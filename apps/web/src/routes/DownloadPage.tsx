// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { NerdGlyph } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { withInlineCode } from "../components/InlineCode";
import { BROWSER_INSTALL_NOTE, BROWSER_SETUP, CARGO_NEXT, CARGO_NOTE, DOWNLOAD, INSTALL, MAC_DMG_URL, MAC_FIRST_RUN, MAC_LOGINS_PATH, MAC_HOST_SETUP, MAC_OPEN_NOTE, TRAIL_CHECK, TRAIL_COMPATIBILITY } from "../data/product";
import { CLI_SETUP_STEPS } from "../data/terminal-examples";
import { trackEvent } from "../lib/analytics";

const RELEASES = "https://github.com/vaportown/vapor-mac/releases";

export function DownloadPage({ interactive = true }: { readonly interactive?: boolean }) {
  const options = [
    {
      target: "mac",
      title: "Mac app and CLI",
      steps: [{
        title: "Install from Terminal",
        note: DOWNLOAD.mac,
        lang: "bash",
        code: MAC_HOST_SETUP,
      }],
      body: (
        <>
          <p>
            For Apple silicon Macs on macOS 14 or later.{" "}
            {DOWNLOAD.macRex}
          </p>
          <a
            href={MAC_DMG_URL}
            className="btn btn-primary"
            onClick={() => void trackEvent("download_cta_clicked", { cta_location: "download_mac_option", cta_target: "mac_dmg" })}
          >
            Download Vapor for Mac (.dmg)
          </a>
          <p>{MAC_FIRST_RUN}</p>
          <p>
            <a className="sl-link" href="/docs/mac-app#install-app">Mac setup</a> ·{" "}
            <a className="sl-link" href={MAC_LOGINS_PATH}>Logins</a> ·{" "}
            <a
              href={RELEASES}
              target="_blank"
              rel="noreferrer"
              className="sl-link"
              onClick={() => void trackEvent("download_cta_clicked", { cta_location: "download_mac_option", cta_target: "mac_releases" })}
            >
              Releases
            </a>
          </p>
        </>
      ),
    },
    {
      target: "cli",
      title: "CLI on Linux or Mac",
      steps: CLI_SETUP_STEPS,
      body: (
        <p>
          For Linux on x86-64 or ARM64 and Apple silicon Macs. You can run your coding client
          in this terminal without Rex.{" "}
          <a className="sl-link" href="/docs/getting-started#install">Check the service and Linux logout settings</a>.
        </p>
      ),
    },
    {
      target: "browser",
      title: "Vapor Browser",
      cmd: BROWSER_SETUP,
      body: <p>{DOWNLOAD.browser} {BROWSER_INSTALL_NOTE}</p>,
    },
    {
      target: "cargo",
      title: "Build from source",
      cmd: INSTALL.cargo,
      body: <p>{CARGO_NOTE} <a className="sl-link" href="/docs/getting-started#start-service">{CARGO_NEXT}</a>.</p>,
    },
  ] as const;

  return (
    <section className="panel t-dark">
      <link rel="stylesheet" href="/styles/download.css" precedence="page" />
      <div className="panel-inner">
        <div className="eyebrow-quiet">macOS and Linux</div>
        <div className="section-head">
          <h1 className="section-title">{DOWNLOAD.title}</h1>
          <p className="section-lead">{DOWNLOAD.summary}</p>
        </div>

        <nav className="install-choices" aria-label="Choose a platform or download">
          <a href="#mac" className="btn">Mac app</a>
          <a href="#cli" className="btn">Linux or Mac CLI</a>
          <a href="#windows" className="btn">Windows</a>
          <a href="#iphone" className="btn">iPhone</a>
          <a href="#browser" className="btn">Browser</a>
          <a href="#trail" className="btn">Trail</a>
        </nav>
        <h2 className="install-subhead">On the host</h2>
        <div className="install-list">
          {options.map((option) => (
            <article className="install-row" key={option.title} id={option.target}>
              <div className="install-copy">
                <h3>{option.title}</h3>
                {option.body}
              </div>
              {"steps" in option ? (
                <div className="install-steps">
                  {option.steps.map((step, index) => (
                    <div className="install-copy" key={step.title}>
                      <h4>{step.title}</h4>
                      <p>{withInlineCode(step.note)}</p>
                      <CodeBlock
                        copyable={interactive}
                        code={step.code}
                        lang={step.lang}
                        className="install-cmd"
                        copyEventTarget={index === 0 ? option.target : undefined}
                      />
                      {option.target === "mac" && <p>{MAC_OPEN_NOTE}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <CodeBlock
                  copyable={interactive}
                  code={option.cmd}
                  lang="bash"
                  className="install-cmd"
                  copyEventTarget={option.target}
                />
              )}
            </article>
          ))}
        </div>

        <h2 className="install-subhead">After installation</h2>
        <div className="install-list">
          <article className="install-row">
            <div className="install-copy">
              <h3>Check your setup</h3>
              <p>
                {DOWNLOAD.doctor}{" "}
                <a href="/docs/getting-started#quickstart" className="sl-link">Start a session</a>.
              </p>
            </div>
            <CodeBlock
              copyable={interactive}
              code="vapor doctor"
              lang="bash"
              className="install-cmd"
              copyEventTarget="start"
            />
          </article>

          <article className="install-row" id="trail">
            <div className="install-copy">
              <h3>Check usage with Vapor Trail</h3>
              <p>
                {TRAIL_COMPATIBILITY}{" "}
                <a href="/docs/coding-agent-pricing-and-quotas#local-audit-and-pooling" className="sl-link">Read the Trail guide</a>.
              </p>
            </div>
            <CodeBlock copyable={interactive} code={TRAIL_CHECK} lang="bash" className="install-cmd" />
          </article>

          <article className="install-row">
            <div className="install-copy">
              <h3>Request a Claude reset on Mac</h3>
              <p>
                You can use the Vapor Browser included with the Mac app.
                Both Check for reset and Claim reset can redeem an offer.{" "}
                <a className="sl-link" href="/docs/reset-claiming#claude">Review the reset steps</a> first.
              </p>
            </div>
          </article>

          <article className="install-row">
            <div className="install-copy">
              <h3>Connect another device</h3>
              <p>
                Link Macs and Linux hosts with{" "}
                <a href="/pricing" className="sl-link">
                  Vapor Pro
                </a>. Run the command on each workstation and approve the code at{" "}
                <a href="/device" className="sl-link">
                  vapor.town/device
                </a>
                .
              </p>
            </div>
            <CodeBlock
              copyable={interactive}
              code="vapor login"
              lang="bash"
              className="install-cmd"
              copyEventTarget="login"
            />
          </article>
        </div>

        <h2 className="install-subhead">From another device</h2>
        <div className="cols-2">
          <article className="col-card" id="windows">
            <h3>Connect from Windows</h3>
            <p>{DOWNLOAD.windows}</p>
            <p>
              <a className="sl-link" href="/docs/remote-and-mobile-coding-agents#ssh-and-tmux">Keep a terminal open over SSH</a>{" "}
              or <a className="sl-link" href="/blog/cross-platform-rust#evidence">check the Windows port</a>.
            </p>
          </article>
          <article className="col-card" id="iphone">
            <h3>Answer from an iPhone</h3>
            <p>{DOWNLOAD.phone}</p>
            <p>
              <a className="sl-link" href="/docs/cloud-relay#link">Pair your phone</a>{" "}
              or <a className="sl-link" href="/docs/cloud-relay#phone-context">share a file</a>.
            </p>
          </article>
        </div>

        <p className="ps-note">
          Source code is published on GitHub under FSL-1.1-MIT (converting to
          MIT two years after each release).
        </p>

        <div className="cta-row" style={{ marginTop: 24 }}>
          <a href="/docs/getting-started" className="btn btn-primary">
            <span>Read getting started</span>
            <NerdGlyph name="arrowRight" size="sm" />
          </a>
          <a href="/app" className="btn">
            <span>See Mac &amp; iOS apps</span>
          </a>
          <a
            href="/browser"
            className="sl-link"
            style={{ alignSelf: "center", marginLeft: 6 }}
          >
            Explore Vapor Browser →
          </a>
          <a className="sl-link" href="/download.md">Markdown</a>
        </div>
      </div>
    </section>
  );
}
