// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "./HarnessText";
import { PRODUCT_COMPARISONS, type ProductPath } from "../data/product-comparisons";

export function ProductComparisons({ path }: { path: ProductPath }) {
  const { heading, questions, link, href } = PRODUCT_COMPARISONS[path];
  return (
    <section className="panel t-paper" id="compare" aria-labelledby="compare-title">
      <div className="panel-inner">
        <div className="eyebrow-quiet" id="why">Choosing a tool</div>
        <div className="section-head">
          <h2 className="section-title" id="compare-title">{harnessText(heading)}</h2>
          <p className="section-lead"><a className="sl-link" href={href}>{harnessText(link)}{"\u00a0"}→</a></p>
        </div>
        <div className="cols-2">
          {questions.map(({ question, answer, source, url }) => (
            <article key={question} className="col-card">
              <h3>{harnessText(question)}</h3>
              <p>{harnessText(answer)}</p>
              <a className="sl-link" href={url}><span>{harnessText(source)} ↗</span></a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
