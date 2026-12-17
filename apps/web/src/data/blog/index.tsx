// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BlogIndexView, BlogPostView } from "../../routes/BlogPage";
import { POST_AGENT_BROWSERS } from "./post-agent-browsers";
import { POST_ALWAYS_ON_HARNESSES } from "./post-always-on-harnesses";
import { POST_CLAUDE_CODE_PRICING } from "./post-claude-code-pricing";
import { POST_CLAUDE_CODE_SKILLS } from "./post-claude-code-skills";
import { POST_SUBSCRIPTION_YIELDS } from "./post-subscription-yields";
import { POST_ABOVE } from "./post-above";
import { POST_PLATFORMS } from "./post-platforms";
import { POST_SPECS } from "./post-specs";
import { POST_TRACES } from "./post-traces";
import { POST_SCORE } from "./post-score";
import { POST_AUDIO } from "./post-audio";
import { POST_CUMULUS } from "./post-cumulus";
import { POST_DARK_MODE_CONTRAST } from "./post-dark-mode-contrast";
import { POST_ELECTRONIC_MUSIC_SYNTHESIS } from "./post-electronic-music-synthesis";
import { POST_MULTI_FORGE_PR_SHEPHERD } from "./post-multi-forge-pr-shepherd";
import { POST_POST_QUANTUM_READINESS } from "./post-post-quantum-readiness";
import { POST_REALTIME_OCEAN_SIMULATION } from "./post-realtime-ocean-simulation";
import { POST_REX_AND_VAPOR } from "./post-rex-and-vapor";
import { POST_VAPOR_TRAIL } from "./post-vapor-trail";
import { POST_VERIFICATION } from "./post-verification";
import { POST_VISUAL_LINTING } from "./post-visual-linting";
import { POST_WORKTREE_RUST_DISK_SPACE } from "./post-worktree-rust-disk-space";
import type { BlogPostDocument } from "./types";

export const BLOG_POSTS: readonly BlogPostDocument[] = [
  POST_SUBSCRIPTION_YIELDS,
  POST_ABOVE,
  POST_PLATFORMS,
  POST_SPECS,
  POST_TRACES,
  POST_SCORE,
  POST_AUDIO,
  POST_CUMULUS,
  POST_CLAUDE_CODE_PRICING,
  POST_CLAUDE_CODE_SKILLS,
  POST_MULTI_FORGE_PR_SHEPHERD,
  POST_DARK_MODE_CONTRAST,
  POST_WORKTREE_RUST_DISK_SPACE,
  POST_POST_QUANTUM_READINESS,
  POST_VAPOR_TRAIL,
  POST_VERIFICATION,
  POST_REX_AND_VAPOR,
  POST_AGENT_BROWSERS,
  POST_ALWAYS_ON_HARNESSES,
  POST_VISUAL_LINTING,
  POST_REALTIME_OCEAN_SIMULATION,
  POST_ELECTRONIC_MUSIC_SYNTHESIS,
];

export function getBlogPostBySlug(slug: string): BlogPostDocument | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

export function BlogIndexRoutePage() {
  return <BlogIndexView posts={BLOG_POSTS} />;
}

export function BlogPostRoutePage({ slug }: { readonly slug: string }) {
  return <BlogPostView post={getBlogPostBySlug(slug)} />;
}
