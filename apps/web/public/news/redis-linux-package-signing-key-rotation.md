# Redis finds no tampering in releases after December breach

> Redis matched all 13 Terraform provider binaries to its rebuilds. Linux package users still need to replace the revoked key for packages.redis.io.

- Canonical URL: https://vapor.town/news/redis-linux-package-signing-key-rotation
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-17T05:18:59.643Z (Updated 2026-12-18T00:06:18.083Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

If you install Redis Open Source from `packages.redis.io`, replace the revoked signing key before your next install or update. Redis says the attacker changed no releases, so this incident requires no rollback, version pin, or reinstall.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm)

## What Redis verified

On December 17, Redis completed its review of software releases, including the official container images and client libraries. It also finished checking version 2.21.0 of the Redis Cloud Terraform provider, which it published during the incident.

Redis says it rebuilt all 13 provider binaries from the tagged source. Each matched the corresponding published file byte for byte.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026)

## What to replace on APT and RPM hosts

Remove the compromised key with ID `5F4349D6BF53AA0C`. Removing it leaves installed packages running. Redis now uses separate APT and RPM keys in AWS Key Management Service (AWS KMS), keeping them outside GitHub Actions.

On Debian and Ubuntu, follow the APT instructions to install the new key and verify its fingerprint. In scripts and Dockerfiles, replace `packages.redis.io/gpg` with `packages.redis.io/keys/deb`.

On Rocky Linux and AlmaLinux, remove `gpg-pubkey-bf53aa0c`. Verify the fingerprint of the key from `packages.redis.io/keys/rpm` before importing it and update the repository’s `gpgkey` URL.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm)

## What the intrusion exposed

Redis said an attacker accessed a service that manages test results on December 13 and read stored credentials. On December 14, the attacker used stolen GitHub tokens to add malicious workflows. They exposed credentials in internal repositories. GitHub held the workflows in Redis Search, RedisJSON, and Redis Time Series for approval. None of those ran.

Redis also confirmed the theft of 8.4 MB of backups from 26 entry-level databases purchased through third-party services. Redis contacted the affected owners and said the exposure was confined to that tier.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026)

## Limits

Redis paused new releases while it restores its build systems. It says releases will resume as each pipeline comes back online.

## Primary sources

- [Security Incident: Update on Redis development systems and software releases](https://redis.io/blog/security-incident-redis-development-systems-122026) · Redis · 2026-12-16
- [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · Redis
- [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm) · Redis

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50923985) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-18.
