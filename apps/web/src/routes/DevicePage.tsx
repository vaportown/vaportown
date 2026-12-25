// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { read, Result, send, SignIn, type Said, type Session } from "./AccountPage";

/** Vapor 0.7 and the earlier iPhone app show a code and open this page. */
export function DevicePage() {
  const query = new URLSearchParams(window.location.search);
  // Apple allows no way to a price inside the iPhone app, so it gets no links.
  const inIPhoneApp = query.get("client") === "ios";
  const [code, setCode] = useState(query.get("code")?.trim().toUpperCase() ?? "");
  const [session, setSession] = useState<Session | null>();
  const [approved, setApproved] = useState<string>();
  const [said, setSaid] = useState<Said>();
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => setSession(await read<Session>("/api/auth/session") ?? null), []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function approve(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSaid(undefined);
    const { device, failed } = await send<{ device: { name: string } }>("/api/device/approve", { userCode: code.trim() }, "Vapor couldn’t approve the code. Try again.");
    setBusy(false);
    if (failed) setSaid({ text: failed, failed: true });
    else setApproved(device?.name ?? "Your device");
  }

  return (
    <section className="page prose app">
      <h1>Pair a device</h1>
      {session === undefined ? (
        <p>Loading…</p>
      ) : session === null ? (
        <>
          <p role="alert">Vapor couldn’t check who is signed in.</p>
          <button type="button" onClick={() => void refresh()}>Try again</button>
        </>
      ) : approved ? (
        <>
          <p role="status">{approved} is paired. You can go back to it.</p>
          {!inIPhoneApp && <p><a href="/account">See your devices</a></p>}
        </>
      ) : (
        <>
          <p>Approve only a code that your own device shows. The device can then send the status of your sessions, Missions, and Forum posts through vapor.town. The sign-ins of your AI tools stay on your computer.</p>
          {session.user ? (
            <form onSubmit={(event) => void approve(event)}>
              <label htmlFor="code">The code on your device</label>
              <input id="code" className="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD-EFGH"
                value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} />
              <button disabled={busy}>Approve for {session.user.email}</button>
            </form>
          ) : (
            <>
              <p>{code ? <>Sign in to approve <code>{code}</code>.</> : "Sign in first."}</p>
              <SignIn back={code ? `/device?code=${code}${inIPhoneApp ? "&client=ios" : ""}` : "/device"} say={setSaid} onDone={() => void refresh()} />
            </>
          )}
        </>
      )}
      <Result said={said} />
    </section>
  );
}
