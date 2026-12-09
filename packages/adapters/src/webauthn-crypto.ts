// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { WebAuthnCryptoPort, WebAuthnPublicKey } from "@vaportown/contracts";

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function buf(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/**
 * Convert a strict ASN.1 DER `ECDSA-Sig-Value` (SEQUENCE { r INTEGER, s INTEGER })
 * into the fixed-width r||s form WebCrypto verifies. Returns null for anything
 * that is not minimal DER with positive integers that fit `size` bytes.
 */
export function ecdsaDerToRaw(der: Uint8Array, size = 32): Uint8Array | null {
  let pos = 0;
  const readLen = (): number | null => {
    if (pos >= der.length) return null;
    const first = der[pos++]!;
    if (first < 0x80) return first;
    if (first !== 0x81 || pos >= der.length) return null; // signatures never need more
    const len = der[pos++]!;
    return len < 0x80 ? null : len; // non-minimal long form
  };
  if (der[pos++] !== 0x30) return null;
  const seqLen = readLen();
  if (seqLen === null || pos + seqLen !== der.length) return null;
  const out = new Uint8Array(size * 2);
  for (let part = 0; part < 2; part++) {
    if (der[pos++] !== 0x02) return null;
    const len = readLen();
    if (len === null || len === 0 || pos + len > der.length) return null;
    let int = der.subarray(pos, pos + len);
    pos += len;
    if (int[0]! & 0x80) return null; // negative
    if (int.length > 1 && int[0] === 0 && !(int[1]! & 0x80)) return null; // non-minimal
    if (int[0] === 0 && int.length > 1) int = int.subarray(1);
    if (int.length > size) return null;
    if (int.every((b) => b === 0)) return null; // r and s must be non-zero
    out.set(int, part * size + (size - int.length));
  }
  return pos === der.length ? out : null;
}

/** WebCrypto implementation of the WebAuthn signature primitives (ES256, RS256). */
export function createWebAuthnCryptoAdapter(subtle: SubtleCrypto = crypto.subtle): WebAuthnCryptoPort {
  return {
    async sha256(data: Uint8Array): Promise<Uint8Array> {
      return new Uint8Array(await subtle.digest("SHA-256", buf(data)));
    },

    async verifySignature(
      key: WebAuthnPublicKey,
      signedData: Uint8Array,
      signature: Uint8Array,
    ): Promise<boolean> {
      try {
        if (key.alg === -7) {
          const raw = ecdsaDerToRaw(signature, 32);
          if (!raw) return false;
          const imported = await subtle.importKey(
            "jwk",
            { kty: "EC", crv: "P-256", x: toBase64Url(key.x), y: toBase64Url(key.y), ext: true },
            { name: "ECDSA", namedCurve: "P-256" },
            false,
            ["verify"],
          );
          return await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, imported, buf(raw), buf(signedData));
        }
        const imported = await subtle.importKey(
          "jwk",
          { kty: "RSA", n: toBase64Url(key.n), e: toBase64Url(key.e), alg: "RS256", ext: true },
          { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
          false,
          ["verify"],
        );
        return await subtle.verify("RSASSA-PKCS1-v1_5", imported, buf(signature), buf(signedData));
      } catch {
        // Invalid points, malformed keys and unsupported parameters never verify.
        return false;
      }
    },
  };
}
