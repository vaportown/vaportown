// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Answers the contact form on /pricing. The answer is a page: sent, or what to fix with the typed text
 * still there. A message becomes one email. Nothing is stored, and no log holds what someone typed.
 *
 * Of everything typed, only the visitor's address reaches a header. It goes into Reply-To, and only after
 * `isValidEmail` has ruled out spaces, line breaks, commas, quotes, and brackets.
 */

import type { ClockPort, EmailPort } from "@vaportown/contracts";
import { isValidEmail, normalizeEmail } from "@vaportown/domain";
import { LIMITS, NEEDS, answer, type Field, type Typed } from "../../../site/pages/pricing.mjs";
import { PAGE_HEADERS } from "./page-headers";
import { clientRateKey, createFixedWindowLimiter } from "./request-guards";

export interface ContactNeeds {
  readonly email: EmailPort;
  /** The site's own sender address. */
  readonly from: string;
  /** The secret CONTACT_INBOX. The repository is public, so the address is never in it. */
  readonly inbox: string | undefined;
  readonly limiter: { allow(key: string, nowMs: number): boolean };
  readonly clock: ClockPort;
}

const SENDS_PER_HOUR = 5;
export const createContactLimiter = () => createFixedWindowLimiter(SENDS_PER_HOUR, 60 * 60_000);

/** True when CONTACT_INBOX holds one address. Without it, the form says that it can't send. */
export const contactReady = (inbox: string | undefined): inbox is string => isValidEmail(inbox ?? "");

/** Far more than a form within its limits, so someone whose text is too long still gets it back. */
const MAX_BYTES = 256 * 1024;

export async function handleContact(request: Request, needs: ContactNeeds): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" || request.method === "HEAD") {
    return Response.redirect(new URL("/pricing#contact", url).href, 303);
  }
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "GET, HEAD, POST" } });

  // Some privacy settings send "null" as the origin, but the browser still says that the page was ours.
  const origin = request.headers.get("origin") ?? "null";
  if (origin !== url.origin && !(origin === "null" && request.headers.get("sec-fetch-site") === "same-origin")) {
    return page(403, { title: "Not sent", note: "That message didn’t come from this site’s form, so it wasn’t sent." });
  }

  const body = await readText(request);
  if (body === null) {
    return page(413, {
      title: "Not sent",
      note: `That message is too long, so it wasn’t sent. Go back to get your text, and shorten it to ${count(LIMITS.message)} characters.`,
    });
  }
  const form = new URLSearchParams(body);
  const typed = readFields(form);
  const notSent = (status: number, note: string) => page(status, { title: "Not sent", note, typed });

  // People don't see this field. Robots fill it in, and now and then a browser does too.
  if (form.get("subject")) {
    return notSent(422, "Your message wasn’t sent, because a hidden field that should stay empty was filled in. Your text is still here, so you can send it again.");
  }
  if (!contactReady(needs.inbox)) {
    return notSent(503, "This form can’t send messages at the moment. Your text is still here, so copy it or try again later.");
  }
  const wrong = findProblems(typed);
  const problems = Object.keys(wrong).length;
  if (problems > 0) {
    const fields = problems === 1 ? "field" : `${WORDS[problems]} fields`;
    return page(422, { title: "Not sent yet", note: `Your message isn’t sent yet. Fix the ${fields} marked below, then send it again.`, typed, wrong });
  }

  // Only a message that is ready to send counts. The visitor's network address stays in memory.
  const now = needs.clock.nowMs();
  if (!needs.limiter.allow(`contact:${clientRateKey(request.headers.get("cf-connecting-ip") ?? "unknown")}`, now)) {
    return notSent(429, `You’ve used this form ${WORDS[SENDS_PER_HOUR]} times in the last hour, so this message wasn’t sent. Your text is still here, so copy it or try again in an hour.`);
  }

  const replyTo = normalizeEmail(typed.email);
  const need = NEEDS[typed.need as keyof typeof NEEDS];
  const result = await needs.email.send({
    from: needs.from,
    fromName: "Vapor contact form",
    to: normalizeEmail(needs.inbox),
    replyTo,
    // The time keeps a mail app from joining two people's messages into one conversation.
    subject: `${need}, ${new Date(now).toISOString().slice(0, 16).replace("T", " ")} UTC`,
    text: `Name: ${typed.name}\nEmail: ${replyTo}\nCompany: ${typed.company || "not given"}\nNeeds: ${need}\n\n${typed.message}\n`,
  });
  if (!result.ok) {
    // The error can quote an address, so the log says only that a message failed.
    console.warn(JSON.stringify({ event: "contact_not_sent" }));
    return notSent(503, "Your message wasn’t sent because the email service didn’t accept it, but your text is still here, so try again in a few minutes.");
  }
  return page(200, { title: "Message sent", note: `Your message is sent, and the answer will come to ${replyTo}. If that address is wrong, send a new message.` });
}

function page(status: number, content: Parameters<typeof answer>[0]): Response {
  // The page can hold what someone typed, so no cache may keep it.
  return new Response(answer(content), { status, headers: { ...PAGE_HEADERS, "content-type": "text/html; charset=utf-8", "cache-control": "no-store, no-transform" } });
}

/** The body as text, or null once it is larger than MAX_BYTES. */
async function readText(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** What was typed, without what a text field can't hold: control characters, and line breaks in a single line. */
function readFields(form: URLSearchParams): Typed {
  const line = (name: Field) => (form.get(name) ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();
  return {
    name: line("name"),
    email: line("email"),
    company: line("company"),
    need: line("need"),
    // A browser sends a line break as CR and LF but counts it as one character, so the CR goes too.
    message: (form.get("message") ?? "").replace(/[^\P{Cc}\n\t]/gu, ""),
  };
}

function findProblems(typed: Typed): Partial<Record<Field, string>> {
  const wrong: Partial<Record<Field, string>> = {};
  if (!typed.name) wrong.name = "Enter your name.";
  if (!isValidEmail(typed.email)) wrong.email = "Enter a full address, such as name@example.com.";
  if (!Object.hasOwn(NEEDS, typed.need)) wrong.need = "Choose one.";
  if (!typed.message.trim()) wrong.message = "Write a message.";
  for (const [field, what] of [["name", "your name"], ["company", "the company name"], ["message", "your message"]] as const) {
    if (typed[field].length > LIMITS[field]) {
      wrong[field] = `Shorten ${what} to ${count(LIMITS[field])} characters. It has ${count(typed[field].length)}.`;
    }
  }
  return wrong;
}

const WORDS = ["", "one", "two", "three", "four", "five"];
const count = (n: number) => n.toLocaleString("en-US");
