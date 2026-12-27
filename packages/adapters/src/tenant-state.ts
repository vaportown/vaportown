// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

export class TenantStateUnavailable extends Error {
  constructor() { super("Tenant sync state could not be verified."); }
}
