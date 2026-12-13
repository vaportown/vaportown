// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  type SpaceCommand, type SpaceDetail, type SpaceReceipt, type SpaceReview,
  type SpacesIndex, spaceId, spaceRecipient,
} from "@vaportown/contracts";
import { sha256Text } from "../lib/portable-app";
import { loadLibrary, type Library } from "./library";

export type Address = {
  kind: "local" | "space"; id: string; post?: string; revision?: number;
};
// spec[impl shared-space.post.address]
export function readAddress(hash: string): Address | null {
  const [kind, id, post, revision, ...extra] = hash.slice(1).split("/");
  if ((kind !== "local" && kind !== "space") || !spaceId(id) || extra.length ||
    (post !== undefined && !spaceId(post)) ||
    (revision !== undefined && (!/^[1-9]\d{0,14}$/.test(revision) || !post))) return null;
  return { kind, id, ...(post ? { post } : {}), ...(revision ? { revision: Number(revision) } : {}) };
}

export function address(kind: Address["kind"], id: string, post?: string, revision?: number): string {
  return "#" + [kind, id, post, revision].filter(v => v !== undefined).join("/");
}

export function review(detail: SpaceDetail): SpaceReview {
  return { spaceId: detail.id, generation: detail.generation, audience: detail.audience, reviewedAtMs: detail.nowMs };
}

type WithoutIdentity<T> = T extends SpaceCommand ? Omit<T, "code" | "requestId"> : never;
export type Action = WithoutIdentity<SpaceCommand>;

export type Cloud =
  | { status: "loading" | "off" | "guest" | "offline" }
  | { status: "ready"; index: SpacesIndex; profile: string; shelf: Library; detail: SpaceDetail | null };

const options: RequestInit = { mode: "same-origin", credentials: "same-origin", cache: "no-store", redirect: "error" };
const endpoint = "/api/spaces";

function readSpace(id: string, code: string, signal: AbortSignal) {
  return fetch(endpoint, {
    ...options, signal, headers: { "X-Vapor-Space": id, "X-Vapor-Space-Reader": code },
  });
}

export async function currentAudience(id: string, code: string): Promise<SpaceDetail> {
  const page = await readSpace(id, code, AbortSignal.timeout(15_000));
  if (!page.ok) throw new Error("Could not check the audience. Check your access and try again.");
  const detail: SpaceDetail = await page.json();
  if (detail.id !== id || detail.archived) throw new Error("This space is unavailable.");
  return detail;
}

export async function getIndex(signal: AbortSignal, selected: string | null): Promise<Cloud> {
  const res = await fetch(endpoint, { ...options, signal });
  if (res.status === 404) return { status: "off" };
  if (res.status === 401) return { status: "guest" };
  if (!res.ok) throw new Error("Could not reach Spaces.");
  const index: SpacesIndex = await res.json();
  if (!spaceRecipient(index.code)) throw new Error("Sign in again.");
  const profile = "person:" + await sha256Text(index.code);
  const shelf = await loadLibrary(profile);
  let detail: SpaceDetail | null = null;
  if (selected && index.spaces.some(s => s.id === selected)) {
    const page = await readSpace(selected, index.code, signal);
    if (page.ok) {
      detail = await page.json();
      if (detail?.id !== selected) throw new Error("Wrong space.");
    } else if (page.status === 401) return { status: "guest" };
    else if (page.status !== 404) throw new Error("Could not open the space.");
  }
  return { status: "ready", profile, index, shelf, detail };
}

export class LostReply extends Error {
  constructor(readonly command: SpaceCommand) {
    super("The reply was interrupted. Retry this same request to check what happened.");
  }
}

export async function submit(command: SpaceCommand): Promise<SpaceReceipt> {
  const body = JSON.stringify(command);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      ...options, method: "POST", body, headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      const result: SpaceReceipt = await response.json();
      if (!result.ok || !spaceId(result.spaceId)) throw new LostReply(command);
      return result;
    }
  } catch {
    throw new LostReply(command);
  }
  switch (response.status) {
    case 400: throw new Error("Check the length, date, and link. Review every field before sending.");
    case 401: case 403: case 404: throw new Error("Access changed. Refresh Spaces to check your sign-in.");
    case 409: throw new Error("The post, audience, or preview changed. Review the latest details before sending.");
    case 429: throw new Error("A space or request limit was reached. Check the space, or try later.");
    default: throw new LostReply(command);
  }
}
