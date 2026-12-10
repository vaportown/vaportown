// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { createWebAuthnCryptoAdapter, ecdsaDerToRaw } from "@vaportown/adapters";
import {
  CborError,
  base64UrlToBytes,
  bytesToBase64Url,
  decodeCbor,
  isAcceptableSignCount,
  parseAuthenticatorData,
  parseAuthenticationCredentialJSON,
  verifyAuthenticationCredential,
} from "@vaportown/domain";
import { createSoftwareAuthenticator, encodeCbor, rawToDer } from "../support/webauthn-authenticator.ts";

it("base64url round-trips every byte string and rejects non-canonical text", () => {
  fc.assert(fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
    const text = bytesToBase64Url(bytes);
    assert.equal(text, Buffer.from(bytes).toString("base64url"));
    assert.deepEqual(base64UrlToBytes(text), bytes);
  }), { numRuns: 300 });
  fc.assert(fc.property(fc.string(), (text) => {
    const decoded = base64UrlToBytes(text);
    if (decoded) assert.equal(bytesToBase64Url(decoded), text);
  }), { numRuns: 300 });
});

const cborValue = fc.letrec((tie) => ({
  value: fc.oneof(
    { depthSize: "small" },
    fc.integer({ min: -2_000_000_000, max: 2_000_000_000 }),
    fc.string({ maxLength: 20 }),
    fc.uint8Array({ maxLength: 40 }),
    fc.boolean(),
    fc.constant(null),
    fc.array(tie("value"), { maxLength: 4 }),
    fc.uniqueArray(fc.tuple(fc.oneof(fc.integer({ min: -100, max: 100 }), fc.string({ maxLength: 6 })), tie("value")), { maxLength: 4, selector: ([k]) => k })
      .map((entries) => new Map(entries)),
  ),
})).value;

it("CBOR decoding inverts encoding and fails closed on arbitrary bytes", () => {
  fc.assert(fc.property(cborValue, (value) => {
    assert.deepEqual(decodeCbor(encodeCbor(value as never)), value);
  }), { numRuns: 300 });
  fc.assert(fc.property(fc.uint8Array({ maxLength: 200 }), (bytes) => {
    try { decodeCbor(bytes); } catch (error) { assert.ok(error instanceof CborError, String(error)); }
    // Authenticator data parsing never throws: it returns a parse or null.
    parseAuthenticatorData(bytes);
  }), { numRuns: 500 });
});

it("DER ECDSA signatures convert to fixed-width r||s and junk is rejected", () => {
  const scalar = fc.uint8Array({ minLength: 32, maxLength: 32 }).filter((b) => b.some((x) => x !== 0));
  fc.assert(fc.property(scalar, scalar, (r, s) => {
    const raw = Uint8Array.from([...r, ...s]);
    assert.deepEqual(ecdsaDerToRaw(rawToDer(raw)), raw);
  }), { numRuns: 300 });
  fc.assert(fc.property(fc.uint8Array({ maxLength: 80 }), (bytes) => {
    const out = ecdsaDerToRaw(bytes);
    assert.ok(out === null || out.length === 64);
  }), { numRuns: 500 });
});

it("the signature counter rule matches WebAuthn §6.1.1", () => {
  fc.assert(fc.property(fc.nat(2 ** 32 - 1), fc.nat(2 ** 32 - 1), (stored, received) => {
    assert.equal(isAcceptableSignCount(stored, received), (stored === 0 && received === 0) || received > stored);
  }), { numRuns: 500 });
});

it("any single-bit change to a signed assertion is rejected", async () => {
  const auth = await createSoftwareAuthenticator();
  const crypto = createWebAuthnCryptoAdapter();
  const challenge = bytesToBase64Url(new Uint8Array(32).fill(7));
  const options = { challenge, rpId: "vapor.town" };
  await auth.register({ challenge, rp: { id: "vapor.town" }, user: { id: "dXNlcg" } }, "https://vapor.town");
  const genuine = parseAuthenticationCredentialJSON(await auth.authenticate(options, "https://vapor.town", { signCount: 1 }))!;
  const stored = {
    credentialId: auth.credentialId,
    publicKeyCoseBase64Url: bytesToBase64Url(await auth.coseKey()),
    counter: 0,
    userHandle: "dXNlcg",
  };
  const expect = { challenge, origin: "https://vapor.town", rpId: "vapor.town", requireUserVerification: true };
  assert.equal((await verifyAuthenticationCredential(genuine, stored, expect, crypto)).ok, true);
  const field = fc.constantFrom("clientDataJSON", "authenticatorData", "signature") ;
  await fc.assert(fc.asyncProperty(field, fc.nat(), fc.integer({ min: 0, max: 7 }), async (name, index, bit) => {
    const bytes = base64UrlToBytes(genuine.response[name])!;
    const mutated = Uint8Array.from(bytes);
    mutated[index % mutated.length]! ^= 1 << bit;
    const forged = { ...genuine, response: { ...genuine.response, [name]: bytesToBase64Url(mutated) } };
    assert.equal((await verifyAuthenticationCredential(forged, stored, expect, crypto)).ok, false);
  }), { numRuns: 120 });
});
