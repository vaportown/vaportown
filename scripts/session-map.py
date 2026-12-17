# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.3.5", "scipy==1.16.3", "scikit-learn==1.7.2", "shufflesnap==0.6.0"]
# ///
"""Reconstruct a frozen replay from the public buildlog. Never read a local session store."""

import argparse
from collections import defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
import runpy

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "apps/web/public/buildlog.json"
LABELS = ROOT / "buildlog/session-map.json"
OUTPUT = ROOT / "apps/web/src/data/session-map.generated.json"
COLUMNS = 11


def millis(iso):
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


def identity(event):
    return (event.get("provider") or "antigravity", event["sessionKey"])


def summary(subject):
    # Keep the evidence link. Drop conventional-commit prefixes and repeated PR numbers.
    text = re.sub(r" \(\#\d+\)$", "", subject)
    text = re.sub(r"^[a-z]+(?:\([^)]*\))?!?: ", "", text)
    return text[:1].upper() + text[1:]


def collect(log, edition):
    cutoff = millis(edition["cutoff"])
    operator = log["operator"]
    events = {e["id"]: e for e in operator["events"] if e["words"] > 0 and e["timestampMs"] <= cutoff}
    by_session = defaultdict(list)
    for event in events.values():
        by_session[identity(event)].append(event)
    commits = {
        (commit["repo"], commit["sha"], commit.get("prNumber")): (index, commit["subject"])
        for index, chapter in enumerate(log["chapters"]) for commit in chapter["commits"]
    }
    groups = defaultdict(list)
    seen = set()
    for delivery in operator["attribution"]["deliveries"]:
        event = events.get(delivery["promptId"])
        if not event:
            continue
        pr = delivery["pullRequest"]
        repo, number = pr["repo"], pr["number"]
        merged = millis(pr["mergedAt"])
        # A merge only counts once it was reported in this turn. A PR that had
        # already merged but was not yet reported cannot identify a session.
        reports = [r["observedAtMs"] for r in event.get("reportedPullRequests", [])
                   if (r["repo"], r["number"]) == (repo, number)
                   and merged <= r["observedAtMs"] <= min(event["observedEndMs"], cutoff)]
        if not reports:
            continue
        chapter, subject = commits[repo, pr["mergeCommitSha"], number]
        if (repo, number) in seen or delivery["sessionKey"] != event["sessionKey"]:
            raise ValueError("Ambiguous public delivery")
        seen.add((repo, number))
        groups[identity(event)].append((merged, repo, number, chapter, subject, min(reports)))

    labels = edition["labels"]
    topics = list(dict.fromkeys(label["topic"] for label in labels.values()))
    sessions = []
    for session, records in groups.items():
        records.sort()
        key = f"{records[0][1]}-{records[0][2]}"
        label = labels[key]
        turns = sorted(by_session[session], key=lambda t: t["timestampMs"])
        last = turns[-1]
        end = last.get("observedEndMs")
        if not end:
            state = "unknown"
        elif end > cutoff:
            state = "working"
        elif last["timestampMs"] > records[-1][0]:
            state = "followup"
        else:
            state = "reported"
        chapters = []
        previous = None
        for merged, repo, number, chapter, subject, observed in records:
            # A return to a previous buildlog chapter starts another episode.
            if chapter != previous:
                chapters.append({"changes": []})
                previous = chapter
            ref = f"{repo}#{number}"
            chapters[-1]["changes"].append(ref)
            chapters[-1].update(at=merged, summary=edition["edits"].get(ref, summary(subject)))
        if ref != label["last"]:
            raise ValueError(f"Review the last change for {key} before refreshing")
        # Only public references and editorial labels leave this function.
        sessions.append(dict(key=key, client=session[0], state=state, started=turns[0]["timestampMs"],
                             latest=max(last["timestampMs"], max(r[-1] for r in records)),
                             turns=len(turns), topic=topics.index(label["topic"]),
                             label=label["label"], title=label["title"], chapters=chapters))
    if set(labels) != {s["key"] for s in sessions} or len(labels) != len(sessions):
        raise ValueError("Review the membership of the frozen session sample")
    sessions.sort(key=lambda s: (-s["latest"], s["key"]))
    return dict(captured=cutoff, columns=COLUMNS, topics=topics, sessions=sessions)


def project(snapshot):
    tools = runpy.run_path(str(ROOT / "scripts/prompt-map.py"))
    sessions = snapshot["sessions"]
    # A short follow-up can carry very little information. Use the session's
    # current subject and its latest verified public change instead.
    vectors = tools["embeddings"]([s["title"] + "\n" + s["chapters"][-1]["summary"] for s in sessions])
    with tools["threadpool_limits"](limits=1):
        cells, near = tools["layout"](vectors, [s["topic"] for s in sessions], COLUMNS)
    for entry, cell, neighbours in zip(sessions, cells, near, strict=True):
        entry.update(cell=int(cell), near=[sessions[i]["key"] for i in neighbours])
    snapshot["model"] = tools["MODEL"]
    return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the replay without using a model.")
    args = parser.parse_args()
    snapshot = collect(json.loads(SOURCE.read_text()), json.loads(LABELS.read_text()))
    if args.check:
        actual = json.loads(OUTPUT.read_text())
        del actual["model"]
        for session in actual["sessions"]:
            del session["cell"], session["near"]
        if actual != snapshot:
            raise ValueError("Replayed session data differs from the public records")
    else:
        OUTPUT.write_text(json.dumps(project(snapshot), ensure_ascii=False, indent=2) + "\n")
    print(f"{len(snapshot['sessions'])} sessions in the public replay.")


if __name__ == "__main__":
    main()
