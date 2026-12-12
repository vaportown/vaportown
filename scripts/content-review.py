#!/usr/bin/env python3
"""Index public passages from a site build for offline Cumulus review."""
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

import json
import re
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory

BLOCKS = set(
    "title main nav div section p li dt dd h1 h2 h3 h4 h5 h6 pre td th br button blockquote figcaption".split()
)
SIGNALS = {
    "amount": r"\$\d|\b\d+(?:\.\d+)?\s*(?:ms|MB|GB|seconds?|minutes?|hours?|days?)\b|\d%",
    "license": r"open[ -]source|source[ -]available|FSL-1.1|MIT license",
    "compatibility": r"\b(?:macOS|Linux|Windows|iOS|Apple silicon|ARM64|x86_64)\b",
    "version": r"\bv?\d+\.\d+\.\d+\b",
    "procedure": r"(?-i:\b(?:vapor|vlint|cumulus|bunx|npx|brew|curl) [a-z-])",
    "time": r"\b(?:latest|currently|today|yesterday|newest|recently)\b",
    "absolute": r"\b(?:never|always|guarantees?|every|only)\b",
}
PATTERNS = {key: re.compile(value, re.I) for key, value in SIGNALS.items()}


class Prose(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = 0
        self.parts = []
        self.lines = []

    def flush(self):
        text = " ".join("".join(self.parts).split())
        if text:
            self.lines.append(text)
        self.parts.clear()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "svg", "template"):
            self.skip += 1
        if self.skip:
            return
        if tag in BLOCKS:
            self.flush()
        a = dict(attrs)
        if (
            tag == "meta"
            and a.get("name", a.get("property"))
            in (
                "description",
                "og:title",
                "og:description",
                "og:image:alt",
                "twitter:title",
                "twitter:description",
                "twitter:image:alt",
            )
            and a.get("content")
        ):
            self.lines.append(a["content"])
        for key in ("alt", "aria-label", "title"):
            if a.get(key):
                self.lines.append(a[key])

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag in ("script", "style", "svg", "template"):
            self.skip = max(0, self.skip - 1)
        if tag in BLOCKS and not self.skip:
            self.flush()


def extract(file):
    text = file.read_text(encoding="utf8")
    if file.suffix != ".html":
        return text.splitlines()
    parser = Prose()
    parser.feed(text)
    parser.close()
    parser.flush()
    return parser.lines


def inventory(build, out, config):
    docs = []
    counts = Counter()
    claims = config["claims"]
    hits = set()
    with (out / "passages.jsonl").open("w", encoding="utf8") as stream:
        for file in sorted(build.rglob("*")):
            if file.suffix not in (".html", ".md") or not file.is_file():
                continue
            name = file.relative_to(build).as_posix()
            target = out / (name + ".txt")
            target.parent.mkdir(parents=True, exist_ok=True)
            lines = [" ".join(s.split()) for s in extract(file)]
            # Number each passage so examples cannot act as Cumulus markers.
            target.write_text(
                "\n".join(f"{i} {line}" for i, line in enumerate(lines, 1)),
                encoding="utf8",
            )
            docs.append(target.relative_to(out).as_posix())
            for n, text in enumerate(lines, 1):
                if not text:
                    continue
                matches = [
                    key
                    for key, claim in claims.items()
                    if any(term in text for term in claim.get("mentions", []))
                ]
                hits.update(matches)
                signals = [k for k, pattern in PATTERNS.items() if pattern.search(text)]
                counts["passages"] += 1
                counts["watched"] += bool(matches)
                counts["unmapped_signals"] += bool(signals and not matches)
                stream.write(
                    json.dumps(
                        dict(
                            document=name,
                            line=n,
                            text=text,
                            watches=matches,
                            signals=signals,
                        )
                    )
                    + "\n"
                )
                # Other projects on this page have their own licenses.
                if name in ("index.html", "index.md") and re.search(
                    r"\bopen[ -]source\b", text, re.I
                ) and re.search(r"\b(swarms?|Vapor card|Vapor is|Vapor CLI)\b", text, re.I):
                    raise ValueError(
                        f"{name}:{n}: check the Vapor license against the product claim"
                    )
    selected = {}
    for key in sorted(hits):
        claim = claims[key]
        sources = [dict({"repository": "site"}, **s) for s in claim["sources"]]
        selected[key] = {**claim, "targets": [], "sources": sources}
    if not {"index.html.txt", "index.md.txt"}.issubset(docs) or not selected:
        raise ValueError("Build the website and check the public watch terms.")
    (out / "cumulus.json").write_text(
        json.dumps(dict(version=1, documents=docs, claims=selected), indent=2)
    )
    return dict(files=len(docs), **counts)


def test():
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        build = root / "input"
        build.mkdir()
        file = build / "index.html"
        config = {
            "claims": {"cli": {"sources": [{"path": "a"}], "mentions": ["Linux"]}}
        }
        file.write_text(
            "<meta name=description content='Linux'><p>Use <b>Linux</b> today.</p><script>skip()</script>"
        )
        assert extract(file) == ["Linux", "Use Linux today."]
        (build / "index.md").write_text("Costs $50")
        assert inventory(build, root, config) == dict(
            files=2, passages=3, watched=2, unmapped_signals=1
        )
        assert (root / "index.md.txt").read_text() == "1 Costs $50"
        (build / "index.md").write_text("<!-- claim[example] -->")
        inventory(build, root, config)
        assert (root / "index.md.txt").read_text().startswith("1 <!--")
        file.write_text("<h1>Run your swarm. Open-source.</h1>")
        try:
            inventory(build, root, config)
        except ValueError as exc:
            assert "license" in str(exc)
        else:
            raise AssertionError("unexpected license claim")


if __name__ == "__main__":
    test()
    if "--test" not in sys.argv:
        output = Path("apps/web/dist/cumulus")
        output.mkdir(parents=True, exist_ok=True)
        print(
            inventory(
                Path("apps/web/dist/client"),
                output,
                json.loads(Path("cumulus.json").read_text()),
            )
        )
