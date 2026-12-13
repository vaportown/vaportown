// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { DOWNLOAD, INSTALL } from "../data/product";
import { trackEvent } from "../lib/analytics";
import "../styles/download.css";

const RELEASES = "https://github.com/vaportown/vapor-mac/releases";

const OPTIONS = [
  {
    target: "mac",
    title: "Mac app and CLI",
    cmd: INSTALL.mac,
    body: (
      <>
        Vapor.app (with its <Kbd keys="cmd+o" platform="mac" /> window and Vapor Browser), <code>vapor</code>{" "}
        and <code>vapord</code> for Apple silicon Macs on macOS 14 or later.
        Developer ID signed, Apple notarized, and updated through Sparkle 2.{" "}
        <a
          href={RELEASES}
          target="_blank"
          rel="noreferrer"
          className="sl-link"
          onClick={() => void trackEvent("download_cta_clicked", { cta_location: "download_mac_option", cta_target: "mac_releases" })}
        >
          Releases
        </a>
      </>
    ),
  },
  {
    target: "cli",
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
    target: "browser",
    title: "Vapor Browser",
    cmd: INSTALL.browser,
    body: (
      <>
        The agent browser on its own, for Apple silicon Macs on macOS 14 or
        later. Vapor.app includes it. Install it separately to launch
        it from Applications or connect to it over the CLI and MCP.
      </>
    ),
  },
  {
    target: "cargo",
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

const START = `# macOS or Linux with a systemd user session
vapor daemon install
vapor harness import
vapor harness status`;

export function DownloadPage() {
  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">macOS and Linux</div>
        <div className="section-head">
          <h1 className="section-title">{DOWNLOAD.title}</h1>
          <p className="section-lead">{DOWNLOAD.summary}</p>
        </div>

        <div className="install-list">
          {OPTIONS.map((option) => (
            <article className="install-row" key={option.title}>
              <div className="install-copy">
                <h3>{option.title}</h3>
                <p>{option.body}</p>
              </div>
              <CodeBlock
                code={option.cmd}
                lang="bash"
                className="install-cmd"
                copyEventTarget={option.target}
              />
            </article>
          ))}
        </div>

        <h2 className="install-subhead">Then</h2>
        <div className="install-list">
          <article className="install-row">
            <div className="install-copy">
              <h3>Start Vapor and import sign-ins</h3>
              <p>
                Sign in to an agent first. On Linux without a systemd user session,
                run <code>vapord --state ~/.config/vapor/pool.json</code> in another
                terminal in place of the service install. Menu dispatch opens a pane in{" "}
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
            <CodeBlock
              code={START}
              lang="bash"
              className="install-cmd"
              copyEventTarget="start"
            />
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
            <CodeBlock
              code={INSTALL.claudeReset}
              lang="bash"
              className="install-cmd"
              copyEventTarget="reset"
            />
          </article>

          <article className="install-row">
            <div className="install-copy">
              <h3>Connect another device</h3>
              <p>
                Link Macs and Linux hosts with{" "}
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
            <CodeBlock
              code="vapor login"
              lang="bash"
              className="install-cmd"
              copyEventTarget="login"
            />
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
            to="/browser"
            className="sl-link"
            style={{ alignSelf: "center", marginLeft: 6 }}
          >
            Explore Vapor Browser →
          </Link>
        </div>
      </div>
    </section>
  );
}
