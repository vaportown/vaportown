import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  SESSION_ART_GLYPH_MAX,
  SESSION_FACET_PASS_NAMESPACES,
  SESSION_LANDING_BLANK_KEYS,
  SESSION_LANDING_PHASES,
  blankSessionEnvelope,
  blankSessionFacets,
  blankStoredSessionEnvelope,
} from "@vaportown/domain";

// The shared session facet fixture: the form in which session facets are stored. The vapor
// client keeps a byte-identical copy (crates/vapor-store/src/session_facet_blanking.json in
// vaportown/vapor) and its own test against it. Change both copies together, in pull requests
// that land as a pair, and update the source commit and SHA-256 below.
const FIXTURE_PATH = fileURLToPath(new URL("../fixtures/session_facet_blanking.json", import.meta.url));
const SOURCE_COMMIT = "068a7d8a5d8157391dd2d31b02ff79158e268ca0";
const FIXTURE_SHA256 = "f7dcc6767dc2fc313695997c9d3fb4979f1715bb6c41099976a52085e99eedfb";

type Fixture = {
  pass: string[];
  landing: { blank: string[]; integers: Record<string, number>; phases: string[]; booleans: string[] };
  session_art: { fallback_glyph_max_chars: number };
  bags: Array<{ name: string; bag: unknown; sent: unknown }>;
  rows: Array<{ name: string; namespace: string; value: unknown; sent: unknown }>;
};
const bytes = readFileSync(FIXTURE_PATH);
const fixture = JSON.parse(bytes.toString("utf8")) as Fixture;

// Key order is not part of the form: both sides compare canonical JSON.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

it(`the fixture is the one from vaportown/vapor ${SOURCE_COMMIT.slice(0, 7)}, byte for byte`, () => {
  assert.equal(createHash("sha256").update(bytes).digest("hex"), FIXTURE_SHA256);
});

it("the relay's lists are the fixture's", () => {
  assert.deepEqual([...SESSION_FACET_PASS_NAMESPACES, "session-art"].sort(), [...fixture.pass].sort());
  assert.deepEqual([...SESSION_LANDING_BLANK_KEYS].sort(), [...fixture.landing.blank].sort());
  assert.deepEqual([...SESSION_LANDING_PHASES], fixture.landing.phases);
  assert.equal(SESSION_ART_GLYPH_MAX, fixture.session_art.fallback_glyph_max_chars);
  assert.ok(fixture.bags.length > 0 && fixture.rows.length > 0);
});

// spec[verify sync.facets.relay-same]
it("every bag case: the relay stores the fixture's form, in the bag and in a session record", () => {
  const wrong: string[] = [];
  for (const c of fixture.bags) {
    if (canonical(blankSessionFacets(c.bag)) !== canonical(c.sent)) wrong.push(`${c.name}: ${canonical(blankSessionFacets(c.bag))}`);
    const envelope = blankSessionEnvelope({ id: "s-1", facets: c.bag });
    if (canonical(envelope["facets"]) !== canonical(c.sent)) wrong.push(`${c.name} (record)`);
  }
  assert.deepEqual(wrong, []);
});

it("every row case: the relay stores the fixture's form in a session facet row, and an account row as sent", () => {
  const wrong: string[] = [];
  for (const c of fixture.rows) {
    const row = (kind: string) => ({ namespace: "core", table: "core_record_facets", pk: JSON.stringify([kind, "s-1", c.namespace]) });
    const stored = blankStoredSessionEnvelope(row("session"), { value: c.value });
    if (canonical(stored) !== canonical({ value: c.sent })) wrong.push(`${c.name}: ${canonical(stored)}`);
    if (blankStoredSessionEnvelope(row("account"), { value: c.value }) !== null) wrong.push(`${c.name} (account row touched)`);
  }
  assert.deepEqual(wrong, []);
});

it("the landing's integer limits and flags are the fixture's", () => {
  for (const [field, max] of Object.entries(fixture.landing.integers)) {
    assert.deepEqual(blankSessionFacets({ "vapor.landing": { [field]: max } }), { "vapor.landing": { [field]: max } }, field);
    assert.deepEqual(blankSessionFacets({ "vapor.landing": { [field]: max + 1 } }), { "vapor.landing": {} }, field);
  }
  for (const field of fixture.landing.booleans) {
    assert.deepEqual(blankSessionFacets({ "vapor.landing": { [field]: false } }), { "vapor.landing": { [field]: false } }, field);
    assert.deepEqual(blankSessionFacets({ "vapor.landing": { [field]: "false" } }), { "vapor.landing": {} }, field);
  }
});
