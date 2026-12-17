# Redis replaces its compromised Linux package signing key

> APT and RPM repositories on packages.redis.io use separate signing keys. Remove the compromised key before your next update.

- Canonical URL: https://vapor.town/news/redis-linux-package-signing-key-rotation
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-17T05:18:59.643Z
- Discovery channels: Hacker News
- Reading time: 2 min

---

If you install Redis Open Source from packages.redis.io, remove its compromised signing key before your next update. On December 16, Redis replaced it with separate APT and RPM keys signing through AWS Key Management Service (AWS KMS).

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm)

## What to replace on APT and RPM hosts

Redis marked the key from `packages.redis.io/gpg` (Key ID `5F4349D6BF53AA0C`) compromised and revoked. It re-signed APT metadata and RPM packages in AWS KMS, keeping private keys outside GitHub Actions. Removing the old key does not stop Redis.

On Debian and Ubuntu, remove keyrings holding the old key, or run `sudo apt-key del 5F4349D6BF53AA0C` if it is in `/etc/apt/trusted.gpg`. Switch scripts and Dockerfiles to `packages.redis.io/keys/deb` and verify the fingerprint.

On Rocky Linux and AlmaLinux, remove `gpg-pubkey-bf53aa0c` and import `packages.redis.io/keys/rpm`. Update the repository `gpgkey` URL and verify the RPM fingerprint.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm)

## What the intrusion exposed

Redis reported an attacker accessed a test-results service on December 13 and read stored credentials. On December 14, the attacker used compromised GitHub tokens to add malicious workflows to internal and nine public repositories, including Redis Search, RedisJSON, and Redis Time Series.

Redis revoked the tokens, replaced three GitHub App keys, and disabled GitHub Actions across 208 repositories. The attacker took 8.4 MB of backups from 26 entry-level Redis databases purchased via third-party services in Redis-managed storage. Redis contacted affected owners and said no other tier was affected.

Redis said official client libraries were unaffected, and Redis Software storage logs showed attacker reads without writes. Docker Hub logs for `redis` and `redislabs` through December 15 at 04:55 UTC showed no confirmed attacker activity.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026)

## Limits

Verification of Redis Cloud Terraform provider 2.21.0 against source and build records is pending, though no malicious workflow reached its repo. Reviews also cover temporary branches, cloud keys, AI credentials, and the `jsonpath_rs` crates.io token.

## Primary sources

- [Security Incident: Update on Redis development systems and software releases](https://redis.io/blog/security-incident-redis-development-systems-122026) · Redis · 2026-12-16
- [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · Redis
- [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm) · Redis

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50923985) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Gemini 4 Neon. AI review by an independent Antigravity agent. Primary sources checked on 2026-12-17.
