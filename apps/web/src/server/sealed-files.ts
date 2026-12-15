// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  SealedFileError, type SealedFileStore, type SealedUpload, type SealedReadback,
} from "@vaportown/adapters";

const prefix = "/api/relay/v2/sealed/files/";
const actions = new Set(["missing", "reserve", "put", "commit", "get", "generation", "pin", "unpin", "retire"]);
const status = {
  denied: 403, invalid: 400, quota: 429, missing: 404, conflict: 409, incomplete: 409,
  corrupt: 422, storage: 503, busy: 409, expired: 410,
};
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function error(code: number, reason: string): Response {
  return Response.json({ error: reason }, { status: code, headers });
}

export class RequestError extends Error {
  constructor(readonly status = 400) { super("invalid"); }
}

/** Do not trust the length header, even on internal Worker forwarding. */
async function body(request: Request, cap: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = request.headers.get("content-length");
  if (declared !== null && !/^(?:0|[1-9][0-9]*)$/.test(declared)) throw new RequestError();
  if (declared !== null && Number(declared) > cap) throw new RequestError(413);
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError();
  const bytes = new Uint8Array(declared === null ? cap : Number(declared));
  let offset = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const end = offset + value.byteLength;
      if (end > bytes.length) {
        await reader.cancel();
        throw new RequestError(end > cap ? 413 : 400);
      }
      bytes.set(value, offset);
      offset = end;
    }
  } finally {
    reader.releaseLock();
  }
  if (!offset || (declared !== null && offset !== bytes.length)) throw new RequestError();
  return bytes.subarray(0, offset);
}

type Payload = Record<string, unknown>;

function metadata(bytes: Uint8Array): Payload {
  // This wire format contains only ASCII identifiers, decimal counts, and
  // digests. A round trip rejects duplicate keys and rounded JSON numbers.
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)
        || JSON.stringify(parsed) !== text.replace(/[ \r\t\n]/g, "")) throw new RequestError();
    return parsed as Payload;
  } catch {
    throw new RequestError();
  }
}

export async function readSealedMetadata(request: Request, cap: number) {
  const bytes = await body(request, cap);
  return {payload: metadata(bytes), bytes: bytes.byteLength};
}

function shape(value: Payload, required: string[], optional: string[] = []): void {
  if (!required.every((key) => Object.hasOwn(value, key))
      || Object.keys(value).some((key) => !required.includes(key) && !optional.includes(key))) {
    throw new RequestError();
  }
}

function json(value: unknown): Response {
  return Response.json(value, { headers });
}

/** The caller authenticates the paired session and resolves the account's
 * authorized store. No credential, account, permission, or SQL name is taken
 * from request data. Sweep and field pin transactions are internal operations.
 */
// spec[impl files.sync.encrypted-blocks+2]
export async function serveSealedFiles(request: Request, store: SealedFileStore): Promise<Response> {
  try {
    const url = new URL(request.url);
    const action = url.pathname.slice(prefix.length);
    if (!url.pathname.startsWith(prefix) || !actions.has(action) || url.search || url.hash) {
      return error(404, "missing");
    }
    if (request.method !== "POST") return error(405, "invalid");
    const mime = request.headers.get("content-type")?.toLowerCase() ?? "";
    if (request.headers.has("content-encoding")) return error(415, "invalid");
    if (action === "put") {
      if (mime !== "application/octet-stream") return error(415, "invalid");
      const id = request.headers.get("x-vapor-transfer");
      const hash = request.headers.get("x-vapor-digest");
      if (!id || !hash) throw new RequestError();
      await store.put(id, hash, await body(request, 1_048_576 + 28));
      return new Response(null, { status: 204, headers });
    }
    if (!/^application\/json(?:; *charset=utf-8)?$/.test(mime)) return error(415, "invalid");
    const {payload, bytes} = await readSealedMetadata(request, action === "reserve" ? 320 * 1024 : 8192);
    // The adapter parses every field, including nested arrays, before use.
    const transfer = payload.transfer as string;
    const root = payload.root as string;
    switch (action) {
      case "missing":
        shape(payload, ["transfer", "hashes"]);
        return json({ missing: store.missing(transfer, payload.hashes as string[], bytes) });
      case "reserve":
        shape(payload, ["transfer", "objects"]);
        return json(store.reserve(transfer, payload.objects as SealedUpload[], bytes));
      case "commit":
        shape(payload, ["transfer", "root"]);
        return json(store.commit({ transfer, root }, bytes));
      case "generation":
        shape(payload, ["transfer", "root"]);
        return json({ generation: store.generation({ transfer, root }, bytes) });
      case "get": {
        shape(payload, ["hash", "maxBytes"], ["historicalRoot", "readback"]);
        const proof = payload.readback as SealedReadback | undefined;
        const result = await store.get(payload.hash as string, payload.maxBytes as number,
          payload.historicalRoot as string | undefined, proof, bytes);
        return new Response(Uint8Array.from(result.bytes), { headers: {
          ...headers, "Content-Type": "application/octet-stream",
          "X-Vapor-Refs": result.refs.join(","),
          ...(proof ? { "X-Vapor-Generation": proof.generation } : {}),
        } });
      }
      case "pin":
        shape(payload, ["root", "holder"]);
        return json({ token: store.pin(root, payload.holder as string, bytes) });
      case "unpin":
        shape(payload, ["root", "holder", "token"]);
        return json({ released: store.unpin(root, payload.holder as string, payload.token as string, bytes) });
      case "retire":
        shape(payload, ["transfer", "root", "witness"]);
        store.retire({ transfer, root, witness: payload.witness as string }, bytes);
        return json({ retired: true });
      default:
        return error(404, "missing");
    }
  } catch (cause) {
    return sealedFailure(cause);
  }
}

export function sealedFailure(cause: unknown) {
  if (cause instanceof RequestError) return error(cause.status, "invalid");
  if (cause instanceof SealedFileError) return error(status[cause.code], cause.code);
  return error(503, "storage");
}
