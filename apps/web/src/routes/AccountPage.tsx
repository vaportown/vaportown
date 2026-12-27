// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { FieldArchive } from "./FieldArchive";
import { IPHONE_BETA_API, isIPhoneBetaStatus } from "@vaportown/contracts";
import "./AccountPage.css";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { refreshAnalyticsIdentity } from "../lib/analytics";
import { consumeAuthReturn, rememberAuthReturn } from "../lib/auth-return";
import { passkeysSupported, signInWithPasskey } from "../lib/passkey-client";

export interface Session {
  readonly user: { readonly id: string; readonly email: string } | null;
}

interface AccountOptions {
  readonly userId: string;
  readonly hasCustomer: boolean;
  readonly hasArchive: boolean;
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

export function SignIn({ back, say, onDone }: {
  readonly back: string;
  readonly say: (said?: Said) => void;
  readonly onDone: (destination: string | null) => void;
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
      "/api/auth/magic-link", { email: address }, "Vapor couldn’t send the link. Try again.");
    setBusy(undefined);
    if (answer.failed || !answer.ok || !answer.expiresAtMs || !Number.isFinite(new Date(answer.expiresAtMs).getTime())) {
      return say({ text: answer.failed ?? "Vapor couldn’t confirm delivery. Check your inbox before trying again.", failed: true });
    }
    rememberAuthReturn(back);
    // The development email adapter returns a token instead of sending mail.
    const token = answer.devPreview?.token;
    setExpired(false);
    setSent({
      email: address, expiresAt: answer.expiresAtMs,
      ...(token && { localLink: "/auth/verify?" + new URLSearchParams({ token }) }),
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

const date = (ms: number) => new Date(ms).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });

export function AccountPage() {
  const [session, setSession] = useState<Session | null>();
  const [options, setOptions] = useState<AccountOptions>();
  const [devices, setDevices] = useState<readonly Device[] | null>();
  const [askedAtMs, setAskedAtMs] = useState<number | null>(null);
  const [confirm, setConfirm] = useState("");
  const [said, setSaid] = useState<Said>();
  const [busy, setBusy] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const lastUser = useRef<string | undefined>(undefined);
  const portal = useRef<AbortController | null>(null);
  const reading = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    reading.current?.abort();
    setOptions(undefined);
    if (document.hidden) return;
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
      setOptionsError("");
      setConfirm("");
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
    const status = await read<AccountOptions>("/api/billing/status", signal, headers);
    if (signal.aborted) return;
    if (status?.userId !== user.id || typeof status.hasCustomer !== "boolean") {
      setOptionsError("Vapor couldn’t load your account options.");
      return;
    }
    setOptionsError("");
    setOptions(status);
  }, []);

  useEffect(() => {
    void refresh();
    // Discard the archive before the browser can cache this page. Bring it
    // back only after the current session and its owner have been verified.
    const conceal = () => {
      reading.current?.abort();
      flushSync(() => setOptions(undefined));
    };
    const recheck = () => {
      conceal();
      if (!document.hidden) void refresh();
    };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) recheck(); };
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("pagehide", conceal);
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", recheck);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("pagehide", conceal);
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("focus", recheck);
      reading.current?.abort();
      portal.current?.abort();
    };
  }, [refresh]);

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
      "Your account is deleted.",
      "Vapor couldn’t finish deleting your account. Try again.", "DELETE");
    if (!deleted) return;
    setConfirm("");
    refreshAnalyticsIdentity("signed-out");
  }

  const user = session?.user;
  return (
    <section className={`page prose app account-page${user ? "" : " entry"}`}>
      <h1>Vapor account</h1>
      {session === undefined ? (
        <p role="status">Checking your sign-in…</p>
      ) : session === null ? (
        <>
          <p role="alert">Vapor couldn’t load your account.</p>
          <button type="button" onClick={() => void refresh()}>Try again</button>
        </>
      ) : !user ? (
        <>
          <p className="intro">Sign in to pair a device or manage your account. Vapor is free.</p>
          <SignIn back="/account" say={setSaid} onDone={() => void refresh()} />
        </>
      ) : (
        <>
          <div className="identity">
            <span>{user.email}</span>
            <button type="button" className="text-button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
          </div>
          {optionsError && <div className="account-notice">
            <p role="alert">{optionsError}</p>
            <button type="button" className="plain" disabled={busy} onClick={() => void refresh()}>Retry</button>
          </div>}
          {options?.hasArchive && <FieldArchive key={user.id} userId={user.id} />}
          {options?.hasCustomer && (
            <p>For a previous subscription, <button type="button" className="text-button" disabled={busy} onClick={() => void openStripe()}>
              view invoices or cancel at Stripe
            </button>.</p>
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
              <p>This signs out your devices and deletes your synced data and any saved boards.{options?.hasCustomer && " It also cancels your previous subscription without a refund."} You can’t undo it. Vapor on your computer keeps working. <a href="/privacy#retention">What stays after that</a></p>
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
