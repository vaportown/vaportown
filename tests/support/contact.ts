// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { parse } from "parse5";
import { createCloudflareEmailAdapter } from "@vaportown/adapters";
import { createContactLimiter, handleContact } from "../../apps/web/src/server/contact.ts";
import { elements, text, type Node } from "./html.ts";

export const ORIGIN = "https://vapor.town";
export const FROM = "auth@vapor.town";
/** A stand-in. The real inbox is a secret of the Worker. */
export const INBOX = "inbox@example.com";
export const VISITOR = "203.0.113.7";

/** Everything the form asks for, filled in the way someone would. */
export const FILLED = {
  name: "Ada Lovelace", email: "ada@acme.example", company: "Acme", need: "team",
  message: "We are 40 people.\n\nCan you help us set up Vapor?",
};

export interface Sent {
  readonly from: { readonly email: string; readonly name: string };
  readonly to: string;
  readonly replyTo: string;
  readonly subject: string;
  readonly text: string;
}

/** The form's server on its own, with a clock and a stand-in for Cloudflare's email service. */
export function openForm(inbox: string | undefined = INBOX) {
  const sent: Sent[] = [];
  const state = { now: Date.UTC(2026, 11, 22, 18, 5), refuse: false };
  const binding = {
    async send(message: unknown) {
      if (state.refuse) throw new Error(`E_RECIPIENT_NOT_ALLOWED: ${INBOX} is not allowed`);
      sent.push(message as Sent);
    },
  };
  const needs = {
    email: createCloudflareEmailAdapter(binding, "live"), from: FROM, inbox,
    limiter: createContactLimiter(), clock: { nowMs: () => state.now },
  };
  const ask = (init: RequestInit & { duplex?: "half" }, origin = ORIGIN) => handleContact(new Request(`${origin}/api/contact`, init), needs);
  const post = (fields: Record<string, string>, headers: Record<string, string> = {}) => ask({
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": VISITOR, ...headers },
    body: new URLSearchParams(fields).toString(),
  });
  return { ask, post, sent, state };
}

export const attribute = (node: { attrs: { name: string; value: string }[] } | undefined, name: string) => node?.attrs.find((a) => a.name === name)?.value;

/** What a person finds on the page, after reading its HTML as a browser does. */
export async function readAnswer(response: Response) {
  const page: Node = parse(await response.text());
  const [form] = elements(page, "form");
  const inputs = form ? elements(form, "input") : [];
  const value = (name: string) => attribute(inputs.find((input) => attribute(input, "name") === name), "value") ?? "";
  const [message] = form ? elements(form, "textarea") : [];
  const focused = [...inputs, ...(message ? [message] : [])].filter((node) => attribute(node, "autofocus") !== undefined);
  return {
    status: response.status,
    title: text(elements(page, "title")[0]!),
    heading: text(elements(page, "h1")[0]!),
    note: text(elements(page, "p").find((p) => attribute(p, "id") === "note")!),
    /** What the form holds, or null when the page has no form. */
    typed: message ? {
      name: value("name"), email: value("email"), company: value("company"),
      need: attribute(inputs.find((input) => attribute(input, "name") === "need" && attribute(input, "checked") !== undefined), "value") ?? "",
      message: text(message),
    } : null,
    hidden: value("subject"),
    wrong: Object.fromEntries(elements(page, "strong").map((node) => [attribute(node, "id")!.replace(/-fix$/, ""), text(node)])),
    focus: focused.map((node) => attribute(node, "name")),
    page,
  };
}
