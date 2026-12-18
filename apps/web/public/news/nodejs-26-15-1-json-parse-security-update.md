# Node.js 26.15.1 fixes a critical JSON.parse flaw

> Catching a syntax error can leave a Node.js 26 process running with corrupted memory. Versions 22 and 24 are unaffected.

- Canonical URL: https://vapor.town/news/nodejs-26-15-1-json-parse-security-update
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-18T00:30:59.020Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Node.js 22 and 24 are unaffected. If you run Node.js 26 through 26.15.0, upgrade to 26.15.1 or later and restart every Node.js process, including those in containers.

[Node.js report](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) · [Node.js 26.15.1 (LTS)](https://nodejs.org/en/blog/release/v26.15.1)

## Check the version in each deployment

Run `node --version` in the environment that runs your service. Check containers built from older base images, too.

Node.js 27 alphas through 27.0.0-alpha.0.3.0 are also affected. The fix is in 27.0.0-alpha.0.4.0.

[Node.js report](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) · [Node.js 27.0.0-alpha.0.4.0 (Alpha)](https://nodejs.org/en/blog/release/v27.0.0-alpha.0.4.0)

## Why catching the error fails

The V8 engine can corrupt memory while rejecting certain malformed JSON documents. `JSON.parse()` can still throw the expected `SyntaxError`. Catching the error in your app or framework cannot prevent the corruption.

The Node.js security team reproduced remote code execution on a minimal HTTP app running the official 26.15.0 binary.

[Node.js report](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability)

## Limits

The team could not reproduce that attack with nginx in front of the app. A request can still crash the process behind nginx.

## Primary sources

- [Node.js security advisory for CVE-2026-143945](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability) · Node.js · 2026-12-17
- [Node.js 26.15.1 (LTS)](https://nodejs.org/en/blog/release/v26.15.1) · Node.js · 2026-12-17
- [Node.js 27.0.0-alpha.0.4.0 (Alpha)](https://nodejs.org/en/blog/release/v27.0.0-alpha.0.4.0) · Node.js · 2026-12-17

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50940790) · Hacker News · 2026-12-17

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-18.
