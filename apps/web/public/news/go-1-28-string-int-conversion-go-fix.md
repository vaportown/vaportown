# Go 1.28 turns a string(int) warning into a build error

> In the first release candidate, run go fix before raising the language version in go.mod. The tool needs a package that compiles.

- Canonical URL: https://vapor.town/news/go-1-28-string-int-conversion-go-fix
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-18T00:30:59.020Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

In files targeting Go 1.28 or later, converting an `int` with `string(n)` becomes a build error. Run `go fix` with Go 1.28rc1 before raising the language version in `go.mod`.

[Go team release](https://groups.google.com/g/golang-announce/c/wM86BAyfq3c) · [The stringintconv analyzer and its migration advice](https://pkg.go.dev/golang.org/x/tools/go/analysis/passes/stringintconv)

## Preview the fix while the package still builds

The compiler now enforces a rule that `go vet` used to flag. Changing the language version first can stop the package from compiling, leaving `go fix` unable to analyze it.

Preview the changes with `go fix -diff ./...`. Apply them with `go fix ./...`, review the diff, and run your tests.

[Go team release](https://groups.google.com/g/golang-announce/c/wM86BAyfq3c) · [Go 1.28 draft release notes](https://go.dev/doc/go1.28) · [The stringintconv analyzer and its migration advice](https://pkg.go.dev/golang.org/x/tools/go/analysis/passes/stringintconv) · [The Go Blog](https://go.dev/blog/gofix)

## Check whether you wanted digits

The automatic fix preserves the old behavior. For example, `string(97)` produced the character “a”. If you wanted the digits “97”, format the number as a decimal instead.

Go 1.28 still accepts `string('a')` because the argument is an untyped rune constant. It also accepts values whose underlying type is `byte` or `rune`.

[Go 1.28 draft release notes](https://go.dev/doc/go1.28) · [The stringintconv analyzer and its migration advice](https://pkg.go.dev/golang.org/x/tools/go/analysis/passes/stringintconv)

## Limits

Go 1.28rc1 is a release candidate. The Go team is asking developers to test it while the release notes are still in draft.

## Primary sources

- [Go 1.28 Release Candidate 1 is released](https://groups.google.com/g/golang-announce/c/wM86BAyfq3c) · Go team · 2026-12-17
- [Go 1.28 draft release notes](https://go.dev/doc/go1.28) · Go team
- [The stringintconv analyzer and its migration advice](https://pkg.go.dev/golang.org/x/tools/go/analysis/passes/stringintconv) · Go team
- [Using go fix to modernize Go code](https://go.dev/blog/gofix) · The Go Blog · 2026-02-17

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50938897) · Hacker News · 2026-12-17

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-18.
