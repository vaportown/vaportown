// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** The address without the slashes at its end. It counts back from there, because `/\/+$/` starts over at each slash, and a long row of them kept the Worker busy for a second. */
export function trimSlashes(address: string): string {
  let end = address.length;
  while (address[end - 1] === "/") end--;
  return address.slice(0, end);
}
