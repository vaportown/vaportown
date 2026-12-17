import { withGuideLinks, withInlineCode } from "../components/InlineCode";
import { GuideOutline } from "../components/GuideActions";
import { GuideTable } from "../components/GuideTable";
import { CodeBlock } from "../components/CodeBlock";
import { PRIVACY_DESCRIPTION, PRIVACY_SECTIONS, PRIVACY_TITLE } from "../data/privacy";

export function PrivacyPage() {
  return (
    <section className="panel t-paper guide-page" data-no-waves="">
      <div className="panel-inner standalone-guide">
        <article className="docs-article">
          <header className="docs-header">
            <div className="reading-kicker">
              <span>Privacy</span>
              <a href="/privacy.md" className="reading-link">Raw .md</a>
            </div>
            <h1 className="docs-title" tabIndex={-1}>{PRIVACY_TITLE}</h1>
            <p className="docs-desc">{PRIVACY_DESCRIPTION}</p>
          </header>
          <GuideOutline sections={PRIVACY_SECTIONS} />
          <div className="docs-content">
            {PRIVACY_SECTIONS.map((section) => (
              <section className="doc-section" id={section.id} key={section.id} tabIndex={-1}>
                <h2 className="anchor-heading">
                  <span className="anchor-heading-text">{section.heading}</span>
                  <a href={`#${section.id}`} className="anchor-link" aria-label={`Direct link to ${section.heading}`}>
                    #
                  </a>
                </h2>
                {section.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{withGuideLinks(paragraph)}</p>
                ))}
                {section.bullets && (
                  <ul className="doc-bullets">
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx}>{withInlineCode(bullet)}</li>
                    ))}
                  </ul>
                )}
                {section.table && <GuideTable table={section.table} render={withInlineCode} reading={[1]} />}
                {section.codeBlocks?.map((block, idx) => (
                  <CodeBlock key={idx} title={block.title} lang={block.lang} code={block.code} />
                ))}
              </section>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}
