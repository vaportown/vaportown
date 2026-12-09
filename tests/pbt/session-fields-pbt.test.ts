// Session records are stored with their readable fields blank: properties of the pure rule.
import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  SESSION_TITLE_FALLBACK,
  SESSION_TITLE_PREFIX,
  blankSessionEnvelope,
  isSessionRecordUpsert,
  sessionFieldBlobHashes,
  syncBlobReferenceHash,
} from "../../packages/domain/src/index.ts";

const TEXT_FIELDS = ["prompt", "cwd", "project", "headline", "rex_session"];
const NULL_FIELDS = ["rex_window", "rex_block"];
const NAMED = new Set([...TEXT_FIELDS, ...NULL_FIELDS, "attention", "title"]);

function jsonType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

const sha = fc.stringMatching(/^[0-9a-f]{64}$/);
const blobRef = sha.map((sha256) => ({ _vapor_blob: { sha256, bytes: 9000, mime: "application/json" } }));
// Unicode above U+FFFF, control characters and lone surrogates included.
const text = fc.oneof(fc.string({ unit: "binary" }), fc.string({ unit: "grapheme" }), fc.string());
const anyValue = fc.oneof(fc.jsonValue(), text, blobRef);
const attention = fc.oneof(
  anyValue,
  fc.record({ kind: anyValue, message: anyValue, since_secs: anyValue }, { requiredKeys: [] }),
  fc.dictionary(fc.string(), anyValue),
);
const titlePinned = fc.oneof(fc.constant(true), fc.constant(false), fc.constant("true"), fc.constant(1), fc.constant(null));
const hostName = fc.oneof(fc.constant(null), fc.constant(undefined), text, fc.constant("Studio Mac"));

const envelope = fc.tuple(
  fc.record({
    id: anyValue, prompt: anyValue, title: anyValue, cwd: anyValue, project: anyValue, headline: anyValue,
    rex_session: anyValue, rex_window: anyValue, rex_block: anyValue, attention, title_pinned: titlePinned,
    state: anyValue, facets: anyValue, host_id: anyValue, _col_hlcs: anyValue,
  }, { requiredKeys: [] }),
  fc.dictionary(fc.string(), anyValue, { maxKeys: 6 }),
).map(([named, extra]) => ({ ...extra, ...named }) as Record<string, unknown>);

it("blank session envelope properties: keys, types, blanks, everything else and idempotence", () => {
  fc.assert(fc.property(envelope, hostName, (input, name) => {
    const before = JSON.stringify(input);
    const out = blankSessionEnvelope(input, name);
    assert.equal(JSON.stringify(input), before, "the input is not modified");
    assert.deepEqual(Object.keys(out), Object.keys(input), "every key kept, in order, none added");
    for (const [key, value] of Object.entries(input)) {
      const next = out[key];
      if (!NAMED.has(key)) {
        assert.equal(JSON.stringify(next), JSON.stringify(value), `${key} is byte-identical`);
        continue;
      }
      if (NULL_FIELDS.includes(key)) {
        assert.equal(next, null);
      } else if (TEXT_FIELDS.includes(key)) {
        // A blob reference stands for a string; any other value keeps its JSON type.
        assert.equal(jsonType(next), syncBlobReferenceHash(value) ? "string" : jsonType(value));
        assert.ok(["", 0, false, null].includes(next as never) || JSON.stringify(next) === "[]" || JSON.stringify(next) === "{}");
      } else if (key === "title") {
        if (input["title_pinned"] === true) {
          assert.equal(JSON.stringify(next), JSON.stringify(value), "a pinned title is the person's");
        } else if (typeof value === "string" || syncBlobReferenceHash(value)) {
          assert.equal(typeof next, "string");
          assert.ok((next as string).startsWith(SESSION_TITLE_PREFIX));
          if (typeof value === "string" && value.startsWith(SESSION_TITLE_PREFIX)) assert.equal(next, value);
          else if (typeof name !== "string" || !name.trim() || name.trim().length > 128 || /\p{Cc}/u.test(name)) {
            assert.equal(next, SESSION_TITLE_FALLBACK);
          } else assert.equal(next, SESSION_TITLE_PREFIX + name.trim());
        } else {
          assert.equal(jsonType(next), jsonType(value));
        }
      } else if (key === "attention") {
        if (syncBlobReferenceHash(value)) {
          assert.equal(next, null);
        } else if (value !== null && typeof value === "object" && !Array.isArray(value)) {
          const att = value as Record<string, unknown>;
          const nextAtt = next as Record<string, unknown>;
          assert.deepEqual(Object.keys(nextAtt), Object.keys(att));
          for (const [k, v] of Object.entries(att)) {
            if (k === "message") assert.equal(jsonType(nextAtt[k]), syncBlobReferenceHash(v) ? "string" : jsonType(v));
            else assert.equal(JSON.stringify(nextAtt[k]), JSON.stringify(v), `attention.${k} kept`);
          }
        } else {
          assert.equal(jsonType(next), jsonType(value));
        }
      }
    }
    assert.deepEqual(blankSessionEnvelope(out, name), out, "applying it twice equals applying it once");
  }), { numRuns: 600 });
});

it("no readable text placed in the named fields survives", () => {
  const marker = fc.string({ unit: "binary", minLength: 1 }).map((s) => `readable-${s}`);
  fc.assert(fc.property(marker, fc.boolean(), (secret, pinned) => {
    const input = {
      id: "s-1", prompt: secret, title: secret, cwd: secret, project: secret, headline: secret,
      rex_session: secret, rex_window: secret, rex_block: secret, title_pinned: pinned,
      attention: { kind: "question", message: secret, since_secs: 5 }, state: "working",
    };
    const stored = JSON.stringify(blankSessionEnvelope(input, "Studio Mac"));
    const survivors = stored.split(JSON.stringify(secret).slice(1, -1)).length - 1;
    assert.equal(survivors, pinned ? 1 : 0, "only a pinned title keeps its text");
  }), { numRuns: 300 });
});

it("finds the uploaded blobs behind the named fields and nothing else", () => {
  fc.assert(fc.property(sha, sha, sha, fc.boolean(), (promptSha, titleSha, facetSha, pinned) => {
    const ref = (sha256: string) => ({ _vapor_blob: { sha256, bytes: 9000, mime: "application/json" } });
    const op = {
      namespace: "core", table: "core_tasks", op: "upsert",
      envelope: { prompt: ref(promptSha), title: ref(titleSha), title_pinned: pinned, facets: ref(facetSha) },
      changedCols: { attention: ref(promptSha) },
    };
    const expected = new Set([promptSha, ...(pinned ? [] : [titleSha])]);
    expected.delete(facetSha);
    const found = new Set(sessionFieldBlobHashes(op));
    for (const hash of expected) assert.ok(found.has(hash));
    for (const hash of found) assert.ok(hash === promptSha || (!pinned && hash === titleSha));
    assert.deepEqual(sessionFieldBlobHashes({ ...op, op: "delete" }), []);
    assert.deepEqual(sessionFieldBlobHashes({ ...op, table: "tasks" }), []);
    assert.deepEqual(sessionFieldBlobHashes({ ...op, namespace: "plugin:forum" }), []);
  }), { numRuns: 200 });
});

it("applies only to session record upserts", () => {
  assert.equal(isSessionRecordUpsert({ namespace: "core", table: "core_tasks", op: "upsert" }), true);
  assert.equal(isSessionRecordUpsert({ namespace: "core", table: "core_tasks", op: "delete" }), false);
  assert.equal(isSessionRecordUpsert({ namespace: "core", table: "core_record_facets", op: "upsert" }), false);
  assert.equal(isSessionRecordUpsert({ namespace: "plugin:forum", table: "core_tasks", op: "upsert" }), false);
  assert.equal(isSessionRecordUpsert({ namespace: "plugin:forum", table: "tasks", op: "upsert" }), false);
});
