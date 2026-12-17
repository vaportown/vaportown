// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const NEWS_HUB_CARD_ALT = "Three sources converge on one document under the Vapor News masthead.";

// Keep the drawings in the build script. The reader needs only their descriptions.
const descriptions: Record<string, string> = {
  "redis-linux-package-signing-key-rotation": "A crossed-out Redis signing key branches into separate keys for APT and RPM.",
  "gemini-live-duplex-session-billing": "One open Gemini Live session spans two audio waveforms and the silence between them.",
  "windows-legacy-bios-boot-removal": "Two firmware chips show an X on BIOS and a check mark on UEFI.",
  "hcp-terraform-auto-apply-after-outage": "An HCP Terraform auto-apply switch sits in the off position with a pause symbol.",
  "fly-io-sprites-2-cli-migration": "Two terminal prompts show the old sprite command crossed out and fly sprites below it.",
  "gemini-decision-2-confidence-thresholds": "Two rating scales highlight adjacent scores of 2 and 3 versus the extremes of 0 and 5.",
  "skydive-mac-chatgpt-codex-usage": "A clock beside a microphone illustrates time spent listening in Skydive.",
  "openai-enterprise-signals-output-per-user": "A grid highlights the top tenth of the companies in OpenAI’s usage comparison.",
  "openrouter-token-usage-and-cost-2026": "Three requests share one cache in the OpenRouter cost example.",
  "go-project-ai-contributions-review": "A magnifying glass with a check mark covers part of a Go contribution.",
  "trace-act-id-ai-model-downloads": "An upload arrow overlaps an identity card in the TRACE Act proposal.",
  "go-openai-anthropic-sdk-binary-size": "Two library files connect to one compiled Go binary.",
  "github-sponsors-manual-payout-bug": "An hourglass covers a stack of pending GitHub Sponsors reviews.",
  "google-antigravity-cli-task-log-write-amplification": "A plus sign marks a line appended to the end of an Antigravity CLI log.",
  "deepseek-v4-1-flash-1214": "The deepseek-flash API name branches to the previous and replacement models.",
  "gravity-linux-m4-macs-vulkan-1-4": "A monitor displays a shaded triangle representing Vulkan graphics on Gravity Linux.",
  "gpt-6-3-astra-launch": "An arrow connects two source files beside a check mark for the code migration test.",
  "cve-2026-146431-dropbear-ssh-ecdsa-timing-leak": "A line connects Dropbear to the libtomcrypt library it depends on.",
  "deterministic-bittorrent-infohashes-open-weight-models": "One model file branches to two distinct torrent identifiers.",
  "alzheimers-cross-paper-image-duplication-audit": "Two patterns have a matching block of four dots highlighted in each.",
};

export function newsCardAlt(item: { slug: string; primaryEntity: string }): string {
  if (Object.hasOwn(descriptions, item.slug)) return descriptions[item.slug]!;
  const subject = item.primaryEntity.trim();
  const description = `Original sources connect to a Vapor News story about ${subject}.`;
  return subject && description.length <= 125 ? description : "Original sources connect to a Vapor News story.";
}
