// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Session records are stored with their readable fields blank: properties of the pure rule.
import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  SESSION_NEUTRAL_TITLE,
  blankSessionEnvelope,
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
const NAMED_KEYS = ["id", "prompt", "title", "cwd", "project", "headline", "rex_session", "rex_window", "rex_block",
  "state", "facets", "host_id", "_col_hlcs"];

// Every envelope holds a "__proto__" key, plus any subset of the named keys and other keys.
const envelope = fc.tuple(
  fc.array(fc.tuple(fc.constantFrom(...NAMED_KEYS), anyValue), { maxLength: 14 }),
  fc.option(attention, { nil: undefined }),
  fc.option(titlePinned, { nil: undefined }),
  entries(fc.oneof(fc.string(), protoKeys), 6),
  anyValue,
).map(([named, att, pin, extra, proto]) => {
  const pairs: Array<[string, unknown]> = [["__proto__", proto], ...extra, ...named];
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
