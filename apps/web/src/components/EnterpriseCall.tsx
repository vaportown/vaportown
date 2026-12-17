// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode, Ref } from "react";
import type { EnterpriseAction, EnterpriseStatus } from "@vaportown/contracts";
import { EnterpriseOffer } from "./PlanOptions";

export function EnterpriseCall({ ref, feedback, call, active, confirming, email, busy, onUpdate, onRefresh }: {
  ref: Ref<HTMLElement>;
  feedback: ReactNode;
  call: EnterpriseStatus | null;
  active: boolean | undefined;
  confirming: boolean;
  email: string;
  busy: boolean;
  onUpdate: (action: EnterpriseAction) => void;
  onRefresh: () => void;
}) {
  return (
    <section ref={ref} className="auth-col-6" aria-label="Enterprise call">
      <h2>Vapor Enterprise</h2>
      {feedback}
      {call?.state === "idle" ? (
        <>
          <EnterpriseOffer />
          {active !== undefined && (
            <>
              <p>
                {active ? "You have Vapor Pro. " : "Request a call, then subscribe to Vapor Pro within seven days. "}
                Ben will email his calendar link to {email}.
              </p>
              <button type="button" className="btn" disabled={busy} onClick={() => onUpdate({ action: "request" })}>
                {active ? "Email booking link" : "Request a call"}
              </button>
            </>
          )}
        </>
      ) : call?.state === "waiting" ? (
        <>
          <p className="plan-price" role="status">Email verified · Call requested</p>
          {active !== undefined && (
            <p>
              {confirming
                ? `Ben will email his calendar link to ${email} when Stripe confirms your subscription.`
                : active
                ? "Your subscription is active. Ben’s booking email is pending."
                : `Subscribe to Vapor Pro by ${new Date(call.expiresAtMs).toLocaleString()}. Ben will email his calendar link to ${email} when Pro is active.`}
            </p>
          )}
          <div className="cta-row">
            {active && (
              <button className="btn" type="button" disabled={busy} onClick={() => onUpdate({ action: "request" })}>
                Send booking link
              </button>
            )}
            <button type="button" className="btn" disabled={busy}
              onClick={() => onUpdate({ action: "cancel", requestedAtMs: call.requestedAtMs })}>
              Cancel request
            </button>
          </div>
        </>
      ) : call && "attemptedAtMs" in call ? (
        <>
          {call.state === "sent" ? (
            <p className="plan-price" role="status">Booking link sent. Check {email} for an email from Ben Guo.</p>
          ) : call.state === "failed" ? (
            <p role="alert">We couldn’t confirm delivery. Check {email}, including your spam folder.</p>
          ) : <p role="status">Sending your booking link to {email}…</p>}
          {active && call.canResend ? (
            <button type="button" className="btn" disabled={busy}
              onClick={() => onUpdate({ action: "resend", attemptedAtMs: call.attemptedAtMs })}>
              Send another copy
            </button>
          ) : active ? (
            <>
              <p className="plan-note">If the email hasn’t arrived after five minutes, refresh to request another copy.</p>
              <button type="button" className="btn" disabled={busy} onClick={onRefresh}>Refresh status</button>
            </>
          ) : active === false && <p>Subscribe to Vapor Pro to request another copy.</p>}
        </>
      ) : (
        <>
          {!feedback && <p role="alert">{call ? "Booking email is unavailable. Try again later." : "Could not load your call status."}</p>}
          <button type="button" className="btn" disabled={busy} onClick={onRefresh}>Refresh status</button>
        </>
      )}
    </section>
  );
}
