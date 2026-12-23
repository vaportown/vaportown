// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { review } from "./content-review.mjs";
import { pins, sourceRepos, verifyRelease, withPinnedSources } from "./content-pins.mjs";

await withPinnedSources("cumulus", async (repos, version) => {
  verifyRelease({ commit: process.env.CUMULUS_COMMIT, tag: process.env.CUMULUS_TAG, version });
  for (const [alias, pin] of Object.entries(pins)) console.log("Cumulus source", sourceRepos[alias], pin.commit);
  await review("cumulus", repos);
});
