// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Browser side of Vapor passkeys. Fetches server-issued options, calls the
 * platform WebAuthn API, and sends the credential back as base64url JSON.
 * The server verifies every signature; nothing here is trusted.
 */

interface ApiError { readonly code: string; readonly message: string }
type ApiResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

function toBase64Url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function passkeysSupported(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function" && !!navigator.credentials;
}

async function postJson(path: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok && data["ok"] === true, data };
}

function apiMessage(data: Record<string, unknown>, fallback: string): string {
  const error = data["error"] as ApiError | undefined;
  return error?.message ?? fallback;
}

function ceremonyMessage(error: unknown, fallback: string): string {
  if (error instanceof DOMException && error.name === "NotAllowedError") return "The passkey prompt was closed or timed out.";
  if (error instanceof DOMException && error.name === "InvalidStateError") return "This passkey is already registered.";
  return fallback;
}

interface RegistrationOptionsJSON {
  readonly challenge: string;
  readonly rp: { readonly id: string; readonly name: string };
  readonly user: { readonly id: string; readonly name: string; readonly displayName: string };
  readonly pubKeyCredParams: readonly { readonly type: "public-key"; readonly alg: number }[];
  readonly timeout: number;
  readonly attestation: AttestationConveyancePreference;
  readonly authenticatorSelection: AuthenticatorSelectionCriteria;
  readonly excludeCredentials: readonly { readonly type: "public-key"; readonly id: string }[];
}

interface AuthenticationOptionsJSON {
  readonly challenge: string;
  readonly rpId: string;
  readonly timeout: number;
  readonly userVerification: UserVerificationRequirement;
}

/** Create a passkey for the signed-in account. */
export async function registerPasskey(label: string): Promise<ApiResult<null>> {
  const begin = await postJson("/api/auth/passkey/register/options");
  if (!begin.ok) return { ok: false, message: apiMessage(begin.data, "Could not start passkey setup.") };
  const options = begin.data["options"] as RegistrationOptionsJSON;
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.create({
      publicKey: {
        challenge: fromBase64Url(options.challenge),
        rp: options.rp,
        user: { ...options.user, id: fromBase64Url(options.user.id) },
        pubKeyCredParams: [...options.pubKeyCredParams],
        timeout: options.timeout,
        attestation: options.attestation,
        authenticatorSelection: options.authenticatorSelection,
        excludeCredentials: options.excludeCredentials.map((c) => ({ type: c.type, id: fromBase64Url(c.id) })),
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    return { ok: false, message: ceremonyMessage(error, "Your browser could not create a passkey.") };
  }
  if (!credential) return { ok: false, message: "No passkey was created." };
  const response = credential.response as AuthenticatorAttestationResponse;
  const finish = await postJson("/api/auth/passkey/register", {
    label,
    credential: {
      id: credential.id,
      rawId: toBase64Url(credential.rawId),
      type: credential.type,
      response: {
        clientDataJSON: toBase64Url(response.clientDataJSON),
        attestationObject: toBase64Url(response.attestationObject),
      },
    },
  });
  return finish.ok ? { ok: true, value: null } : { ok: false, message: apiMessage(finish.data, "The passkey could not be saved.") };
}

/** Sign in with any passkey saved for vapor.town. */
export async function signInWithPasskey(): Promise<ApiResult<null>> {
  const begin = await postJson("/api/auth/passkey/authenticate/options");
  if (!begin.ok) return { ok: false, message: apiMessage(begin.data, "Could not start passkey sign-in.") };
  const options = begin.data["options"] as AuthenticationOptionsJSON;
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.get({
      publicKey: {
        challenge: fromBase64Url(options.challenge),
        rpId: options.rpId,
        timeout: options.timeout,
        userVerification: options.userVerification,
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    return { ok: false, message: ceremonyMessage(error, "Your browser could not use a passkey.") };
  }
  if (!credential) return { ok: false, message: "No passkey was chosen." };
  const response = credential.response as AuthenticatorAssertionResponse;
  const finish = await postJson("/api/auth/passkey/verify", {
    credential: {
      id: credential.id,
      rawId: toBase64Url(credential.rawId),
      type: credential.type,
      response: {
        clientDataJSON: toBase64Url(response.clientDataJSON),
        authenticatorData: toBase64Url(response.authenticatorData),
        signature: toBase64Url(response.signature),
        userHandle: response.userHandle ? toBase64Url(response.userHandle) : null,
      },
    },
  });
  return finish.ok ? { ok: true, value: null } : { ok: false, message: apiMessage(finish.data, "Passkey sign-in failed.") };
}
