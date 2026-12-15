# Paired Sessions on an iPhone simulator

The journey runs the native iOS reader against an actual workerd Worker, D1, account Durable Object and a release-profile host. It creates a disposable simulator, a private home, a separate synthetic local person credential and two synthetic signed-in iOS identities. No production issuer or user account is used. The fixture records the phone reader’s timed reads and accepted subscription upgrades separately from its setup requests.

Use a Mac with Xcode, an installed iOS simulator runtime, XcodeGen, the stable Rust arm64 iOS simulator target, Python 3.11.4+, and the pinned Node and Bun versions. Provide checkouts containing the paired host bridge, app-core Sessions reader, and Vapor Mac/iOS view, plus the matching app-core SDK artifacts. Install the cloud repository’s locked dependencies first. The Rust builds run offline and Xcode uses the pinned package versions.

    python3 tests/journeys/paired-sessions-ios/run.py \
      --bridge /path/to/vapor-host --sdk-source /path/to/vapor-reader \
      --mac /path/to/vapor-mac --sdk-artifacts /path/to/verified-sdk \
      --runtime com.apple.CoreSimulator.SimRuntime.iOS-26-5 --output /path/to/new-receipt-directory

An optional scratch-only Cargo target directory and cloned public Xcode package directory can speed up repeat runs. The runner archives the exact committed HEAD of each of the four checkouts. Working-tree and ignored files stay outside the fixture. The relay installs dependencies from its committed lockfile using the offline Bun cache. Its simulator-only binary accepts only this fixture’s loopback origin, synthetic host, and fake iOS bearer. A first-launch fixture seeds the disposable simulator Keychain through the production store. The cold relaunch reuses the saved public locator. The test runner uses the only device and private host it creates, and removes both after the test.

The XCTest starts with the scoped timed-read fallback and then opens the actual multiplexed subscription. It selects and reopens an exact reviewed revision, loses and reconnects the private host, removes the row while the app is terminated, sees it only after a new review, and verifies an offline grant revocation on cold launch. The host separately denies an unrelated local profile and a second phone. The output includes an Xcode result bundle, transport counts and the four immutable source commits, the base SDK checksum and the final simulator library checksum. This establishes isolated simulator behavior.

While the host is offline, the iPhone opens a personal Sessions table exported by the published Vapor UI 0.1.4 store through the system Files picker. The new reader must apply its Conversation column name before any row returns, then use it with the current authorized row and restore the shipped layout. The layout file contains no host grant or credential.
