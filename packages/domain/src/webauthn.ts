// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Pure WebAuthn (Level 2) response parsing and verification.
 *
 * Everything here is deterministic. Hashing and signature checks go through the
 * injected `WebAuthnCryptoPort`, so the same code runs on WebCrypto in the
 * Worker and on Node's WebCrypto in tests.
 *
 * Attestation policy: the relying party requests `attestation: "none"` and
 * never trusts an attestation statement. Any statement format is accepted and
 * ignored; registration is authorized by the signed-in session, the
 * server-issued single-use challenge, the origin, and the RP ID hash.
 */
import type { WebAuthnCryptoPort, WebAuthnPublicKey } from "@vaportown/contracts";

export const WEBAUTHN_FLAG_UP = 0x01;
export const WEBAUTHN_FLAG_UV = 0x04;
export const WEBAUTHN_FLAG_BE = 0x08;
export const WEBAUTHN_FLAG_BS = 0x10;
export const WEBAUTHN_FLAG_AT = 0x40;
export const WEBAUTHN_FLAG_ED = 0x80;

export const WEBAUTHN_SUPPORTED_ALGORITHMS = [-7, -257] as const;
const MAX_CREDENTIAL_ID_BYTES = 1023;
const MAX_CBOR_DEPTH = 16;

// ---------------------------------------------------------------------------
// base64url
// ---------------------------------------------------------------------------

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const B64URL_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  [...B64URL].map((ch, i) => [ch, i]),
);

export function bytesToBase64Url(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]! + B64URL[(n >> 6) & 63]! + B64URL[n & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i]! << 16;
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]!;
  } else if (rest === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out += B64URL[(n >> 18) & 63]! + B64URL[(n >> 12) & 63]! + B64URL[(n >> 6) & 63]!;
  }
  return out;
}

/** Strict, canonical base64url (no padding). Returns null on any deviation. */
export function base64UrlToBytes(input: string): Uint8Array | null {
  if (input.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((input.length * 3) / 4));
  let bits = 0;
  let acc = 0;
  let o = 0;
  for (const ch of input) {
    const v = B64URL_INDEX[ch];
    if (v === undefined) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (acc >> bits) & 0xff;
    }
  }
  // Non-zero leftover bits mean a non-canonical encoding.
  if (bits > 0 && (acc & ((1 << bits) - 1)) !== 0) return null;
  return out.subarray(0, o);
}

export function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

// ---------------------------------------------------------------------------
// Minimal strict CBOR decoder (RFC 8949, definite lengths only)
// ---------------------------------------------------------------------------

export type CborValue =
  | number
  | string
  | boolean
  | null
  | undefined
  | Uint8Array
  | readonly CborValue[]
  | ReadonlyMap<number | string, CborValue>;

export class CborError extends Error {}

/** Decode one CBOR item starting at `offset`; returns the value and the end offset. */
export function decodeCborItem(
  bytes: Uint8Array,
  offset = 0,
  depth = 0,
): { readonly value: CborValue; readonly end: number } {
  if (depth > MAX_CBOR_DEPTH) throw new CborError("CBOR nesting too deep");
  if (offset >= bytes.length) throw new CborError("CBOR truncated");
  const initial = bytes[offset]!;
  const major = initial >> 5;
  const info = initial & 0x1f;
  let pos = offset + 1;

  const readArg = (): number => {
    if (info < 24) return info;
    const width = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : 0;
    if (width === 0) throw new CborError("CBOR indefinite or reserved length");
    if (pos + width > bytes.length) throw new CborError("CBOR truncated");
    let n = 0;
    for (let i = 0; i < width; i++) n = n * 256 + bytes[pos + i]!;
    pos += width;
    if (!Number.isSafeInteger(n)) throw new CborError("CBOR integer too large");
    return n;
  };

  switch (major) {
    case 0:
      return { value: readArg(), end: pos };
    case 1:
      return { value: -1 - readArg(), end: pos };
    case 2:
    case 3: {
      const len = readArg();
      if (pos + len > bytes.length) throw new CborError("CBOR truncated");
      const slice = bytes.slice(pos, pos + len);
      pos += len;
      if (major === 2) return { value: slice, end: pos };
      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(slice);
      } catch {
        throw new CborError("CBOR invalid UTF-8");
      }
      return { value: text, end: pos };
    }
    case 4: {
      const len = readArg();
      if (len > bytes.length - pos) throw new CborError("CBOR truncated");
      const items: CborValue[] = [];
      for (let i = 0; i < len; i++) {
        const item = decodeCborItem(bytes, pos, depth + 1);
        items.push(item.value);
        pos = item.end;
      }
      return { value: items, end: pos };
    }
    case 5: {
      const len = readArg();
      if (len > bytes.length - pos) throw new CborError("CBOR truncated");
      const map = new Map<number | string, CborValue>();
      for (let i = 0; i < len; i++) {
        const key = decodeCborItem(bytes, pos, depth + 1);
        if (typeof key.value !== "number" && typeof key.value !== "string") {
          throw new CborError("CBOR map key must be an integer or text");
        }
        if (map.has(key.value)) throw new CborError("CBOR duplicate map key");
        const val = decodeCborItem(bytes, key.end, depth + 1);
        map.set(key.value, val.value);
        pos = val.end;
      }
      return { value: map, end: pos };
    }
    case 6:
      throw new CborError("CBOR tags are not supported");
    default: {
      if (info === 20) return { value: false, end: pos };
      if (info === 21) return { value: true, end: pos };
      if (info === 22) return { value: null, end: pos };
      if (info === 23) return { value: undefined, end: pos };
      if (info === 25 || info === 26 || info === 27) {
        const width = info === 25 ? 2 : info === 26 ? 4 : 8;
        if (pos + width > bytes.length) throw new CborError("CBOR truncated");
        const view = new DataView(bytes.buffer, bytes.byteOffset + pos, width);
        const value = width === 2 ? decodeHalf(view.getUint16(0)) : width === 4 ? view.getFloat32(0) : view.getFloat64(0);
        return { value, end: pos + width };
      }
      throw new CborError("CBOR unsupported simple value");
    }
  }
}

function decodeHalf(h: number): number {
  const exp = (h >> 10) & 0x1f;
  const mant = h & 0x3ff;
  const sign = h & 0x8000 ? -1 : 1;
  if (exp === 0) return sign * 2 ** -14 * (mant / 1024);
  if (exp === 31) return mant ? Number.NaN : sign * Number.POSITIVE_INFINITY;
  return sign * 2 ** (exp - 15) * (1 + mant / 1024);
}

/** Decode exactly one CBOR item spanning all of `bytes`. */
export function decodeCbor(bytes: Uint8Array): CborValue {
  const { value, end } = decodeCborItem(bytes, 0);
  if (end !== bytes.length) throw new CborError("CBOR trailing bytes");
  return value;
}

function asMap(value: CborValue): ReadonlyMap<number | string, CborValue> | null {
  return value instanceof Map ? value : null;
}

function asBytes(value: CborValue): Uint8Array | null {
  return value instanceof Uint8Array ? value : null;
}

// ---------------------------------------------------------------------------
// COSE keys
// ---------------------------------------------------------------------------

/** Parse a COSE_Key into one of the supported public key shapes, or null. */
export function parseCoseKey(value: CborValue): WebAuthnPublicKey | null {
  const map = asMap(value);
  if (!map) return null;
  const kty = map.get(1);
  const alg = map.get(3);
  if (alg === -7 && kty === 2) {
    const crv = map.get(-1);
    const x = asBytes(map.get(-2) ?? null);
    const y = asBytes(map.get(-3) ?? null);
    if (crv !== 1 || !x || !y || x.length !== 32 || y.length !== 32) return null;
    return { alg: -7, kty: 2, crv: 1, x, y };
  }
  if (alg === -257 && kty === 3) {
    const n = asBytes(map.get(-1) ?? null);
    const e = asBytes(map.get(-2) ?? null);
    // Require at least 2048-bit moduli and a non-empty exponent.
    if (!n || !e || n.length < 256 || n.length > 1024 || e.length === 0 || e.length > 8) return null;
    return { alg: -257, kty: 3, n, e };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Authenticator data
// ---------------------------------------------------------------------------

export interface ParsedAuthenticatorData {
  readonly attested: {
    readonly aaguid: Uint8Array;
    readonly credentialId: Uint8Array;
    readonly publicKeyCose: Uint8Array;
    readonly publicKey: WebAuthnPublicKey | null;
  } | null;
  readonly rpIdHash: Uint8Array;
  readonly flags: number;
  readonly signCount: number;
}

export function parseAuthenticatorData(bytes: Uint8Array): ParsedAuthenticatorData | null {
  if (bytes.length < 37) return null;
  const rpIdHash = bytes.slice(0, 32);
  const flags = bytes[32]!;
  const signCount = ((bytes[33]! << 24) >>> 0) + (bytes[34]! << 16) + (bytes[35]! << 8) + bytes[36]!;
  let pos = 37;
  let attested: ParsedAuthenticatorData["attested"] = null;
  try {
    if (flags & WEBAUTHN_FLAG_AT) {
      if (pos + 18 > bytes.length) return null;
      const aaguid = bytes.slice(pos, pos + 16);
      const idLen = (bytes[pos + 16]! << 8) | bytes[pos + 17]!;
      pos += 18;
      if (idLen === 0 || idLen > MAX_CREDENTIAL_ID_BYTES || pos + idLen > bytes.length) return null;
      const credentialId = bytes.slice(pos, pos + idLen);
      pos += idLen;
      const key = decodeCborItem(bytes, pos);
      const publicKeyCose = bytes.slice(pos, key.end);
      pos = key.end;
      attested = { aaguid, credentialId, publicKeyCose, publicKey: parseCoseKey(key.value) };
    }
    if (flags & WEBAUTHN_FLAG_ED) {
      const ext = decodeCborItem(bytes, pos);
      if (!asMap(ext.value)) return null;
      pos = ext.end;
    }
  } catch {
    return null;
  }
  if (pos !== bytes.length) return null;
  return { rpIdHash, flags, signCount, attested };
}

// ---------------------------------------------------------------------------
// Client data
// ---------------------------------------------------------------------------

export interface ParsedClientData {
  readonly type: string;
  readonly challenge: string;
  readonly crossOrigin: boolean;
  readonly origin: string;
}

export function parseClientDataJSON(bytes: Uint8Array): ParsedClientData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  const { type, challenge, origin, crossOrigin } = obj;
  if (typeof type !== "string" || typeof challenge !== "string" || typeof origin !== "string") return null;
  if (crossOrigin !== undefined && typeof crossOrigin !== "boolean") return null;
  return { type, challenge, origin, crossOrigin: crossOrigin === true };
}

// ---------------------------------------------------------------------------
// Browser JSON shapes (PublicKeyCredential.toJSON())
// ---------------------------------------------------------------------------

export interface RegistrationCredentialJSON {
  readonly response: {
    readonly clientDataJSON: string;
    readonly attestationObject: string;
  };
  readonly rawId: string;
  readonly type: string;
  readonly id: string;
}

export interface AuthenticationCredentialJSON {
  readonly response: {
    readonly clientDataJSON: string;
    readonly authenticatorData: string;
    readonly signature: string;
    readonly userHandle?: string | null;
  };
  readonly rawId: string;
  readonly type: string;
  readonly id: string;
}

function str(obj: Record<string, unknown> | null, key: string, max = 65_536): string | null {
  const v = obj?.[key];
  return typeof v === "string" && v.length > 0 && v.length <= max ? v : null;
}

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function parseRegistrationCredentialJSON(input: unknown): RegistrationCredentialJSON | null {
  const obj = rec(input);
  const response = rec(obj?.["response"]);
  const id = str(obj, "id", 2048);
  const rawId = str(obj, "rawId", 2048) ?? id;
  const type = str(obj, "type", 32);
  const clientDataJSON = str(response, "clientDataJSON");
  const attestationObject = str(response, "attestationObject", 262_144);
  if (!id || !rawId || !type || !clientDataJSON || !attestationObject) return null;
  return { id, rawId, type, response: { clientDataJSON, attestationObject } };
}

export function parseAuthenticationCredentialJSON(input: unknown): AuthenticationCredentialJSON | null {
  const obj = rec(input);
  const response = rec(obj?.["response"]);
  const id = str(obj, "id", 2048);
  const rawId = str(obj, "rawId", 2048) ?? id;
  const type = str(obj, "type", 32);
  const clientDataJSON = str(response, "clientDataJSON");
  const authenticatorData = str(response, "authenticatorData");
  const signature = str(response, "signature", 4096);
  const userHandleRaw = response?.["userHandle"];
  if (!id || !rawId || !type || !clientDataJSON || !authenticatorData || !signature) return null;
  if (userHandleRaw !== undefined && userHandleRaw !== null && typeof userHandleRaw !== "string") return null;
  return {
    id, rawId, type,
    response: {
      clientDataJSON, authenticatorData, signature,
      userHandle: typeof userHandleRaw === "string" && userHandleRaw.length > 0 ? userHandleRaw : null,
    },
  };
}

/** Read the challenge a client signed over, before deciding which challenge to consume. */
export function challengeFromClientData(clientDataJSONBase64Url: string): string | null {
  const bytes = base64UrlToBytes(clientDataJSONBase64Url);
  if (!bytes) return null;
  return parseClientDataJSON(bytes)?.challenge ?? null;
}

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------

export type WebAuthnFailure =
  | "COUNTER_REGRESSION"
  | "USER_NOT_VERIFIED"
  | "MALFORMED"
  | "RP_ID_MISMATCH"
  | "MISSING_CREDENTIAL_DATA"
  | "CROSS_ORIGIN"
  | "ORIGIN_MISMATCH"
  | "USER_HANDLE_MISMATCH"
  | "CREDENTIAL_ID_MISMATCH"
  | "WRONG_TYPE"
  | "UNSUPPORTED_ALGORITHM"
  | "USER_NOT_PRESENT"
  | "BAD_SIGNATURE"
  | "BACKUP_FLAGS_INVALID"
  | "CHALLENGE_MISMATCH";

export type WebAuthnResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: WebAuthnFailure };

const fail = (reason: WebAuthnFailure): { ok: false; reason: WebAuthnFailure } => ({ ok: false, reason });

export interface WebAuthnExpectations {
  readonly requireUserVerification: boolean;
  readonly origin: string;
  readonly rpId: string;
  readonly challenge: string;
}

function checkClientData(
  clientDataBytes: Uint8Array,
  expectedType: "webauthn.create" | "webauthn.get",
  expect: WebAuthnExpectations,
): WebAuthnFailure | null {
  const clientData = parseClientDataJSON(clientDataBytes);
  if (!clientData) return "MALFORMED";
  if (clientData.type !== expectedType) return "WRONG_TYPE";
  // Constant-time compare is unnecessary for a public challenge, but the value must match exactly.
  if (clientData.challenge !== expect.challenge) return "CHALLENGE_MISMATCH";
  if (clientData.origin !== expect.origin) return "ORIGIN_MISMATCH";
  if (clientData.crossOrigin) return "CROSS_ORIGIN";
  return null;
}

async function checkAuthData(
  authData: ParsedAuthenticatorData,
  expect: WebAuthnExpectations,
  crypto: WebAuthnCryptoPort,
): Promise<WebAuthnFailure | null> {
  const expectedRpIdHash = await crypto.sha256(utf8Bytes(expect.rpId));
  if (!bytesEqual(authData.rpIdHash, expectedRpIdHash)) return "RP_ID_MISMATCH";
  if (!(authData.flags & WEBAUTHN_FLAG_UP)) return "USER_NOT_PRESENT";
  if (expect.requireUserVerification && !(authData.flags & WEBAUTHN_FLAG_UV)) return "USER_NOT_VERIFIED";
  if (!(authData.flags & WEBAUTHN_FLAG_BE) && authData.flags & WEBAUTHN_FLAG_BS) return "BACKUP_FLAGS_INVALID";
  return null;
}

export interface VerifiedRegistration {
  readonly signCount: number;
  readonly publicKeyCoseBase64Url: string;
  readonly algorithm: number;
  readonly credentialId: string;
}

/** WebAuthn §7.1 registration ceremony checks (attestation statement not trusted). */
export async function verifyRegistrationCredential(
  credential: RegistrationCredentialJSON,
  expect: WebAuthnExpectations,
  crypto: WebAuthnCryptoPort,
): Promise<WebAuthnResult<VerifiedRegistration>> {
  if (credential.type !== "public-key") return fail("MALFORMED");
  const rawId = base64UrlToBytes(credential.rawId);
  const id = base64UrlToBytes(credential.id);
  if (!rawId || !id || !bytesEqual(rawId, id) || rawId.length === 0 || rawId.length > MAX_CREDENTIAL_ID_BYTES) {
    return fail("MALFORMED");
  }
  const clientDataBytes = base64UrlToBytes(credential.response.clientDataJSON);
  const attestationBytes = base64UrlToBytes(credential.response.attestationObject);
  if (!clientDataBytes || !attestationBytes) return fail("MALFORMED");

  const clientFailure = checkClientData(clientDataBytes, "webauthn.create", expect);
  if (clientFailure) return fail(clientFailure);

  let attestation: ReadonlyMap<number | string, CborValue> | null;
  try {
    attestation = asMap(decodeCbor(attestationBytes));
  } catch {
    return fail("MALFORMED");
  }
  const fmt = attestation?.get("fmt");
  const attStmt = asMap(attestation?.get("attStmt") ?? null);
  const authDataBytes = asBytes(attestation?.get("authData") ?? null);
  if (typeof fmt !== "string" || !attStmt || !authDataBytes) return fail("MALFORMED");
  if (fmt === "none" && attStmt.size !== 0) return fail("MALFORMED");

  const authData = parseAuthenticatorData(authDataBytes);
  if (!authData) return fail("MALFORMED");
  const authFailure = await checkAuthData(authData, expect, crypto);
  if (authFailure) return fail(authFailure);
  if (!authData.attested) return fail("MISSING_CREDENTIAL_DATA");
  if (!bytesEqual(authData.attested.credentialId, rawId)) return fail("CREDENTIAL_ID_MISMATCH");
  if (!authData.attested.publicKey) return fail("UNSUPPORTED_ALGORITHM");

  return {
    ok: true,
    value: {
      credentialId: bytesToBase64Url(rawId),
      publicKeyCoseBase64Url: bytesToBase64Url(authData.attested.publicKeyCose),
      algorithm: authData.attested.publicKey.alg,
      signCount: authData.signCount,
    },
  };
}

/**
 * Signature counter rule (WebAuthn §6.1.1): when either value is non-zero the
 * new counter must be strictly greater than the stored one. Authenticators
 * that never implement a counter report 0 every time, which is allowed.
 */
export function isAcceptableSignCount(stored: number, received: number): boolean {
  if (!Number.isInteger(stored) || !Number.isInteger(received) || stored < 0 || received < 0) return false;
  if (stored === 0 && received === 0) return true;
  return received > stored;
}

export interface StoredCredentialForAssertion {
  readonly credentialId: string;
  readonly publicKeyCoseBase64Url: string;
  readonly counter: number;
  /** base64url user handle issued at registration. */
  readonly userHandle: string;
}

export interface VerifiedAssertion {
  readonly credentialId: string;
  readonly newCounter: number;
}

/** WebAuthn §7.2 authentication ceremony checks. */
export async function verifyAuthenticationCredential(
  credential: AuthenticationCredentialJSON,
  stored: StoredCredentialForAssertion,
  expect: WebAuthnExpectations,
  crypto: WebAuthnCryptoPort,
): Promise<WebAuthnResult<VerifiedAssertion>> {
  if (credential.type !== "public-key") return fail("MALFORMED");
  const rawId = base64UrlToBytes(credential.rawId);
  const id = base64UrlToBytes(credential.id);
  if (!rawId || !id || !bytesEqual(rawId, id)) return fail("MALFORMED");
  if (bytesToBase64Url(rawId) !== stored.credentialId) return fail("CREDENTIAL_ID_MISMATCH");

  const clientDataBytes = base64UrlToBytes(credential.response.clientDataJSON);
  const authDataBytes = base64UrlToBytes(credential.response.authenticatorData);
  const signature = base64UrlToBytes(credential.response.signature);
  if (!clientDataBytes || !authDataBytes || !signature || signature.length === 0) return fail("MALFORMED");

  const clientFailure = checkClientData(clientDataBytes, "webauthn.get", expect);
  if (clientFailure) return fail(clientFailure);

  const authData = parseAuthenticatorData(authDataBytes);
  if (!authData) return fail("MALFORMED");
  const authFailure = await checkAuthData(authData, expect, crypto);
  if (authFailure) return fail(authFailure);

  const coseBytes = base64UrlToBytes(stored.publicKeyCoseBase64Url);
  let key: WebAuthnPublicKey | null = null;
  try {
    key = coseBytes ? parseCoseKey(decodeCbor(coseBytes)) : null;
  } catch {
    key = null;
  }
  if (!key) return fail("UNSUPPORTED_ALGORITHM");

  const clientDataHash = await crypto.sha256(clientDataBytes);
  const valid = await crypto.verifySignature(key, concatBytes(authDataBytes, clientDataHash), signature);
  if (!valid) return fail("BAD_SIGNATURE");

  // Checked only after the signature, so unsigned input never decides the outcome.
  if (credential.response.userHandle && credential.response.userHandle !== stored.userHandle) {
    return fail("USER_HANDLE_MISMATCH");
  }

  if (!isAcceptableSignCount(stored.counter, authData.signCount)) return fail("COUNTER_REGRESSION");
  return { ok: true, value: { credentialId: stored.credentialId, newCounter: authData.signCount } };
}
