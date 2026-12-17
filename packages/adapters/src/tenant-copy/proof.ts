// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { isValidHlcStamp, isValidSha256Hex, isValidSyncNamespace, wireFieldClocks } from "@vaportown/contracts";
import type { TenantCopyInput } from "../tenant-copy.js";
import { blobReferenceCountSql } from "../blob-lifecycle.js";
import { check, parse, query, text, type Row } from "./rows.js";
import type { Table } from "./schema.js";

// Each link includes its predecessor, table boundary or typed, ordered cells.
// Page size and physical rowids have no effect on this logical fingerprint.
export async function extend(previous: string, value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify([previous,value]));
  const hash = await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,"0")).join("");
}

export interface ResourceCheck {
  nextSeq: number;
  projections: number;
  links: number;
  sum: string;
  unallocated: number;
}

const generationId = /^[A-Za-z0-9_-]{1,128}$/;

function integer(cell:string) {
  const value = Number(cell.slice(1));
  check(/^i\d+$/.test(cell) && Number.isSafeInteger(value));
  return value;
}

function fieldClocks(cell: string) {
  const clocks = parse<unknown>(text(cell));
  check(clocks && typeof clocks === "object" && !Array.isArray(clocks) && Object.values(clocks).every(isValidHlcStamp));
  return clocks as Record<string, string>;
}

// Cross-check the number and weighted sum of registered links against live
// rows without retaining a tenant-sized set of digests in the Worker. These
// counters supplement the exact row, binding and object checks.
function count(checks: ResourceCheck, hash: string, n: number) {
  check(isValidSha256Hex(hash));
  checks.links += n;
  check(Number.isSafeInteger(checks.links));
  checks.sum = (BigInt(checks.sum) + BigInt("0x"+hash)*BigInt(n)).toString();
}

// Include replayable history. The object callback runs once per ready
// generation at the metadata page, never once per referencing row.
async function links(input: TenantCopyInput, rows: Row[], live: boolean, watermark: number, checks: ResourceCheck) {
  const roots = [];
  for (const row of rows) {
    const offset = live ? 0 : 1;
    const namespace = text(row[offset]!);
    check(isValidSyncNamespace(namespace));
    if (!live) fieldClocks(row[7]!);
    check(isValidHlcStamp(text(row[live ? 3 : 5]!)) && integer(row[live ? 4 : 6]!) >= 0);
    const envelope = parse<unknown>(text(row[live ? 7 : 8]!));
    check(envelope && typeof envelope === "object" && !Array.isArray(envelope));
    if (live ? row[5] === "i1" : Number(row[0]!.slice(1)) < watermark || text(row[4]!) === "delete") continue;
    const refs = input.storedBlobReferences({namespace, table: text(row[offset+1]!), pk: text(row[offset+2]!)},
      envelope as Record<string,unknown>);
    check(refs);
    for (const [sha256, ref] of refs) {
      if (live) count(checks,sha256,1);
      roots.push({sha256, ...ref});
    }
  }
  if (!roots.length) return;
  const payload = JSON.stringify(roots);
  check(payload.length < 800_000);
  const missing = await query(input.source,`
    SELECT 1 FROM json_each(?) AS root
    LEFT JOIN _vapor_blobs_meta m ON m.sha256=json_extract(root.value,'$.sha256')
    LEFT JOIN _vapor_blob_state s ON s.sha256=m.sha256 AND s.generation=m.generation
    LEFT JOIN _vapor_blob_refs r ON r.sha256=m.sha256
    WHERE m.sha256 IS NULL OR coalesce(s.ready,1)!=1 OR coalesce(s.retiring,0)!=0
       OR m.mime!=json_extract(root.value,'$.mime')
       OR m.bytes!=coalesce(json_extract(root.value,'$.bytes'),m.bytes)
       OR r.refs IS NULL OR r.refs<CAST(? AS INTEGER) LIMIT 1`,payload,live ? "1" : "0");
  check(!missing.length);
}

export async function checkResources(input: TenantCopyInput, t: Table, page: Row[],
  head: number, watermark: number, checks: ResourceCheck) {
  if (t.spec && page.length) {
    // The projection's primary key proves injectivity. Check every key
    // against a live entity and require the full live count at the end.
    // A stale unique value would change which edits the new writer admits.
    const indexed = new Set(t.spec.indexes?.flatMap(i => i.columns));
    const matches = [...indexed].map(col => `p."${col}" IS json_extract(e.envelope_json,'$.${col}')`);
    const [joined] = await query<{n:number}>(input.source, `SELECT count(*) n FROM json_each(?) j
      JOIN ${t.name} p ON p._pk=CAST(unhex(j.value) AS TEXT)
      JOIN _vapor_entities e ON e.namespace=? AND e.table_name=? AND e.pk=p._pk
      WHERE e.deleted=0 ${matches.map(m => "AND " + m).join(" ")}`,
      JSON.stringify(page.map(r => r[0]!.slice(1))), t.spec.namespace, t.spec.table);
    check(joined?.n === page.length && checks.projections >= page.length);
    checks.projections -= page.length;
    return;
  }
  switch (t.name) {
    case "_vapor_device_cursors":
      check(page.every(row => text(row[0]!).length && integer(row[1]!) <= head && integer(row[2]!) >= 0));
      break;
    case "_vapor_entities": {
      check(page.every(row => row[5] === "i0" || row[5] === "i1"));
      const versions = page.map(r => {
        integer(r[8]!);
        const seq = integer(r[9]!);
        check(seq > 0 && seq <= head);
        return [seq, JSON.stringify(wireFieldClocks(fieldClocks(r[6]!)))];
      });
      // A successful copy must give an offline reader and a fresh reader
      // the same winning revision, even after a partial source restore.
      if (versions.length) check(!(await query(input.source,`SELECT 1 FROM json_each(?) v
        JOIN _vapor_entities e ON e.updated_seq=json_extract(v.value,'$[0]')
        LEFT JOIN _vapor_changelog c ON c.server_seq=e.updated_seq
        GROUP BY e.updated_seq HAVING count(*)>1 OR (e.updated_seq>=CAST(? AS INTEGER) AND (
          c.server_seq IS NULL OR c.namespace!=e.namespace OR c.table_name!=e.table_name OR c.pk!=e.pk
          OR c.hlc!=e.hlc OR c.fence!=e.fence OR (c.op='delete')!=e.deleted
          OR c.col_hlcs_json!=json_extract(v.value,'$[1]') OR c.envelope_json!=e.envelope_json)) LIMIT 1`,
        JSON.stringify(versions), String(watermark))).length);
      if (versions.length) {
        const [required] = await query<{n:number}>(input.source, `SELECT count(*) n FROM json_each(?) j
          JOIN _vapor_entities e ON e.updated_seq=j.value
          JOIN _vapor_plugin_schemas s USING(namespace,table_name) WHERE e.deleted=0`,
          JSON.stringify(versions.map(v => v[0])));
        check(required && Number.isSafeInteger(required.n) && required.n >= 0 && required.n <= page.length);
        checks.projections += required.n;
        check(Number.isSafeInteger(checks.projections));
      }
      return links(input,page,true,watermark,checks);
    }
    case "_vapor_changelog":
      for (const row of page) {
        const seq = integer(row[0]!);
        check(["delete", "upsert"].includes(text(row[4]!)));
        check(seq > 0 && seq <= head);
        if (seq >= watermark) {
          check(seq === checks.nextSeq);
          checks.nextSeq++;
        }
      }
      if (page.length) check(!(await query(input.source,`SELECT 1 FROM _vapor_changelog c
        LEFT JOIN _vapor_entities e USING(namespace,table_name,pk)
        WHERE c.server_seq IN (SELECT value FROM json_each(?))
          AND (e.updated_seq IS NULL OR e.updated_seq<c.server_seq) LIMIT 1`,
        JSON.stringify(page.map(r => integer(r[0]!))))).length);
      return links(input,page,false,watermark,checks);
    case "_vapor_blob_refs": {
      check(page.every(row => isValidSha256Hex(text(row[0]!)) && integer(row[2]!) >= 0 && integer(row[3]!) <= head));
      const live = page.filter(row => row[1] !== "i0").map(row => {
        const sha = text(row[0]!);
        count(checks,sha,-integer(row[1]!));
        return sha;
      });
      if (live.length) check(!(await query(input.source,`SELECT 1 FROM json_each(?) j
         LEFT JOIN _vapor_blobs_meta m ON m.sha256=j.value WHERE m.sha256 IS NULL LIMIT 1`,
      JSON.stringify(live))).length);
      break;
    }
    case "_vapor_blob_cleanup":
      // Legacy cleanup records predate generation reservations. Keep their
      // charges until a separate inventory has reconciled them with R2.
      for (const row of page) {
        checks.unallocated -= integer(row[1]!);
        check(checks.unallocated >= 0);
      }
      break;
    case "_vapor_blob_repairs": {
      const keys = page.map(row => {
        const sha256 = text(row[0]!);
        check(isValidSha256Hex(sha256) && generationId.test(text(row[1]!)) &&
          generationId.test(text(row[2]!)) && row[1] !== row[2]);
        return sha256;
      });
      // Repairs keep the source pinned even after the replacement retires.
      if (keys.length) check(!(await query(input.source,`SELECT 1 FROM _vapor_blob_repairs p
        LEFT JOIN _vapor_blob_state s ON s.sha256=p.sha256 AND s.generation=p.source_generation
        LEFT JOIN _vapor_blobs_meta m ON m.sha256=p.sha256
        LEFT JOIN _vapor_blob_state t ON t.sha256=p.sha256 AND t.generation=p.replacement_generation
        WHERE p.sha256 IN (SELECT value FROM json_each(?))
          AND (s.managed IS NULL OR s.managed!=0 OR s.retiring!=0
            OR (m.generation=p.source_generation AND (t.bytes IS NULL OR t.bytes!=s.bytes
              OR s.ready!=0 OR t.ready!=0 OR t.managed!=0 OR t.retiring!=0))) LIMIT 1`, JSON.stringify(keys))).length);
      break;
    }
    case "_vapor_blob_state": {
      // Every reservation remains charged, including both sides of an
      // interrupted repair and an object with an outstanding retirement.
      for (const row of page) {
        check(isValidSha256Hex(text(row[0]!)) && generationId.test(text(row[1]!)));
        const managed = integer(row[3]!);
        check(managed <= 1 && integer(row[4]!) <= 1 && integer(row[7]!) <= managed);
        check(integer(row[5]!) >= 0 && (row[6] === "n" || integer(row[6]!) >= 0));
        check(integer(row[8]!) >= 0 && (row[7] !== "i1" || (row[8] === "i0" && row[6] !== "n")));
        checks.unallocated -= integer(row[2]!);
        check(checks.unallocated >= 0);
      }
      // Only a pending repair, its protected source, or an outstanding
      // deletion may be detached from the active object registration.
      const keys = page.map(row => [text(row[0]!), text(row[1]!)]);
      if (keys.length) check(!(await query(input.source,`SELECT 1 FROM json_each(?) j
        JOIN _vapor_blob_state s ON s.sha256=json_extract(j.value,'$[0]') AND s.generation=json_extract(j.value,'$[1]')
        LEFT JOIN _vapor_blobs_meta m ON m.sha256=s.sha256
        LEFT JOIN _vapor_blob_repairs p ON p.sha256=s.sha256
        WHERE s.retiring=0 AND s.generation IS NOT m.generation
          AND (s.managed=1 OR (s.generation IS NOT p.source_generation AND
            (s.generation IS NOT p.replacement_generation OR m.generation IS NOT p.source_generation)))
        LIMIT 1`, JSON.stringify(keys))).length);
      break;
    }
    case "_vapor_blobs_meta": {
      if (!page.length) return;
      const hashes = page.map(r => text(r[0]!));
      const metadata = await query<{sha256:string; generation:string; bytes:number; mime:string;
        ready:number; refs:number | null; retiring:number; charge:number | null}>(input.source,`
        SELECT m.*,coalesce(s.ready,1) AS ready,coalesce(s.retiring,0) AS retiring,
          s.bytes AS charge,${blobReferenceCountSql} AS refs
        FROM _vapor_blobs_meta m LEFT JOIN _vapor_blob_state s USING(sha256,generation)
        LEFT JOIN _vapor_blob_refs r USING(sha256)
        LEFT JOIN _vapor_blob_repairs p USING(sha256)
        WHERE m.sha256 IN (SELECT value FROM json_each(?)) ORDER BY m.sha256`,JSON.stringify(hashes));
      check(metadata.length === page.length);
      for (const [i,row] of metadata.entries()) {
        const {sha256, generation, mime, bytes} = row;
        check(sha256 === hashes[i] && isValidSha256Hex(sha256) && generationId.test(generation));
        check(row.retiring === 0 && row.refs !== null && Number.isSafeInteger(bytes) && bytes >= 0);
        if (row.charge === null) checks.unallocated -= bytes; // Legacy metadata predates reservations.
        else check(row.charge === bytes);
        check(checks.unallocated >= 0);
        if (row.ready === 0 && row.refs === 0) continue; // Reservation can predate the PUT.
        check(row.ready === 1 && await input.verifyBlob({accountId: input.accountId,sha256,generation,mime,bytes}) === true);
      }
      break;
    }
  }
}
