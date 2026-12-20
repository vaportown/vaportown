// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SETUP } from "../guide-setup";
import {
  renderSetupPrompt,
  renderDocMarkdown,
  renderLlmsTxt,
  renderSitemapXml,
  renderVocabComparisonDiagramSvg,
  renderVocabComparisonMarkdown,
  renderVocabDiagramSvg,
  renderVocabIndexMarkdown,
  renderVocabLlmsTxt,
  renderVocabSkillMarkdown,
  renderVocabTermMarkdown,
  vocabLlmsSection,
  vocabSources,
  newsLlmsSection,
} from "@vaportown/domain";
import { NEWS_NAV_ITEMS, NEWS_SITEMAP, newsArticleMeta } from "../news-nav";
import {
  VOCAB_COMPARISONS,
  VOCAB_TERMS,
  VOCAB_TERM_MAP,
  vocabSitemapPaths,
} from "../vocab";
import { compareSitemapPaths } from "../compare-nav";
import { forumSitemapPaths } from "../forum-nav";
import { modelDatasetFile, modelDatasetJsonLd } from "../model-dataset";
import { CHOICE_GUIDES, formatChoiceMarkdown } from "../model-guides";
export { reviewNote } from "./provenance";
export { portableMarkdown } from "../../lib/portable-markdown";
export { ReadingPage } from "./ReadingPage";
export { PromptsPage } from "../../routes/PromptsPage";
export { DirectoryPage } from "../../routes/DirectoryPage";
export { DownloadPage } from "../../routes/DownloadPage";
export { PRODUCT_COMPARISONS } from "../product-comparisons";
export { CliContent } from "../../components/CliContent";
export { BrowserContent } from "../../components/BrowserContent";
export { HomeContent } from "../../components/HomeContent";
export { ForgeTable } from "../../components/ForgeTable";
export { VaporSpecPage } from "../../routes/VaporSpecPage";
export { CumulusPage, DeveloperPage } from "../../routes/DeveloperPages";
import { vlintSitemapPaths } from "../vlint-nav";
import { SYSTEM_PAGE_META, systemArticleHtml, workflowEmbedHtml } from "../systems";
export { highlightWorkflowHtml } from "./workflow-code";
import { SYSTEM_PATHS, WORKFLOWS, systemsLlmsSection, workflowPath } from "../system-nav";
import { templatesSitemapPaths } from "../template-nav";
import { toolsSitemapPaths } from "../tool-nav";
import { musicSitemapPaths } from "../../music-route";
import { blogLastModified, blogSitemapPaths } from "./manifest";
import { musicLlmsSection } from "../../music-route";
import { COMPARE_NAV_ITEMS, compareLlmsSection } from "../compare-nav";
import { browserSitesLlmsSection, browserSitesSitemapPaths } from "../browser-site-nav";
import { BROWSER_SITE_PAGES, browserSiteQuestions, renderBrowserSiteMarkdown } from "../browser-site-pages";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../comparisons";
import { DOC_PAGES, SITE_META } from "../docs";
import { DOC_NAV_ITEMS } from "../doc-nav";
import { FORUM_NAV_ITEMS, forumLlmsSection } from "../forum-nav";
import { FORUM_THREADS, renderForumThreadMarkdown } from "../forum-threads";
import { buildMarketingMarkdownDocs } from "../marketing-markdown";
import { INSTALL, REPOS } from "../product";
import { MODEL_DOWNLOADS, MODEL_NAV_ITEMS, modelLastModified, modelsLlmsSection, modelsSitemapPaths } from "../model-nav";
import { MODEL_PAGES, formatModelPageMarkdown } from "../models";
import {
  VLINT_DOC_PAGES,
  VLINT_FAQ_ITEMS,
  vlintLlmsSection,
  renderVlintDocMarkdown,
  renderVlintStandaloneLlmsTxt,
} from "../vlint-docs";
import { ROUTE_PAGE_META as baseRouteMeta } from "../route-meta";

const ROUTE_PAGE_META = { ...baseRouteMeta, ...SYSTEM_PAGE_META };
import { pickOgSceneVideoPath } from "../../lib/og-scenes";
import { TEMPLATE_NAV_ITEMS, templatesLlmsSection } from "../template-nav";
import { TEMPLATE_PAGES, formatTemplatePageMarkdown } from "../templates";
import { TOOL_NAV_ITEMS, toolsLlmsSection } from "../tool-nav";
import { TOOL_PAGES, renderToolMarkdown } from "../tools/catalog";
import { BLOG_NAV_ITEMS, blogLlmsSection, suiteLlmsSection } from "./manifest";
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
export { RELEASE_EXAMPLE } from "./post-cumulus";
export { NOTICE_FILES } from "../developer-tools";
export { usageStudy } from "./subscription-study";
export { default as harnessWindows } from "./harness-windows.json";
export { SUBSCRIPTION_PAGES, formatSubscriptionMarkdown, subscriptionDatasetJsonLd, subscriptionLastModified } from "../subscription-limits";
export { SUBSCRIPTION_YIELDS_ARTICLE } from "./manifest";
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

export const BLOG_POSTS = [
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

export {
  BLOG_NAV_ITEMS,
  COMPARE_NAV_ITEMS,
  COMPARE_PAGES,
  DOC_NAV_ITEMS,
  DOC_PAGES,
  FORUM_NAV_ITEMS,
  FORUM_THREADS,
  INSTALL,
  MODEL_NAV_ITEMS,
  MODEL_PAGES,
  MODEL_DOWNLOADS,
  CHOICE_GUIDES,
  formatChoiceMarkdown,
  modelDatasetFile,
  modelDatasetJsonLd,
  modelLastModified,
  NEWS_NAV_ITEMS,
  VLINT_DOC_PAGES,
  VLINT_FAQ_ITEMS,
  REPOS,
  ROUTE_PAGE_META,
  pickOgSceneVideoPath,
  SITE_META,
  TEMPLATE_NAV_ITEMS,
  TEMPLATE_PAGES,
  TOOL_NAV_ITEMS,
  TOOL_PAGES,
  VOCAB_COMPARISONS,
  VOCAB_TERMS,
  VOCAB_TERM_MAP,
  blogLastModified,
  blogLlmsSection,
  blogSitemapPaths,
  SETUP,
  renderSetupPrompt,
  buildMarketingMarkdownDocs,
  compareLlmsSection,
  compareSitemapPaths,
  BROWSER_SITE_PAGES,
  browserSiteQuestions,
  browserSitesLlmsSection,
  browserSitesSitemapPaths,
  renderBrowserSiteMarkdown,
  formatModelPageMarkdown,
  formatTemplatePageMarkdown,
  forumLlmsSection,
  forumSitemapPaths,
  modelsLlmsSection,
  modelsSitemapPaths,
  musicLlmsSection,
  musicSitemapPaths,
  newsLlmsSection,
  NEWS_SITEMAP,
  newsArticleMeta,
  vlintLlmsSection,
  vlintSitemapPaths,
  renderComparisonMarkdown,
  renderDocMarkdown,
  renderForumThreadMarkdown,
  renderLlmsTxt,
  renderVlintDocMarkdown,
  renderVlintStandaloneLlmsTxt,
  renderSitemapXml,
  renderToolMarkdown,
  renderVocabComparisonDiagramSvg,
  renderVocabComparisonMarkdown,
  renderVocabDiagramSvg,
  renderVocabIndexMarkdown,
  renderVocabLlmsTxt,
  renderVocabSkillMarkdown,
  renderVocabTermMarkdown,
  vocabLlmsSection,
  vocabSources,
  suiteLlmsSection,
  SYSTEM_PATHS,
  WORKFLOWS,
  systemArticleHtml,
  workflowPath,
  workflowEmbedHtml,
  systemsLlmsSection,
  templatesLlmsSection,
  templatesSitemapPaths,
  toolsLlmsSection,
  toolsSitemapPaths,
  vocabSitemapPaths,
};
