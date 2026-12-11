#!/usr/bin/env python3
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

"""Build and exercise a paired Sessions reader on a new iPhone simulator."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import shutil
import subprocess
import tempfile
import tarfile
import time

HERE = Path(__file__).resolve().parent
CLOUD = HERE.parents[2]


def run(args, cwd=None, env=None, **kwargs):
    return subprocess.run(args, cwd=cwd, env=env, check=True, **kwargs)


def output(args, cwd=None):
    return run(args, cwd=cwd, capture_output=True, text=True).stdout.strip()


def snapshot(source, destination):
    commit = output(["git", "rev-parse", "--verify", "HEAD^{commit}"], cwd=source)
    archive = destination.with_suffix(".tar")
    run(["git", "archive", "--format=tar", "--output", archive, commit], cwd=source)
    destination.mkdir()
    with tarfile.open(archive, "r:") as files:
        files.extractall(destination, filter="data")
    archive.unlink()
    return commit


def replace(path, before, after):
    text = path.read_text()
    if text.count(before) != 1:
        raise ValueError(f"update the simulator fixture for {path.name}")
    path.write_text(text.replace(before, after))


def stage(args, work):
    bridge, sdk, app = [work / part for part in ("host-source", "sdk-source", "app")]
    cloud = work / "relay-source"
    roots = (("bridge", args.bridge, bridge), ("sdk", args.sdk_source, sdk),
             ("native", args.mac, app), ("relay", CLOUD, cloud))
    commits = {name: snapshot(source, destination) for name, source, destination in roots}
    fixture = cloud / HERE.relative_to(CLOUD)
    # Repeat the locked install against committed package manifests inside the private checkout.
    run(["npm", "ci", "--offline"], cwd=cloud)
    with (bridge / "crates/vapord/src/command.rs").open("a") as module:
        host_fixture = (fixture / "synthetic-host.rs").read_text()
        if args.fuel:
            anchor = '    let sock = home.join("host.sock");'
            if host_fixture.count(anchor) != 1:
                raise ValueError("update the private Fuel seeding point")
            host_fixture = host_fixture.replace(anchor, '    seed_paired_fuel_fixture(&home);\n' + anchor)
            module.write("\n" + (fixture / "seed-fuel.rs.inc").read_text())
        module.write("\n" + host_fixture)
    source = sdk / "crates/vapor-app-core/src/network_session/session_views.rs"
    target = ("        let target =\n            transport::Endpoint::new(PAIRED_ISSUER, true, "
              "Some(device_bearer)).map_err(invalid)?;")
    replace(source, target, (fixture / "simulator-origin.rs.inc").read_text())
    if args.fuel:
        source = sdk / "crates/vapor-app-core/src/network_session/fuel_views.rs"
        target = "    let target = Endpoint::new(PAIRED_ISSUER, true, Some(device_credential)).map_err(invalid)?;"
        injection = (fixture / "simulator-origin.rs.inc").read_text()
        replace(source, target, injection.replace("device_bearer", "device_credential").replace("transport::Endpoint", "Endpoint"))
    app_main = app / "Sources/VaporIOS/VaporIOSApp.swift"
    anchor = "        let restricted = IOSReviewedSessions.isSelected"
    replace(app_main, anchor, (fixture / "seed-identity.swift.inc").read_text() + anchor)
    shutil.copy(fixture / ("PairedFuelJourney.swift" if args.fuel else "PairedSessionsJourney.swift"), app / "ios/UITests")
    archive = args.sdk_artifacts / "VaporAppCore.xcframework.zip"
    expected = archive.with_suffix(".zip.sha256").read_text().split()[0]
    with archive.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != expected:
            raise ValueError("SDK archive checksum mismatch")
    frameworks = app / "FixtureFrameworks"
    run(["ditto", "-x", "-k", archive, frameworks])
    for name, relative in [
        ("vapor_app_core.swift", "Sources/VaporCoreBindings/vapor_app_core.swift"),
        ("VaporSurfaceTokens.swift", "Sources/VaporMacCore/VaporSurfaceTokens.swift"),
        ("VaporAppCore-NOTICES.txt", "Resources/Builtins/VaporAppCore-NOTICES.txt"),
    ]:
        shutil.copyfile(args.sdk_artifacts / name, app / relative)
    manifest = app / "Package.swift"
    package = manifest.read_text()
    match = re.search(r'    \.binaryTarget\(name: "CVaporAppCore",.*?\),\n', package, re.S)
    if not match:
        raise ValueError("SDK manifest has no matching binary target")
    replace(manifest, match.group(), '    .binaryTarget(name: "CVaporAppCore", path: "FixtureFrameworks/CVaporAppCore.xcframework"),\n')
    return bridge, sdk, app, cloud, fixture, frameworks, expected, commits


def simulator_files_storage(device):
    """Wait for Files to initialize the local provider on this newly created simulator."""
    run(["xcrun", "simctl", "launch", device, "com.apple.DocumentsApp"])
    deadline = time.monotonic() + 45
    while time.monotonic() < deadline:
        groups = output(["xcrun", "simctl", "get_app_container", device, "com.apple.DocumentsApp", "groups"])
        containers = dict(line.split("\t", 1) for line in groups.splitlines() if "\t" in line)
        group = containers.get("group.com.apple.FileProvider.LocalStorage")
        if group:
            root = Path(group).resolve()
            if device.casefold() not in (part.casefold() for part in root.parts):
                raise RuntimeError("Files returned a container outside the disposable simulator")
            storage = root / "File Provider Storage"
            if storage.is_dir() and not storage.is_symlink():
                return storage
        time.sleep(0.25)
    raise RuntimeError("Files did not initialize its local File Provider storage in 45 seconds")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("bridge", "sdk-source", "mac", "sdk-artifacts", "output"):
        parser.add_argument("--" + name, required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--cargo-target", type=Path, help="A scratch-only Cargo target directory, never a release cache")
    parser.add_argument("--swift-packages", type=Path, help="Optional clone of the pinned public Xcode source packages")
    parser.add_argument("--fuel", action="store_true", help="exercise the paired financial display and offline personal layout")
    parser.add_argument("--device", default="com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro")
    parser.add_argument("--runtime", required=True, help="An installed iOS simulator runtime identifier")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    env = dict(os.environ, RUSTC=output(["rustup", "which", "--toolchain", "stable", "rustc"]),
               IPHONEOS_DEPLOYMENT_TARGET="17.0", MACOSX_DEPLOYMENT_TARGET="14.0")
    # Darwin's Unix socket addresses, including the terminating byte, have a 104-byte limit.
    with tempfile.TemporaryDirectory(prefix="vpr-", dir="/tmp") as temp:
        work = Path(temp).resolve()
        bridge, sdk, app, cloud, fixture, frameworks, checksum, input_sources = stage(args, work)
        target = (args.cargo_target or (work / "target")).resolve()
        env["CARGO_TARGET_DIR"] = str(target)
        cargo = ["rustup", "run", "stable", "cargo"]
        run([*cargo, "build", "--offline", "--locked", "--release", "-p", "vapor-app-core",
             "--features", "native-session", "--target", "aarch64-apple-ios-sim"], cwd=sdk, env=env)
        archive = frameworks / "CVaporAppCore.xcframework/ios-arm64_x86_64-simulator/libvapor_app_core.a"
        run(["xcrun", "lipo", archive, "-replace", "arm64",
             target / "aarch64-apple-ios-sim/release/libvapor_app_core.a", "-output", work / "sim.a"])
        with (work / "sim.a").open("rb") as file:
            simulator_library = hashlib.file_digest(file, "sha256").hexdigest()
        shutil.move(work / "sim.a", archive)
        runlog = args.output / "host-build.log"
        with runlog.open("w") as log:
            result = run([*cargo, "test", "--offline", "--locked", "--release", "-p", "vapord", "--lib",
                          "--no-run", "--message-format=json"], cwd=bridge, env=env,
                         stdout=subprocess.PIPE, stderr=log, text=True)
        binaries = [a["executable"] for a in map(json.loads, result.stdout.splitlines())
                    if a.get("executable") and a["target"]["name"] == "vapord" and a["profile"].get("test")]
        if len(binaries) != 1:
            raise ValueError("expected exactly one release-profile test daemon")
        run(["xcodegen", "generate", "--spec", "project.yml"], cwd=app / "ios")
        lock = app / "ios/VaporIOS.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved"
        lock.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(app / "Package.resolved", lock)
        device = output(["xcrun", "simctl", "create", "Vapor paired Sessions fixture", args.device, args.runtime])
        controller = None
        try:
            run(["xcrun", "simctl", "boot", device])
            run(["xcrun", "simctl", "bootstatus", device, "-b"])
            storage = simulator_files_storage(device) if args.fuel else None
            test_case = ("PairedFuelJourney/testPairedFuelThroughLocalWorkerd" if args.fuel
                         else "PairedSessionsJourney/testPairedSessionsThroughLocalWorkerd")
            xcode = ["xcodebuild", "-quiet", "-onlyUsePackageVersionsFromResolvedFile", "-project", "ios/VaporIOS.xcodeproj",
                     "-scheme", "VaporIOS", "-configuration", "Debug", "-destination", f"id={device}",
                     "-parallel-testing-enabled", "NO", "-derivedDataPath", str(work / "derived"),
                     f"-only-testing:VaporIOSUITests/{test_case}",
                     "ARCHS=arm64", "CODE_SIGN_IDENTITY=-", "CODE_SIGNING_REQUIRED=NO"]
            if args.swift_packages:
                xcode += ["-clonedSourcePackagesDirPath", str(args.swift_packages.resolve())]
            with (args.output / "build.log").open("w") as log:
                run([*xcode, "build-for-testing"], cwd=app, env=env, stdout=log, stderr=subprocess.STDOUT)
            control = work / "control"
            with (args.output / "controller.log").open("w") as log:
                controller = subprocess.Popen(["node", "--import", "tsx", str(fixture / "runtime.mjs"), control, binaries[0], *(["--fuel"] if args.fuel else [])],
                                              cwd=cloud, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
            pointer = control / "control-path"
            deadline = time.monotonic() + 60
            while not pointer.exists():
                if controller.poll() is not None or time.monotonic() >= deadline:
                    raise RuntimeError("synthetic controller failed to initialize")
                time.sleep(0.1)
            env["TEST_RUNNER_VAPOR_SIM_READY"] = pointer.read_text().strip()
            if storage is not None:
                data = json.loads(Path(env["TEST_RUNNER_VAPOR_SIM_READY"]).read_text())
                (storage / "Fuel-review-qa.json").write_text(json.dumps(data["chart"]["locator"]))
                shutil.copyfile(fixture / "sessions-personal-0.1.4.json", storage / "Prior-sessions-qa.json")
            xcresult = args.output / ("paired-fuel.xcresult" if args.fuel else "paired-sessions.xcresult")
            with (args.output / "test.log").open("w") as log:
                run([*xcode, "-resultBundlePath", xcresult, "test-without-building"], cwd=app, env=env,
                    stdout=log, stderr=subprocess.STDOUT, timeout=300)
            if controller.wait(timeout=15):
                raise RuntimeError("controller failed")
            summary = json.loads(output(["xcrun", "xcresulttool", "get", "test-results", "summary", "--path", xcresult, "--compact"]))
            if summary["passedTests"] != 1 or summary["failedTests"] or summary["skippedTests"]:
                raise RuntimeError("the expected simulator acceptance did not complete")
            receipt = {"test": summary, "reader_transports": json.loads((control / "transport-counts.json").read_text()),
                       "sdk_archive_sha256": checksum, "simulator_library_sha256": simulator_library,
                       "source": input_sources}
            (args.output / "receipt.json").write_text(json.dumps(receipt, indent=2) + "\n")
            print(args.output / "receipt.json")
        finally:
            try:
                if controller and controller.poll() is None:
                    controller.terminate()
                    try:
                        controller.wait(timeout=20)
                    except subprocess.TimeoutExpired:
                        os.killpg(controller.pid, signal.SIGKILL)
                        controller.wait()
            finally:
                subprocess.run(["xcrun", "simctl", "shutdown", device], check=False)
                run(["xcrun", "simctl", "delete", device])


if __name__ == "__main__":
    main()
