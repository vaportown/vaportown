// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  SPACE_LIMITS as limits,
  type AppRelease,
  type SpaceAuthority,
  type SpaceCommand,
  type SpaceDetail,
  type SpaceError,
  type SpaceReceipt,
  type SpacesIndex,
  type SpaceSummary,
} from "@vaportown/contracts";
import type { D1DatabaseLike, D1PreparedStatementLike } from "@vaportown/db";

type Columns<T> = { [K in keyof T]: T[K] extends boolean ? number : T[K] extends unknown[] ? string : T[K] };
type Account = {
  id: string;
  code: string;
  graceAfterMs?: number;
  device: { id: string; tokenHash: string; seenAfterMs: number };
};

interface Mutation {
  command: SpaceCommand;
  digest: string;
  release: AppRelease | null;
  authority: SpaceAuthority | null;
}

function resultId(c: SpaceCommand, spaceId: string, member: string | null): string {
  switch (c.action) {
    case "edit":
    case "delete": return c.itemId;
    case "remove":
    case "transfer": return c.memberId;
    case "revoke":
    case "decline": return c.inviteId;
    case "invite":
    case "add":
    case "offer": return crypto.randomUUID();
    case "accept":
    case "leave":
      if (!member) throw new Error("Missing membership.");
      return member;
    default: return spaceId;
  }
}

// spec[impl shared-space.separate+2]
// spec[impl shared-space.access]
// spec[impl vapor-pro.hosted.required+2]
// Each read selects the caller and the visible rows in one database snapshot.
// The membership ID changes on every admission, even for the same person.
export function d1Spaces(db: D1DatabaseLike, actor: Account, nowMs: number) {
  const query = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).bind(...args);
  const graceAfterMs = actor.graceAfterMs ?? nowMs - limits.graceMs;
  const entitled = (accountSql: string) => `EXISTS(
    SELECT 1 FROM subscriptions sub
    WHERE sub.account_id = ${accountSql} AND sub.plan = 'pro'
      AND (sub.status IN ('active', 'trialing') OR (sub.status = 'past_due' AND sub.past_due_since_ms > ?)))`;
  // Bind the same device to each snapshot and to the transaction's first write.
  // Revoking the device between the authorization check and the batch wins.
  const live = ` AND EXISTS(SELECT 1 FROM devices WHERE id = ?
    AND token_hash = ? AND account_id = ? AND revoked_at_ms IS NULL AND last_seen_at_ms > ?)`;
  const credential = [actor.device.id, actor.device.tokenHash, actor.id, actor.device.seenAfterMs];

  async function index(): Promise<SpacesIndex | null> {
    const data = await query(`
      SELECT
        (SELECT json_group_array(json_object(
          'id', s.id, 'name', s.name, 'archived', s.archived,
          'role', CASE WHEN m.id = s.owner_id THEN 'owner' ELSE 'member' END))
         FROM space_members m JOIN shared_spaces s ON s.id = m.space_id
         WHERE m.account_id = u.id) AS spaces,
        (SELECT json_group_array(json_object(
          'id', i.id, 'spaceId', s.id, 'name', s.name, 'expiresAtMs', i.expires_at_ms))
         FROM space_invites i JOIN shared_spaces s ON i.space_id = s.id AND s.owner_id = i.issuer
         WHERE i.recipient = ? AND i.expires_at_ms > ? AND s.archived = 0
           AND NOT EXISTS (SELECT 1 FROM space_members m WHERE m.account_id = u.id AND m.space_id = s.id)
        ) AS invites
      FROM users u WHERE u.id = ?${live}`, actor.code, nowMs, actor.id, ...credential)
      .first<{ spaces: string; invites: string }>();
    if (!data) return null;
    const memberships: Columns<SpaceSummary>[] = JSON.parse(data.spaces);
    return {
      code: actor.code, nowMs, invites: JSON.parse(data.invites),
      spaces: memberships.map(s => ({ ...s, archived: Boolean(s.archived) })),
    };
  }

  async function detail(spaceId: string, onHost?: (hostId: string | null) => void): Promise<SpaceDetail | null> {
    const row = await query(`
      SELECT s.id, s.name, s.archived, s.audience, s.transfer_to AS transferTo,
        host.account_id AS hostId,
        me.id AS me, me.generation,
        CASE WHEN s.owner_id = me.id THEN 'owner' ELSE 'member' END AS role,
        (SELECT json_group_array(json_object('id', m.id, 'label', m.label,
          'role', CASE WHEN m.id = s.owner_id THEN 'owner' ELSE 'member' END))
         FROM space_members m WHERE m.space_id = s.id) AS members,
        (SELECT json_group_array(json_object(
          'id', i.id, 'spaceId', s.id, 'name', s.name, 'expiresAtMs', i.expires_at_ms,
          'code', '••••' || substr(i.recipient, -6)))
         FROM space_invites i WHERE i.space_id = s.id AND i.expires_at_ms > ?
           AND s.owner_id = me.id AND i.issuer = me.id) AS invites,
        (SELECT json_group_array(json_object(
          'id', p.id, 'author', p.author, 'authorLabel', p.author_label, 'revision', p.revision,
          'createdAtMs', p.created_at_ms, 'updatedAtMs', p.updated_at_ms,
          'title', p.title, 'note', p.note, 'url', p.url, 'date', p.date, 'tag', p.tag))
         FROM (SELECT * FROM space_items WHERE space_id = s.id ORDER BY created_at_ms, id) p) AS items,
        (SELECT json_group_array(json_object(
          'id', o.id, 'author', o.author, 'authorLabel', o.author_label,
          'package', o.package, 'createdAtMs', o.created_at_ms))
         FROM space_offers o WHERE o.space_id = s.id
           AND CASE WHEN json_valid(o.package) THEN o.digest = json_extract(o.package, '$.digest') END) AS offers
      FROM shared_spaces s
      JOIN space_members me ON s.id = me.space_id
      LEFT JOIN space_members host ON host.space_id = s.id AND host.id = s.owner_id
      WHERE s.id = ? AND me.account_id = ?${live}`, nowMs, spaceId, actor.id, ...credential)
      .first<Columns<SpaceDetail> & { hostId: string | null }>();
    if (!row) return null;
    const { hostId, ...view } = row;
    onHost?.(hostId);
    return {
      ...view, nowMs, archived: Boolean(view.archived),
      members: JSON.parse(view.members), invites: JSON.parse(view.invites),
      items: JSON.parse(view.items), offers: JSON.parse(view.offers),
    };
  }

  async function canReturn(view: SpaceDetail): Promise<boolean> {
    const active = await query(`
      SELECT 1 FROM space_members m JOIN shared_spaces s ON m.space_id = s.id
      WHERE m.account_id = ? AND m.space_id = ? AND m.generation = ? AND s.audience = ?${live}`,
    actor.id, view.id, view.generation, view.audience, ...credential).first();
    return active !== null;
  }

  /** Scope every target to its space. Pending invitations authorize only the recipient's response. */
  async function authority(c: SpaceCommand, release: AppRelease | null): Promise<SpaceAuthority | null> {
    if (c.action === "create") {
      const row = await query(
        `SELECT ${entitled("u.id")} AS callerEntitled FROM users u WHERE u.id = ?${live}`,
        graceAfterMs, actor.id, ...credential,
      ).first<{ callerEntitled: number }>();
      if (!row) return null;
      const active = Boolean(row.callerEntitled);
      return {
        version: 0, audience: 0, archived: false, me: null, label: null, generation: null,
        owner: false, transferTo: null, hasTarget: false, hasInvitation: false,
        author: null, revision: null, members: 0, invites: 0, items: 0, offers: 0,
        callerEntitled: active, hostEntitled: active, hostId: actor.id,
      };
    }
    const target = "memberId" in c ? c.memberId : null;
    const inviteId = "inviteId" in c ? c.inviteId : null;
    const recipient = c.action === "invite" ? c.recipient : c.action === "revoke" ? null : actor.code;
    const row = await query(`
      SELECT s.version, s.audience, s.archived, s.transfer_to AS transferTo, me.id AS me, me.label,
        me.generation, me.id IS s.owner_id AS owner, p.author, p.revision,
        host.account_id AS hostId,
        ${entitled("?")} AS callerEntitled,
        ${entitled("host.account_id")} AS hostEntitled,
        (EXISTS(SELECT 1 FROM space_members WHERE space_id = s.id AND id = ?)
          OR EXISTS(SELECT 1 FROM space_offers WHERE space_id = s.id AND publisher = ?
            AND app_id = ? AND app_version = ?)) AS hasTarget,
        EXISTS(SELECT 1 FROM space_invites i WHERE i.space_id = s.id AND i.issuer = s.owner_id
          AND i.expires_at_ms > ? AND (? IS NULL OR i.id = ?) AND (? IS NULL OR i.recipient = ?)) AS hasInvitation,
        (SELECT count(*) FROM space_members WHERE space_id = s.id) AS members,
        (SELECT count(*) FROM space_invites WHERE space_id = s.id AND expires_at_ms > ?) AS invites,
        (SELECT count(*) FROM space_items WHERE space_id = s.id) AS items,
        (SELECT count(*) FROM space_offers WHERE space_id = s.id) AS offers
      FROM shared_spaces s
      LEFT JOIN space_members host ON host.space_id = s.id AND host.id = s.owner_id
      LEFT JOIN space_members me ON me.space_id = s.id AND me.account_id = ?
      LEFT JOIN space_items p ON p.space_id = s.id AND p.id = ?
      WHERE s.id = ? AND (me.id IS NOT NULL OR EXISTS(
        SELECT 1 FROM space_invites i WHERE i.space_id = s.id AND i.id = ? AND i.recipient = ?
          AND i.issuer = s.owner_id AND i.expires_at_ms > ?))${live}`,
      actor.id, graceAfterMs, graceAfterMs,
      target, release?.publisher ?? null, release?.definition.id ?? null, release?.definition.version ?? null,
      nowMs, inviteId, inviteId, recipient, recipient, nowMs, actor.id, "itemId" in c ? c.itemId : null,
      c.spaceId, c.action === "accept" || c.action === "decline" ? inviteId : null, actor.code, nowMs, ...credential,
    ).first<Columns<SpaceAuthority>>();
    return row && {
      ...row, owner: Boolean(row.owner), archived: Boolean(row.archived),
      hasTarget: Boolean(row.hasTarget), hasInvitation: Boolean(row.hasInvitation),
      callerEntitled: Boolean(row.callerEntitled), hostEntitled: Boolean(row.hostEntitled),
    };
  }

  async function receipt(c: SpaceCommand, digest: string): Promise<SpaceReceipt | SpaceError | null> {
    const row = await query(`
      SELECT r.digest, r.space_id AS spaceId, r.result_id AS id, m.id AS member, m.id IS s.owner_id AS owner
      FROM space_requests r
      LEFT JOIN space_members m ON m.space_id = r.space_id AND m.account_id = r.account_id AND m.generation = r.generation
      LEFT JOIN shared_spaces s ON s.id = m.space_id
      WHERE r.account_id = ? AND r.request_id = ?${live}`, actor.id, c.requestId, ...credential)
      .first<{ digest: string; spaceId: string; id: string; member: string | null; owner: number }>();
    if (!row) return null;
    if (!row.member) return "unavailable";
    if (!row.owner && ["invite", "revoke", "transfer", "remove", "archive"].includes(c.action)) return "unavailable";
    return row.digest === digest ? { ok: true, id: row.id, spaceId: row.spaceId, replay: true } : "stale";
  }

  // spec[impl shared-space.post.preview]
  // The receipt is the first write in one atomic batch. Every effect requires
  // this attempt's fresh nonce. Losing a version race or retrying a committed
  // request leaves every later statement in the batch without a matching row.
  async function commit({ command: c, digest, authority: a, release }: Mutation): Promise<SpaceReceipt | SpaceError | null> {
    const attempt = crypto.randomUUID();
    const spaceId = c.action === "create" ? crypto.randomUUID() : c.spaceId;
    const joining = c.action === "create" || c.action === "accept";
    const member = joining ? crypto.randomUUID() : a?.me ?? null;
    const generation = joining ? crypto.randomUUID() : a?.generation ?? null;
    const id = resultId(c, spaceId, member);
    const statements: D1PreparedStatementLike[] = [];
    const creating = Number(c.action === "create");
    const meterHost = Number(c.action !== "leave" && c.action !== "decline");
    const needsCallerPro = Number(c.action === "create" || c.action === "acceptTransfer");
    const needsHostPro = Number(c.action !== "create" && c.action !== "leave" && c.action !== "decline");
    const hostExpr = "CASE WHEN ? = 1 THEN u.id ELSE host.id END";
    const predicate = `
      FROM users u
      LEFT JOIN (
        SELECT hm.account_id AS id FROM shared_spaces hs
        JOIN space_members hm ON hm.space_id = hs.id AND hm.id = hs.owner_id
        WHERE hs.id = ?
      ) host ON 1 = 1
      WHERE u.id = ?
        AND (SELECT count(*) FROM space_requests WHERE account_id = u.id AND created_at_ms > ?) < ?
        AND (? = 0 OR (SELECT count(*) FROM space_requests r WHERE r.created_at_ms > ? AND (
          r.account_id = (${hostExpr})
          OR EXISTS(SELECT 1 FROM shared_spaces s2 JOIN space_members m2 ON m2.space_id = s2.id AND m2.id = s2.owner_id
            WHERE s2.id = r.space_id AND m2.account_id = (${hostExpr})))) < ?)
        AND (? = 0 OR (SELECT count(*) FROM space_members WHERE account_id = u.id) < ?)
        AND (? = 0 OR ((SELECT count(*) FROM space_requests
          WHERE account_id = u.id AND invited = 1 AND created_at_ms > ?) < ?
          AND (SELECT count(*) FROM space_invites WHERE recipient = ? AND expires_at_ms > ?) < ?))`;
    const caps = [
      spaceId, actor.id,
      nowMs - 3_600_000, limits.writesPerHour,
      meterHost, nowMs - 3_600_000, creating, creating, limits.writesPerHour,
      Number(joining), limits.memberships,
      Number(c.action === "invite"), nowMs - 86_400_000, limits.invitesPerDay,
      c.action === "invite" ? c.recipient : null, nowMs, limits.invites,
    ];
    statements.push(query(`
      INSERT INTO space_requests(account_id, request_id, digest, attempt, space_id, generation, result_id, created_at_ms, invited)
      SELECT u.id, ?, ?, ?, ?, ?, ?, ?, ? ${predicate}${live}
        AND (? = 0 OR ${entitled("u.id")})
        AND (? = 0 OR ${entitled("host.id")})
        AND (? = 1 OR EXISTS(SELECT 1 FROM shared_spaces s WHERE s.id = ? AND s.version = ?))
      ON CONFLICT(account_id, request_id) DO NOTHING`,
      c.requestId, digest, attempt, spaceId, generation, id, nowMs, Number(c.action === "invite"),
      ...caps, ...credential, needsCallerPro, graceAfterMs, needsHostPro, graceAfterMs,
      creating, spaceId, a?.version ?? null));
    function write(sql: string, ...values: (string | number | null)[]) {
      statements.push(query(`${sql} AND EXISTS(
        SELECT 1 FROM space_requests WHERE account_id = ? AND request_id = ? AND attempt = ?)`,
      ...values, actor.id, c.requestId, attempt));
    }
    function change(assignments = "", ...values: (string | null)[]) {
      const extra = assignments ? ", " + assignments : "";
      write(`UPDATE shared_spaces SET version = version + 1, audience = audience + 1${extra} WHERE id = ?`,
        ...values, spaceId);
    }
    function cancelInvites() {
      write("DELETE FROM space_invites WHERE space_id = ?", spaceId);
    }
    function join(label: string) {
      write(`INSERT INTO space_members(id, space_id, account_id, generation, recipient, label)
        SELECT ?, ?, ?, ?, ?, ? WHERE 1`, member, spaceId, actor.id, generation, actor.code, label);
    }
    switch (c.action) {
      case "create":
        write("INSERT INTO shared_spaces(id, name, owner_id) SELECT ?, ?, ? WHERE 1", spaceId, c.name, member);
        join(c.label);
        break;
      case "accept":
      case "revoke":
      case "decline":
        write("DELETE FROM space_invites WHERE space_id = ? AND id = ?", spaceId, c.inviteId);
        if (c.action === "accept") {
          join(c.label);
          change();
        }
        break;
      case "invite":
        write("DELETE FROM space_invites WHERE space_id = ? AND expires_at_ms <= ?", spaceId, nowMs);
        write(`INSERT INTO space_invites(id, space_id, issuer, recipient, expires_at_ms)
          SELECT ?, ?, ?, ?, ? WHERE 1`, id, spaceId, member, c.recipient, nowMs + limits.invitationMs);
        break;
      case "archive":
        cancelInvites();
        change("archived = 1, transfer_to = NULL");
        break;
      case "transfer":
        change("transfer_to = ?", c.memberId);
        break;
      case "cancelTransfer":
        change("transfer_to = NULL");
        break;
      case "acceptTransfer":
        cancelInvites();
        change("owner_id = ?, transfer_to = NULL", member);
        break;
      case "remove":
      case "leave":
        // The departure trigger also handles sign-in deletion.
        write("DELETE FROM space_members WHERE space_id = ? AND id = ?", spaceId, id);
        break;
      case "add": {
        const f = c.fields;
        write(`INSERT INTO space_items(id, space_id, author, author_label, title, note, url, date, tag, created_at_ms, updated_at_ms)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE 1`, id, spaceId, member, a!.label,
          f.title, f.note, f.url, f.date, f.tag, nowMs, nowMs);
        break;
      }
      case "edit": {
        const f = c.fields;
        write(`UPDATE space_items SET revision = revision + 1, title = ?, note = ?, url = ?, date = ?, tag = ?, updated_at_ms = ?
          WHERE space_id = ? AND id = ? AND revision = ?`, f.title, f.note, f.url, f.date, f.tag, nowMs,
          spaceId, c.itemId, c.revision);
        break;
      }
      case "delete":
        write("DELETE FROM space_items WHERE space_id = ? AND id = ? AND revision = ?", spaceId, c.itemId, c.revision);
        break;
      case "offer":
        if (!release?.reusable) throw new TypeError("An offer requires a reusable app.");
        write(`INSERT INTO space_offers(id, space_id, author, author_label, publisher, app_id, app_version, digest, package, created_at_ms)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE 1`, id, spaceId, member, a!.label, release.publisher,
          release.definition.id, release.definition.version, release.digest, c.package, nowMs);
        break;
    }
    if (["invite", "revoke", "decline", "add", "edit", "delete", "offer"].includes(c.action)) {
      write("UPDATE shared_spaces SET version = version + 1 WHERE id = ?", spaceId);
    }
    const result = await db.batch(statements);
    if (result.length !== statements.length || result.some(r => !r.success)) throw new Error("Space write failed.");
    if (result[0]?.meta.changes !== 1) {
      const accepted = await receipt(c, digest);
      if (accepted) return accepted;
      return await query("SELECT 1 " + predicate, ...caps).first() ? null : "limit";
    }
    return { ok: true, id, spaceId, replay: false };
  }

  return { index, detail, canReturn, authority, receipt, commit };
}
