// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
export const keys = (v: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(v).every((k) => allowed.includes(k));
export const number = (v: unknown, maximum: number): v is number =>
  Number.isInteger(v) && Number(v) >= 0 && Number(v) <= maximum;
const hex = /^[a-f0-9]{32}$/;
export function id(v: unknown, prefix: string): v is string {
  return typeof v === "string" && v.length === 34 && v.startsWith(prefix) && hex.test(v.slice(2));
}
export function hostId(v: unknown): v is string {
  return (
    typeof v === "string" &&
    !!v &&
    v.length <= 256 &&
    !/\p{Cc}/u.test(v) &&
    new TextEncoder().encode(v).byteLength <= 256
  );
}
