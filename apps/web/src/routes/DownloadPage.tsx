// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { BROWSER_INSTALL_NOTE, BROWSER_SETUP, CLI_HOST_SETUP, DOWNLOAD, INSTALL, MAC_HOST_SETUP } from "../data/product";
import { trackEvent } from "../lib/analytics";
import "../styles/download.css";

const RELEASES = "https://github.com/vaportown/vapor-mac/releases";

const OPTIONS = [
  {
    target: "mac",
    title: "Mac app and CLI",
    cmd: MAC_HOST_SETUP,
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
    cmd: CLI_HOST_SETUP,
    body: (
      <>
        <code>vapor</code> and <code>vapord</code> in ~/.local/bin, for Apple
        silicon Macs and Linux on x86_64 or ARM64. The Linux service requires a systemd user session.
      </>
    ),
  },
  {
    target: "browser",
    title: "Vapor Browser",
    cmd: BROWSER_SETUP,
    body: (
      <>
        Vapor.app includes Vapor Browser. These commands install the standalone
        app and start its background service on Apple silicon Macs with macOS 14
        or later. {BROWSER_INSTALL_NOTE}
      </>
    ),
  },
  {
    target: "cargo",
    title: "Build from source",
    cmd: INSTALL.cargo,
    body: (
      <>
        Build <code>vapor</code> and <code>vapord</code> from main with stable
        Rust.
      </>
    ),
  },
] as const;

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

        <h2 className="install-subhead">After installation</h2>
        <div className="install-list">
          <article className="install-row">
            <div className="install-copy">
              <h3>Check your setup</h3>
              <p>
                Sign in to an agent first. On Linux without a systemd user session,
                run <code>vapord --state ~/.config/vapor/pool.json</code> in another
                terminal in place of the service install. Launching a pane from the Mac menu bar requires macOS 15 or later and{" "}
                <a
                  href="https://www.superlogical.com/rex/docs/installation"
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
              code="vapor doctor"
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
