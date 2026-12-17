// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// These private page tests block all query strings except the exact cache
// key for the built CSS. Derive it from disk, never from a page request.
const path = "/styles/vapor-foundation.css";
const bytes = readFileSync(new URL("../../apps/web/dist/client" + path, import.meta.url));
const version = createHash("sha256").update(bytes).digest("hex").slice(0, 12);

export function isFoundationStylesheet(request, origin) {
  return request.method() === "GET" && request.resourceType() === "stylesheet" &&
    request.url() === origin + path + "?v=" + version;
}
