// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { elements, text, type Node } from "../support/html.ts";
import { FROM, INBOX, attribute, openForm, readAnswer, type Sent } from "../support/contact.ts";

/** Text that would start a header, end one, or add a recipient, mixed with ordinary text. */
const hostile = fc.array(fc.oneof(
  fc.constantFrom(
    "\r\n", "\n", "\r", "\r\n\r\n", "\0", "\t", "\v", "\f", "\u0085", "\u2028", "\u2029", "\u00a0", " ",
    ",", ";", ":", "<", ">", "\"", "'", "(", ")", "\\", "@", "%0d%0a", "=0D=0A", "=?utf-8?q?=0D=0A?=",
    "Bcc: other@example.net", "\r\nBcc: other@example.net", "\nReply-To: other@example.net", ",other@example.net",
    // These turn into plain letters when they are written in lower case.
    "\u212a", "\u0130", "é", "漢", "😀",
  ),
  fc.string({ maxLength: 6 }),
), { maxLength: 6 }).map((parts) => parts.join(""));

/** An address, often with something hostile inside or around it. */
const address = fc.tuple(fc.emailAddress(), hostile, fc.nat()).map(([good, bad, at]) => {
  const cut = at % (good.length + 1);
  return good.slice(0, cut) + bad + good.slice(cut);
});

/** The email's headers as the least careful mail program would write them, with no encoding and no checks. */
const headers = (sent: Sent) => `From: ${sent.from.name} <${sent.from.email}>\r\nTo: ${sent.to}\r\nReply-To: ${sent.replyTo}\r\nSubject: ${sent.subject}`;

describe("the contact form with any text", () => {
  it("adds no header, no recipient, and no line above the message", async () => {
    const seen = { sent: 0, refused: 0 };
    await fc.assert(fc.asyncProperty(
      fc.oneof(address, hostile, fc.emailAddress()), hostile, hostile, fc.oneof(fc.constantFrom("team", "license"), hostile), hostile,
      async (email, name, company, need, message) => {
        const { post, sent } = openForm();
        const { status } = await post({ email, name: `A${name}`, company, need, message: `A${message}` });
        assert.equal(sent.length, status === 200 ? 1 : 0);
        seen[status === 200 ? "sent" : "refused"] += 1;
        for (const email of sent) {
          assert.deepEqual(Object.keys(email).sort(), ["from", "replyTo", "subject", "text", "to"]);
          assert.match(headers(email), /^[\x20-\x7e\r\n]*$/);
          const lines = headers(email).split(/[\r\n]+/);
          assert.deepEqual(lines.map((line) => line.split(":")[0]), ["From", "To", "Reply-To", "Subject"]);
          assert.equal(email.from.email, FROM);
          assert.equal(email.to, INBOX);
          // One address: nothing that separates two, and nothing that a mail program reads as a name or a comment.
          assert.match(email.replyTo, /^[^\s@,;:<>"()\\[\]]+@[^\s@,;:<>"()\\[\]]+$/);
          // The lines above the message are ours, so nobody can write a second "Email:" there.
          const above = email.text.split(/[\n\u2028\u2029]/).slice(0, 5).map((line) => line.split(":")[0]);
          assert.deepEqual(above, ["Name", "Email", "Company", "Needs", ""]);
          assert.doesNotMatch(email.text, /[^\P{Cc}\n\t]/u);
        }
      },
    ), { numRuns: 500 });
    assert.ok(seen.sent > 50 && seen.refused > 50, JSON.stringify(seen));
  });

  it("gives back what someone typed, and only as text", async () => {
    const typed = fc.array(fc.oneof(
      fc.constantFrom("</textarea>", "<script>alert(1)</script>", "\"><img src=x onerror=alert(1)>", "&amp;", "&#10;", "&", "'", "\"", "<", "  ", "\u3000", "\u2028", "漢字", "مرحبا", "👩‍💻"),
      fc.string({ unit: "grapheme", maxLength: 12 }),
    ), { maxLength: 6 }).map((parts) => parts.join(""));
    // A line separator that was pasted into a one-line field comes back as a space.
    const oneLine = (words: string) => words.replace(/[\u2028\u2029]+/g, " ").trim();
    const lines = fc.array(typed, { maxLength: 8 }).map((parts) => parts.join("\n"));
    // Include the whole page, even when the header has controls of its own.
    const scripts = (page: Node) => elements(page, "script").map(el => [attribute(el, "src"), text(el)]);
    const fields = (page: Node) => elements(page, "input").map(el => attribute(el, "name"));
    const blank = await readAnswer(await openForm().post({}));
    await fc.assert(fc.asyncProperty(typed, typed, typed, fc.constantFrom("", "team", "license"), lines, async (name, email, company, need, message) => {
      const { post, state } = openForm();
      state.refuse = true;
      const fill = { name, email, company, need, message };
      // A browser sends each line break as two characters.
      const answer = await readAnswer(await post({ ...fill, message: message.replaceAll("\n", "\r\n") }));
      assert.deepEqual(answer.typed, { ...fill, name: oneLine(name), email: oneLine(email), company: oneLine(company) });
      assert.equal(elements(answer.page, "form").length, 1);
      assert.equal(elements(answer.page, "img").length, 0);
      assert.deepEqual(scripts(answer.page), scripts(blank.page));
      assert.deepEqual(fields(answer.page), fields(blank.page));
    }), { numRuns: 300 });
  });
});
