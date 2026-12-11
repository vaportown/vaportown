# Paired Sessions on an iPhone simulator

The journey runs the native iOS reader against an actual workerd Worker, D1, account Durable Object and a release-profile host. It creates a disposable simulator, a private home, a separate synthetic local person credential and two synthetic signed-in iOS identities. No production issuer or user account is used. The fixture records the phone reader’s timed reads and accepted subscription upgrades separately from its setup requests.

Use a Mac with Xcode, an installed iOS simulator runtime, XcodeGen, the stable Rust arm64 iOS simulator target, Python 3.11.4+, and the pinned Node dependencies. Provide checkouts containing the paired host bridge, app-core Sessions reader and Vapor Mac/iOS view, plus the matching app-core SDK artifacts. Install the cloud repository’s locked dependencies first. The Rust builds run offline and Xcode uses the pinned package versions.

    python3 tests/journeys/paired-sessions-ios/run.py \
      --bridge /path/to/vapor-host --sdk-source /path/to/vapor-reader \
      --mac /path/to/vapor-mac --sdk-artifacts /path/to/verified-sdk \
      --runtime com.apple.CoreSimulator.SimRuntime.iOS-26-5 --output /path/to/new-receipt-directory

An optional scratch-only Cargo target directory and cloned public Xcode package directory can speed up repeat runs. The runner archives the exact committed HEAD of each of the four checkouts. Working-tree and ignored files stay outside the fixture. The relay installs dependencies from its committed lock file using the offline npm cache. Its simulator-only binary accepts only this fixture’s loopback origin, synthetic host and fake iOS bearer. A first-launch fixture seeds the disposable simulator Keychain through the production store. The cold relaunch reuses the saved public locator. The test runner uses the only device and private host it creates, and removes both after the test.

The XCTest starts with the scoped timed-read fallback and then opens the actual multiplexed subscription. It selects and reopens an exact reviewed revision, loses and reconnects the private host, removes the row while the app is terminated, sees it only after a new review, and verifies an offline grant revocation on cold launch. The host separately denies an unrelated local profile and a second phone. The output includes an Xcode result bundle, transport counts and the four immutable source commits, the base SDK checksum and the final simulator library checksum. This establishes isolated simulator behavior.

Add `--fuel` to exercise the separate financial grant with the shared native chart. The host commits four synthetic Mission passes through the store's normal claim, checkpoint, and settle operations. The person reviews three passes for one receiving device. A second phone and a local display profile must both be refused. The simulator opens the previously saved Sessions presentation through the Files picker while its host is offline. After the host returns, the test selects a public Fuel locator through Files, checks the exact amount and mark, and verifies loss of access across disconnection, revocation and relaunch. Workerd counts successful financial reads from the iOS application independently of the fixture controller.

The saved v1 Sessions view in `sessions-personal-0.1.4.json` was exported by the published Vapor UI 0.1.4 store with the first column renamed to Conversation. Its file carries the table layout. The private simulator receives a newly issued device grant for the separate financial projection.
