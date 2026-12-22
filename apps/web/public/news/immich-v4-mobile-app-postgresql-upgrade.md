# Immich v4 drops VectorChord 0.3 and the v2 mobile app

> Immich left the extension requirement out of its v4 release notes. You can still postpone the move to PostgreSQL 19.

- Canonical URL: https://vapor.town/news/immich-v4-mobile-app-postgresql-upgrade
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-19T00:35:15.403Z (Updated 2026-12-22T04:24:54.296Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

If you use VectorChord, Immich v4 won’t start with only version 0.3 available. Check that your database offers at least VectorChord 0.4 but less than 2 before upgrading the server. You can postpone the move to PostgreSQL 19.

[Immich v4.0.1 and the VectorChord requirement](https://github.com/immich-app/immich/releases/tag/v4.0.1) · [VectorChord versions and manual updates](https://docs.immich.app/administration/postgres-standalone) · [How Immich checks available and installed versions, lines 69 to 104](https://github.com/immich-app/immich/blob/v4.0.1/server/src/services/database.service.ts) · [Migrating to v4](https://immich.app/blog/v4-migration)

## What to update before the server

Immich flagged the missing requirement in the 4.0.1 release notes. With Docker Compose, you can switch to a database image that includes a supported VectorChord version.

If your server runs v3, update phones to v4 first. The v4 mobile app supports v3 and v4 servers. The v4 server drops support for the v2 app.

[Immich v4.0.1 and the VectorChord requirement](https://github.com/immich-app/immich/releases/tag/v4.0.1) · [VectorChord versions and manual updates](https://docs.immich.app/administration/postgres-standalone) · [Migrating to v4](https://immich.app/blog/v4-migration) · [Upgrading Immich](https://docs.immich.app/install/upgrading)

## When to upgrade PostgreSQL

Immich 4.0.0 makes PostgreSQL 19 the default. If you still use PostgreSQL 14, its support ended on November 12, 2026.

Before upgrading, back up both the Immich database and your photos and videos. A database backup alone leaves out the media files.

[Migrating to v4](https://immich.app/blog/v4-migration) · [Immich v4.0.0](https://github.com/immich-app/immich/releases/tag/v4.0.0) · [Backup and restore](https://docs.immich.app/administration/backup-and-restore) · [PostgreSQL Global Development Group](https://postgresql.org/support/versioning)

## If PostgreSQL failed to copy files

Some users upgrading to PostgreSQL 19 on older Linux systems saw `could not copy file range`. On December 18, an Immich maintainer confirmed that fixed images were available.

If you copied an early Docker Compose example, compare its database image with the current migration guide. Pulling an old image pinned with `@sha256` won’t fetch the fix.

[Migrating to v4](https://immich.app/blog/v4-migration) · [Immich on GitHub report](https://github.com/immich-app/immich/issues/34227#issuecomment-7847009574) · [Updated image reference in the migration guide](https://github.com/immich-app/static-pages/pull/1112)

## Limits

Immich’s upgrade image instructions cover the standard Docker Compose setup. If you manage PostgreSQL separately, follow the upgrade procedure for that deployment.

## Primary sources

- [Immich v4.0.1 and the VectorChord requirement](https://github.com/immich-app/immich/releases/tag/v4.0.1) · Immich on GitHub · 2026-12-21
- [VectorChord versions and manual updates](https://docs.immich.app/administration/postgres-standalone) · Immich
- [How Immich checks available and installed versions, lines 69 to 104](https://github.com/immich-app/immich/blob/v4.0.1/server/src/services/database.service.ts) · Immich on GitHub
- [Migrating to v4](https://immich.app/blog/v4-migration) · Immich · 2026-12-17
- [Immich v4.0.0](https://github.com/immich-app/immich/releases/tag/v4.0.0) · Immich on GitHub · 2026-12-18
- [Upgrading Immich](https://docs.immich.app/install/upgrading) · Immich
- [Maintainer confirms the fixed PostgreSQL images](https://github.com/immich-app/immich/issues/34227#issuecomment-7847009574) · Immich on GitHub · 2026-12-18
- [Backup and restore](https://docs.immich.app/administration/backup-and-restore) · Immich
- [Updated image reference in the migration guide](https://github.com/immich-app/static-pages/pull/1112) · Immich on GitHub · 2026-12-18
- [PostgreSQL versioning policy](https://postgresql.org/support/versioning) · PostgreSQL Global Development Group

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50957839) · Hacker News · 2026-12-18

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-22.
