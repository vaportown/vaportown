// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { verifyGuides } from "./content-guides.mjs";
import { exercise } from "./content-exercise.mjs";
import { review } from "./content-review.mjs";
import { pins, sourceRepos, verifyRelease, withPinnedSources } from "./content-pins.mjs";

await withPinnedSources("cumulus", async (repos, version) => {
  const commit = verifyRelease({
    commit: process.env.CUMULUS_COMMIT,
    tag: process.env.CUMULUS_TAG,
    version,
  });
  assert.equal(commit, pins.cumulus.commit, "Update the signed Cumulus action and commit together");
  for (const [alias, pin] of Object.entries(pins)) console.log("Cumulus source", sourceRepos[alias], pin.commit);
  verifyGuides(repos);
  await review("cumulus", repos);
  exercise("cumulus", repos);
});
