// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { FieldPlans, cadence, offer, rate } from "./FieldPlans";
import { HostedField } from "./HostedField";
import type { BillingPlanId, BillingPlanView } from "../server/stripe";
import { fieldPlan, IPHONE_BETA_API, isIPhoneBetaStatus } from "@vaportown/contracts";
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
      method, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
      credentials: "same-origin", headers: { "content-type": "application/json", ...(userId && { "x-vapor-user-id": userId }) }, body: JSON.stringify(body),
    });
    const answer = await response.json().catch(() => ({})) as Partial<T> & { readonly ok?: boolean; readonly error?: { readonly message?: string } };
    return response.ok && answer.ok !== false && (!path.startsWith("/api/auth/") || answer.ok === true) ? answer : { ...answer, failed: answer.error?.message ?? sorry };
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

export function SignIn({ back, say, onDone, plan }: {
  readonly back: string;
  readonly say: (said?: Said) => void;
  readonly onDone: (destination: string | null) => void;
  readonly plan?: BillingPlanId | undefined;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"mail" | "key">();
  const [sent, setSent] = useState<{ email: string; expiresAt: number; localLink?: string }>();
  const [expired, setExpired] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const notice = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!sent) return;
    notice.current?.focus();
    const timeout = setTimeout(() => setExpired(true), Math.max(0, sent.expiresAt - Date.now()));
    return () => clearTimeout(timeout);
  }, [sent]);

  async function askForLink(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy("mail");
    say();
    const address = email.trim();
    const answer = await send<{ ok: true; expiresAtMs: number; devPreview?: { token: string } }>(
      "/api/auth/magic-link", { email: address, plan }, "Vapor couldn’t send the link. Try again.");
    setBusy(undefined);
    if (answer.failed || !answer.ok || !answer.expiresAtMs || !Number.isFinite(new Date(answer.expiresAtMs).getTime())) {
      return say({ text: answer.failed ?? "Vapor couldn’t confirm delivery. Check your inbox before trying again.", failed: true });
    }
    if (!plan) rememberAuthReturn(back);
    // The development email adapter returns a token instead of sending mail.
    const token = answer.devPreview?.token;
    setExpired(false);
    setSent({
      email: address, expiresAt: answer.expiresAtMs,
      ...(token && { localLink: "/auth/verify?" + new URLSearchParams({ token, ...(plan && { plan }) }) }),
    });
  }

  async function usePasskey() {
    setBusy("key");
    say();
    const result = await signInWithPasskey().catch(() => ({ ok: false as const, message: "Vapor couldn’t check the passkey. Try again." }));
    setBusy(undefined);
    if (!result.ok) return say({ text: result.message, failed: true });
    refreshAnalyticsIdentity("signed-in");
    onDone(consumeAuthReturn());
  }

  return (
    <form className="sign-in" onSubmit={askForLink} aria-busy={!!busy}>
      {sent ? (
        <>
          <h2 tabIndex={-1} ref={notice}>{expired ? "Your link expired" : "Check your inbox"}</h2>
          <p role="status">{expired ? "Request another link for " : "Open the sign-in link we sent to "}<strong>{sent.email}</strong>.
            {!expired && <> It works once, until <time dateTime={new Date(sent.expiresAt).toISOString()}>
              {new Date(sent.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>.</>}
          </p>
          {sent.localLink && !expired && <a href={sent.localLink}>Open the link of this local run</a>}
          {!expired && <p className="hint">Missing the email? Check your spam folder or request another link.</p>}
          <div className="buttons">
            <button type="submit" disabled={!!busy}>{busy ? "Sending…" : "Send another link"}</button>
            <button type="button" className="plain" disabled={!!busy} onClick={() => {
              say(); setSent(undefined); requestAnimationFrame(() => input.current?.select());
            }}>Change email</button>
          </div>
        </>
      ) : (
        <>
          <label htmlFor="email">Your email address</label>
          <input id="email" ref={input} name="email" type="email" required autoComplete="email"
            autoCapitalize="none" spellCheck={false} readOnly={!!busy} placeholder="you@example.com"
            value={email} onChange={event => setEmail(event.target.value)} />
          <button type="submit" disabled={!!busy}>{busy === "mail" ? "Sending…" : "Email me a link"}</button>
          {passkeysSupported() && <button type="button" className="plain" disabled={!!busy} onClick={() => void usePasskey()}>
            {busy === "key" ? "Waiting for passkey…" : "Use a passkey"}
          </button>}
        </>
      )}
    </form>
  );
}

function Start({ preferred, say, refresh }: {
  preferred: BillingPlanId | undefined;
  say: (said?: Said) => void;
  refresh: () => Promise<unknown>;
}) {
  const [prices, setPrices] = useState<readonly BillingPlanView[]>();
  useEffect(() => {
    if (!preferred) return;
    const controller = new AbortController();
    void read<{ plans: BillingPlanView[] }>("/api/billing/plans", controller.signal).then(result => {
      if (!controller.signal.aborted) setPrices(result?.plans ?? []);
    });
    return () => controller.abort();
  }, [preferred]);
  const price = preferred && offer(prices, preferred);
  return <>
    {preferred ? (
      <>
        <p className="intro">Sign in to review your plan. You’ll confirm payment at Stripe.</p>
        <div className="chosen-rate">
          <span>Vapor Pro · {cadence(preferred)}
            <strong aria-live="polite">{price ? rate(price) : prices ? "Check the price after sign-in" : "Loading price…"}</strong>
          </span>
          <a href="/pricing#hosted-field">Change</a>
        </div>
      </>
    ) : (
      <p className="intro">Sign in to search saved decisions, choose a plan, or manage your subscription.</p>
    )}
    <SignIn back="/account" plan={preferred} say={say} onDone={() => void refresh()} />
    <p className="hint">New to Field? <a href="/pricing#field-sample">Try a sample board</a> or <a href="/field#install">use Field locally for free</a>.</p>
  </>;
}

const date = (ms: number) => new Date(ms).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });

export function planText({ active, status, interval, cancelAtPeriodEnd, currentPeriodEndMs, trialEndsAtMs, graceEndsAtMs }: Plan): string {
  if (status === "incomplete") return "Stripe hasn’t confirmed your first payment. Check your payment method at Stripe, then check your plan.";
  if (!active) return status === "past_due" ? "Your last payment failed, and Vapor Pro is off." : "Your Vapor Pro plan is inactive.";
  if (graceEndsAtMs) return `Your last payment failed. Vapor Pro stays on until ${date(graceEndsAtMs)}. Update your card to keep it.`;
  if (trialEndsAtMs) return `Your free trial of Vapor Pro ends on ${date(trialEndsAtMs)}. ${cancelAtPeriodEnd ? "You canceled it, so you pay nothing." : "Cancel before then to avoid the first charge."}`;
  const paid = interval ? `, paid ${interval === "year" ? "yearly" : "monthly"}` : "";
  return `You have Vapor Pro${paid}.${currentPeriodEndMs ? ` It ${cancelAtPeriodEnd ? "ends" : "renews"} on ${date(currentPeriodEndMs)}.` : ""}`;
}

export function AccountPage() {
  const [session, setSession] = useState<Session | null>();
  const [plan, setPlan] = useState<Plan>();
  const [devices, setDevices] = useState<readonly Device[] | null>();
  const [askedAtMs, setAskedAtMs] = useState<number | null>(null);
  const [confirm, setConfirm] = useState("");
  const [said, setSaid] = useState<Said>();
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(() => new URLSearchParams(window.location.search).get("checkout"));
  const [preferred] = useState(() => fieldPlan(new URLSearchParams(window.location.search).get("plan")));
  const [closed, setClosed] = useState(false);
  const [delayed, setDelayed] = useState(false);
  const [billingError, setBillingError] = useState("");
  const lastUser = useRef<string | undefined>(undefined);
  const portal = useRef<AbortController | null>(null);
  const reading = useRef<AbortController | null>(null);

  // Publish the verified plan without waiting for independent device reads.
  const refresh = useCallback(async () => {
    reading.current?.abort();
    reading.current = new AbortController();
    const { signal } = reading.current;
    const session = await read<Session>("/api/auth/session", signal);
    if (signal.aborted) return;
    const user = session?.user;
    setSession(session ?? null);
    if (lastUser.current !== user?.id) {
      lastUser.current = user?.id;
      portal.current?.abort();
      setBusy(false);
      setSaid(undefined);
      setBillingError("");
      setConfirm("");
      setClosed(false);
      setPlan(undefined);
      setDevices(undefined);
      setAskedAtMs(null);
    }
    if (!user) return;
    const headers = { "x-vapor-user-id": user.id };
    void read<{ readonly devices: readonly Device[] }>("/api/devices", signal).then(result => {
      if (!signal.aborted) setDevices(result?.devices ?? null);
    });
    void read<unknown>(IPHONE_BETA_API, signal, headers).then(result => {
      if (!signal.aborted) setAskedAtMs(isIPhoneBetaStatus(result) && result.userId === user.id ? result.requestedAtMs : null);
    });
    const status = await read<Plan>("/api/billing/status", signal, headers);
    if (signal.aborted) return;
    if (status?.userId !== user.id || typeof status.active !== "boolean") {
      setBillingError("Vapor couldn’t verify your plan. Refresh before continuing.");
      return;
    }
    setBillingError("");
    setPlan(status);
    return status;
  }, []);

  useEffect(() => {
    void refresh();
    // Refresh the owner and the plan when the browser restores a page from its cache.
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

  // A redirect never grants access. Poll only the verified plan, with at most one request in flight.
  const owner = session?.user?.id;
  useEffect(() => {
    if (!returning || !owner) return;
    if (!plan && !billingError) return;
    if (returning !== "success" || plan?.active) {
      history.replaceState(history.state, "", "/account" +
        (!plan?.active && preferred ? "?plan=" + preferred : ""));
      if (returning === "canceled" && !plan?.active) setClosed(true);
      setReturning(null);
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const poll = async () => {
      const observed = reading.current;
      const status = await read<Plan>("/api/billing/status", controller.signal, { "x-vapor-user-id": owner });
      if (controller.signal.aborted) return;
      if (status?.userId === owner && observed === reading.current && status.active === true) {
        setBillingError("");
        setPlan(status);
        return;
      }
      if (++attempts < 5) timer = setTimeout(poll, 3500);
      else setDelayed(true);
    };
    timer = setTimeout(poll, 2000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [returning, owner, plan?.active, preferred, billingError]);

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
    const verified = await refresh();
    if (failed && verified?.userId === owner && !verified.active) setBillingError(failed);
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
  const eligible = plan && !plan.active && ["inactive", "canceled", "incomplete_expired"].includes(plan.status);
  const confirming = returning === "success" && !plan?.active;
  return (
    <section className={`page prose app field-page${user ? "" : " entry"}`}>
      <h1>Hosted Field</h1>
      {session === undefined ? (
        <p role="status">Checking your sign-in…</p>
      ) : session === null ? (
        <>
          <p role="alert">Vapor couldn’t load your account.</p>
          <button type="button" onClick={() => void refresh()}>Try again</button>
        </>
      ) : !user ? (
        <Start preferred={preferred} say={setSaid} refresh={refresh} />
      ) : (
        <>
          <div className="identity">
            <span>{user.email}</span>
            <button type="button" className="text-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
          </div>
          {billingError && <div className="plan-notice">
            <p role="alert">{billingError}</p>
            <button type="button" className="plain" disabled={busy} onClick={() => void refresh()}>Retry</button>
          </div>}
          {!plan ? (!billingError && <p role="status">Checking your plan…</p>) : (
            <>
              {(plan.active || plan.status !== "inactive") && <p className="plan-state">{planText(plan)}</p>}
              {plan.fieldAvailable && (plan.active || plan.status !== "inactive") && (
                <HostedField key={user.id} userId={user.id} active={plan.active} />
              )}
              {plan.fieldAvailable && confirming && (
                <div className="plan-notice">
                  <p role="status">{delayed
                    ? "Waiting for confirmation. Check your plan to look up the payment at Stripe. You won’t start another checkout."
                    : "Waiting for Stripe to confirm your plan. This page updates automatically."}</p>
                </div>
              )}
              {plan.fieldAvailable && !plan.active && (plan.hasCustomer || confirming) && (
                <div className="buttons">
                  <button type="button" disabled={busy} onClick={() => void checkPlan()}>Check plan</button>
                  {confirming && eligible && <button type="button" className="plain" disabled={busy} onClick={() => {
                    history.replaceState(history.state, "", "/account");
                    setReturning(null);
                  }}>Back to plans</button>}
                </div>
              )}
              {plan.fieldAvailable && eligible && !confirming && (
                <>
                  {closed && <p className="plan-notice" role="status">Checkout closed. You can change your plan or return to Stripe.</p>}
                  <FieldPlans key={user.id} preferred={preferred} prices={plan.checkoutAvailable ? plan.plans : []}
                    userId={user.id} refresh={refresh} busy={busy || !!billingError} setBusy={setBusy} />
                </>
              )}
              {!plan.fieldAvailable && <p>Hosted Field is unavailable for this account.</p>}
              {(plan.hasCustomer || plan.active || plan.status !== "inactive") && (
                <button type="button" className="plain" disabled={busy} onClick={() => void openStripe()}>
                  Manage or cancel at Stripe
                </button>
              )}
            </>
          )}
          <details className="settings">
            <summary>Devices and account settings</summary>
            <h2>Devices</h2>
            {devices === undefined ? <p>Loading devices…</p> : !devices ? <p role="alert">Vapor couldn’t load your devices. Reload the page.</p> : devices.length === 0 ? <p>None.</p> : (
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

            <details className="remove">
              <summary>Delete the account</summary>
              <p>This signs out your devices, deletes your synced data, and ends a paid plan without a refund. You can’t undo it. Vapor on your computer keeps working. <a href="/privacy#retention">What stays after that</a></p>
              <form onSubmit={(event) => void deleteAccount(event)}>
                <label htmlFor="confirm">Type {user.email} to confirm</label>
                <input id="confirm" type="email" autoComplete="off" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
                <button disabled={busy || confirm.trim().toLowerCase() !== user.email.toLowerCase()}>Delete the account</button>
              </form>
            </details>
          </details>
        </>
      )}
      <Result said={said} />
    </section>
  );
}
