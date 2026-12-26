// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { FieldPlans } from "./FieldPlans";
import { HostedField } from "./HostedField";
import type { BillingPlanView } from "../server/stripe";
import { IPHONE_BETA_API, isIPhoneBetaStatus } from "@vaportown/contracts";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { refreshAnalyticsIdentity } from "../lib/analytics";
import { consumeAuthReturn, rememberAuthReturn } from "../lib/auth-return";
import { passkeysSupported, signInWithPasskey } from "../lib/passkey-client";

export interface Session {
  readonly user: { readonly id: string; readonly email: string } | null;
}

interface Plan {
  readonly userId: string;
  readonly fieldAvailable: boolean;
  readonly hasCustomer: boolean;
  readonly checkoutAvailable: boolean;
  readonly plans: readonly BillingPlanView[];
  readonly active: boolean;
  readonly status: string;
  readonly interval: "month" | "year" | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly currentPeriodEndMs: number | null;
  readonly trialEndsAtMs: number | null;
  readonly graceEndsAtMs: number | null;
}

interface Device {
  readonly id: string;
  readonly name: string;
  readonly lastSeenAtMs: number;
}

export interface Said {
  readonly text: string;
  readonly failed?: boolean;
}

/** Undefined means that nobody knows the answer, which is not the same as an empty one. */
export async function read<T>(path: string, signal?: AbortSignal, headers?: Record<string, string>): Promise<T | undefined> {
  const timeout = AbortSignal.timeout(12_000);
  try {
    const response = await fetch(path, {
      credentials: "same-origin", cache: "no-store", headers: headers ?? {}, signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    return response.ok ? await response.json() as T : undefined;
  } catch {
    return undefined;
  }
}

/** Sends one change. When it fails, `failed` is the sentence to show. */
export async function send<T = unknown>(path: string, body: object, sorry: string, method = "POST", userId?: string, signal?: AbortSignal): Promise<Partial<T> & { readonly failed?: string }> {
  try {
    const response = await fetch(path, {
      method, ...(signal && { signal }), credentials: "same-origin", headers: { "content-type": "application/json", ...(userId && { "x-vapor-user-id": userId }) }, body: JSON.stringify(body),
    });
    const answer = await response.json().catch(() => ({})) as Partial<T> & { readonly ok?: boolean; readonly error?: { readonly message?: string } };
    return response.ok && answer.ok !== false ? answer : { ...answer, failed: answer.error?.message ?? sorry };
  } catch {
    return { failed: sorry } as Partial<T> & { readonly failed: string };
  }
}

/** The result of the last button. It stays in view, and a screen reader reads it out. */
export function Result({ said }: { readonly said: Said | undefined }) {
  return (
    <div className="said">
      <p role="status">{said?.failed ? "" : said?.text}</p>
      {said?.failed && <p role="alert">{said.text}</p>}
    </div>
  );
}

export function SignIn({ back, say, onDone }: {
  readonly back: string;
  readonly say: (said?: Said) => void;
  readonly onDone: () => void;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [localLink, setLocalLink] = useState<string>();

  async function askForLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    say();
    const answer = await send<{ devPreview: { token: string } }>("/api/auth/magic-link", { email }, "Vapor couldn’t send the link. Try again.");
    setBusy(false);
    if (answer.failed) return say({ text: answer.failed, failed: true });
    rememberAuthReturn(back);
    // Only a local run answers with the link itself, because it sends no mail.
    if (answer.devPreview) setLocalLink(`/auth/verify?token=${encodeURIComponent(answer.devPreview.token)}`);
    say({ text: `Look for an email at ${email}, and open its link in this browser.` });
  }

  async function usePasskey() {
    setBusy(true);
    say();
    const result = await signInWithPasskey().catch(() => ({ ok: false as const, message: "Vapor couldn’t check the passkey. Try again." }));
    setBusy(false);
    if (!result.ok) return say({ text: result.message, failed: true });
    consumeAuthReturn();
    refreshAnalyticsIdentity("signed-in");
    onDone();
  }

  return (
    <form onSubmit={askForLink}>
      <label htmlFor="email">Your email address</label>
      <input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      <div className="buttons">
        <button disabled={busy}>Email me a link</button>
        {passkeysSupported() && <button type="button" className="plain" disabled={busy} onClick={() => void usePasskey()}>Use a passkey</button>}
      </div>
      {localLink && <a href={localLink}>Open the link of this local run</a>}
    </form>
  );
}

const date = (ms: number) => new Date(ms).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });

export function planText({ active, status, interval, cancelAtPeriodEnd, currentPeriodEndMs, trialEndsAtMs, graceEndsAtMs }: Plan): string {
  if (status === "incomplete") return "Stripe hasn’t confirmed your first payment. Check your payment method at Stripe, then check your plan.";
  if (!active) return status === "past_due" ? "Your last payment failed, and Vapor Pro is off." : "Your Vapor Pro plan is inactive.";
  if (graceEndsAtMs) return `Your last payment failed. Vapor Pro stays on until ${date(graceEndsAtMs)}. Update your card to keep it.`;
  if (trialEndsAtMs) return `Your free trial of Vapor Pro ends on ${date(trialEndsAtMs)}. ${cancelAtPeriodEnd ? "You canceled it, so you pay nothing." : "After that you pay, unless you cancel."}`;
  const paid = interval ? `, paid ${interval === "year" ? "yearly" : "monthly"}` : "";
  return `You have Vapor Pro${paid}.${currentPeriodEndMs ? ` It ${cancelAtPeriodEnd ? "ends" : "renews"} on ${date(currentPeriodEndMs)}.` : ""}`;
}

export function AccountPage() {
  const [session, setSession] = useState<Session | null>();
  const [plan, setPlan] = useState<Plan>();
  const [devices, setDevices] = useState<readonly Device[]>();
  const [askedAtMs, setAskedAtMs] = useState<number | null>(null);
  const [confirm, setConfirm] = useState("");
  const [said, setSaid] = useState<Said>();
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(() => new URLSearchParams(window.location.search).get("checkout"));
  const portal = useRef<AbortController | null>(null);
  const reading = useRef<AbortController | null>(null);

  // Only the newest reading counts. An older one can end later, after the person has signed out.
  const refresh = useCallback(async () => {
    reading.current?.abort();
    reading.current = new AbortController();
    const { signal } = reading.current;
    const session = await read<Session>("/api/auth/session", signal);
    if (signal.aborted) return;
    const user = session?.user;
    // Do not keep the previous owner's data visible while reading the new profile.
    setSession(previous => previous?.user && previous.user.id !== user?.id ? undefined : previous);
    const [plan, paired, iphone] = user ? await Promise.all([
      read<Plan>("/api/billing/status", signal, { "x-vapor-user-id": user.id }),
      read<{ readonly devices: readonly Device[] }>("/api/devices", signal),
      read<unknown>(IPHONE_BETA_API, signal, { "x-vapor-user-id": user.id }),
    ]) : [];
    if (signal.aborted) return;
    setSession(session ?? null);
    setPlan(previous => plan?.userId === user?.id && plan ? plan : previous?.userId === user?.id ? previous : undefined);
    setDevices(paired?.devices);
    setAskedAtMs(isIPhoneBetaStatus(iphone) && iphone.userId === user?.id ? iphone.requestedAtMs : null);
  }, []);

  useEffect(() => {
    void refresh();
    // A person who cancels at Stripe and presses Back sees the page as they left it.
    const restored = (event: PageTransitionEvent) => { if (event.persisted) void refresh(); };
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("focus", refresh);
      reading.current?.abort();
      portal.current?.abort();
    };
  }, [refresh]);

  // A redirect can beat the signed webhook. Only an authenticated status read unlocks a board.
  useEffect(() => {
    if (!returning || !session?.user) return;
    if (returning === "success" && !plan?.active) {
      let count = 0;
      const timer = window.setInterval(() => {
        if (++count >= 5) window.clearInterval(timer);
        void refresh();
      }, 3500);
      return () => window.clearInterval(timer);
    }
    history.replaceState(history.state, "", "/account");
    setReturning(null);
  }, [returning, session?.user?.id, plan?.active, refresh]);

  async function change(path: string, body: object, done: string, sorry: string, method?: "DELETE") {
    setBusy(true);
    setSaid(undefined);
    const { failed } = await send(path, body, sorry, method);
    if (!failed) await refresh();
    setSaid(failed ? { text: failed, failed: true } : { text: done });
    setBusy(false);
    return !failed;
  }

  async function signOut() {
    portal.current?.abort();
    if (await change("/api/auth/logout", {}, "You’re signed out.", "Vapor couldn’t sign you out. Try again.")) refreshAnalyticsIdentity("signed-out");
  }

  async function checkPlan() {
    const owner = session?.user?.id;
    if (!owner) return;
    setBusy(true);
    setSaid(undefined);
    const { failed } = await send("/api/field/checkout", { check: true },
      "Stripe didn’t answer. Try again.", "POST", owner, AbortSignal.timeout(15_000));
    await refresh();
    if (failed) setSaid({ text: failed, failed: true });
    setBusy(false);
  }

  async function openStripe() {
    const sorry = "Stripe didn’t answer. Try again.";
    setBusy(true);
    setSaid(undefined);
    const owner = session?.user?.id;
    portal.current?.abort();
    const { signal } = portal.current = new AbortController();
    const { url, failed } = await send<{ url: string }>("/api/billing/portal", {}, sorry, "POST", owner, signal);
    if (signal.aborted) return;
    const current = await read<Session>("/api/auth/session", signal);
    if (signal.aborted) return;
    if (!owner || current?.user?.id !== owner) await refresh();
    else if (url && !failed && url.startsWith("https://billing.stripe.com/")) window.location.assign(url);
    else setSaid({ text: failed ?? sorry, failed: true });
    setBusy(false);
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    const deleted = await change("/api/account", { confirm: confirm.trim() },
      "Your account is deleted. If Stripe charges you again, write to security@vapor.town.",
      "Vapor didn’t finish. Your plan may already be canceled. Try again to delete the rest.", "DELETE");
    if (!deleted) return;
    setConfirm("");
    refreshAnalyticsIdentity("signed-out");
  }

  const user = session?.user;
  return (
    <section className="page prose app">
      <h1>Account</h1>
      {session === undefined ? (
        <p>Loading…</p>
      ) : session === null ? (
        <>
          <p role="alert">Vapor couldn’t load your account.</p>
          <button type="button" onClick={() => void refresh()}>Try again</button>
        </>
      ) : !user ? (
        <>
          <p>Sign in to open Hosted Field or manage a subscription. Vapor and Field work locally without an account.</p>
          <SignIn back="/account" say={setSaid} onDone={() => void refresh()} />
        </>
      ) : (
        <>
          <p>You’re signed in as {user.email}.</p>
          <button type="button" className="plain" disabled={busy} onClick={() => void signOut()}>Sign out</button>

          <h2 id="field">Hosted Field</h2>
          {!plan ? <p role="alert">Vapor couldn’t load your plan. <a href="/account">Reload your account</a>.</p> : (
            <>
              {plan.active || plan.status !== "inactive" ? <p>{planText(plan)}</p> : null}
              {plan.fieldAvailable && (plan.active || plan.status !== "inactive") && (
                <HostedField key={user.id} userId={user.id} active={plan.active} />
              )}
              {!plan.active && plan.fieldAvailable && (plan.hasCustomer || returning === "success") && (
                <button type="button" disabled={busy} onClick={() => void checkPlan()}>Check plan</button>
              )}
              {plan.fieldAvailable && !plan.active && ["inactive", "canceled", "incomplete_expired"].includes(plan.status) && (
                returning === "success" ? (
                  <>
                    <p role="status">Waiting for Stripe to confirm your plan. You can leave this page and return later.</p>
                    <button type="button" className="plain" onClick={() => { history.replaceState(history.state, "", "/account"); setReturning(null); }}>Back to plans</button>
                  </>
                ) : <FieldPlans key={user.id} prices={plan.checkoutAvailable ? plan.plans : []} userId={user.id} refresh={refresh} />
              )}
              {!plan.fieldAvailable && <p>Hosted Field is unavailable for this account.</p>}
              {(plan.hasCustomer || plan.active || plan.status !== "inactive") && (
                <button type="button" disabled={busy} onClick={() => void openStripe()}>
                  Manage or cancel at Stripe
                </button>
              )}
            </>
          )}

          <h2>Devices</h2>
          {!devices ? <p role="alert">Vapor couldn’t load your devices. Reload the page.</p> : devices.length === 0 ? <p>None.</p> : (
            <ul className="rows">
              {devices.map(({ id, name, lastSeenAtMs }) => (
                <li key={id}>
                  <span id={`device-${id}`}>{name}<small>Last seen on {date(lastSeenAtMs)}</small></span>
                  <button type="button" className="plain" disabled={busy} aria-describedby={`device-${id}`}
                    onClick={() => void change(`/api/devices/${encodeURIComponent(id)}`, {}, `${name} is removed and signed out.`, `Vapor couldn’t remove ${name}. Try again.`, "DELETE")}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p><a href="/device">Pair a device</a></p>

          {askedAtMs !== null && (
            <>
              <h2>iPhone app</h2>
              <p>On {date(askedAtMs)} you asked to test it. Vapor has no iPhone app to test, so you can take the request back.</p>
              <button type="button" className="plain" disabled={busy}
                onClick={() => void change(IPHONE_BETA_API, { action: "withdraw", userId: user.id, requestedAtMs: askedAtMs }, "Your request is deleted.", "Vapor couldn’t delete the request. Reload the page and try again.")}>
                Delete the request
              </button>
            </>
          )}

          <h2>Delete the account</h2>
          <p>This signs out your devices, deletes your synced data, and ends a paid plan without a refund. You can’t undo it. Vapor on your computer keeps working. <a href="/privacy#retention">What stays after that</a></p>
          <form onSubmit={(event) => void deleteAccount(event)}>
            <label htmlFor="confirm">Type {user.email} to confirm</label>
            <input id="confirm" type="email" autoComplete="off" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
            <button disabled={busy || confirm.trim().toLowerCase() !== user.email.toLowerCase()}>Delete the account</button>
          </form>
        </>
      )}
      <Result said={said} />
    </section>
  );
}
