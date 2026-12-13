import { Fragment, type ReactNode } from "react";
import { CodeBlock } from "../components/CodeBlock";
import { PRIVACY_DESCRIPTION, PRIVACY_SECTIONS, PRIVACY_TITLE } from "../data/privacy";

/** `backtick` spans become inline code, matching the Markdown twin. */
function withInlineCode(text: string): ReactNode {
  const parts = text.split(/`([^`]+)`/);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <code key={idx}>{part}</code> : <Fragment key={idx}>{part}</Fragment>,
  );
}

export function PrivacyPage() {
  return (
    <section className="panel t-paper">
      <div className="panel-inner">
        <article className="docs-article">
          <header className="docs-header">
            <div className="eyebrow-quiet">Privacy</div>
            <h1 className="docs-title">{PRIVACY_TITLE}</h1>
            <p className="docs-desc">{PRIVACY_DESCRIPTION}</p>
            <div className="docs-actions">
              <a href="/privacy.md" className="btn">
                <span>Raw .md</span>
              </a>
            </div>
          </header>
          {PRIVACY_SECTIONS.map((section) => (
            <section className="doc-section" id={section.id} key={section.id}>
              <h2 className="anchor-heading">
                <span className="anchor-heading-text">{section.heading}</span>
                <a href={`#${section.id}`} className="anchor-link" aria-label={`Direct link to ${section.heading}`}>
                  #
                </a>
              </h2>
              {section.paragraphs.map((paragraph, idx) => (
                <p key={idx}>{withInlineCode(paragraph)}</p>
              ))}
              {section.bullets && (
                <ul className="doc-bullets">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx}>{withInlineCode(bullet)}</li>
                  ))}
                </ul>
              )}
              {section.table && (
                <div className="doc-table-wrap">
                  <table className="doc-table cmp-table">
                    <thead>
                      <tr>
                        {section.table.headers.map((header) => (
                          <th key={header} scope="col">{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} data-label={section.table?.headers[cIdx]}>{withInlineCode(cell)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {section.codeBlocks?.map((block, idx) => (
                <CodeBlock key={idx} title={block.title} lang={block.lang} code={block.code} />
              ))}
            </section>
          ))}
        </article>
      </div>
    </section>
  );
}
