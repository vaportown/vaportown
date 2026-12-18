# PHP patches five branches as 8.2 nears end of support

> Find the December security release and support deadline for each PHP branch, plus a change that can break Windows scripts.

- Canonical URL: https://vapor.town/news/php-december-2026-security-releases
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-18T00:30:59.020Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

The PHP team ends security support for 8.2 on December 31, 2026. If you’re still on that branch, install 8.2.37 and plan a move to a newer branch. The team recommends upgrading on all five supported branches.

[PHP release](https://php.net/archive/2026.php) · [Supported PHP versions](https://php.net/supported-versions.php)

## December 17 security releases and PHP support deadlines

| Branch | Release | Security support ends |
| --- | --- | --- |
| 8.2 | 8.2.37 | December 31, 2026 |
| 8.3 | 8.3.38 | December 31, 2027 |
| 8.4 | 8.4.29 | December 31, 2028 |
| 8.5 | 8.5.14 | December 31, 2029 |
| 8.6 | 8.6.1 | December 31, 2030 |

[PHP release](https://php.net/archive/2026.php) · [Supported PHP versions](https://php.net/supported-versions.php) · [PHP 8 changelog](https://php.net/ChangeLog-8.php)

## Check scripts that pass text to Windows commands

All five releases fix a shell escaping flaw, CVE-2026-128988. The fix changes how `popen()` and `proc_open()` handle commands on Windows systems with a double-byte ANSI code page. In PHP’s default UTF-8 mode, both functions now reject command lines containing invalid UTF-8.

If a script passes text in a legacy encoding on those systems, PHP’s advisory says to set `default_charset` or `internal_encoding` to the matching code page.

[PHP 8 changelog](https://php.net/ChangeLog-8.php) · [PHP report](https://github.com/php/php-src/security/advisories/GHSA-8w5p-3fr7-83xp)

## Limits

PHP’s security team says the critical issues require a nondefault configuration or an uncommon setup. Each release includes other security fixes, too.

## Primary sources

- [PHP security releases for 8.2 through 8.6](https://php.net/archive/2026.php) · PHP · 2026-12-17
- [Supported PHP versions](https://php.net/supported-versions.php) · PHP
- [PHP 8 changelog](https://php.net/ChangeLog-8.php) · PHP
- [Shell escaping with legacy character sets](https://github.com/php/php-src/security/advisories/GHSA-8w5p-3fr7-83xp) · PHP · 2026-12-17

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50925121) · Hacker News · 2026-12-16

---

Vapor News drafted this brief with Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-18.
