// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// spec[ref spec.describe.only-shipped]
export const FORGE_ACCESS =
  "Vapor reads the credentials available to the host service. A GitLab read can use glab, and the Azure CLI can show a pull request. To merge on GitLab or read statuses and set auto-complete on Azure, the service uses the variables in this table.";

export const FORGE_COVERAGE = [
  {
    forge: "GitHub and GitHub Enterprise",
    prs: "Find pull requests by owner or author.",
    auth: "GitHub CLI (gh)",
    host: "Vapor sets GH_HOST for an Enterprise host.",
    land: "Read checks and request auto-merge. Vapor can try a direct merge if auto-merge is disabled.",
  },
  {
    forge: "GitLab",
    prs: "Find merge requests by group or author, including nested projects.",
    auth: "GITLAB_TOKEN or GL_TOKEN",
    host: "GITLAB_HOST",
    land: "A failed job with allow_failure counts as passing. Request a merge when the pipeline succeeds. The method controls the squash flag.",
  },
  {
    forge: "Bitbucket Cloud and Data Center",
    prs: "Track a pull request by URL.",
    auth: "BITBUCKET_TOKEN (Bearer)",
    host: "BITBUCKET_HOST",
    land: "Recheck the head before merging. Cloud accepts a strategy. The Data Center request omits it.",
  },
  {
    forge: "Forgejo, Gitea, and Codeberg",
    prs: "Track a pull request by URL.",
    auth: "FORGEJO_TOKEN or GITEA_TOKEN",
    host: "FORGEJO_HOST or GITEA_HOST",
    land: "Read commit status and send the expected head with the merge method.",
  },
  {
    forge: "Azure Repos",
    prs: "Track a pull request by URL.",
    auth: "AZURE_DEVOPS_EXT_PAT or AZDO_PAT",
    host: "AZURE_DEVOPS_HOST",
    land: "Read pull request statuses. Request or cancel auto-complete.",
  },
  {
    forge: "SourceHut",
    prs: "Track a patch set on a mailing list by URL.",
    auth: "SRHT_TOKEN or SOURCEHUT_TOKEN",
    host: "SRHT_HOST or SOURCEHUT_HOST",
    land: "Watch the patch set only. Apply the patches separately.",
  },
  {
    forge: "Gerrit",
    prs: "Find changes by owner or project.",
    auth: "GERRIT_TOKEN or both GERRIT_USER and GERRIT_PASSWORD",
    host: "GERRIT_HOST",
    land: "Read checks and the Verified label. Submit a specific revision.",
  },
  {
    forge: "Phabricator and Phorge",
    prs: "Track a Differential revision by URL.",
    auth: "CONDUIT_TOKEN or PHABRICATOR_TOKEN",
    host: "PHABRICATOR_HOST or CONDUIT_HOST",
    land: "Watch Harbormaster builds only. Land the revision locally.",
  },
  {
    forge: "Tangled",
    prs: "Track a pull request by URL.",
    auth: "TANGLED_TOKEN",
    host: "TANGLED_HOST",
    land: "Watch Spindle checks only. Merge on the forge.",
  },
  {
    forge: "AWS CodeCommit",
    prs: "Track a pull request by URL.",
    auth: "AWS CLI (aws)",
    host: "Vapor passes the region when the repository includes it.",
    land: "Evaluate approval rules. Check build results in your CI service. Request a squash, three-way, or fast-forward merge.",
  },
] as const;

export const FORGE_COLUMNS = [
  ["forge", "Forge"],
  ["prs", "What to track"],
  ["auth", "Sign-in on the host"],
  ["host", "Custom host or region"],
  ["land", "Checks and merge actions"],
] as const satisfies readonly (readonly [keyof (typeof FORGE_COVERAGE)[number], string])[];
