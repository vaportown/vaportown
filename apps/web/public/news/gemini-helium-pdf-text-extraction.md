# Gemini Helium reads PDFs as images by default

> The Gemini API can still send the text embedded in a PDF. On the paid tier, that adds billable input tokens.

- Canonical URL: https://vapor.town/news/gemini-helium-pdf-text-extraction
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-19T00:35:15.403Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

If you omit `processing` when switching from Gemini 4 Hydrogen to Helium, the Gemini API stops sending the text embedded in a PDF. Helium can still read the words it sees in the page images.

[What’s new in Gemini Helium](https://aistudio.google.com/docs/whats-new-gemini-helium.md) · [Google AI Studio release](https://aistudio.google.com/docs/changelog.md) · [Document understanding and PDF content layers](https://aistudio.google.com/docs/document-processing.md)

## How to keep both layers

Google renders each page at 288 DPI by default. If you need the original text alongside charts and diagrams, request both layers.

In the Interactions API, set the document’s `processing` type to `static`. Under `page_options`, set `content_layers` to `["page_image", "page_text"]`.

[What’s new in Gemini Helium](https://aistudio.google.com/docs/whats-new-gemini-helium.md) · [Document understanding and PDF content layers](https://aistudio.google.com/docs/document-processing.md)

## What changes on the bill

With `processing` omitted, Hydrogen includes embedded PDF text at no extra charge. On Helium’s paid tier, Google bills for the extracted text tokens when you request `page_text`.

[What’s new in Gemini Helium](https://aistudio.google.com/docs/whats-new-gemini-helium.md) · [Document understanding and PDF content layers](https://aistudio.google.com/docs/document-processing.md)

## Limits

Choosing `page_text` alone omits the page images. A diagram or a scanned page may contain information that the embedded text leaves out.

## Primary sources

- [What’s new in Gemini Helium](https://aistudio.google.com/docs/whats-new-gemini-helium.md) · Google AI Studio
- [Gemini API release notes for December 18](https://aistudio.google.com/docs/changelog.md) · Google AI Studio · 2026-12-18
- [Document understanding and PDF content layers](https://aistudio.google.com/docs/document-processing.md) · Google AI Studio

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50953587) · Hacker News · 2026-12-18

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-19.
