// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { POST_QUANTUM_READINESS_ARTICLE } from "./manifest";

const opening = `A TLS connection can use a post-quantum key exchange to download a release whose signature is entirely classical. Both checks can pass. Which one protects the update after you’ve copied it to another machine?

The connection negotiated a secret for that transfer. The updater on the second machine has a separate job. It must authenticate the file using keys it trusts. To understand a migration, follow the data past the end of the connection.`;

export const POST_POST_QUANTUM_READINESS = essay(POST_QUANTUM_READINESS_ARTICLE, "2026-12-13", opening, [
  {
    id: "threat-model",
    label: "Three questions about one download",
    note: {
      term: "Time horizon",
      anchor: "Classify the data before choosing what to test first.",
      text: "Traffic recorded today could be kept for later analysis. The relevant interval is how long the contents need to remain private, including copies in storage.",
    },
    body: `Here’s the inventory we’d want before describing a product as ready. The examples come from [Vapor 0.7.24](https://github.com/vaportown/vapor/tree/v0.7.24) and [Vapor for Mac 0.14.27](https://github.com/vaportown/vapor-mac/tree/v0.14.27).

| What needs protection? | Question | Evidence |
| --- | --- | --- |
| A private transfer | Could recorded traffic reveal information that will matter in ten years? | The group the two peers negotiated on that connection |
| Data shared with another device | Can all the clients receive and recover a new kind of encrypted key? | The writer, stored format, reader, and recovery tests |
| Software installed later | Which signatures does the recipient require? | The trust settings in the installed updater and its response to a missing signature |

For a public release, the file itself may have little need for secrecy. Its authenticity matters every time someone installs it. For a private device backup, confidentiality can matter long after the app version that created it has disappeared.

[NIST’s ML-KEM standard](https://csrc.nist.gov/pubs/fips/203/final) describes a way to establish a shared secret. [ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) is a digital signature standard. A test of one tells you nothing about whether the other ran.`,
  },
  {
    id: "rustls-ring-trap",
    label: "A TLS version leaves the key exchange undecided",
    note: {
      term: "Offer and selection",
      anchor: "A client can offer several key exchange groups in the same connection.",
      text: "A list of groups in a client configuration tells you what it can offer. The negotiated group describes the outcome for that peer.",
    },
    body: `Vapor’s [Rust configuration](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-tls/src/lib.rs#L46-L78) starts with a rustls provider and builds a list of supported groups. The first is \`X25519MLKEM768\`. It combines X25519 with ML-KEM-768. Classical groups follow. Reading the name of the underlying cryptography library in a dependency list would miss this configuration.

Try the [two handshake tests](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-tls/src/lib.rs#L361-L421) with stable Rust from the root of the CLI source tree.

\`\`\`sh
cargo test --locked -p vapor-tls --lib tls13_handshake
\`\`\`

One test gives the server the hybrid group. The other gives it a classical configuration. Both use TLS 1.3. The first negotiates \`X25519MLKEM768\` and the second negotiates \`X25519\`. The control explains why “TLS 1.3” in a connection report is insufficient evidence.

The [Swift relay client](https://github.com/vaportown/vapor-mac/blob/v0.14.27/Sources/VaporMacCore/VaporClient.swift#L174-L186) and [plugin catalog client](https://github.com/vaportown/vapor-mac/blob/v0.14.27/Sources/VaporMacCore/OfficialPluginCatalog.swift#L22-L32) set a TLS 1.3 minimum. [Apple describes the offer](https://support.apple.com/en-us/122756) made by systems including macOS Tahoe 26 and iOS 26. The server can select another supported group.

If Cloudflare terminates the connection, [the client-to-edge handshake](https://developers.cloudflare.com/ssl/post-quantum-cryptography/) describes that hop. For a request that continues to a separate origin, [the origin connection](https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-to-origin/) has its own negotiation. A Worker that answers the request at the edge might have no such second hop.`,
  },
  {
    id: "wire-caps",
    label: "Why 1,216 bytes appears twice",
    note: {
      term: "Key box",
      anchor: "A device record can contain one sealed copy of a key for each recipient.",
      text: "The sample calculation excludes the recipients’ identifiers, public keys, record signature, and other metadata. Measure the complete encoding before setting a request limit.",
    },
    body: `[RFC 10024](https://www.rfc-editor.org/rfc/rfc10024.html) gives two useful sizes for \`X25519MLKEM768\`. The client sends a 1,184-byte ML-KEM encapsulation key and a 32-byte X25519 public key. The server sends a 1,088-byte ciphertext and its own 32-byte public key. That’s **1,216 bytes** from the client and **1,120** from the server for those fields alone.

The [X-Wing draft](https://datatracker.ietf.org/doc/draft-connolly-cfrg-xwing-kem/) gives the same pair of sizes for its encapsulation key and ciphertext. It defines a separate construction. The shared lengths make a poor way to identify a protocol.

[Vapor’s device record](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-device/src/record.rs#L24-L38) accepts a 32-byte or 1,216-byte box key and limits a sealed box to 2,048 bytes. A [format test](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-device/src/tests/mod.rs#L462-L498) uses 1,180 bytes of repeated sample data to stand in for a sealed box. It estimates 1,120 bytes for ciphertext, 32 for a wrapped key, 16 for a tag, and 12 for framing.

That test verifies that a signed record can carry the bytes. It also rejects neighboring key lengths of 1,215 and 1,217. It doesn’t encrypt a device secret or demonstrate recovery on a phone.

Try three devices and one recovery box in the [message size calculator](/tools/post-quantum-readiness-calculator). Four boxes occupy 4,720 bytes. Separately encoding each in padded Base64 gives 6,304 characters. Encoding all four as one string gives 6,296. You can reproduce the difference without any keys.

\`\`\`python
from base64 import b64encode

box = bytes(1180)
print(len(box) * 4)
print(len(b64encode(box)) * 4)
print(len(b64encode(box * 4)))
\`\`\`

The eight-character difference comes from rounding each field to a whole Base64 block. Size limits on individual fields, serialized records, and whole requests can each reject different inputs.`,
  },
  {
    id: "signature-agility",
    label: "Read the keys that ship with the verifier",
    body: `The [updater](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-update/src/manifest.rs#L75-L173) understands Ed25519 and ML-DSA-65 signatures. Configure both kinds of public key and the verifier requires a valid signature from each family over the same manifest. The [test with two keys](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-update/src/manifest.rs#L327-L370) exercises that rule.

Look at the [release key list in the same tag](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-update/src/keys.rs#L34-L38). It contains one untagged key. The parser treats that form as Ed25519. A passing test for two families tells us the verifier can enforce both when configured. The key list in this release asks for Ed25519.

This is also a size change. [Ed25519](https://www.rfc-editor.org/rfc/rfc8032.html) adds 64 bytes per signature and [ML-DSA-65](https://www.rfc-editor.org/rfc/rfc9964.html) adds 3,309. Keeping both takes 3,373 bytes before encoding. Check the oldest updater you support against the complete signed file.

Plugins have a [separate verifier](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-store/src/plugins.rs#L190-L215). The hybrid path requires a second signature when supplied with the corresponding publisher key. Check which path the installer calls and what it supplies. A second field in a package alone can’t establish enforcement.`,
  },
  {
    id: "cbom",
    label: "What to write in the inventory",
    body: `A cryptographic bill of materials, or CBOM, can start as a short table. Include the operation, version, and owner of the choice. Keep the observation narrow enough that somebody else can repeat it.

| Component | What we can establish from this release | Next evidence to collect |
| --- | --- | --- |
| Rust relay client | Local peers negotiated each of the two tested groups | Negotiated group for each supported deployment |
| Apple clients | The two configurations set a minimum protocol version | System version and group selected for the connection |
| Device records | The decoder accepted the simulated hybrid record | A writer and recovery client exchanging a usable key |
| Release updater | One family in the shipped list, both required under a two-family policy | Behavior of old clients during a key transition |
| Plugin installer | A verifier can require a second publisher signature | The keys and verification path selected for the package |

For a migration plan, add readers you don’t control. A device that reconnects once a year and a recovery tool kept on removable media may set a longer schedule than the app store.`,
  },
  {
    id: "verify",
    label: "Repeat the source checks",
    body: `From the same CLI checkout, run the three library suites together.

\`\`\`sh
cargo test --locked -p vapor-tls -p vapor-device -p vapor-update --lib
\`\`\`

On an Apple silicon Mac the command ran 5 TLS, 23 device, and 38 updater tests. The device suite left out a fixture writer and an exhaustive byte test. This is local implementation evidence. For a deployment review, keep the [versioned checklist](/docs/post-quantum-security) next to the records of actual connections, key policy, and recovery exercises.`,
  },
]);
