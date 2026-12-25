// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Spec-compliant fallback for `Object.hasOwn` for older Safari, iOS, and
 * embedded WebViews that lack ES2022 `Object.hasOwn`.
 */
export function installObjectHasOwnPolyfill(): void {
  if (typeof Object.hasOwn === "function") return;
  Object.defineProperty(Object, "hasOwn", {
    configurable: true,
    enumerable: false,
    writable: true,
    value(target: object, key: PropertyKey): boolean {
      if (target === null || target === undefined) {
        throw new TypeError("Cannot convert undefined or null to object");
      }
      return Object.prototype.hasOwnProperty.call(Object(target), key);
    },
  });
}
