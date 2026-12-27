// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { build } from "esbuild";
import { parse } from "parse5";
import { createCloudflareEmailAdapter } from "@vaportown/adapters";
import pricing, { LIMITS } from "../../apps/site/pages/pricing.mjs";
import { contactReady } from "../../apps/web/src/server/contact.ts";
import { FILLED, FROM, INBOX, ORIGIN, VISITOR, attribute, openForm, readAnswer } from "../support/contact.ts";
import { elements, text } from "../support/html.ts";

describe("the contact form's answers", () => {
  it("sends one email and says where the answer will come", async () => {
    const { post, sent } = openForm();
    const answer = await readAnswer(await post(FILLED));
    assert.equal(answer.status, 200);
    assert.equal(answer.title, "Message sent · Vapor");
    assert.match(answer.note, /^Your message is sent, and the answer will come to ada@acme\.example\./);
    assert.equal(answer.typed, null);
    assert.deepEqual(sent, [{
      from: { email: FROM, name: "Vapor contact form" },
      to: INBOX,
      replyTo: "ada@acme.example",
      subject: "Help for a team, 2026-12-22 18:05 UTC",
      text: "Name: Ada Lovelace\nEmail: ada@acme.example\nCompany: Acme\nNeeds: Help for a team\n\nWe are 40 people.\n\nCan you help us set up Vapor?\n",
    }]);
  });

  it("sends a license request from someone without a company", async () => {
    const { post, sent } = openForm();
    assert.equal((await post({ ...FILLED, company: " ", need: "license" })).status, 200);
    assert.equal(sent[0]!.subject, "A license to embed or host Vapor, 2026-12-22 18:05 UTC");
    assert.match(sent[0]!.text, /^Company: not given$/m);
  });

  it("answers to exactly the address that it checked", async () => {
    const { post, sent } = openForm();
    // In lower case, the Kelvin sign is a plain k, so the check accepts it. The header must hold the k.
    assert.equal((await post({ ...FILLED, email: " Ada@\u212aelvin.example " })).status, 200);
    assert.equal(sent[0]!.replyTo, "ada@kelvin.example");
  });

  it("says what to fix beside each field and keeps the rest", async () => {
    const cases: [Partial<typeof FILLED>, string[]][] = [
      [{ name: "" }, ["name"]],
      [{ name: " \t" }, ["name"]],
      ...["", "ada", "ada@acme", "ada@@acme.example", "ada lovelace@acme.example", "ada@acme.example, bob@acme.example", "<ada@acme.example>"]
        .map((email): [Partial<typeof FILLED>, string[]] => [{ email }, ["email"]]),
      [{ need: "" }, ["need"]],
      // Names that every object has must not pass for a choice.
      [{ need: "constructor" }, ["need"]],
      [{ message: "\n \n" }, ["message"]],
      [{ name: "", email: "ada", need: "", message: "" }, ["name", "email", "need", "message"]],
    ];
    for (const [change, fields] of cases) {
      const { post, sent } = openForm();
      const fill = { ...FILLED, ...change };
      const answer = await readAnswer(await post(fill));
      const what = JSON.stringify(change);
      assert.equal(answer.status, 422, what);
      assert.equal(answer.title, "Not sent yet · Vapor", what);
      assert.match(answer.note, fields.length === 1 ? /Fix the field marked below/ : /Fix the four fields marked below/, what);
      assert.deepEqual(Object.keys(answer.wrong), fields, what);
      assert.deepEqual([...new Set(answer.focus)], [fields[0]], what);
      assert.deepEqual(answer.typed, { ...fill, name: fill.name.trim(), need: fill.need === "constructor" ? "" : fill.need }, what);
      assert.deepEqual(sent, [], what);
    }
  });

  it("accepts text at the limits that the browser enforces, and says how much is too much", async () => {
    // A browser counts a line break as one character and sends it as two.
    const message = "\n".repeat(2000) + "漢".repeat(LIMITS.message - 2000);
    const full = { ...FILLED, name: "n".repeat(LIMITS.name), company: "c".repeat(LIMITS.company), message: message.replaceAll("\n", "\r\n") };
    const { post, sent } = openForm();
    assert.equal((await post(full)).status, 200);
    assert.ok(sent[0]!.text.endsWith(`\n\n${message}\n`));

    const over = { name: full.name + "n", company: full.company + "c", message: message + "!" };
    const answer = await readAnswer(await post({ ...FILLED, ...over }));
    assert.equal(answer.status, 422);
    assert.deepEqual(answer.wrong, {
      name: "Shorten your name to 100 characters. It has 101.",
      company: "Shorten the company name to 100 characters. It has 101.",
      message: "Shorten your message to 5,000 characters. It has 5,001.",
    });
    assert.deepEqual(answer.typed, { ...FILLED, ...over });
    assert.equal(sent.length, 1);
  });

  it("drops a message with the hidden field filled in, and lets a person send it again", async () => {
    const { post, sent } = openForm();
    const answer = await readAnswer(await post({ ...FILLED, subject: "Cheap watches" }));
    assert.equal(answer.status, 422);
    assert.match(answer.note, /hidden field/);
    assert.deepEqual(answer.typed, FILLED);
    assert.equal(answer.hidden, "");
    assert.deepEqual(sent, []);
    assert.equal((await post({ ...answer.typed!, subject: answer.hidden })).status, 200);
  });

  it("says that it can't send while the inbox is missing or isn't one address", async () => {
    for (const inbox of ["", " ", "inbox", `${INBOX}, second@example.com`, `${INBOX}\nBcc: second@example.com`]) {
      const { post, sent } = openForm(inbox);
      const answer = await readAnswer(await post(FILLED));
      assert.equal(answer.status, 503);
      assert.match(answer.note, /^This form can’t send messages at the moment\./);
      assert.deepEqual(answer.typed, FILLED);
      assert.deepEqual(sent, []);
      assert.equal(contactReady(inbox), false);
    }
    assert.equal(contactReady(undefined), false);
    // A secret that was pasted with a line break still works.
    const { post, sent } = openForm(`${INBOX}\n`);
    assert.equal((await post(FILLED)).status, 200);
    assert.equal(sent[0]!.to, INBOX);
  });

  it("keeps the text when the email service refuses it", async () => {
    const { post, sent, state } = openForm();
    state.refuse = true;
    const response = await post(FILLED);
    assert.equal(response.headers.get("cache-control"), "no-store, no-transform");
    const answer = await readAnswer(response);
    assert.equal(answer.status, 503);
    assert.equal(answer.title, "Not sent · Vapor");
    assert.equal(answer.note, "Your message wasn’t sent because the email service didn’t accept it, but your text is still here, so try again in a few minutes.");
    assert.deepEqual(answer.typed, FILLED);
    state.refuse = false;
    assert.equal((await post(answer.typed!)).status, 200);
    assert.equal(sent.length, 1);
  });

  it("sends five messages an hour for one visitor", async () => {
    const { post, sent, state } = openForm();
    const from = (address: string) => post(FILLED, { "cf-connecting-ip": address });
    // Mistakes don't count.
    for (let i = 0; i < 9; i++) assert.equal((await post({ ...FILLED, name: "" })).status, 422);
    for (let i = 0; i < 5; i++) assert.equal((await from(VISITOR)).status, 200);
    const answer = await readAnswer(await from(VISITOR));
    assert.equal(answer.status, 429);
    assert.match(answer.note, /^You’ve used this form five times in the last hour/);
    assert.deepEqual(answer.typed, FILLED);
    assert.equal(sent.length, 5);

    assert.equal((await from("203.0.113.8")).status, 200);
    // One home network has many IPv6 addresses.
    for (let i = 0; i < 5; i++) assert.equal((await from(`2001:db8:1:2::${i + 1}`)).status, 200);
    assert.equal((await from("2001:db8:1:2:ffff::9")).status, 429);

    state.now += 60 * 60_000;
    assert.equal((await from(VISITOR)).status, 200);
  });

  it("answers only its own page", async () => {
    const { ask, sent } = openForm();
    const body = new URLSearchParams(FILLED).toString();
    const post = (headers: Record<string, string>, origin?: string) => ask({ method: "POST", headers, body }, origin);
    for (const headers of [
      { origin: "https://example.net" },
      { origin: "https://vapor.town.example.net" },
      { origin: "http://vapor.town" },
      { origin: "https://example.net", "sec-fetch-site": "same-origin" },
      { origin: "null" },
      { origin: "null", "sec-fetch-site": "cross-site" },
      {},
    ] as Record<string, string>[]) {
      const answer = await readAnswer(await post(headers));
      assert.equal(answer.status, 403, JSON.stringify(headers));
      // Another site chose this text, so the page doesn't repeat it.
      assert.equal(answer.typed, null);
      assert.ok(!text(answer.page).includes(FILLED.name));
    }
    assert.deepEqual(sent, []);
    assert.equal((await post({ origin: "null", "sec-fetch-site": "same-origin" })).status, 200);
    assert.equal((await post({ "sec-fetch-site": "same-origin" })).status, 200);
    assert.equal((await post({ origin: "https://vaportown.co" }, "https://vaportown.co")).status, 200);
  });

  it("stops reading a body that is too large", async () => {
    const { ask, sent } = openForm();
    let read = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) { read += 65_536; controller.enqueue(new Uint8Array(65_536).fill(97)); },
    });
    const answer = await readAnswer(await ask({ method: "POST", headers: { origin: ORIGIN }, body, duplex: "half" }));
    assert.equal(answer.status, 413);
    assert.match(answer.note, /shorten it to 5,000 characters/);
    assert.equal(answer.typed, null);
    assert.ok(read < 1024 * 1024, `read ${read} bytes`);
    assert.deepEqual(sent, []);
  });

  it("goes to the form when someone opens its address", async () => {
    const { ask } = openForm();
    for (const method of ["GET", "HEAD"]) {
      const response = await ask({ method });
      assert.equal(response.status, 303);
      assert.equal(response.headers.get("location"), `${ORIGIN}/pricing#contact`);
    }
    const response = await ask({ method: "PUT" });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD, POST");
  });

  it("logs a failure without anything that someone typed, the inbox, or a network address", async () => {
    const lines: string[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) => mock.method(console, level, (...parts: unknown[]) => { lines.push(parts.map(String).join(" ")); }));
    try {
      const { post, state } = openForm();
      await post(FILLED);
      await post({ ...FILLED, email: "ada" });
      await post({ ...FILLED, subject: "x" });
      state.refuse = true;
      for (let i = 0; i < 6; i++) await post(FILLED);
      await openForm("").post(FILLED);
    } finally {
      for (const spy of spies) spy.mock.restore();
    }
    assert.deepEqual([...new Set(lines)], ['{"event":"contact_not_sent"}']);
  });
});

describe("the pricing page", () => {
  const page = parse(pricing.body);
  const [form] = elements(page, "form");

  it("has one form that works without JavaScript", () => {
    assert.equal(elements(page, "form").length, 1);
    assert.equal(attribute(form, "method"), "post");
    assert.equal(attribute(form, "action"), "/api/contact");
    const controls = [...elements(form!, "input"), ...elements(form!, "textarea")];
    assert.deepEqual([...new Set(controls.map((c) => attribute(c, "name")))].sort(), ["company", "email", "message", "name", "need", "subject"]);
    const labels = elements(form!, "label");
    for (const control of controls) {
      const name = attribute(control, "name")!;
      const label = labels.find((l) => attribute(l, "for") === attribute(control, "id") && attribute(control, "id")) ?? labels.find((l) => elements(l, "input").includes(control as never));
      assert.ok(label && text(label).trim(), `${name} has a label`);
      assert.equal(attribute(control, "required") !== undefined, !["company", "subject"].includes(name), name);
      if (name in LIMITS) assert.equal(attribute(control, "maxlength"), String(LIMITS[name as keyof typeof LIMITS]), name);
    }
  });

  it("keeps the robots' field from people and their browsers", () => {
    const trap = elements(form!, "div").find((d) => attribute(d, "aria-hidden") === "true");
    const [field] = elements(trap!, "input");
    assert.equal(attribute(field, "name"), "subject");
    assert.equal(attribute(field, "tabindex"), "-1");
    assert.equal(attribute(field, "autocomplete"), "off");
    assert.match(pricing.styles, new RegExp(`\\.${attribute(trap, "class")} \\{ position: absolute; left: -9999px; \\}`));
  });

  it("explains free access and never requests billing plans", () => {
    assert.doesNotMatch(text(page), /[$€£]\d/);
    assert.match(text(page), /Vapor is free to use/);
    assert.doesNotMatch(pricing.body, /\/api\/billing|checkout|[?]plan=/);
    assert.ok(elements(page, "a").some(a => attribute(a, "href") === "/account"));
  });
});

it("the form's server runs without Node", async () => {
  // It draws its answers with the site's own page frame. A Node import there would break the Worker.
  const result = await build({ entryPoints: ["apps/web/src/server/contact.ts"], bundle: true, write: false, platform: "neutral", mainFields: ["module", "main"], logLevel: "silent" });
  assert.ok(result.outputFiles[0]!.text.includes("Send message"));
});

it("an email without an answer address goes out as before", async () => {
  const sent: unknown[] = [];
  const email = createCloudflareEmailAdapter({ async send(message) { sent.push(message); } }, "live");
  await email.send({ from: FROM, to: "ada@acme.example", subject: "Sign in", html: "<p>Hi</p>", text: "Hi" });
  assert.deepEqual(sent, [{ from: FROM, to: "ada@acme.example", subject: "Sign in", html: "<p>Hi</p>", text: "Hi" }]);
});
