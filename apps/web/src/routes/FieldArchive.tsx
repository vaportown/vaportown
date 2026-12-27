// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { parseHostedBoards, type HostedBoard } from "@vaportown/contracts";
import { useEffect, useRef, useState } from "react";

function downloadBoard(board: HostedBoard) {
  const json = new Blob([JSON.stringify({ entries: board.entries, more: false })], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(json);
  link.download = "board.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// spec[impl field.boards.local]
// Load the contents only when the owner asks for an export.
export function FieldArchive({ userId }: { userId: string }) {
  const [boards, setBoards] = useState<readonly HostedBoard[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [confirm, setConfirm] = useState<string>();
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => operation.current?.abort(), []);

  async function request(remove?: HostedBoard) {
    operation.current?.abort();
    operation.current = new AbortController();
    const { signal } = operation.current;
    setVisible(true);
    setPending(true);
    setError("");
    setConfirm(undefined);
    try {
      const response = await fetch("/api/field", {
        method: remove ? "DELETE" : "GET", credentials: "same-origin", cache: "no-store", redirect: "error",
        headers: { "x-vapor-user-id": userId, "content-type": "application/json" },
        signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
        ...(remove && { body: JSON.stringify({ id: remove.id, version: remove.version }) }),
      });
      const result = await response.json();
      if (signal.aborted) return;
      if (!response.ok || !result.ok || result.userId !== userId) throw new Error();
      if (remove) setBoards(items => items.filter(board => board.id !== remove.id));
      else {
        const items = parseHostedBoards(result.boards);
        if (!items) throw new Error();
        setBoards(items);
      }
    } catch {
      if (!signal.aborted) {
        setBoards([]);
        setError("Vapor couldn’t confirm the saved boards. Refresh the list before trying again.");
      }
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }

  if (!visible) return <button className="plain" onClick={() => void request()}>Recover Field boards</button>;
  return <section aria-label="Field archive">
    <h2>Saved Field boards</h2>
    <p>Download a copy to <a href="/docs/field#transfer">restore it locally</a>. Field keeps new records on your computer.</p>
    {error && <><p role="alert">{error}</p><button className="plain" onClick={() => void request()}>Refresh boards</button></>}
    {pending && <p role="status">Checking boards…</p>}
    {!error && !pending && !boards.length && <p role="status">No saved boards.</p>}
    {boards.map(board => <div key={board.id} className="archive-row">
      <strong>{board.name}</strong>
      {confirm === board.id ? <>
        <p>Delete “{board.name}” from vapor.town? You can’t undo this. Local copies stay on your computer.</p>
        <div className="buttons">
          <button className="plain" onClick={() => setConfirm(undefined)}>Cancel</button>
          <button onClick={() => void request(board)}>Delete board</button>
        </div>
      </> : <div className="buttons">
        <button className="plain" disabled={pending} onClick={() => downloadBoard(board)}>Download board</button>
        <button className="text-button" disabled={pending} onClick={() => setConfirm(board.id)}>Delete board…</button>
      </div>}
    </div>)}
  </section>;
}
