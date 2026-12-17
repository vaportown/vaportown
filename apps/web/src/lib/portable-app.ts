// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  MAX_APP_BYTES,
  appProposalPayload,
  appReleasePayload,
  decodeAppProposal,
  decodeAppRelease,
  type AppProposal,
  type AppRelease,
} from "@vaportown/contracts";

const encode = (text: string) => new TextEncoder().encode(text);
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
// Decoders check the length and alphabet before we reach Web Crypto.
const unhex = (value: string) => Uint8Array.from(value.match(/../g)!, pair => parseInt(pair, 16));

export async function sha256Text(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", encode(value)));
}

async function verify(payload: string, key: string, digest: string, signature: string): Promise<void> {
  if (await sha256Text(payload) !== digest) throw new TypeError("The app digest differs from the file.");
  const publicKey = await crypto.subtle.importKey("raw", unhex(key), "Ed25519", false, ["verify"]);
  if (!await crypto.subtle.verify("Ed25519", publicKey, unhex(signature), encode(payload))) {
    throw new TypeError("The app signature does not match.");
  }
}

// spec[impl app.revision.signed+3]
// Verification uses only the signed file.
export async function verifyAppRelease(raw: string): Promise<AppRelease> {
  const file = decodeAppRelease(raw);
  await verify(appReleasePayload(file.publisher, file.definition, file.reusable), file.publisher, file.digest, file.signature);
  return file;
}

// spec[impl app.share.definition]
// The fragment is the entire release. It carries no source address or invitation.
export function appFragment(file: AppRelease): string {
  const bytes = encode(JSON.stringify(file));
  if (bytes.byteLength > MAX_APP_BYTES) throw new TypeError("The app file is too large.");
  return "#app/" + btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function verifyLinkedApp(hash: string): Promise<AppRelease> {
  if (hash.length > 5 + Math.ceil(MAX_APP_BYTES * 4 / 3) || !/^#app\/[a-zA-Z0-9_-]+$/.test(hash)) {
    throw new TypeError("Invalid app link.");
  }
  const data = atob(hash.slice(5).replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(data, c => c.charCodeAt(0));
  const file = await verifyAppRelease(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
  if (appFragment(file) !== hash) throw new TypeError("Invalid app link.");
  return file;
}

export async function verifyAppProposal(raw: string): Promise<AppProposal> {
  const file = decodeAppProposal(raw);
  await verify(appProposalPayload(file.contributor, file.base, file.edits), file.contributor, file.digest, file.signature);
  return file;
}
