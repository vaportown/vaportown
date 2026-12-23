# Redis Cloud blocks password guesses after December breach

> When you enable SAML, your login stays local by default. Check MFA on that account. If you use packages.redis.io, replace the revoked key.

- Canonical URL: https://vapor.town/news/redis-linux-package-signing-key-rotation
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-17T05:18:59.643Z (Updated 2026-12-23T02:25:41.364Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

Redis Cloud keeps the owner’s login local when they enable SAML single sign-on. If you still sign in locally, use a unique password and enable multi-factor authentication. Redis says it blocked automated password guesses on December 21.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Local accounts after SAML activation](https://redis.io/docs/latest/operate/rc/security/access-control/saml-sso) · [Enforce multi-factor authentication in Redis Cloud](https://redis.io/docs/latest/operate/rc/security/access-control/multi-factor-authentication)

## Which logins to check

In its December 22 update, Redis reported no evidence that the guesses gave anyone access to a customer account. Separately, Redis restricted access gained with credentials exposed in the breach.

The owner can convert that login to SAML. Check any local backup logins, too. Owners can require multi-factor authentication for local users. For SAML users, set that requirement at the identity provider.

The attacker used stolen GitHub tokens to expose credentials in internal repositories. Redis had already notified the owners of 26 entry-level databases sold through third parties after an attacker stole 8.4 MB of backups.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Local accounts after SAML activation](https://redis.io/docs/latest/operate/rc/security/access-control/saml-sso) · [Enforce multi-factor authentication in Redis Cloud](https://redis.io/docs/latest/operate/rc/security/access-control/multi-factor-authentication)

## What to replace on APT and RPM hosts

If you use `packages.redis.io`, replace key `5F4349D6BF53AA0C` before your next install or update. Removing it leaves installed packages running.

On Debian and Ubuntu, follow the APT instructions to replace the key and verify its fingerprint. In scripts and Dockerfiles, replace `packages.redis.io/gpg` with `packages.redis.io/keys/deb`.

On Rocky Linux and AlmaLinux, remove `gpg-pubkey-bf53aa0c`. Verify the fingerprint of the key from `packages.redis.io/keys/rpm` before importing it and update the repository’s `gpgkey` URL.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026) · [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm)

## What Redis verified

Redis found no tampering in the releases it reviewed. It rebuilt all 13 binaries for Redis Cloud Terraform provider 2.21.0 from the tagged source. Each matched the published file byte for byte. Redis says there’s no need to roll back, pin versions, or reinstall.

[Redis report](https://redis.io/blog/security-incident-redis-development-systems-122026)

## Limits

Redis paused new releases while it restores its build systems. It says releases will resume as each pipeline comes back online.

## Primary sources

- [Security Incident: Update on Redis development systems and software releases](https://redis.io/blog/security-incident-redis-development-systems-122026) · Redis · 2026-12-16
- [Install Redis Open Source using APT](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/apt) · Redis
- [Install Redis Open Source using RPM](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/rpm) · Redis
- [Local accounts after SAML activation](https://redis.io/docs/latest/operate/rc/security/access-control/saml-sso) · Redis Docs
- [Enforce multi-factor authentication in Redis Cloud](https://redis.io/docs/latest/operate/rc/security/access-control/multi-factor-authentication) · Redis Docs

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50923985) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
