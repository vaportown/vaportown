# HCP Terraform is back with auto-apply off

> Standard and Premium customers can save older audit records before December 28.

- Canonical URL: https://vapor.town/news/hcp-terraform-auto-apply-after-outage
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-16T02:29:52.786Z
- Discovery channels: Hacker News, X feed
- Reading time: 1 min

---

HashiCorp restored HCP Terraform on December 15 with auto-apply off for every run and workspace. If a Git push leaves a plan awaiting approval, check the workspace settings.

[HashiCorp report](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems-updated-december-15-2026/78844) · [Workspace settings](https://developer.hashicorp.com/terraform/cloud-docs/workspaces/settings)

## Which setting controls the run

Workspace admins can open Settings and select General to review Auto-apply. The main switch covers runs that start in the web interface, through the API, or from a version control webhook.

If a successful run in one workspace starts a run in another, check the second workspace. It has a separate auto-apply setting for run triggers.

[Workspace settings](https://developer.hashicorp.com/terraform/cloud-docs/workspaces/settings)

## Save older audit records before December 28

Standard and Premium customers can retrieve audit records as far back as November 26. Use the Audit Trails API to save older records before HashiCorp restores the usual 14-day limit.

[HashiCorp report](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems-updated-december-15-2026/78844) · [Audit Trails API](https://developer.hashicorp.com/terraform/cloud-docs/api-docs/audit-trails)

## Limits

If the person who queued a plan lacks permission to apply it, someone with that permission must approve it even with auto-apply on.

## Primary sources

- [HCP Terraform restoration and customer actions, December 15 update](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems-updated-december-15-2026/78844) · HashiCorp · 2026-12-07
- [Workspace settings](https://developer.hashicorp.com/terraform/cloud-docs/workspaces/settings) · HashiCorp
- [Audit Trails API](https://developer.hashicorp.com/terraform/cloud-docs/api-docs/audit-trails) · HashiCorp

## Discussion and episodes

- [Discussion during the outage](https://news.ycombinator.com/item?id=50889233) · Hacker News · 2026-12-14

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
