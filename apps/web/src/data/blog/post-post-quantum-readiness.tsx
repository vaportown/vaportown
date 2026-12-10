// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument } from "./types";

const CODE_VAPOR_TLS = `/// Standard TLS 1.3 hybrid post-quantum key exchange (0x11EC, X25519MLKEM768)
/// over ring: ML-KEM-768 encapsulation key (1184 B) || X25519 public key (32 B).
pub fn crypto_provider() -> CryptoProvider {
    let mut provider = rustls::crypto::ring::default_provider();
    provider.kx_groups = vec![
        X25519MLKEM768,
        rustls::crypto::ring::kx_group::X25519,
        rustls::crypto::ring::kx_group::SECP256R1,
        rustls::crypto::ring::kx_group::SECP384R1,
    ];
    provider
}`;

const CODE_DEVICE_BOX = `/// Byte length of a classical X25519 box public key.
pub const X25519_BOX_KEY_BYTES: usize = 32;
/// Byte length of a hybrid X-Wing (ML-KEM-768 || X25519) box encapsulation key.
pub const XWING_BOX_KEY_BYTES: usize = 1216;
/// Ceiling for one sealed epoch box (fits 1120 B X-Wing CT + wrapped key + AEAD tag).
pub const MAX_BOX_BYTES: usize = 2048;`;

const CODE_VERIFY_TLS = `# 1. Verify Cloudflare edge TLS 1.3 + X25519MLKEM768 negotiation (OpenSSL 3.5+)
openssl s_client -connect vapor.town:443 -servername vapor.town -tls1_3 -groups X25519MLKEM768 </dev/null 2>&1 \\
  | grep -E "Protocol|Peer Temp Key|Server Temp Key"

# 2. Verify Rust hybrid TLS handshake & 1-RTT classical fallback in 10 ms (no network)
cargo test -p vapor-tls

# 3. Verify hybrid Ed25519 + ML-DSA-65 release manifest & plugin verification
cargo test -p vapor-update -p vapor-store -- manifest plugins`;

const MARKDOWN_BODY = `Post-quantum cryptography has an engineering signal-to-noise problem. Half the internet treats it like a compliance checkbox to defer until 2030; the other half writes panicked migration checklists that tell you to rip out AES-256-GCM and SHA-256 tomorrow morning.

Neither helps a real engineering team shipping Rust daemons, Apple native apps, and Cloudflare Workers. When we audited all 11 repositories across the Vapor ecosystem to make every Vapor project post-quantum ready, the exercise paid off immediately: not because we rewrote working symmetric encryption, but because a real Cryptographic Bill of Materials (CBOM) caught three subtle, load-bearing gaps before they turned into painful post-launch migrations.

## Start with the threat model, not an algorithm checklist

Shor's algorithm and Grover's algorithm do not threaten every primitive on the same clock. Splitting a codebase into four priority buckets keeps velocity high and eliminates verification theater:

1. **P0 (Urgent today, Harvest Now, Decrypt Later):** Asymmetric key exchange and long-lived end-to-end encryption (TLS key exchange, sealed device-group keys, encrypted carries). Traffic or ciphertexts collected today can be stored and decrypted years from now. Adopt **hybrid post-quantum** key exchange immediately: \`X25519MLKEM768\` (NIST FIPS 203 ML-KEM-768 + X25519) for TLS 1.3 and **X-Wing** (\`ML-KEM-768 || X25519\`) for application-layer key sealing.
2. **P1 (High leverage now, wire-format agility for signatures):** Release manifests, plugin registries, and signed chains. Classical Ed25519 cannot be retroactively forged to read past traffic, so there is no HNDL emergency. Key rings and signed wire formats ossify once deployed, however, so make manifests algorithm-tagged and ready for hybrid \`Ed25519\` + NIST FIPS 204 \`ML-DSA-65\` verification before minting long-lived signing keys.
3. **P2 (Already quantum-safe, do not rewrite):** 256-bit authenticated encryption (\`AES-256-GCM\`), 256-bit MACs/KDFs (\`HMAC-SHA-256\`, \`HKDF-SHA-256\`), and 256/512-bit hashes (\`SHA-256\`, \`BLAKE2b-512\`). Grover's algorithm gives at most a quadratic speedup, leaving 256-bit symmetric keys with at least 128 bits of post-quantum security. Keep them untouched.
4. **P3 (Upstream-gated platform standards, be honest and stay agile):** WebAuthn/FIDO2 passkeys (\`ES256\`/\`RS256\`), Apple APNs JWTs (\`ES256\`), Sparkle 2 appcasts (\`Ed25519\`), and Apple Developer ID notarization. Persist explicit COSE/algorithm identifiers in your storage schemas, enforce TLS 1.3 around them, and document the boundary plainly.

## The three concrete catches in our 11-repo Vapor audit

### 1. \`rustls\` + \`ring\` silently drops post-quantum TLS behind Cloudflare

\`vapor.town\` runs on Cloudflare, which already terminates TLS 1.3 with \`X25519MLKEM768\`. Yet our Rust daemon (\`vapord\`) and FFI client (\`vapor-app-core\`) pinned \`rustls 0.23\` with the \`ring\` provider to keep static Linux \`musl\` binaries small and avoid C/CMake cross-compilation chains.

Because \`ring\` does not implement ML-KEM, every Rust connection to \`vapor.town\` Cloud Relay and sync silently negotiated classical \`X25519\` only.

Switching \`rustls\` to \`aws-lc-rs\` would solve TLS in one line, but it adds C/CMake cross-build friction for \`aarch64-unknown-linux-musl\` and Apple XCFrameworks and inflates static release binaries by 1–2 MiB against our code-enforced \`budgets.json\`. Instead, we built a small, \`#![forbid(unsafe_code)]\` workspace crate, \`vapor-tls\`, that keeps \`ring\` as the classical provider and prepends a pure-Rust \`SupportedKxGroup\` implementing \`NamedGroup::X25519MLKEM768\` (\`0x11EC\`, \`draft-ietf-tls-ecdhe-mlkem\`) over \`fips203\` ML-KEM-768:

\`\`\`rust
${CODE_VAPOR_TLS}
\`\`\`

Exposing \`hybrid_component()\` lets \`rustls\` send both \`X25519MLKEM768\` (1,216-byte client share: \`ML-KEM-768 EK || X25519 PK\`) and \`X25519\` in the initial \`ClientHello\`. PQ-capable edges like Cloudflare negotiate \`X25519MLKEM768\` in 1 RTT; classical-only peers fall back to \`X25519\` in 1 RTT with no \`HelloRetryRequest\` penalty.

### 2. Catching a 512-byte wire cap before E2EE sealing ships

The single highest-leverage catch in the audit was \`crates/vapor-device/src/record.rs\`. Vapor's device-group chain defines the signed membership records that seal shared epoch keys to each of a person's devices and recovery keys. Because epoch sealing has not shipped yet, the record format was still hardcoded to:

- \`BoxKey(32)\`: pure classical X25519
- \`MAX_BOX_BYTES = 512\`: too small for a lattice ciphertext
- \`MAX_STRING = 1100\`: too short for hex-encoded hybrid keys or boxes

A hybrid **X-Wing** (\`ML-KEM-768 || X25519\`) public encapsulation key is **1,216 bytes** (2,432 hex characters), and a sealed epoch box is **~1,180 bytes** (\`1,120 B\` ciphertext + 32 B wrapped key + 16 B AEAD tag + framing). Catching that before the wire format froze let us widen \`BoxKey\` to accept 1,216-byte X-Wing keys, raise \`MAX_BOX_BYTES\` to \`2048\`, raise \`MAX_STRING\` to \`4160\`, and verify worst-case 256-device records inside a 2 MiB record cap with full property and mutation tests.

### 3. Algorithm-tagged hybrid signing before release key rings freeze

In \`crates/vapor-update/src/keys.rs\`, Vapor's release signing key ring (\`RELEASE_KEYS\`) was still empty. Rather than locking \`vapor-release.json\` to bare Ed25519 strings, we updated \`vapor-update\` and \`vapor-store\` (alongside \`vaportown/apps/registry\`) to support algorithm-tagged keys (\`ed25519:<b64>\`, \`mldsa65:<b64>\`) and fail-closed **hybrid verification**: whenever both classical and FIPS 204 \`ML-DSA-65\` keys are pinned, both signatures must verify over the exact manifest bytes.

## Apple platforms: enforce TLS 1.3 minimum

On macOS 26 and iOS 26, Apple's \`URLSession\` and \`WKWebView\` (\`Network.framework\`) negotiate \`X25519MLKEM768\` automatically for TLS 1.3 connections. To ensure remote Cloud Relay and plugin registry traffic cannot be downgraded to TLS 1.2, \`vapor-mac\` now enforces \`config.tlsMinimumSupportedProtocolVersion = .TLSv13\` in \`VaporClient.makeRelaySessionConfiguration()\` and \`OfficialPluginCatalog\`, while leaving local \`http://127.0.0.1:7845\` loopback traffic unaffected.

In \`vapor-browser\`, stored passkeys (\`PasskeyRecord\`) now explicitly persist the COSE \`algorithm\` identifier (\`-7\` for \`ES256\`, with backward-compatible decoding for legacy records) so future W3C/FIDO2 post-quantum COSE algorithms plug in without a breaking database migration.

## Cryptographic Bill of Materials (CBOM) across Vapor

| Surface | Repository | Primitives | Threat Class | Post-Quantum Status |
| :--- | :--- | :--- | :--- | :--- |
| Cloud Relay & Sync TLS (Rust) | \`vapor\` (\`vapor-tls\`) | \`X25519MLKEM768\` (FIPS 203 + X25519) over \`ring\` | P0 (HNDL) | **Hybrid PQ active** (1-RTT fallback) |
| Cloud Relay & Browsing TLS (Apple) | \`vapor-mac\`, \`vapor-browser\` | \`URLSession\` / \`WKWebView\` TLS 1.3 min | P0 (HNDL) | **Native PQ on macOS/iOS 26** + TLS 1.3 floor |
| Edge TLS (\`vapor.town\`, \`registry.vapor.town\`) | \`vaportown\` | Cloudflare TLS 1.3 \`X25519MLKEM768\` + HSTS | P0 (HNDL) | **Hybrid PQ active** at edge |
| Device-group epoch boxes | \`vapor\` (\`vapor-device\`) | Hybrid X-Wing (\`1,216 B\` PK, \`2,048 B\` box cap) | P0 (HNDL) | **Wire-ready before sealing ships** |
| CLI self-update & plugin bundles | \`vapor-update\`, \`vapor-store\`, \`vaportown\` | \`Ed25519\` + FIPS 204 \`ML-DSA-65\` hybrid | P1 (Signing) | **Algorithm-agile & hybrid verified** |
| At-rest audio, journals, caches, tokens | \`vapor-mac\`, \`vapor\`, \`vaportown\` | \`AES-256-GCM\`, \`HKDF-SHA-256\`, \`HMAC-SHA-256\`, \`SHA-256\` | P2 (Symmetric) | **Already PQ-safe** (≥128-bit PQ margin) |
| Passkeys, APNs, Sparkle, Notarization | \`vapor-browser\`, \`vapor-mac\`, \`vaportown\` | \`ES256\`, \`RS256\`, \`Ed25519\` | P3 (Upstream) | Explicit COSE/alg metadata stored; tracks upstream |

## How to verify your own stack in 60 seconds

\`\`\`bash
${CODE_VERIFY_TLS}
\`\`\`

Use our interactive [Post-Quantum Wire-Budget & Readiness Calculator](/tools/post-quantum-readiness-calculator) to size your own TLS \`ClientHello\`, E2EE envelope, and signature budgets, or read the living [Vapor Post-Quantum Security CBOM](/docs/post-quantum-security).
`;

export const POST_POST_QUANTUM_READINESS: BlogPostDocument = {
  slug: "post-quantum-readiness",
  title: "Post-quantum readiness across a Rust, Swift, and Cloudflare stack",
  dek: "Why AES-256-GCM stayed untouched, how rustls with ring misses X25519MLKEM768 behind Cloudflare, and the 512-byte E2EE cap we caught early.",
  category: "Security engineering",
  publishedAt: "2026-12-09",
  readingMinutes: 11,
  indexable: true,
  headings: [
    { id: "threat-model", label: "Threat-model triage" },
    { id: "rustls-ring-trap", label: "The rustls + ring trap" },
    { id: "wire-caps", label: "Sizing E2EE boxes for X-Wing" },
    { id: "signature-agility", label: "Hybrid Ed25519 + ML-DSA-65 signing" },
    { id: "cbom", label: "11-repo Vapor CBOM" },
    { id: "verify", label: "Verify in 60 seconds" },
  ],
  highlights: [
    "Prioritize Harvest Now, Decrypt Later (TLS + E2EE boxes) today; leave 256-bit AES-GCM and SHA-256 untouched.",
    "Keep rustls on ring and prepend pure-Rust FIPS 203 X25519MLKEM768 to avoid aws-lc-rs static binary bloat on Linux musl.",
    "Widen device-group box keys to 1,216 B (X-Wing) and box caps to 2,048 B before shipping E2EE sealing.",
    "Make release and plugin signing manifests algorithm-tagged for hybrid Ed25519 + FIPS 204 ML-DSA-65 before key rings freeze.",
  ],
  review: {
    author: "Vapor engineering",
    reviewer: "Cryptographic audit across all 11 vaportown repositories",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-09",
  },
  markdownBody: MARKDOWN_BODY,
  renderBody: () => (
    <>
      <ProseWithNote
        note={
          <MarginNote id="note-audit-scope" term="Audit scope" number={1}>
            Every finding in this post comes from auditing all 11{" "}
            <code>vaportown/*</code> repositories (Rust, Swift, TypeScript, and
            Cloudflare Workers) against NIST FIPS 203 (ML-KEM) and FIPS 204
            (ML-DSA) on 2026-12-09.
          </MarginNote>
        }
      >
        <p>
          Post-quantum cryptography has an engineering signal-to-noise problem.
          Half the industry treats it like a compliance checkbox to defer until
          2030; the other half writes panicked checklists telling you to rewrite
          working <code>AES-256-GCM</code> and <code>SHA-256</code> code
          tomorrow morning. Neither helps a team shipping Rust daemons, Apple
          native apps, and Cloudflare Workers.
        </p>
        <p>
          When we audited all 11 repositories across the Vapor ecosystem, a real
          Cryptographic Bill of Materials (CBOM) caught three load-bearing gaps
          before they ossified into production wire formats, and confirmed that
          most of our local at-rest cryptography needed zero changes at all.
        </p>
      </ProseWithNote>

      <SectionHeading id="threat-model">
        Start with the threat model, not an algorithm checklist
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-shor-grover" term="Shor vs. Grover" number={2}>
            Shor&apos;s algorithm breaks RSA, ECDSA, Ed25519, and X25519 in
            polynomial time. Grover&apos;s algorithm offers at most a quadratic
            speedup against symmetric ciphers, leaving 256-bit keys with ≥128
            bits of post-quantum security.
          </MarginNote>
        }
      >
        <p>
          Not every cryptographic primitive faces the same deadline.{" "}
          <MarginTerm noteId="note-shor-grover" number={2}>
            Harvest Now, Decrypt Later (HNDL)
          </MarginTerm>{" "}
          applies strictly to <strong>confidentiality protected by asymmetric key
          exchange</strong>: an adversary can record TLS handshakes or sealed
          cloud ciphertexts today and decrypt them once a cryptographically
          relevant quantum computer exists.
        </p>
        <p>
          Digital signatures cannot be retroactively forged to read past
          traffic, yet their wire formats and pinned key rings are the hardest
          things to change after deployment. Separating our CBOM into four
          buckets gave us a clear engineering sequence:
        </p>
      </ProseWithNote>

      <TakeawayCard
        title="The four-bucket post-quantum adoption rule"
        items={[
          "P0 (Act now): Hybrid post-quantum key exchange for TLS 1.3 (X25519MLKEM768) and E2EE key sealing (X-Wing = ML-KEM-768 + X25519).",
          "P1 (Design agility now): Algorithm-tagged manifests and hybrid Ed25519 + ML-DSA-65 verification for release updaters and package registries.",
          "P2 (Leave alone): AES-256-GCM, HKDF-SHA-256, HMAC-SHA-256, SHA-256, and BLAKE2b-512 already hold strong post-quantum security margins.",
          "P3 (Be honest & store alg IDs): WebAuthn/FIDO2 passkeys, Apple APNs JWTs, Sparkle 2, and Developer ID notarization follow upstream standards.",
        ]}
      />

      <SectionHeading id="rustls-ring-trap">
        The rustls + ring trap behind Cloudflare
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-size-budgets" term="Size budgets" number={3}>
            Vapor enforces release binary ceilings in <code>budgets.json</code>{" "}
            and bans <code>aws-lc-rs</code> from shipped binaries in{" "}
            <code>scripts/verify-repo.sh</code> to keep static Linux musl and
            Apple XCFrameworks lean.
          </MarginNote>
        }
      >
        <p>
          <code>vapor.town</code> runs behind Cloudflare, which already offers{" "}
          <code>X25519MLKEM768</code> on every TLS 1.3 edge connection. Yet our
          Rust daemon (<code>vapord</code>) and shared client core (
          <code>vapor-app-core</code>) pinned <code>rustls 0.23</code> with the{" "}
          <code>ring</code> crypto provider. Because <code>ring</code> does not
          implement ML-KEM, every Rust connection silently fell back to
          classical X25519.
        </p>
        <p>
          Switching <code>rustls</code> to <code>aws-lc-rs</code> enables{" "}
          <code>X25519MLKEM768</code> in one feature flag, but adds C/CMake
          cross-compilation complexity for <code>aarch64-unknown-linux-musl</code>{" "}
          and inflates static binaries by 1–2 MiB. Instead, we added a compact{" "}
          <code>#![forbid(unsafe_code)]</code> crate, <code>vapor-tls</code>,
          that keeps <code>ring</code> and prepends a pure-Rust{" "}
          <code>SupportedKxGroup</code> implementing{" "}
          <code>NamedGroup::X25519MLKEM768</code> (<code>0x11EC</code>,{" "}
          <code>draft-ietf-tls-ecdhe-mlkem</code>) over <code>fips203</code>{" "}
          ML-KEM-768:
        </p>
      </ProseWithNote>

      <CodeBlock
        title="crates/vapor-tls/src/lib.rs"
        lang="rust"
        code={CODE_VAPOR_TLS}
      />

      <ProseWithNote
        note={
          <MarginNote id="note-byte-order" term="Byte order matters" number={4}>
            In <code>X25519MLKEM768</code> (<code>0x11EC</code>), the ML-KEM-768
            share comes <em>first</em> (1,184 B client / 1,088 B server) and
            X25519 comes second (32 B), the opposite of older Kyber draft groups.
          </MarginNote>
        }
      >
        <p>
          By implementing <code>hybrid_component()</code> on the active key
          exchange, <code>rustls</code> sends both the 1,216-byte{" "}
          <code>X25519MLKEM768</code> key share and a 32-byte{" "}
          <code>X25519</code> key share in the initial <code>ClientHello</code>.
          Cloudflare negotiates hybrid post-quantum TLS 1.3 in 1 RTT, and
          classical-only servers fall back to <code>X25519</code> in 1 RTT with
          zero <code>HelloRetryRequest</code> round-trip penalty.
        </p>
      </ProseWithNote>

      <SectionHeading id="wire-caps">
        Catching a 512-byte E2EE cap before sealing ships
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-xwing-sizes" term="X-Wing sizes" number={5}>
            An X-Wing public key is 1,216 B (1,184 B ML-KEM-768 EK + 32 B X25519
            PK). Its ciphertext is 1,120 B, so wrapping a 32-byte epoch key with
            AEAD takes ~1,180 B.
          </MarginNote>
        }
      >
        <p>
          The highest-leverage finding in our audit was{" "}
          <code>crates/vapor-device/src/record.rs</code>. Vapor&apos;s
          device-group chain stores signed membership records and sealed epoch
          boxes so a person&apos;s own devices can share keys without trusting
          the relay. Before our audit, the record format still fixed{" "}
          <code>BoxKey(32)</code>, <code>MAX_BOX_BYTES = 512</code>, and a
          canonical JSON string cap of <code>1,100</code> bytes, half the width
          needed for a single hex-encoded lattice public key.
        </p>
        <p>
          Because epoch sealing had not yet shipped, we widened{" "}
          <code>BoxKey</code> to accept 1,216-byte hybrid X-Wing keys, raised{" "}
          <code>MAX_BOX_BYTES</code> to <code>2,048</code>, raised{" "}
          <code>MAX_STRING</code> to <code>4,160</code>, and verified worst-case
          256-device group records inside a 2 MiB record cap with property and
          mutation tests.
        </p>
      </ProseWithNote>

      <CodeBlock
        title="crates/vapor-device/src/record.rs"
        lang="rust"
        code={CODE_DEVICE_BOX}
      />

      <SectionHeading id="signature-agility">
        Hybrid Ed25519 + ML-DSA-65 signing agility
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-fail-closed" term="Fail-closed hybrid" number={6}>
            When a key ring pins both <code>ed25519:</code> and{" "}
            <code>mldsa65:</code> keys, <code>vapor-update</code> requires valid
            signatures from <em>both</em> families over the exact manifest bytes.
          </MarginNote>
        }
      >
        <p>
          Both <code>vapor-update</code> (CLI self-updates) and{" "}
          <code>vapor-store</code> / <code>apps/registry</code> (signed{" "}
          <code>.vpkg</code> plugins) now support algorithm-tagged hybrid
          verification pairing classical <code>Ed25519</code> with NIST FIPS 204{" "}
          <code>ML-DSA-65</code> (1,952-byte public key, 3,309-byte signature,
          explicit domain-separation context). On Apple platforms,{" "}
          <code>vapor-mac</code> enforces <code>.TLSv13</code> minimum for
          remote relay and registry connections so macOS 26 / iOS 26 system{" "}
          <code>X25519MLKEM768</code> negotiation cannot be downgraded, and{" "}
          <code>vapor-browser</code> persists explicit COSE algorithm IDs on
          every stored passkey record.
        </p>
      </ProseWithNote>

      <SectionHeading id="cbom">
        The 11-repository Vapor CBOM
      </SectionHeading>

      <TufteScrollTable>
        <table>
          <caption>
            Cryptographic Bill of Materials across vaportown/* (audited 2026-12-09).
          </caption>
          <thead>
          <tr>
            <th>Surface</th>
            <th>Repositories</th>
            <th>Primitives</th>
            <th>Priority</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Rust Cloud Relay &amp; Sync TLS</td>
            <td>
              <code>vapor</code> (<code>vapor-tls</code>)
            </td>
            <td>
              <code>X25519MLKEM768</code> (FIPS 203 + X25519) over <code>ring</code>
            </td>
            <td>P0 (HNDL)</td>
            <td>Hybrid PQ active (1-RTT fallback)</td>
          </tr>
          <tr>
            <td>Apple Cloud Relay &amp; WebKit TLS</td>
            <td>
              <code>vapor-mac</code>, <code>vapor-browser</code>
            </td>
            <td>
              <code>URLSession</code> / <code>WKWebView</code> TLS 1.3 minimum
            </td>
            <td>P0 (HNDL)</td>
            <td>Native PQ on macOS/iOS 26 + TLS 1.3 floor</td>
          </tr>
          <tr>
            <td>Edge TLS &amp; HSTS</td>
            <td>
              <code>vaportown</code>
            </td>
            <td>
              Cloudflare TLS 1.3 <code>X25519MLKEM768</code> + HSTS
            </td>
            <td>P0 (HNDL)</td>
            <td>Hybrid PQ active at edge</td>
          </tr>
          <tr>
            <td>Device-group epoch boxes</td>
            <td>
              <code>vapor</code> (<code>vapor-device</code>)
            </td>
            <td>
              Hybrid X-Wing (<code>1,216 B</code> PK, <code>2,048 B</code> box cap)
            </td>
            <td>P0 (HNDL)</td>
            <td>Wire-ready before sealing ships</td>
          </tr>
          <tr>
            <td>Release &amp; plugin signing</td>
            <td>
              <code>vapor-update</code>, <code>vapor-store</code>,{" "}
              <code>vaportown</code>
            </td>
            <td>
              <code>Ed25519</code> + FIPS 204 <code>ML-DSA-65</code> hybrid
            </td>
            <td>P1 (Agility)</td>
            <td>Algorithm-tagged &amp; hybrid verified</td>
          </tr>
          <tr>
            <td>At-rest sealing, journals, tokens</td>
            <td>
              <code>vapor-mac</code>, <code>vapor</code>, <code>vaportown</code>
            </td>
            <td>
              <code>AES-256-GCM</code>, <code>HKDF-SHA-256</code>,{" "}
              <code>HMAC-SHA-256</code>, <code>SHA-256</code>
            </td>
            <td>P2 (Safe)</td>
            <td>Already PQ-safe (≥128-bit PQ margin)</td>
          </tr>
          <tr>
            <td>Passkeys, APNs, Sparkle, Notarization</td>
            <td>
              <code>vapor-browser</code>, <code>vapor-mac</code>,{" "}
              <code>vaportown</code>
            </td>
            <td>
              <code>ES256</code>, <code>RS256</code>, <code>Ed25519</code>
            </td>
            <td>P3 (Upstream)</td>
            <td>Explicit COSE/alg IDs stored; tracks upstream</td>
          </tr>
        </tbody>
        </table>
      </TufteScrollTable>

      <SectionHeading id="verify">
        Verify your stack in 60 seconds
      </SectionHeading>

      <CodeBlock
        title="Verify edge TLS, Rust hybrid KX, and hybrid signatures"
        lang="bash"
        code={CODE_VERIFY_TLS}
      />

      <p>
        Want to size your own TLS <code>ClientHello</code>, E2EE envelope, or
        release signature budgets? Try the{" "}
        <a href="/tools/post-quantum-readiness-calculator">
          Post-Quantum Wire-Budget &amp; Readiness Calculator
        </a>
        , or inspect the living{" "}
        <a href="/docs/post-quantum-security">
          Vapor Post-Quantum Security CBOM
        </a>
        .
      </p>
    </>
  ),
};
