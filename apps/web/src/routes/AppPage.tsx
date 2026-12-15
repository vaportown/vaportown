// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MacDownload } from "../components/HomeInstall";
import { MissionPreview } from "../components/MissionPreview";
import { PhoneShot } from "../components/ProductShot";
import { SessionTour } from "../components/SessionTour";
import { MAC_SECTIONS, MAC_SUMMARY, MAC_TITLE } from "../data/mac";
import { MAC_VERSION } from "../data/product";
import { TOUR } from "../data/tour";

export function AppPage() {
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="hero-grid home-grid">
            <div className="hero-claim-col">
              <h1 className="hero-claim">{MAC_TITLE}</h1>
              <p className="hero-sub">{MAC_SUMMARY}</p>
            </div>
            <div className="hero-term-col home-install-mac">
              <p>Apple silicon, macOS 14+ · v{MAC_VERSION}</p>
              <MacDownload location="app_hero" />
            </div>
          </div>
          <div id="tour" aria-label={MAC_SECTIONS.tour} role="region">
            <SessionTour />
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="install">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">{MAC_SECTIONS.install}</h2>
            <p className="section-lead">Sign in to Claude Code, Codex, or Antigravity. Vapor can find your sign-ins on this Mac.</p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Send a prompt</h3>
              <p>Ask an agent to work on a project. Starting a session from the Mac app uses Rex on macOS 15 or later.</p>
              <a className="sl-link" href="/docs/mac-app#check-launch">Check a launch →</a>
            </article>
            <article className="col-card">
              <h3>Pick up a conversation</h3>
              <p>Open a session to see its latest message. Reply when the agent needs your input.</p>
              <a className="sl-link" href="/docs/mac-app#reply">Continue a session →</a>
            </article>
            <article className="col-card" id="routing">
              <h3>{MAC_SECTIONS.routing}</h3>
              <p>Choose a Mac with your project files. If you have several projects, give each one its own terminal tab.</p>
              <a className="sl-link" href="/docs/rex-task-dispatch">Choose a Rex tab →</a>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="ios">
        <div className="panel-inner">
          <div className="hero-grid home-grid">
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Vapor for iPhone · Test build</div>
              <h2 className="section-title">{MAC_SECTIONS.ios}</h2>
              <p className="section-lead">{TOUR.phone}</p>
              <p className="section-lead">Check progress in Sessions and usage in Logins. When a question arrives in Forum, reply from your phone.</p>
              <div className="cta-row">
                <a className="btn" href="/docs/remote-and-mobile-coding-agents">Pair an iPhone</a>
                <a className="sl-link" href="/pricing">Vapor Pro →</a>
              </div>
            </div>
            <div className="hero-term-col app-phones">
              <PhoneShot name="tasks" alt="Sessions flags a question about a reconnect test on the Mac." />
              <PhoneShot name="pool" alt="The iPhone shows remaining usage for subscriptions on the selected Mac." />
            </div>
          </div>
        </div>
      </section>

      <MissionPreview />
    </>
  );
}
