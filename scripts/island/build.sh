#!/bin/sh
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
set -eu
cd "$(dirname "$0")/../.."
# Call the pinned compiler directly. Another rustc may come first on the path, and
# macOS drops the library path the linker needs when a shell sits in between.
# Inlining the large grid loops at every call site adds 60 KB. Keep SIMD
# and the speed passes for the water solver, and share the larger bodies.
rust="rustup run 1.98.1 rustc"
compile() {
  out="apps/web/src/island/$1.wasm"
  shift
  $rust --edition 2021 --crate-type cdylib --target wasm32-unknown-unknown \
    -C opt-level=2 -C llvm-args=-inline-threshold=72 -C target-feature=+simd128 -C strip=symbols -C panic=abort -C lto=fat -C codegen-units=1 \
    --remap-path-prefix="$($rust --print sysroot)"=/rust \
    --remap-path-prefix="$(pwd)"=. "$@" scripts/island/core.rs -o "$out"
  chmod 0644 "$out"
}
# Each visit downloads one terrain generator and the same simulation.
compile island
compile cities --cfg cities -A dead_code
