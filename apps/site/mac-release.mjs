// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// Use one signed release for the website, the direct download and the desktop updater.
const version = '0.8.28';
const build = 2;
const release = `https://github.com/vaportown/vapor/releases/download/desktop-v${version}-${build}`;
export const macDownload = `${release}/Vapor-${version}-macos.dmg`;
export const macAppcast = `${release}/appcast.xml`;
