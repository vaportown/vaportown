// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The signed appcast and disk image move together. Keep the older app's feed separate.
const version = '0.8.10';
const build = 1;
const release = `https://github.com/vaportown/vapor/releases/download/desktop-v${version}-${build}`;
export const macDownload = `${release}/Vapor-${version}-macos.dmg`;
export const macAppcast = `${release}/appcast.xml`;
