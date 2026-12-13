// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  MAX_APP_BYTES,
  appProposalPayload,
  appReleasePayload,
  appReleaseReference,
  decodeAppProposal,
  decodeAppRelease,
  validateAppDefinition,
  validateAppEdits,
  type AppDefinition,
  type AppEdits,
  type AppProposal,
  type AppRelease,
} from "@vaportown/contracts";
import { previewAppProposal } from "@vaportown/domain";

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

// spec[impl app.revision.signed]
// Verification never opens local storage. The Worker and the browser check the same bytes.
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

function openPublisherStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("vapor-app-publishers", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("keys");
      request.result.createObjectStore("releases");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Make the choice and any insert under one lock across tabs. Generate keys and sign
// outside this transaction because awaiting Web Crypto can end an IndexedDB transaction.
async function row<T>(
  store: "keys" | "releases",
  key: IDBValidKey,
  choose: (prior: T | undefined) => T | undefined,
): Promise<T | undefined> {
  const db = await openPublisherStore();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      const records = tx.objectStore(store);
      const request = records.get(key);
      let next: T | undefined;
      let failure: unknown;
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("Could not save the app publisher."));
      request.onsuccess = () => {
        try {
          const prior = request.result as T | undefined;
          next = choose(prior);
          if (next !== undefined && prior !== next) records.put(next, key);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

async function author(compartment: string): Promise<{ publicHex: string; privateKey: CryptoKey }> {
  if (typeof compartment !== "string" || !compartment || compartment.length > 256 ||
    /[\p{Cc}\p{Cs}]/u.test(compartment) || encode(compartment).length > 256) {
    throw new TypeError("Invalid signing profile.");
  }
  let pair = await row<CryptoKeyPair>("keys", compartment, prior => prior);
  if (pair === undefined) {
    const fresh = await crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]) as CryptoKeyPair;
    pair = await row<CryptoKeyPair>("keys", compartment, prior => prior === undefined ? fresh : prior);
  }
  if (!pair || pair.privateKey?.type !== "private" || pair.privateKey.extractable ||
    pair.privateKey.algorithm.name !== "Ed25519" || pair.publicKey?.type !== "public" ||
    pair.publicKey.algorithm.name !== "Ed25519") throw new TypeError("Invalid app signing key.");
  return { publicHex: hex(await crypto.subtle.exportKey("raw", pair.publicKey)), privateKey: pair.privateKey };
}

export async function appPublisher(compartment = "local"): Promise<string> {
  return (await author(compartment)).publicHex;
}

async function sign(payload: string, key: CryptoKey, expectedDigest?: string): Promise<string> {
  const digest = await sha256Text(payload);
  if (expectedDigest !== undefined && expectedDigest !== digest) {
    throw new TypeError("The app or publisher changed. Review the file again.");
  }
  const signature = hex(await crypto.subtle.sign("Ed25519", key, encode(payload)));
  return JSON.stringify({ ...JSON.parse(payload), digest, signature });
}

// Call only after confirmation. A retry of the same release may recover its file.
// Two tabs cannot publish different definitions as the same version.
export async function signAppRelease(
  definition: AppDefinition,
  reusable: boolean,
  compartment = "local",
  expectedDigest?: string,
): Promise<AppRelease> {
  const snapshot = validateAppDefinition(definition);
  const { publicHex, privateKey } = await author(compartment);
  const payload = appReleasePayload(publicHex, snapshot, reusable);
  const file = await verifyAppRelease(await sign(payload, privateKey, expectedDigest));
  await row<{ version: number; digest: string }>("releases", [compartment, publicHex, snapshot.id], prior => {
    if (prior !== undefined) {
      if (prior.version === snapshot.version && prior.digest === file.digest) return prior;
      if (!(prior.version < snapshot.version)) throw new TypeError("Publish the app with a newer version.");
    }
    return { version: snapshot.version, digest: file.digest };
  });
  return file;
}

export async function signAppProposal(
  base: AppRelease,
  edits: AppEdits,
  compartment = "local",
  expectedDigest?: string,
): Promise<AppProposal> {
  const selected = validateAppEdits(edits);
  const verified = await verifyAppRelease(JSON.stringify(base));
  const { publicHex, privateKey } = await author(compartment);
  const payload = appProposalPayload(publicHex, appReleaseReference(verified), selected);
  const file = await verifyAppProposal(await sign(payload, privateKey, expectedDigest));
  previewAppProposal(verified, verified, file);
  return file;
}
