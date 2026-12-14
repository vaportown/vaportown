// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// spec[impl app.definition.portable+2]
// Every app reads the items the host supplies. The installation owns the source and access.
export const APP_FIELDS = ["note", "url", "date", "tag", "author"] as const;
export const APP_LAYOUTS = ["list", "cards", "date", "tag", "author"] as const;
export const APP_PROPERTIES = ["name", "itemLabel", "layout", "fields"] as const;
export const MAX_APP_BYTES = 8192;
export const MAX_APP_VERSION = 2147483647;
export type AppField = (typeof APP_FIELDS)[number];
export type AppLayout = (typeof APP_LAYOUTS)[number];
export type AppProperty = (typeof APP_PROPERTIES)[number];

export interface AppDefinition {
  readonly format: "vapor-app-v1";
  readonly id: string;
  readonly version: number;
  readonly name: string;
  readonly itemLabel: string;
  readonly query: "items.list";
  readonly layout: AppLayout;
  readonly fields: readonly AppField[];
}

export type AppEdits = Partial<Pick<AppDefinition, AppProperty>>;

export interface AppRelease {
  readonly format: "vapor-app-release-v1";
  readonly publisher: string;
  readonly definition: AppDefinition;
  readonly reusable: boolean;
  readonly digest: string;
  readonly signature: string;
}

export interface AppReference {
  readonly publisher: string;
  readonly id: string;
  readonly version: number;
  readonly digest: string;
}

export interface AppProposal {
  readonly format: "vapor-app-proposal-v1";
  readonly contributor: string;
  readonly base: AppReference;
  readonly edits: AppEdits;
  readonly digest: string;
  readonly signature: string;
}

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new TypeError(message);
}

function object(value: unknown, keys: readonly string[], partial = false): asserts value is Record<string, unknown> {
  requireValue(value !== null && typeof value === "object" && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)), "Expected an app object.");
  const actual = Reflect.ownKeys(value);
  requireValue((partial || actual.length === keys.length) && actual.every(key => {
    const prop = Object.getOwnPropertyDescriptor(value, key);
    return typeof key === "string" && keys.includes(key) && prop?.enumerable && "value" in prop;
  }), "Unexpected or missing app property.");
}

function member<T extends string>(value: unknown, allowed: readonly T[], message: string): T {
  requireValue(typeof value === "string" && allowed.includes(value as T), message);
  return value as T;
}

function label(value: unknown, limit: number): string {
  requireValue(typeof value === "string" && value.length > 0 && value.length <= limit * 2 &&
    [...value].length <= limit && value.trim() === value &&
    !/[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u.test(value),
  "Invalid app label.");
  return value;
}

function fields(value: unknown): readonly AppField[] {
  requireValue(Array.isArray(value) && value.length <= APP_FIELDS.length &&
    Reflect.ownKeys(value).length === value.length + 1, "Expected a list of app fields.");
  const result: AppField[] = [];
  for (let i = 0; i < value.length; i++) {
    const prop = Object.getOwnPropertyDescriptor(value, i);
    requireValue(prop?.enumerable && "value" in prop, "Missing app field.");
    const item = member(prop.value, APP_FIELDS, "Unknown app field.");
    requireValue(!result.includes(item), "Duplicate app field.");
    result.push(item);
  }
  return Object.freeze(result);
}

function appId(value: unknown): string {
  requireValue(typeof value === "string" && /^[a-z][a-z0-9-]{0,63}$/.test(value), "Invalid app ID.");
  return value;
}

function version(value: unknown): number {
  requireValue(typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_APP_VERSION,
    "Invalid app version.");
  return value;
}

function hex32(value: unknown): string {
  requireValue(typeof value === "string" && /^[a-f0-9]{64}$/.test(value), "Invalid app key or digest.");
  return value;
}

function signature(value: unknown): string {
  requireValue(typeof value === "string" && /^[a-f0-9]{128}$/.test(value), "Invalid app signature.");
  return value;
}

// spec[impl app.share.definition]
// Copy declared inputs in wire order. Personal bindings and other unknown data fail the whole review.
const definitionKeys = ["format", "id", "version", "name", "itemLabel", "query", "layout", "fields"];
export function validateAppDefinition(value: unknown): AppDefinition {
  object(value, definitionKeys);
  requireValue(value.format === "vapor-app-v1" && value.query === "items.list", "Unsupported app format or query.");
  return Object.freeze({
    format: value.format, id: appId(value.id), version: version(value.version), name: label(value.name, 80),
    itemLabel: label(value.itemLabel, 40), query: value.query,
    layout: member(value.layout, APP_LAYOUTS, "Unknown app layout."), fields: fields(value.fields),
  });
}

export function validateAppEdits(value: unknown): AppEdits {
  object(value, APP_PROPERTIES, true);
  return Object.freeze({
    ...(Object.hasOwn(value, "name") && { name: label(value.name, 80) }),
    ...(Object.hasOwn(value, "itemLabel") && { itemLabel: label(value.itemLabel, 40) }),
    ...(Object.hasOwn(value, "layout") && { layout: member(value.layout, APP_LAYOUTS, "Unknown app layout.") }),
    ...(Object.hasOwn(value, "fields") && { fields: fields(value.fields) }),
  });
}

function read(raw: string): unknown {
  requireValue(typeof raw === "string" && raw.length <= MAX_APP_BYTES &&
    new TextEncoder().encode(raw).length <= MAX_APP_BYTES, "App files must fit in 8 KiB.");
  try {
    return JSON.parse(raw);
  } catch {
    throw new TypeError("Invalid app JSON.");
  }
}

export function parseAppDefinition(raw: string): AppDefinition {
  const definition = validateAppDefinition(read(raw));
  // The definition has one object and one integer. Count every key, including escaped
  // duplicates that JSON.parse collapses. Reject a fractional or rounded version token.
  let quoted = false;
  let keys = 0;
  const number: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]!;
    if (quoted && c === "\\") i++; // JSON.parse already verified the escape.
    else if (c === '"') quoted = !quoted;
    else if (!quoted && c === ":") keys++;
    else if (!quoted && !"{}[], \n\r\t".includes(c)) number.push(c);
  }
  requireValue(keys === definitionKeys.length && number.join("") === String(definition.version),
    "Ambiguous app source.");
  return definition;
}

function releaseContent(publisher: unknown, definition: unknown, reusable: unknown) {
  requireValue(typeof reusable === "boolean", "Missing app reuse choice.");
  return {
    format: "vapor-app-release-v1" as const, publisher: hex32(publisher),
    definition: validateAppDefinition(definition), reusable,
  };
}

function proposalContent(contributor: unknown, base: unknown, changes: unknown) {
  object(base, ["publisher", "id", "version", "digest"]);
  const edits = validateAppEdits(changes);
  requireValue(Object.keys(edits).length > 0, "Select an edit to propose.");
  return {
    format: "vapor-app-proposal-v1" as const, contributor: hex32(contributor),
    base: Object.freeze({ publisher: hex32(base.publisher), id: appId(base.id),
      version: version(base.version), digest: hex32(base.digest) }),
    edits,
  };
}

export function appReleaseReference(release: AppRelease): AppReference {
  return Object.freeze({ publisher: release.publisher, id: release.definition.id,
    version: release.definition.version, digest: release.digest });
}

// spec[impl app.revision.signed+3]
// Hash and sign exactly these UTF-8 bytes, including the format that separates releases from proposals.
export function appReleasePayload(publisher: string, definition: AppDefinition, reusable: boolean): string {
  return JSON.stringify(releaseContent(publisher, definition, reusable));
}

export function appProposalPayload(contributor: string, base: AppReference, edits: AppEdits): string {
  return JSON.stringify(proposalContent(contributor, base, edits));
}

/** Check the signed file's syntax. Verify the signature and digest before presenting the release. */
export function decodeAppRelease(raw: string): AppRelease {
  const v = read(raw);
  object(v, ["format", "publisher", "definition", "reusable", "digest", "signature"]);
  const release = Object.freeze({ ...releaseContent(v.publisher, v.definition, v.reusable),
    digest: hex32(v.digest), signature: signature(v.signature) });
  requireValue(JSON.stringify(release) === raw, "Expected a canonical app release.");
  return release;
}

/** Check the signed file's syntax. Verify the signature, digest, and base before applying edits. */
export function decodeAppProposal(raw: string): AppProposal {
  const v = read(raw);
  object(v, ["format", "contributor", "base", "edits", "digest", "signature"]);
  const proposal = Object.freeze({ ...proposalContent(v.contributor, v.base, v.edits),
    digest: hex32(v.digest), signature: signature(v.signature) });
  requireValue(JSON.stringify(proposal) === raw, "Expected a canonical app proposal.");
  return proposal;
}
