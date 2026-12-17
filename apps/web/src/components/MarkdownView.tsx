// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { GuideText } from "./HarnessText";
import { Fragment, type ReactNode } from "react";
import { marked, type Token, type Tokens } from "marked";
import { Kbd, matchWholeShortcut } from "@vaportown/ui";
import { InlineCode } from "./InlineCode";
import { CodeBlock } from "./CodeBlock";
import { VaporDiagram } from "./VaporDiagram";
import { NerdGlyph } from "./NerdGlyph";
import { classifyProseColumns } from "../lib/table-columns";
import { slugifyHeading } from "../lib/heading-id";

export interface MarkdownViewProps {
  readonly markdown: string;
  readonly className?: string;
  readonly headingIds?: ReadonlyMap<string, string> | undefined;
  // A generated table can name its reading columns even when every cell is short.
  readonly readingColumns?: readonly string[] | undefined;
  readonly sections?: readonly { id: string; markdown: string; alias: string | undefined }[] | undefined;
}

// Classify the label that people see. A long destination or nested emphasis
// must not change the typeface of a whole column.
function tableText(tokens: readonly Token[]): string {
  return tokens.map(token => {
    if ("tokens" in token && token.tokens?.length) return tableText(token.tokens);
    if (token.type === "br") return " ";
    return "text" in token && typeof token.text === "string" ? token.text : token.raw;
  }).join("");
}

function renderInline(tokens: readonly Token[] | undefined, keyPrefix: string): ReactNode {
  if (!tokens || tokens.length === 0) return null;

  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          return <Fragment key={key}>{renderInline(t.tokens, key)}</Fragment>;
        }
        return (
          <Fragment key={key}>
            <GuideText text={t.text} />
          </Fragment>
        );
      }
      case "strong": {
        const t = token as Tokens.Strong;
        return <strong key={key}>{renderInline(t.tokens, key)}</strong>;
      }
      case "em": {
        const t = token as Tokens.Em;
        return <em key={key}>{renderInline(t.tokens, key)}</em>;
      }
      case "del": {
        const t = token as Tokens.Del;
        return <del key={key}>{renderInline(t.tokens, key)}</del>;
      }
      case "codespan": {
        const t = token as Tokens.Codespan;
        const kbdTokens = matchWholeShortcut(t.text);
        if (kbdTokens) return <Kbd key={key} tokens={kbdTokens} />;
        return <InlineCode key={key} text={t.text} />;
      }
      case "link": {
        const t = token as Tokens.Link;
        const isExternal = /^https?:\/\//i.test(t.href);
        return (
          <a
            key={key}
            href={t.href}
            title={t.title ?? undefined}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noreferrer" : undefined}
          >
            {renderInline(t.tokens, key)}
          </a>
        );
      }
      case "br":
        return <br key={key} />;
      case "escape": {
        const t = token as Tokens.Escape;
        return <Fragment key={key}>{t.text}</Fragment>;
      }
      default:
        return <Fragment key={key}>{"raw" in token ? token.raw : ""}</Fragment>;
    }
  });
}

function renderBlocks(tokens: readonly Token[], keyPrefix: string,
  { headingIds, sections, readingColumns }: Pick<MarkdownViewProps, "headingIds" | "sections" | "readingColumns"> = {}): ReactNode {
  let sectionIndex = 0;
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "space":
        return null;

      case "heading": {
        const t = token as Tokens.Heading;
        const id = headingIds?.get(t.text) ?? slugifyHeading(t.text);
        const content = renderInline(t.tokens, key);
        if (sections && t.depth === 2) {
          const section = sections[sectionIndex++];
          if (!section || section.markdown !== t.text) throw new Error("Unexpected Markdown section: " + t.text);
          return <h2 key={key} id={section.id}>{section.alias ? <span id={section.alias}>{content}</span> : content}</h2>;
        }
        if (t.depth === 1) return <h1 key={key} id={id}>{content}</h1>;
        if (t.depth === 2) return <h2 key={key} id={id}>{content}</h2>;
        if (t.depth === 3) return <h3 key={key} id={id}>{content}</h3>;
        if (t.depth === 4) return <h4 key={key} id={id}>{content}</h4>;
        return <h5 key={key} id={id}>{content}</h5>;
      }

      case "paragraph": {
        const t = token as Tokens.Paragraph;
        const image = t.tokens[0];
        if (t.tokens.length === 1 && image?.type === "image") {
          // Keep the download URL absolute and serve the same drawing on local previews.
          const path = /^https:\/\/vapor\.town(\/diagrams\/[a-z0-9-]+\/[a-z0-9-]+\.svg)$/.exec(image.href)?.[1];
          if (path) {
            return (
              <a key={key} className="md-diagram" href={path}>
                <svg viewBox="0 0 1600 840" role="img" aria-label={image.text}>
                  <use href={path + "#drawing"} width="1600" height="840" />
                </svg>
                <span>Open full-size diagram ↗</span>
              </a>
            );
          }
        }
        // A group of source links or a standalone action is interface text.
        // Inline links in a sentence keep the surrounding reading face.
        const linksOnly = t.tokens.some(part => part.type === "link") &&
          t.tokens.every(part => part.type === "link" || (part.type === "text" && /^[\s·|•]*$/.test(part.raw)));
        return <p key={key} data-type={linksOnly ? "ui" : undefined}>{renderInline(t.tokens, key)}</p>;
      }

      case "code": {
        const t = token as Tokens.Code;
        const info = (t.lang ?? "").trim();
        const [langRaw, ...titleParts] = info.split(/\s+/);
        const lang = (langRaw ?? "").toLowerCase();
        const title = titleParts.length > 0 ? titleParts.join(" ") : undefined;

        if (lang === "vapor-diagram" || lang === "diagram") {
          return <VaporDiagram key={key} diagram={t.text} title={title} />;
        }

        return (
          <CodeBlock
            key={key}
            code={t.text}
            lang={lang || "text"}
            title={title}
          />
        );
      }

      case "blockquote": {
        const t = token as Tokens.Blockquote;
        return (
          <blockquote key={key}>
            {renderBlocks(t.tokens, key)}
          </blockquote>
        );
      }

      case "list": {
        const t = token as Tokens.List;
        const items = t.items.map((item, itemIdx) => {
          const itemKey = `${key}-li-${itemIdx}`;
          const content = renderBlocks(item.tokens, itemKey);
          if (item.task) {
            return (
              <li key={itemKey} className="md-task-item">
                <span className="md-task-box" aria-hidden="true">
                  <NerdGlyph name={item.checked ? "pass" : "symbolEnum"} size="sm" />
                </span>
                <div className="md-task-body">{content}</div>
              </li>
            );
          }
          return <li key={itemKey}>{content}</li>;
        });

        return t.ordered ? (
          <ol key={key} start={t.start || 1}>
            {items}
          </ol>
        ) : (
          <ul key={key}>{items}</ul>
        );
      }

      case "text": {
        const t = token as Tokens.Text;
        if (t.tokens && t.tokens.length > 0) {
          return <Fragment key={key}>{renderInline(t.tokens, key)}</Fragment>;
        }
        return (
          <Fragment key={key}>
            <GuideText text={t.text} />
          </Fragment>
        );
      }

      case "table": {
        const t = token as Tokens.Table;
        // Repeat the visible heading on narrow screens, without Markdown delimiters.
        const labels = t.header.map(cell => tableText(cell.tokens));
        const prose = readingColumns
          ? labels.map(label => readingColumns.includes(label))
          : classifyProseColumns(t.rows.map(row => row.map(cell => tableText(cell.tokens))), { headers: labels });
        const cellClass = (cIdx: number) => (prose[cIdx] ? "is-prose" : undefined);
        return (
          <div key={key} className="md-table-wrap">
            <table className="cmp-table">
              <thead>
                <tr>
                  {t.header.map((cell, cIdx) => (
                    <th
                      key={`${key}-th-${cIdx}`}
                      scope="col"
                      className={cellClass(cIdx)}
                      style={{ textAlign: t.align[cIdx] ?? "left" }}
                    >
                      {renderInline(cell.tokens, `${key}-th-${cIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, rIdx) => (
                  <tr key={`${key}-tr-${rIdx}`}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={`${key}-td-${rIdx}-${cIdx}`}
                        data-label={labels[cIdx]}
                        className={cellClass(cIdx)}
                        style={{ textAlign: t.align[cIdx] ?? "left" }}
                      >
                        {renderInline(cell.tokens, `${key}-td-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      case "hr":
        return <hr key={key} />;

      default:
        return null;
    }
  });
}

export function MarkdownView(props: MarkdownViewProps) {
  const { markdown, className, sections } = props;
  const tokens = marked.lexer(markdown, { gfm: true, breaks: false });
  if (sections && sections.length !== tokens.filter(t => t.type === "heading" && t.depth === 2).length) {
    throw new Error("Markdown headings do not match the section bookmarks");
  }
  return (
    <div className={className ? `md-prose ${className}` : "md-prose"}>
      {renderBlocks(tokens, "md", props)}
    </div>
  );
}
