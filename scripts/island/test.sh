#!/bin/sh
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
rustup run 1.98.1 rustc --edition 2021 --test -O -C overflow-checks=yes -A dead_code scripts/island/core.rs -o "$work/island"
"$work/island" "$@"
