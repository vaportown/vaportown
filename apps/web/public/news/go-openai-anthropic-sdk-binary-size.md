# Developer traces 75 MB in a Go binary to two AI libraries

> Joseph Liu says a template package helped keep hundreds of OpenAI and Anthropic methods in his build. His program called only one.

- Canonical URL: https://vapor.town/news/go-openai-anthropic-sdk-binary-size
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-15T23:00:28.290Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Joseph Liu says his Go application compiled to more than 100 MB. In a December 15 write-up he attributed roughly 75 MB to the Anthropic and OpenAI libraries, even though the application made only basic API calls.

[Joseph Liu](https://jo3-l.dev/posts/chonky-sdk)

## How the website affected the API client

Liu used Go’s html/template package to build static pages in the same application. The package uses reflection to look up methods while a program runs. Liu says about 500 service methods from the two libraries made it into the executable.

[Joseph Liu](https://jo3-l.dev/posts/chonky-sdk)

## Why the linker kept extra code

Go’s documentation says that if the linker can’t determine which method a program will request by name, it retains every exported method. That can make code reachable even when the application has no direct call to it.

Liu reports that temporarily removing html/template reduced the size of the build. In an update, he says he replaced the libraries with direct HTTP calls.

[Joseph Liu](https://jo3-l.dev/posts/chonky-sdk) · [Go documentation](https://pkg.go.dev/reflect#Value.MethodByName)

## Limits

Liu’s account gives conflicting size estimates after the template change. It omits the Go and SDK versions, target platform and build flags. The 75 MB estimate applies to his original build.

## Primary sources

- [The Anthropic and OpenAI SDKs blew up my Go binary size by 75 MB](https://jo3-l.dev/posts/chonky-sdk) · Joseph Liu · 2026-12-15
- [MethodByName in the reflect package](https://pkg.go.dev/reflect#Value.MethodByName) · Go documentation

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50906767) · Hacker News

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-15.
