// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import { deployments } from "@vaportown/mockups/staging";
import { Tabs } from "@vaportown/ui";
import { BrowserPhoneDemo } from "./BrowserPhoneDemo";
import "./browser-handoff.css";
import "./browser-sign-in.css";

export default function BrowserHandoffDemo() {
  return <Tabs className="bh-examples" ariaLabel="Browser handoff examples" items={[
    { id: "mac", label: "On your Mac", content: <SignInHandoff /> },
    { id: "phone", label: "From your iPhone", content: <BrowserPhoneDemo /> },
  ]} />;
}

const watch = { day: "Thu", clock: "4:52 AM" };
const titles = { login: "Sign in to Fernhill", verify: "Two-step verification", deployments: "Deployments" };
type Page = keyof typeof titles;
type Phase = "request" | "cancelled" | "returned" | "hidden";
const email = "dev@atlas-team.example";

// The example mirrors the Fernhill screens from the Browser release. All
// account details are illustrations. There is no form or editable field.
function Fernhill({ page, returned, advance }: {
  page: Page;
  returned: boolean;
  advance: (page: Page) => void;
}) {
  return (
    <div className="bh-site" data-type="reading" role="group" aria-label="Fernhill sample site">
      <div className="bh-brand">
        <span aria-hidden="true" />
        <strong>Fernhill</strong> Console{page === "deployments" && " / atlas"}
      </div>
      <div className="bh-viewport">
        {page === "deployments" ? (
          <div className="bh-builds">
            <strong className="bh-title">Deployments</strong>
            <p>Signed in as <b>{email}</b></p>
            <table aria-label="Atlas deployments">
              <thead><tr><th>Deployment</th><th>Branch</th><th>Environment</th></tr></thead>
              <tbody>
                {deployments.map(build => (
                  <tr key={build.id}>
                    <td>atlas-{build.project} <b>#{build.id}</b></td>
                    <td>{build.branch}</td>
                    <td><span>{build.target}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bh-login" key={page}>
            <strong className="bh-title">{titles[page]}</strong>
            {page === "login" ? <>
              <p>Use your work account to open the deployment console.</p>
              <div className="bh-field">Work email<span>{email}</span></div>
              <div className="bh-field">Password<span aria-label="Sample password">••••••••••••</span></div>
              <button type="button" disabled={returned} data-next onClick={() => advance("verify")}>Continue</button>
            </> : <>
              <p>Enter the 6-digit code from your authenticator app for <b>{email}</b>.</p>
              <div className="bh-digits" role="img" aria-label="Six digits from a sample authenticator">
                {Array.from("419825", (digit, i) => <span key={i}>{digit}</span>)}
              </div>
              <button type="button" disabled={returned} data-next onClick={() => advance("deployments")}>Verify</button>
            </>}
          </div>
        )}
      </div>
    </div>
  );
}

function SignInHandoff() {
  // Only actions on the site change its page. The Browser footer can give
  // control back at any point, even before completing verification.
  const [page, setPage] = useState<Page>("login");
  const [phase, setPhase] = useState<Phase>("request");
  const scope = useRef<HTMLElement>(null);
  const follow = useRef(false);
  const hidden = phase === "cancelled" || phase === "hidden";
  const returned = phase === "returned" || phase === "hidden";
  const signedIn = page === "deployments";

  function show(next: Phase, destination = page) {
    follow.current = true;
    setPage(destination);
    setPhase(next);
  }

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    scope.current?.querySelector<HTMLButtonElement>("[data-next]:enabled:not([inert] *)")?.focus();
  }, [phase, page]);

  return (
    <section ref={scope} className="bh-demo bh-signin" aria-label="Browser handoff example"
      data-shot="browser-handoff" data-step={phase} data-page={page} onKeyDown={event => {
        if (hidden || event.defaultPrevented || event.repeat) return;
        if (event.key === "Escape") {
          event.preventDefault();
          show(returned ? "hidden" : "cancelled");
        } else if (event.metaKey && event.key === "Enter" && !returned) {
          event.preventDefault();
          show("returned");
        }
      }}>
      <div className="sl-desktop" data-wallpaper="indigo">
        <MacMenuBar app="Vapor Browser" time={watch} />
        <div className="sl-window-wrap bh-window" inert={hidden}>
          <MacWindowTitleBar title={titles[page] + " — work [tab_1]"} />
          <Fernhill page={page} returned={returned} advance={next => show("request", next)} />
          <div className="bh-footer">
            <div className="bh-instruction">
              <strong data-type="reading" aria-live="polite">
                {returned ? "Control returned. Page stays open." : "Sign in to Fernhill, then choose Return to agent."}
              </strong>
              <small>profile: work · console.fernhill.example</small>
            </div>
            <div className="bh-actions">
              <button type="button" onClick={() => show(returned ? "hidden" : "cancelled")}>{returned ? "Hide" : "Cancel"}</button>
              <button className="bh-primary" type="button" disabled={returned} data-next={signedIn ? "" : undefined}
                onClick={() => show("returned")}>{returned ? "Returned" : "Return to agent"}</button>
            </div>
          </div>
        </div>
        {hidden && (
          <div className="bh-cancelled">
            <span role="status">{returned ? "The tab is still open." : "You cancelled the handoff. The tab is still open."}</span>
            <button data-next className="btn btn-compact" type="button" onClick={() => show(returned ? "returned" : "request")}>
              {returned ? "Show tab" : "Reopen the handoff"}
            </button>
          </div>
        )}
      </div>
      <div className="bh-note bh-hint">
        <span data-type="reading" aria-live="polite">{returned
          ? signedIn ? "Your agent can now check deployment #184." : "Your agent got the tab back before sign-in finished."
          : signedIn ? "Check the account, then return the tab." : "Demo only. The account and verification code are samples."}</span>
        {!hidden && returned && <button type="button" data-next onClick={() => show("request", signedIn ? "login" : page)}>
          {signedIn ? "Start over" : "Reopen the handoff"}
        </button>}
      </div>
    </section>
  );
}
