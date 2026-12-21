// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The install guide and the public listing check use the same project and publisher.
export const AGENT_SKILLS = [
  { label: "Test a site with Vapor Browser", repo: "vapor-browser", name: "vapor-browser", owner: "vaportown" },
  { label: "Run sessions with the Vapor CLI and Missions", repo: "vaportown", name: "vapor", owner: "vaportown" },
  { label: "Measure usage with Vapor Trail", repo: "vapor-trail", name: "vapor-trail", owner: "vaportown" },
  { label: "Check a layout with vlint", repo: "vlint", name: "vlint", owner: "vaportown" },
  { label: "Review docs with Cumulus", repo: "cumulus", name: "maintain-content", owner: "vaportown" },
  { label: "Edit a score with Vapor Music", repo: "vapor-music", name: "vapor-music", owner: "vaportown", directory: "skill" },
  { label: "Test an interaction with the design vocabulary", repo: "vaportown", name: "vapor-design-vocab", owner: "vaportown" },
].map(({ label, repo, name, owner, directory }) => {
  const project = `vaportown/${repo}`;
  return {
    label,
    path: `${project}/${name}`,
    install: `npx skills add ${project} --skill ${name} --project`,
    clawhub: owner && {
      owner,
      slug: name,
      // The listing check compares each vaportown copy with the skill on main.
      sourceUrl: owner === "vaportown"
        ? `https://raw.githubusercontent.com/${project}/main/${directory ?? `skills/${name}`}/SKILL.md`
        : undefined,
    },
  };
});
