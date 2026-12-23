# Nu HTML Checker patches the flaw behind the W3C breach

> W3C reset all account passwords. If you ran a public checker, the maintainers say to replace any credentials its account could read.

- Canonical URL: https://vapor.town/news/w3c-validator-nu-html-checker-security-update
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-23T02:25:41.364Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Running Nu HTML Checker from the command line with schemas you choose falls outside this warning. If you run the web service or let users supply schema URLs to a wrapper, upgrade to 26.12.22.

[Nu HTML Checker on GitHub](https://github.com/validator/validator/security/advisories/GHSA-h42g-x9f9-rgvr) · [W3C report](https://w3.org/blog/2026/security-incident-of-19-20-december-2026)

## What to check on an exposed server

Anyone who could reach a vulnerable service could read files accessible to the checker’s account. If untrusted users could reach yours, treat the server as potentially compromised. Replace every credential that account could read.

Look for unexpected schema URLs in the access logs. Most logs omit POST request bodies, so finding nothing can’t rule out a breach.

[Nu HTML Checker on GitHub](https://github.com/validator/validator/security/advisories/GHSA-h42g-x9f9-rgvr)

## Where to change your password

W3C says an attacker broke in through its HTML validator on December 19 and copied the directory containing password hashes. W3C reset all account passwords. Use its account recovery page to set a new one and change the password anywhere else you used it.

W3C’s December 22 status update still listed the HTML validator as offline. W3C also suspended its other validators, including the CSS service, as a precaution.

[W3C report](https://w3.org/blog/2026/security-incident-of-19-20-december-2026) · [W3C documentation](https://w3.org/account/recover) · [W3C Status](https://status.w3.org/incidents/rldclvrkyfxb)

## Limits

With this update, the command-line option `--schema` no longer accepts Schematron schemas.

## Primary sources

- [Nu HTML Checker 26.12.22 security advisory](https://github.com/validator/validator/security/advisories/GHSA-h42g-x9f9-rgvr) · Nu HTML Checker on GitHub · 2026-12-22
- [What the attacker accessed and what to change](https://w3.org/blog/2026/security-incident-of-19-20-december-2026) · W3C · 2026-12-21
- [Recover your W3C account](https://w3.org/account/recover) · W3C
- [Validator service status](https://status.w3.org/incidents/rldclvrkyfxb) · W3C Status · 2026-12-22

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=51009012) · Hacker News · 2026-12-22

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
