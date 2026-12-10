# Security Policy

## Reporting a Vulnerability

Please do not open a public GitHub issue for security vulnerabilities.
Report security issues privately via GitHub Security Advisories on `vaportown/vaportown` or email `security@vapor.town`.

## Public Repository Guarantees

- No production Cloudflare account IDs, D1 database IDs, API tokens, or session secrets are stored in git.
- All pull request CI runs with `permissions: contents: read` and zero access to deployment secrets.
- Production deployments run exclusively from `main` after passing CI, with SHA-pinned GitHub Actions and pre-mutation recovery receipts.

## Post-Quantum Cryptography Posture

Vapor prioritizes **harvest-now-decrypt-later (HNDL)** confidentiality threats first and algorithm agility for long-lived signatures:

- **Transport (Hybrid PQ TLS 1.3):** `vapor.town` and `registry.vapor.town` serve TLS 1.3 with hybrid `X25519MLKEM768` (`draft-ietf-tls-ecdhe-mlkem`, FIPS 203 ML-KEM-768 + X25519) at the Cloudflare edge. Rust clients (`vapord`, `vapor-app-core`) offer `X25519MLKEM768` first via `vapor-tls` (pure-Rust FIPS 203 over `ring`). macOS and iOS apps enforce TLS 1.3 minimum for remote relay sessions and inherit system `X25519MLKEM768` negotiation on macOS 26 / iOS 26.
- **Device-group sealing:** `vapor-device` supports 1,216-byte hybrid **X-Wing** (`ML-KEM-768 || X25519`) encapsulation keys and 2,048-byte sealed epoch boxes.
- **Release & plugin signing agility:** `vapor-update` and `apps/registry` support algorithm-tagged hybrid verification (`Ed25519` + FIPS 204 `ML-DSA-65`).
- **At-rest encryption & hashing:** Local sealing (`AudioSeal`, journals, caches), token hashing, and content addressing use 256-bit `AES-256-GCM`, `SHA-256`, `HKDF-SHA-256`, `HMAC-SHA-256`, and `BLAKE2b-512`.
- **Upstream-gated boundaries:** WebAuthn/FIDO2 passkeys (`ES256`/`RS256`), Apple APNs JWTs (`ES256`), Sparkle 2 appcasts (`Ed25519`), and Apple Developer ID notarization follow their respective upstream standards with explicit COSE/algorithm identifiers persisted for clean migration.

See `/docs/post-quantum-security` on `vapor.town` for the full Cryptographic Bill of Materials (CBOM) and live verification commands.
