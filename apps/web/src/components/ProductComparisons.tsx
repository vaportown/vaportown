// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { PRODUCT_COMPARISONS, type ProductPath } from "../data/product-comparisons";

export function ProductComparisons({ path }: { path: ProductPath }) {
  const { heading, questions, link, href } = PRODUCT_COMPARISONS[path];
  return (
    <section className="panel t-paper" id="compare" aria-labelledby="compare-title">
      <div className="panel-inner">
        <div className="eyebrow-quiet" id="why">Choosing a tool</div>
        <div className="section-head">
          <h2 className="section-title" id="compare-title">{heading}</h2>
          <p className="section-lead"><a className="sl-link" href={href}>{link}{"\u00a0"}→</a></p>
        </div>
        <div className="cols-2">
          {questions.map(({ question, answer, source, url }) => (
            <article key={question} className="col-card">
              <h3>{question}</h3>
              <p>{answer}</p>
              <a className="sl-link" href={url}>{source} ↗</a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
