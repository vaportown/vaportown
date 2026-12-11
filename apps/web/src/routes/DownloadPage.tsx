// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { INSTALL } from "../data/product";
import "../styles/download.css";

const RELEASES = "https://github.com/vaportown/vapor-mac/releases";

const OPTIONS = [
  {
    title: "Mac app and CLI",
    cmd: INSTALL.mac,
    body: (
      <>
        Vapor.app (with its <Kbd keys="cmd+o" platform="mac" /> window and Vapor Browser), <code>vapor</code>{" "}
        and <code>vapord</code> for Apple silicon Macs on macOS 14 or later.
        Developer ID signed, Apple notarized and updated through Sparkle 2.{" "}
        <a href={RELEASES} target="_blank" rel="noreferrer" className="sl-link">
          Releases
        </a>
      </>
    ),
  },
  {
    title: "CLI only",
    cmd: INSTALL.cli,
    body: (
      <>
        <code>vapor</code> and <code>vapord</code> in ~/.local/bin, for Apple
        silicon Macs and Linux on x86_64 or ARM64.
      </>
    ),
  },
  {
    title: "Vapor Browser",
    cmd: INSTALL.browser,
    body: (
      <>
        The agent browser on its own, for Apple silicon Macs on macOS 14 or
        later. Vapor.app already includes it; install it separately to launch
        it from Applications or connect to it over the CLI and MCP.
      </>
    ),
  },
  {
    title: "From source",
    cmd: INSTALL.cargo,
    body: (
      <>
        Build <code>vapor</code> and <code>vapord</code> from main with stable
        Rust.
      </>
    ),
  },
] as const;

const START = `# macOS
vapor daemon install
vapor pool import

# Linux
nohup vapord --state ~/.config/vapor/pool.json >/tmp/vapord.log 2>&1 &
vapor pool import`;

export function DownloadPage() {
  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Runs anywhere · Open-source</div>
        <div className="section-head">
          <h1 className="section-title">
            Install Vapor and import your harnesses
          </h1>
          <p className="section-lead">
            One install brings the Vapor suite together: the CLI, daemon,
            built-in Forum and Trail accounting, your Field, and (on macOS)
            Vapor App with Vapor Browser bundled inside. Native on macOS, Linux,
            and iOS today, with broader platform support ahead.
          </p>
        </div>

        <div className="install-list">
          {OPTIONS.map((option) => (
            <article className="install-row" key={option.title}>
              <div className="install-copy">
                <h3>{option.title}</h3>
                <p>{option.body}</p>
              </div>
              <CodeBlock code={option.cmd} lang="bash" className="install-cmd" />
            </article>
          ))}
        </div>

        <h2 className="install-subhead">Then</h2>
        <div className="install-list">
          <article className="install-row">
            <div className="install-copy">
              <h3>Start Vapor and import harnesses</h3>
              <p>
                Imports the Claude Code, Codex, and Antigravity harnesses you
                are already signed in to. Dispatch from Vapor App opens each
                session as a pane in{" "}
                <a
                  href="https://www.superlogical.com/rex"
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                >
                  Rex
                </a>
                .
              </p>
            </div>
            <CodeBlock code={START} lang="bash" className="install-cmd" />
          </article>

          <article className="install-row">
            <div className="install-copy">
              <h3>Claude reset helper (optional)</h3>
              <p>
                A macOS plugin that presses Claude&apos;s{" "}
                <strong>Reset for free</strong> button in its own sign-in
                window, apart from your browser.
              </p>
            </div>
            <CodeBlock code={INSTALL.claudeReset} lang="bash" className="install-cmd" />
          </article>

          <article className="install-row">
            <div className="install-copy">
              <h3>Connect another device</h3>
              <p>
                Link Macs, Linux hosts and Vapor for iOS with{" "}
                <Link to="/pricing" className="sl-link">
                  Vapor Pro
                </Link>{" "}
                ($10/mo). Run <code>vapor login</code>, then approve the code at{" "}
                <Link to="/device" className="sl-link">
                  vapor.town/device
                </Link>
                .
              </p>
            </div>
            <CodeBlock code="vapor login" lang="bash" className="install-cmd" />
          </article>
        </div>

        <p className="ps-note">
          Source code is published on GitHub under FSL-1.1-MIT (converting to
          MIT two years after each release).
        </p>

        <div className="cta-row" style={{ marginTop: 24 }}>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="btn btn-primary"
          >
            <span>Read getting started</span>
            <NerdGlyph name="arrowRight" size="sm" />
          </Link>
          <Link to="/app" className="btn">
            <span>See Mac &amp; iOS apps</span>
          </Link>
          <Link
            to="/suite"
            className="sl-link"
            style={{ alignSelf: "center", marginLeft: 6 }}
          >
            Explore the Vapor suite →
          </Link>
        </div>
      </div>
    </section>
  );
}
