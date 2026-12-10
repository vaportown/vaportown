#!/usr/bin/env bash
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

# Verify that vapor.town endpoints negotiate TLS 1.3 with hybrid post-quantum
# key exchange (X25519MLKEM768) and serve Strict-Transport-Security headers.
set -euo pipefail

HOSTS=("${@:-vapor.town}")
if [[ $# -eq 0 ]]; then
  HOSTS=("vapor.town" "registry.vapor.town")
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "FAIL: openssl is required (OpenSSL 3.5+ supports X25519MLKEM768)" >&2
  exit 1
fi

FAIL=0
for host in "${HOSTS[@]}"; do
  echo "==> Checking ${host}:443 for TLS 1.3 + X25519MLKEM768..."
  out="$(openssl s_client -connect "${host}:443" -servername "${host}" -tls1_3 -groups X25519MLKEM768 </dev/null 2>&1 || true)"
  if grep -qE "Protocol[[:space:]]*:[[:space:]]*TLSv1\.3" <<<"$out"; then
    echo "    TLS 1.3: OK"
  else
    echo "FAIL: ${host} did not negotiate TLS 1.3" >&2
    FAIL=1
  fi
  if grep -qiE "X25519MLKEM768|Peer Temp Key.*X25519MLKEM768|Server Temp Key.*X25519MLKEM768" <<<"$out"; then
    echo "    Hybrid PQ KX (X25519MLKEM768): OK"
  else
    echo "FAIL: ${host} did not negotiate X25519MLKEM768 (check OpenSSL 3.5+ or Cloudflare PQ TLS setting)" >&2
    FAIL=1
  fi
  if command -v curl >/dev/null 2>&1; then
    hdr="$(curl -fsSI "https://${host}/" 2>/dev/null || true)"
    if grep -qi "^strict-transport-security:" <<<"$hdr"; then
      echo "    HSTS header: OK"
    else
      echo "WARN: ${host} did not return Strict-Transport-Security on /" >&2
    fi
  fi
done

exit "$FAIL"
