#!/bin/sh
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

# Synthetic Claude CLI for a cold catalog lookup. Reads only the test profile.
set -eu
if [ "${1:-}" = auth ]; then
  printf '{"loggedIn":true,"apiProvider":"firstParty","authMethod":"claude.ai","configDirectory":"%s","orgId":"fixture","email":"%s@example.test"}\n' \
    "$CLAUDE_CONFIG_DIR" "$(basename "$CLAUDE_CONFIG_DIR")"
  exit 0
fi
IFS= read -r message
case "$message" in
  *vapor-models*) ;;
  *) exit 2 ;;
esac
sleep 5.4
printf '%s\n' '{"type":"control_response","response":{"request_id":"vapor-models","response":{"models":[{"value":"fable","resolvedModel":"claude-fable-20-1","supportedEffortLevels":["low","max"]}]}}}'
