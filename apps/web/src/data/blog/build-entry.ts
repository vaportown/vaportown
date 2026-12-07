import { renderDocMarkdown, renderLlmsTxt } from "@vaportown/domain";
import { musicLlmsSection } from "../../music-route";
import { COMPARE_NAV_ITEMS, compareLlmsSection } from "../compare-nav";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../comparisons";
import { DOC_PAGES, SITE_META } from "../docs";
import { DOC_NAV_ITEMS } from "../doc-nav";
import { buildMarketingMarkdownDocs } from "../marketing-markdown";
import { ROUTE_PAGE_META } from "../route-meta";
import { TOOL_NAV_ITEMS, toolsLlmsSection } from "../tool-nav";
import { TOOL_PAGES, renderToolMarkdown } from "../tools/catalog";
import { BLOG_NAV_ITEMS, blogLlmsSection, suiteLlmsSection } from "./manifest";
import { POST_AGENT_BROWSERS } from "./post-agent-browsers";
import { POST_REX_AND_VAPOR } from "./post-rex-and-vapor";
import { POST_VAPOR_TRAIL } from "./post-vapor-trail";
import { POST_VERIFICATION } from "./post-verification";

export const BLOG_POSTS = [
  POST_VAPOR_TRAIL,
  POST_VERIFICATION,
  POST_REX_AND_VAPOR,
  POST_AGENT_BROWSERS,
];

export {
  BLOG_NAV_ITEMS,
  COMPARE_NAV_ITEMS,
  COMPARE_PAGES,
  DOC_NAV_ITEMS,
  DOC_PAGES,
  ROUTE_PAGE_META,
  SITE_META,
  TOOL_NAV_ITEMS,
  TOOL_PAGES,
  blogLlmsSection,
  buildMarketingMarkdownDocs,
  compareLlmsSection,
  musicLlmsSection,
  renderComparisonMarkdown,
  renderDocMarkdown,
  renderLlmsTxt,
  renderToolMarkdown,
  suiteLlmsSection,
  toolsLlmsSection,
};
