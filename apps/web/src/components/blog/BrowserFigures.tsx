// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { EvidenceSwitch } from "./EvidenceSwitch";

export function ProfileExperiment() {
  return (
    <EvidenceSwitch
      id="fig-agent-browser-market-map"
      topic="One link, two visitors"
      question="Which release would you ship?"
      instructions="Change the site’s policy. Both visitors open the same URL after each change."
      options={[
        {
          label: "Members only",
          values: [["Staging profile", "Build 42, private notes"], ["Fresh profile", "Sign in"]],
          finding: "The link works for the team. A visitor can’t open the promised preview.",
        },
        {
          label: "Public preview",
          values: [["Staging profile", "Build 42, private notes"], ["Fresh profile", "Build 42"]],
          finding: "The visitor can see the build number. The notes stay with the team.",
        },
        {
          label: "Private notes exposed",
          values: [["Staging profile", "Build 42, private notes"], ["Fresh profile", "Build 42, private notes"]],
          finding: "A test that looks only for the build number would miss the disclosure.",
        },
      ]}
      caption={<>These are the three cases in the <a href="/examples/browser-profiles.mjs">Playwright example</a>. No sign-in is needed.</>}
    />
  );
}
