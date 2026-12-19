#!/bin/sh
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
set -eu
cd "$(dirname "$0")/../.."
rustc --edition 2021 --crate-type cdylib --target wasm32-unknown-unknown \
  -C opt-level=3 -C strip=symbols -C panic=abort -C lto=fat -C codegen-units=1 \
  --remap-path-prefix="$(rustc --print sysroot)"=/rust \
  --remap-path-prefix="$(pwd)"=. scripts/world/lib.rs -o apps/web/src/world/character.wasm
chmod 0644 apps/web/src/world/character.wasm
