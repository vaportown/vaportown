// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useCallback, useEffect, useRef, useState } from "react";
import { IPHONE_BETA_API, isIPhoneBetaStatus, type IPhoneBetaAction, type IPhoneBetaStatus } from "@vaportown/contracts";
import { NerdGlyph } from "./NerdGlyph";

type State =
  | { kind: "loading" | "failed" }
  | { kind: "ready" | "saving"; status: IPhoneBetaStatus; message?: string };

export function IPhoneBeta({ user, busy, primary, privacyHref, onStale }: {
  user: { id: string; email: string };
  busy: boolean;
  primary: boolean;
  privacyHref: string;
  onStale: () => void;
}) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const pending = useRef<AbortController | null>(null);

  // Read after an interrupted write. Only an explicit button press can change consent.
  const sync = useCallback(async (action?: IPhoneBetaAction) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 12000);
    setState((previous) => action && previous.kind === "ready"
      ? { kind: "saving", status: previous.status } : { kind: "loading" });
    try {
      const response = await fetch(IPHONE_BETA_API, {
        credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal,
        ...(action ? {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action),
        } : { headers: { "x-vapor-user-id": user.id } }),
      });
      if (pending.current !== controller) return;
      if (response.status === 401 || response.status === 409) {
        onStale();
        return;
      }
      if (!response.ok) throw new Error();
      const status: unknown = await response.json();
      if (pending.current !== controller) return;
      if (!isIPhoneBetaStatus(status)) throw new Error();
      if (status.userId !== user.id) {
        onStale();
        return;
      }
      if (action?.action === "withdraw") {
        const message = status.requestedAtMs === null ? "Request withdrawn." : "A newer request is still active.";
        setState({ kind: "ready", status, message });
      } else {
        setState({ kind: "ready", status });
      }
    } catch {
      if (pending.current === controller) setState({ kind: "failed" });
    } finally {
      window.clearTimeout(timer);
      if (pending.current === controller) pending.current = null;
    }
  }, [user.id, onStale]);

  useEffect(() => {
    const stop = () => {
      pending.current?.abort();
      pending.current = null;
    };
    const hide = () => { stop(); setState({ kind: "loading" }); };
    const resume = () => { if (!document.hidden) void sync(); };
    const visibility = () => document.hidden ? hide() : resume();
    const restore = (event: PageTransitionEvent) => { if (event.persisted) resume(); };
    resume();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, [sync]);

  const ready = "status" in state;
  const requested = ready ? state.status.requestedAtMs : null;
  const saving = state.kind === "saving";
  const action: IPhoneBetaAction = requested === null
    ? { action: "request", userId: user.id }
    : { action: "withdraw", userId: user.id, requestedAtMs: requested };
  return (
    <section className="member-beta" aria-labelledby="iphone-beta">
      <h2 id="iphone-beta">{primary ? "Your request" : "iPhone beta"}</h2>
      <p>Testing is free. No subscription required.</p>
      <div role="status" aria-live="polite" aria-atomic="true">
        {state.kind === "loading" && <p>Checking your request…</p>}
        {ready && state.message && <p className="member-beta-note">{state.message}</p>}
        {ready && !state.message && requested === null && <p>No active request.</p>}
        {requested !== null && (
          <p className="member-receipt">
            <NerdGlyph name="pass" size="sm" />
            <span>Requested <time dateTime={new Date(requested).toISOString()}>
              {new Date(requested).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            </time></span>
          </p>
        )}
      </div>
      {ready ? (
        <>
          <p id="invitation-note">
            {requested === null ? "If you request access, we may email a TestFlight invitation to " : "We may email a TestFlight invitation to "}
            <strong>{user.email}</strong>. A place isn’t guaranteed.
          </p>
          <div className="cta-row">
            <button type="button" className={primary && requested === null ? "btn btn-primary" : "btn"}
              disabled={busy} aria-disabled={saving} aria-describedby="invitation-note"
              onClick={() => { if (!saving) void sync(action); }}>
              {saving ? "Saving…" : requested === null ? "Request iPhone beta access" : "Withdraw request"}
            </button>
            <a className="sl-link" href={privacyHref}>Privacy</a>
          </div>
        </>
      ) : state.kind === "failed" ? (
        <>
          <p role="alert">We couldn’t confirm your request. Check its status before trying again.</p>
          <button className="btn" type="button" disabled={busy} onClick={() => void sync()}>Check request status</button>
        </>
      ) : null}
    </section>
  );
}
