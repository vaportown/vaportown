// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The publisher of plugins has stopped. What it published stays in its bucket, at registry.vapor.town.
// Deleting this folder would leave the last version running every 15 minutes. So one more deploy puts this
// empty Worker in its place and takes away the schedule. After that, delete the folder and its deploy step.
export default { scheduled() {} };
