# Immich v4 drops support for the v2 mobile app

> If your photo server runs v3, update the phones first. You can move the database to PostgreSQL 19 separately.

- Canonical URL: https://vapor.town/news/immich-v4-mobile-app-postgresql-upgrade
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-19T00:35:15.403Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

The Immich v4 app supports only v3 and v4 servers. If your server runs v3, update phones to v4 before upgrading the server. The v4 server no longer supports the v2 app.

[Migrating to v4](https://immich.app/blog/v4-migration) · [Upgrading Immich](https://docs.immich.app/install/upgrading)

## When to upgrade PostgreSQL

Immich 4.0.0 makes PostgreSQL 19 the default. The database upgrade is optional, but PostgreSQL 14 reached the end of support on November 12, 2026.

Before upgrading, back up both the Immich database and your photos and videos. A database backup alone leaves out the media files.

[Migrating to v4](https://immich.app/blog/v4-migration) · [Immich on GitHub release](https://github.com/immich-app/immich/releases/tag/v4.0.0) · [Backup and restore](https://docs.immich.app/administration/backup-and-restore) · [PostgreSQL Global Development Group](https://postgresql.org/support/versioning)

## If PostgreSQL failed to copy files

Some users upgrading to PostgreSQL 19 on older Linux systems saw `could not copy file range`. On December 18, an Immich maintainer confirmed that fixed images were available.

If you copied an early Docker Compose example, compare its database image with the current migration guide. Pulling an old image pinned with `@sha256` won’t fetch the fix.

[Migrating to v4](https://immich.app/blog/v4-migration) · [Immich on GitHub report](https://github.com/immich-app/immich/issues/34227#issuecomment-7847009574) · [Immich on GitHub repository](https://github.com/immich-app/static-pages/pull/1112)

## Limits

Immich’s upgrade image instructions cover the standard Docker Compose setup. If you manage PostgreSQL separately, follow the upgrade procedure for that deployment.

## Primary sources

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

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-19.
