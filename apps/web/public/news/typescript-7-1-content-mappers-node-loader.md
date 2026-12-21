# TypeScript 7.1 can check imports that Node still can’t load

> An .ini import can pass the compiler and fail when the app starts. Colin McDonnell’s example uses the same code for both steps.

- Canonical URL: https://vapor.town/news/typescript-7-1-content-mappers-node-loader
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-21T00:46:58.586Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

A passing type check in TypeScript 7.1 doesn’t mean Node can load your `.ini` file. A content mapper gives the compiler a TypeScript version of the file to check. You still need a Node loader or a bundler plugin to run the app.

[Microsoft](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1) · [Colin McDonnell](https://colinhacks.com/essays/typescript-content-mappers) · [One transform for the compiler and the runtime](https://github.com/colinhacks/content-mapper-starter/blob/afda846d7ae5801d8dfa691be192c5779e7bb98a/README.md)

## How the port number reaches Node

In Colin McDonnell’s starter project, `settings.ini` sets the server port to `8080`. The mapper gives `settings.server.port` the numeric type `8080`. Assigning that value to a string variable fails the type check.

The Node loader calls the same function as the mapper and strips the types before running the code. If you change how the function parses a port, both the compiler and Node see the change.

[One transform for the compiler and the runtime](https://github.com/colinhacks/content-mapper-starter/blob/afda846d7ae5801d8dfa691be192c5779e7bb98a/README.md) · [The example project’s settings.ini](https://github.com/colinhacks/content-mapper-starter/blob/afda846d7ae5801d8dfa691be192c5779e7bb98a/example/src/settings.ini) · [TypeScript](https://typescriptlang.org/docs/handbook/content-mappers/implementation.html)

## What the compiler runs

A mapper runs as an external program. Check that you trust the package before listing it under `contentMappers` in `tsconfig.json` and running `tsc --runExternalCode`.

VS Code needs both workspace trust and permission to run content mappers.

[Microsoft](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1) · [One transform for the compiler and the runtime](https://github.com/colinhacks/content-mapper-starter/blob/afda846d7ae5801d8dfa691be192c5779e7bb98a/README.md)

## Limits

With `--declaration`, the compiler can write type declarations for the mapped file. It never emits JavaScript for that virtual file.

## Primary sources

- [TypeScript 7.1 release and mapper permissions](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1) · Microsoft · 2026-12-17
- [Content mappers for SQL, CSS, and other imports](https://colinhacks.com/essays/typescript-content-mappers) · Colin McDonnell · 2026-12-20
- [One transform for the compiler and the runtime](https://github.com/colinhacks/content-mapper-starter/blob/afda846d7ae5801d8dfa691be192c5779e7bb98a/README.md) · Colin McDonnell on GitHub
- [The example project’s settings.ini](https://github.com/colinhacks/content-mapper-starter/blob/afda846d7ae5801d8dfa691be192c5779e7bb98a/example/src/settings.ini) · Colin McDonnell on GitHub
- [What TypeScript emits for mapped files](https://typescriptlang.org/docs/handbook/content-mappers/implementation.html) · TypeScript

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50974454) · Hacker News · 2026-12-20

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-21.
