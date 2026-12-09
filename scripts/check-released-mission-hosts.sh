#!/usr/bin/env bash
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

# Exercise the checked-in Worker with the Linux archives that match this runner's libc.
set -euo pipefail
root=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/vapor-mission-hosts.XXXXXXXX")
trap 'rm -rf -- "$root"' EXIT
args=()
for version in "$@"; do
  case "$version" in
    0.7.0) digest=3cc8558967c1fc2aeaa8e674ea55908aef9c101861355093ca018f338c2d8f73 ;;
    0.7.2) digest=2a5ab09248c6a667b79e8f2aa4a084dc5a552ab02bb0cacecc38241a165403b9 ;;
    0.7.3) digest=b44641442edd9eafa401cd6878e7a58ebe09ed372f90dcccd75e87e71309c39f ;;
    0.7.4) digest=9f4676eadcfa521ad21d05f9813a6ff616c10d8366ad8b4b1df4dd669815b160 ;;
    *) echo "No verified Linux archive digest for $version" >&2; exit 1 ;;
  esac
  name="vapor-v$version-x86_64-unknown-linux-gnu"
  archive="$root/$name.tar.gz"
  mkdir "$root/$version"
  curl --fail --silent --show-error --location --connect-timeout 10 --max-time 60 --retry 2 --retry-max-time 120 \
    "https://github.com/vaportown/vapor/releases/download/v$version/$name.tar.gz" -o "$archive"
  printf '%s  %s\n' "$digest" "$archive" | sha256sum --check --strict -
  tar -xzf "$archive" --strip-components=1 -C "$root/$version"
  args+=("$version" "$root/$version")
done
node --import tsx scripts/test-released-mission-relay.mjs "${args[@]}"
