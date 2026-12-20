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
$rust --edition 2021 --crate-type cdylib --target wasm32-unknown-unknown \
  -C opt-level=2 -C llvm-args=-inline-threshold=72 -C target-feature=+simd128 -C strip=symbols -C panic=abort -C lto=fat -C codegen-units=1 \
  --remap-path-prefix="$($rust --print sysroot)"=/rust \
  --remap-path-prefix="$(pwd)"=. scripts/island/core.rs -o apps/web/src/island/island.wasm
chmod 0644 apps/web/src/island/island.wasm
