// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * A software WebAuthn authenticator for tests. It produces real ES256 / RS256
 * signatures and CBOR attestation objects, so the server verifier is exercised
 * end to end without mocks. Overrides let tests forge every field the server
 * checks.
 */
import { createHash, webcrypto } from "node:crypto";

const subtle = webcrypto.subtle;

export function b64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export function fromB64url(text: string): Uint8Array {
  return new Uint8Array(Buffer.from(text, "base64url"));
}

const sha256 = (data: Uint8Array) => new Uint8Array(createHash("sha256").update(data).digest());

// --- minimal CBOR encoder -------------------------------------------------

type Cbor = number | string | Uint8Array | boolean | null | Cbor[] | Map<number | string, Cbor>;

function head(major: number, n: number): number[] {
  if (n < 24) return [(major << 5) | n];
  if (n < 0x100) return [(major << 5) | 24, n];
  if (n < 0x10000) return [(major << 5) | 25, n >> 8, n & 0xff];
  return [(major << 5) | 26, (n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

export function encodeCbor(value: Cbor): Uint8Array {
  const out: number[] = [];
  const enc = (v: Cbor): void => {
    if (typeof v === "number") {
      if (v >= 0) out.push(...head(0, v));
      else out.push(...head(1, -1 - v));
    } else if (typeof v === "string") {
      const bytes = new TextEncoder().encode(v);
      out.push(...head(3, bytes.length), ...bytes);
    } else if (v instanceof Uint8Array) {
      out.push(...head(2, v.length), ...v);
    } else if (typeof v === "boolean") {
      out.push(v ? 0xf5 : 0xf4);
    } else if (v === null) {
      out.push(0xf6);
    } else if (Array.isArray(v)) {
      out.push(...head(4, v.length));
      v.forEach(enc);
    } else {
      out.push(...head(5, v.size));
      for (const [k, val] of v) { enc(k); enc(val); }
    }
  };
  enc(value);
  return Uint8Array.from(out);
}

// --- DER encoding of raw ECDSA signatures -----------------------------------

function derInt(raw: Uint8Array): number[] {
  let i = 0;
  while (i < raw.length - 1 && raw[i] === 0) i++;
  let bytes = [...raw.subarray(i)];
  if (bytes[0]! & 0x80) bytes = [0, ...bytes];
  return [0x02, bytes.length, ...bytes];
}

export function rawToDer(raw: Uint8Array): Uint8Array {
  const body = [...derInt(raw.subarray(0, 32)), ...derInt(raw.subarray(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
}

// --- authenticator ----------------------------------------------------------

export interface CeremonyOverrides {
  readonly type?: string;
  readonly userHandle?: string | null;
  readonly origin?: string;
  readonly rpId?: string;
  readonly signWith?: SoftwareAuthenticator;
  readonly flags?: number;
  readonly signCount?: number;
  readonly crossOrigin?: boolean;
  readonly tamperSignature?: boolean;
  readonly challenge?: string;
  readonly fmt?: string;
  readonly credentialId?: string;
}

export interface SoftwareAuthenticator {
  readonly alg: -7 | -257;
  readonly credentialIdBytes: Uint8Array;
  readonly credentialId: string;
  signCount: number;
  sign(data: Uint8Array): Promise<Uint8Array>;
  coseKey(): Promise<Uint8Array>;
  register(
    options: { challenge: string; rp: { id: string }; user: { id: string } },
    origin: string,
    overrides?: CeremonyOverrides,
  ): Promise<Record<string, unknown>>;
  authenticate(
    options: { challenge: string; rpId: string },
    origin: string,
    overrides?: CeremonyOverrides,
  ): Promise<Record<string, unknown>>;
}

const UP = 0x01, UV = 0x04, AT = 0x40;

export async function createSoftwareAuthenticator(
  opts: { alg?: -7 | -257; counter?: "increment" | "zero"; seed?: number } = {},
): Promise<SoftwareAuthenticator> {
  const alg = opts.alg ?? -7;
  const pair = alg === -7
    ? await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
    : await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const credentialIdBytes = new Uint8Array(webcrypto.getRandomValues(new Uint8Array(32)));
  let userHandle: string | null = null;

  const auth: SoftwareAuthenticator = {
    alg,
    credentialIdBytes,
    credentialId: b64url(credentialIdBytes),
    signCount: 0,
    async sign(data) {
      if (alg === -7) {
        const raw = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, data));
        return rawToDer(raw);
      }
      return new Uint8Array(await subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, data));
    },
    async coseKey() {
      const jwk = await subtle.exportKey("jwk", pair.publicKey);
      if (alg === -7) {
        return encodeCbor(new Map<number, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, fromB64url(jwk.x!)], [-3, fromB64url(jwk.y!)]]));
      }
      return encodeCbor(new Map<number, Cbor>([[1, 3], [3, -257], [-1, fromB64url(jwk.n!)], [-2, fromB64url(jwk.e!)]]));
    },
    async register(options, origin, o = {}) {
      userHandle = options.user.id;
      const clientDataJSON = new TextEncoder().encode(JSON.stringify({
        type: o.type ?? "webauthn.create",
        challenge: o.challenge ?? options.challenge,
        origin: o.origin ?? origin,
        crossOrigin: o.crossOrigin ?? false,
      }));
      const cose = await auth.coseKey();
      const count = o.signCount ?? auth.signCount;
      const authData = Uint8Array.from([
        ...sha256(new TextEncoder().encode(o.rpId ?? options.rp.id)),
        o.flags ?? (UP | UV | AT),
        (count >>> 24) & 0xff, (count >> 16) & 0xff, (count >> 8) & 0xff, count & 0xff,
        ...new Uint8Array(16),
        credentialIdBytes.length >> 8, credentialIdBytes.length & 0xff,
        ...credentialIdBytes,
        ...cose,
      ]);
      const attestationObject = encodeCbor(new Map<string, Cbor>([
        ["fmt", o.fmt ?? "none"], ["attStmt", new Map()], ["authData", authData],
      ]));
      const id = o.credentialId ?? auth.credentialId;
      return {
        id, rawId: id, type: "public-key",
        response: { clientDataJSON: b64url(clientDataJSON), attestationObject: b64url(attestationObject), transports: ["internal"] },
        clientExtensionResults: {},
      };
    },
    async authenticate(options, origin, o = {}) {
      if (opts.counter !== "zero" && o.signCount === undefined) auth.signCount += 1;
      const count = o.signCount ?? (opts.counter === "zero" ? 0 : auth.signCount);
      const clientDataJSON = new TextEncoder().encode(JSON.stringify({
        type: o.type ?? "webauthn.get",
        challenge: o.challenge ?? options.challenge,
        origin: o.origin ?? origin,
        crossOrigin: o.crossOrigin ?? false,
      }));
      const authData = Uint8Array.from([
        ...sha256(new TextEncoder().encode(o.rpId ?? options.rpId)),
        o.flags ?? (UP | UV),
        (count >>> 24) & 0xff, (count >> 16) & 0xff, (count >> 8) & 0xff, count & 0xff,
      ]);
      const signer = o.signWith ?? auth;
      const signature = await signer.sign(Uint8Array.from([...authData, ...sha256(clientDataJSON)]));
      if (o.tamperSignature) signature[signature.length - 1]! ^= 0x01;
      const id = o.credentialId ?? auth.credentialId;
      return {
        id, rawId: id, type: "public-key",
        response: {
          clientDataJSON: b64url(clientDataJSON),
          authenticatorData: b64url(authData),
          signature: b64url(signature),
          userHandle: o.userHandle === undefined ? userHandle : o.userHandle,
        },
        clientExtensionResults: {},
      };
    },
  };
  return auth;
}
