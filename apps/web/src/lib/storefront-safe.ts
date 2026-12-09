/**
 * Pages opened from Vapor for iOS (`?client=ios`) must not show pricing,
 * prices, or upgrade links, to stay within App Store rules on external
 * purchases.
 */
export function isStorefrontSafeLocation(pathname: string, search: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path === "/device" && new URLSearchParams(search).get("client") === "ios";
}
