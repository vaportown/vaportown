// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Session records are stored with their readable fields blank: properties of the pure rule.
import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  SESSION_NEUTRAL_TITLE,
  blankSessionEnvelope,
  blankSessionFacet,
  blankSessionFacets,
  blankStoredSessionEnvelope,
  sessionFacetRowNamespace,
  isSessionRecord,
  isSyncBlobReference,
} from "../../packages/domain/src/index.ts";

const TEXT_FIELDS = ["prompt", "cwd", "project", "headline", "rex_session"];
const NULL_FIELDS = ["rex_window", "rex_block"];
const NAMED = new Set([...TEXT_FIELDS, ...NULL_FIELDS, "attention", "title"]);

function jsonType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

const sha = fc.stringMatching(/^[0-9a-f]{64}$/);
const blobRef = sha.map((sha256) => ({ _vapor_blob: { sha256, bytes: 9000, mime: "application/json" } }));
// Unicode above U+FFFF, control characters and lone surrogates included.
const text = fc.oneof(fc.string({ unit: "binary" }), fc.string({ unit: "grapheme" }), fc.string(),
  fc.constant(SESSION_NEUTRAL_TITLE), fc.string().map((s) => `Session on ${s}`));
const anyValue = fc.oneof(fc.jsonValue(), text, blobRef);
// Objects are built with Object.fromEntries so that a "__proto__" key is an own key, as JSON.parse makes it.
const entries = (keys: fc.Arbitrary<string>, max: number) =>
  fc.array(fc.tuple(keys, anyValue), { maxLength: max }).map((pairs) => pairs);
const protoKeys = fc.constantFrom("__proto__", "constructor", "toString", "hasOwnProperty");
const attention = fc.oneof(
  anyValue,
  fc.tuple(entries(fc.constantFrom("kind", "message", "since_secs"), 3), anyValue)
    .map(([pairs, proto]) => Object.fromEntries([...pairs, ["__proto__", proto]])),
  entries(fc.oneof(fc.string(), protoKeys), 5).map((pairs) => Object.fromEntries(pairs)),
);
const titlePinned = fc.oneof(fc.constant(true), fc.constant(false), fc.constant("true"), fc.constant(1), fc.constant(null));
// An oracle written apart from the implementation.
const PASS = ["vapor.native_session", "vapor.resume", "vapor.lost", "vapor.trigger", "vapor.mission",
  "vapor.routing", "vapor.settings"];
const PHASES = ["checking", "failed", "merging", "merged", "advisory", "abandoned"];
const wholeCount = (v: unknown, max: number) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
function landingKeeps(key: string, v: unknown): boolean {
  switch (key) {
    case "pr": return wholeCount(v, Number.MAX_SAFE_INTEGER);
    case "checks_passed": case "checks_total": return wholeCount(v, 4294967295);
    case "phase": return typeof v === "string" && PHASES.includes(v);
    case "merge": case "merge_refused": return v === true || v === false;
    default: return false;
  }
}
function artKeeps(key: string, v: unknown): boolean {
  if (typeof v !== "string") return false;
  if (key === "icon_sha256") return v.length === 64 && [...v].every((c) => "0123456789abcdef".includes(c));
  if (key === "accent_hex") return (v.length === 7 || v.length === 9) && v[0] === "#" && [...v.slice(1)].every((c) => "0123456789abcdefABCDEF".includes(c));
  if (key === "fallback_glyph") {
    const chars = Array.from(v);
    return chars.length >= 1 && chars.length <= 2 && chars.every((c) => { const p = c.codePointAt(0)!; return p >= 0xa0 && (p < 0xd800 || p > 0xdfff); });
  }
  return false;
}
const blobShaped = (value: unknown): boolean => value !== null && typeof value === "object" && !Array.isArray(value)
  && JSON.stringify(Object.keys(value)) === '["_vapor_blob"]';
function expectedFacet(namespace: string, value: unknown): unknown {
  if (PASS.includes(namespace)) return value;
  if (value === null || typeof value !== "object" || Array.isArray(value) || blobShaped(value)) return {};
  const out: Array<[string, unknown]> = [];
  for (const [k, v] of Object.entries(value)) {
    if (namespace === "vapor.landing" && ["repo", "url", "detail"].includes(k)) out.push([k, ""]);
    else if (namespace === "vapor.landing" && landingKeeps(k, v)) out.push([k, v]);
    else if (namespace === "session-art" && artKeeps(k, v)) out.push([k, v]);
  }
  return Object.fromEntries(out);
}
function expectedFacets(value: unknown): unknown {
  if (blobShaped(value)) return {};
  if (value === null || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([ns, v]) => [ns, expectedFacet(ns, v)]));
}
const facetNamespace = fc.oneof(fc.constantFrom(...PASS, "vapor.landing", "session-art", "vapor.future", "plugin.notes", "lane-notes",
  "__proto__", "constructor", "toString", "valueOf"), fc.string());
const landingValue = fc.oneof(anyValue, fc.constantFrom(...PHASES, "READABLE phase", "Merged"), fc.integer({ min: -3, max: 2 ** 32 + 1 }),
  fc.boolean(), fc.double(), fc.constant(2 ** 53), fc.constant(-0));
const landing = fc.tuple(
  fc.array(fc.tuple(fc.constantFrom("repo", "pr", "url", "phase", "checks_passed", "checks_total", "detail", "merge", "merge_refused",
    "extra", "branch", "__proto__"), landingValue), { maxLength: 10 }),
).map(([pairs]) => Object.fromEntries(pairs));
const artValue = fc.oneof(anyValue, fc.constantFrom("a".repeat(64), "A".repeat(64), "a".repeat(63), "#3a7", "#33aa77", "#33aa77ff", "#33AA7G",
  "\u{f06a9}", "\u{f06a9}\u{f01a8}", "\u{f06a9}\u{f01a8}\u{f04c5}", "ab", "abc", "", "\u0085", "\u00a0", "\u00e9", "\ud800",
  "\u{1F468}\u200D\u{1F469}", "e\u0301", "\u00e9\u0301", "note text"));
const art = fc.array(fc.tuple(fc.constantFrom("icon_sha256", "fallback_glyph", "accent_hex", "note", "glyph", "color", "__proto__"), artValue), { maxLength: 8 })
  .map((pairs) => Object.fromEntries(pairs));
const facetBlobRef = fc.oneof(
  blobRef,
  anyValue.map((inner) => ({ _vapor_blob: inner })),
);
const facetsValue = fc.oneof(
  facetBlobRef,
  fc.array(fc.tuple(facetNamespace, fc.oneof(anyValue, landing, art, facetBlobRef)), { maxLength: 8 })
    .map((pairs) => Object.fromEntries([["__proto__", { text: "p" }], ...pairs])),
  anyValue,
);
const NAMED_KEYS = ["id", "prompt", "title", "cwd", "project", "headline", "rex_session", "rex_window", "rex_block",
  "state", "host_id", "_col_hlcs"];

// Every envelope holds a "__proto__" key, plus any subset of the named keys and other keys.
const envelope = fc.tuple(
  fc.array(fc.tuple(fc.constantFrom(...NAMED_KEYS), anyValue), { maxLength: 14 }),
  fc.option(attention, { nil: undefined }),
  fc.option(titlePinned, { nil: undefined }),
  entries(fc.oneof(fc.string(), protoKeys), 6),
  anyValue,
  fc.option(facetsValue, { nil: undefined }),
).map(([named, att, pin, extra, proto, facets]) => {
  const pairs: Array<[string, unknown]> = [["__proto__", proto], ...extra, ...named];
  if (facets !== undefined) pairs.push(["facets", facets]);
  if (att !== undefined) pairs.push(["attention", att]);
  if (pin !== undefined) pairs.push(["title_pinned", pin]);
  return Object.fromEntries(pairs) as Record<string, unknown>;
});

it("blank session envelope properties: keys, types, blanks, everything else and idempotence", () => {
  fc.assert(fc.property(envelope, (input) => {
    assert.ok(own(input, "__proto__"), "the generator produces a __proto__ key on every run");
    const before = JSON.stringify(input);
    const out = blankSessionEnvelope(input);
    assert.equal(JSON.stringify(input), before, "the input is not modified");
    assert.deepEqual(Object.keys(out), Object.keys(input), "every key kept, in order, none added");
    assert.equal(Object.getPrototypeOf(out), Object.prototype);
    for (const [key, value] of Object.entries(input)) {
      assert.ok(own(out, key), `${key} is an own key`);
      const next = out[key];
      if (key === "facets") {
        assert.equal(JSON.stringify(next), JSON.stringify(expectedFacets(value)), "facets by the allow-list");
        continue;
      }
      if (!NAMED.has(key)) {
        assert.equal(JSON.stringify(next), JSON.stringify(value), `${key} is byte-identical`);
        continue;
      }
      if (NULL_FIELDS.includes(key)) {
        assert.equal(next, null);
      } else if (TEXT_FIELDS.includes(key)) {
        // A blob reference stands for a string; any other value keeps its JSON type.
        assert.equal(jsonType(next), isSyncBlobReference(value) ? "string" : jsonType(value));
        assert.ok(["", 0, false, null].includes(next as never) || JSON.stringify(next) === "[]" || JSON.stringify(next) === "{}");
      } else if (key === "title") {
        if (input["title_pinned"] === true) {
          assert.equal(JSON.stringify(next), JSON.stringify(value), "a pinned title is the person's");
        } else if (typeof value === "string" || isSyncBlobReference(value)) {
          assert.equal(next, SESSION_NEUTRAL_TITLE, "every unpinned title is the same constant");
        } else {
          assert.equal(jsonType(next), jsonType(value));
        }
      } else if (key === "attention") {
        if (isSyncBlobReference(value)) {
          assert.equal(next, null);
        } else if (value !== null && typeof value === "object" && !Array.isArray(value)) {
          const att = value as Record<string, unknown>;
          const nextAtt = next as Record<string, unknown>;
          assert.deepEqual(Object.keys(nextAtt), Object.keys(att));
          for (const [k, v] of Object.entries(att)) {
            if (k === "message") assert.equal(jsonType(nextAtt[k]), isSyncBlobReference(v) ? "string" : jsonType(v));
            else assert.equal(JSON.stringify(nextAtt[k]), JSON.stringify(v), `attention.${k} kept`);
          }
        } else {
          assert.equal(jsonType(next), jsonType(value));
        }
      }
    }
    // The stored JSON is what JSON.parse of the input's bytes would give after blanking.
    assert.equal(JSON.stringify(blankSessionEnvelope(JSON.parse(before) as Record<string, unknown>)), JSON.stringify(out));
    assert.equal(JSON.stringify(blankSessionEnvelope(out)), JSON.stringify(out), "applying it twice equals applying it once");
  }), { numRuns: 600 });
});

it("a title that is the constant, or only starts with \"Session on \", is stored as the constant and stays it", () => {
  fc.assert(fc.property(fc.string(), (rest) => {
    for (const title of [SESSION_NEUTRAL_TITLE, `Session on ${rest}`, `Session on payroll export ${rest}`]) {
      const once = blankSessionEnvelope({ title });
      assert.deepEqual(once, { title: SESSION_NEUTRAL_TITLE });
      assert.deepEqual(blankSessionEnvelope(once), once);
    }
  }), { numRuns: 200 });
});

it("no readable text placed in the named fields survives", () => {
  const marker = fc.string({ unit: "binary", minLength: 1 }).map((s) => `readable-${s}`);
  fc.assert(fc.property(marker, fc.boolean(), (secret, pinned) => {
    const input = {
      id: "s-1", prompt: secret, title: secret, cwd: secret, project: secret, headline: secret,
      rex_session: secret, rex_window: secret, rex_block: secret, title_pinned: pinned,
      attention: { kind: "question", message: secret, since_secs: 5 }, state: "working",
    };
    const stored = JSON.stringify(blankSessionEnvelope(input));
    const survivors = stored.split(JSON.stringify(secret).slice(1, -1)).length - 1;
    assert.equal(survivors, pinned ? 1 : 0, "only a pinned title keeps its text");
  }), { numRuns: 300 });
});

it("applies only to session records", () => {
  assert.equal(isSessionRecord({ namespace: "core", table: "core_tasks" }), true);
  assert.equal(isSessionRecord({ namespace: "core", table: "core_record_facets" }), false);
  assert.equal(isSessionRecord({ namespace: "core", table: "tasks" }), false);
  assert.equal(isSessionRecord({ namespace: "plugin:forum", table: "core_tasks" }), false);
  assert.equal(isSessionRecord({ namespace: "plugin:forum", table: "tasks" }), false);
});

it("each allow-listed facet namespace is stored as sent", () => {
  for (const namespace of PASS) {
    fc.assert(fc.property(fc.oneof(anyValue, landing), (value) => {
      assert.equal(blankSessionFacet(namespace, value), value);
      const bag = Object.fromEntries([[namespace, value]]);
      assert.equal(JSON.stringify(blankSessionFacets(bag)), JSON.stringify(bag), namespace);
    }), { numRuns: 60 });
  }
});

it("the landing facet keeps only its typed fields; repository, URL and detail are blank; absent keys stay absent", () => {
  fc.assert(fc.property(landing, (value) => {
    const out = blankSessionFacet("vapor.landing", value) as Record<string, unknown>;
    assert.equal(JSON.stringify(out), JSON.stringify(expectedFacet("vapor.landing", value)));
    for (const key of Object.keys(out)) assert.ok(Object.prototype.hasOwnProperty.call(value, key), "nothing is added");
  }), { numRuns: 500 });
  const full = { repo: "acme/ledger", pr: 42, url: "https://example.test/acme/ledger/pull/42", phase: "checking",
    checks_passed: 3, checks_total: 5, detail: "Waiting on the billing suite", merge: true, merge_refused: false };
  assert.deepEqual(blankSessionFacet("vapor.landing", full), { ...full, repo: "", url: "", detail: "" });
  assert.deepEqual(blankSessionFacet("vapor.landing", { pr: 7, phase: "merged" }), { pr: 7, phase: "merged" });
  assert.deepEqual(blankSessionFacet("vapor.landing", { extra: "READABLE", pr: "READABLE-pr", phase: "READABLE phase", repo: "acme/ledger" }), { repo: "" },
    "an unknown field and wrongly typed known fields are dropped");
  assert.deepEqual(blankSessionFacet("vapor.landing", { pr: 1.5, checks_passed: -1, checks_total: 2 ** 32, merge: "true", merge_refused: 0, phase: "Merged" }), {});
  assert.deepEqual(blankSessionFacet("vapor.landing", { repo: { owner: "acme" }, url: ["u"], detail: 7 }), { repo: "", url: "", detail: "" });
  assert.deepEqual(blankSessionFacet("vapor.landing", "acme/ledger#42"), {}, "a landing value that is not an object holds no fields to keep");
});

it("session art keeps only its icon digest, fallback glyph and accent colour", () => {
  fc.assert(fc.property(art, (value) => {
    assert.equal(JSON.stringify(blankSessionFacet("session-art", value)), JSON.stringify(expectedFacet("session-art", value)));
  }), { numRuns: 500 });
  const good = { icon_sha256: "0".repeat(64), fallback_glyph: "\u{f06a9}", accent_hex: "#e85d2a" };
  assert.deepEqual(blankSessionFacet("session-art", { ...good, note: "READABLE", glyph: "leaf" }), good);
  assert.deepEqual(blankSessionFacet("session-art", { icon_sha256: "0".repeat(63), fallback_glyph: "READABLE", accent_hex: "red" }), {});
  assert.deepEqual(blankSessionFacet("session-art", { note: REF }), {}, "an upload referenced from a dropped key is dropped with it");
  assert.deepEqual(blankSessionFacet("session-art", REF), {});
});

it("an unknown, later or plugin namespace is stored as an empty object with its key kept", () => {
  fc.assert(fc.property(fc.string().filter((ns) => !PASS.includes(ns) && ns !== "vapor.landing" && ns !== "session-art"), anyValue, (namespace, value) => {
    const bag = Object.fromEntries([[namespace, value], ["vapor.mission", { id: "m" }]]);
    const out = blankSessionFacets(bag) as Record<string, unknown>;
    assert.deepEqual(Object.keys(out), Object.keys(bag));
    assert.deepEqual(out[namespace], {});
    assert.deepEqual(out["vapor.mission"], { id: "m" });
  }), { numRuns: 300 });
  for (const namespace of ["vapor.future", "acme-plugin", "plugin:notes", "lane-notes"]) {
    assert.deepEqual(blankSessionFacet(namespace, { text: "readable" }), {});
  }
});

it("prototype-style namespace names are ordinary keys and pollute nothing", () => {
  const raw = '{"__proto__":{"polluted":"yes","text":"readable"},"constructor":{"text":"readable"},"hasOwnProperty":"readable","session-art":{"icon_sha256":"' + "0".repeat(64) + '"}}';
  const bag = JSON.parse(raw) as Record<string, unknown>;
  const out = blankSessionFacets(bag) as Record<string, unknown>;
  assert.equal(JSON.stringify(out), '{"__proto__":{},"constructor":{},"hasOwnProperty":{},"session-art":{"icon_sha256":"' + "0".repeat(64) + '"}}');
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(({} as Record<string, unknown>)["polluted"], undefined);
  const envelope = JSON.parse(`{"title":"t","facets":${raw}}`) as Record<string, unknown>;
  assert.equal(JSON.stringify(blankSessionEnvelope(envelope)["facets"]), JSON.stringify(out));
  assert.equal(({} as Record<string, unknown>)["polluted"], undefined);
});

it("a facets value that is not an object is stored as an empty bag; an absent bag stays absent", () => {
  for (const value of [null, "readable", 7, true, [{ text: "readable" }]]) {
    assert.equal(JSON.stringify(blankSessionEnvelope({ facets: value })["facets"]), "{}");
  }
  assert.equal(Object.prototype.hasOwnProperty.call(blankSessionEnvelope({ title: "t" }), "facets"), false);
});

it("session facet rows are blanked by namespace; other kinds and tables are not touched", () => {
  const row = (pk: string, table = "core_record_facets", namespace = "core") => ({ namespace, table, pk });
  const value = { repo: "acme/ledger", pr: 4, url: "u", detail: "d", phase: "checking" };
  assert.equal(sessionFacetRowNamespace(row(JSON.stringify(["session", "t-1", "vapor.landing"]))), "vapor.landing");
  assert.deepEqual(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "vapor.landing"])), { value }),
    { value: { ...value, repo: "", url: "", detail: "" } });
  assert.deepEqual(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "plugin-notes"])), { value }), { value: {} });
  assert.deepEqual(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "vapor.mission"])), { value }), { value });
  assert.deepEqual(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "__proto__"])), { value }), { value: {} });
  assert.deepEqual(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "plugin-notes"])), { other: 1 }), { other: 1 }, "no value key, nothing added");
  for (const pk of [JSON.stringify(["account", "a-1", "plugin-notes"]), JSON.stringify(["project", "0".repeat(64), "x"]),
    JSON.stringify(["forum_post", "p", "x"]), "not json", JSON.stringify(["session", "t-1"]), JSON.stringify(["session", 1, "x"]),
    JSON.stringify({ 0: "session" })]) {
    assert.equal(blankStoredSessionEnvelope(row(pk), { value }), null, pk);
  }
  assert.equal(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "x"]), "core_plugins"), { value }), null);
  assert.equal(blankStoredSessionEnvelope(row(JSON.stringify(["session", "t-1", "x"]), "core_record_facets", "plugin:forum"), { value }), null);
});

const SHA = "a".repeat(64);
const REF = { _vapor_blob: { sha256: SHA, bytes: 9000, mime: "application/json" } };

it("a facets bag carried as an upload reference is stored as an empty bag, never as a broken reference", () => {
  assert.deepEqual(blankSessionFacets(REF), {});
  assert.deepEqual(blankSessionEnvelope({ title: "t", facets: REF })["facets"], {});
  assert.deepEqual(blankSessionFacets({ _vapor_blob: {} }), {});
  // A bag holding an upload-reference key beside a namespace is an ordinary bag.
  assert.deepEqual(blankSessionFacets({ _vapor_blob: REF._vapor_blob, "vapor.mission": { id: "m" } }), { _vapor_blob: {}, "vapor.mission": { id: "m" } });
  fc.assert(fc.property(facetBlobRef, (ref) => {
    const out = JSON.stringify(blankSessionEnvelope({ facets: ref })["facets"]);
    assert.equal(out, "{}");
  }), { numRuns: 200 });
});

it("a facets bag at exactly 8 KiB inline is blanked by namespace", () => {
  const head = { "vapor.mission": { id: "m-1" }, "lane-notes": { text: "" } };
  const pad = 8192 - JSON.stringify(head).length;
  const bag = { "vapor.mission": { id: "m-1" }, "lane-notes": { text: "x".repeat(pad) } };
  assert.equal(new TextEncoder().encode(JSON.stringify(bag)).length, 8192);
  assert.deepEqual(blankSessionFacets(bag), { "vapor.mission": { id: "m-1" }, "lane-notes": {} });
});

it("facet values carried as upload references: landing, session art and unlisted become {}, a pass-whole one passes as sent", () => {
  assert.deepEqual(blankSessionFacet("vapor.landing", REF), {});
  assert.deepEqual(blankSessionFacet("lane-notes", REF), {});
  assert.deepEqual(blankSessionFacet("vapor.future", REF), {});
  for (const namespace of PASS) assert.equal(blankSessionFacet(namespace, REF), REF, namespace);
  const row = (ns: string) => ({ namespace: "core", table: "core_record_facets", pk: JSON.stringify(["session", "t-1", ns]) });
  assert.deepEqual(blankStoredSessionEnvelope(row("vapor.landing"), { value: REF }), { value: {} });
  assert.deepEqual(blankStoredSessionEnvelope(row("plugin-notes"), { value: REF }), { value: {} });
  assert.deepEqual(blankStoredSessionEnvelope(row("session-art"), { value: REF }), { value: {} }, "session art keeps typed fields only");
  assert.deepEqual(blankStoredSessionEnvelope(row("vapor.mission"), { value: REF }), { value: REF });
});
