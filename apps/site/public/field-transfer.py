#!/usr/bin/env python3
# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

"""Copy current Vapor Field decisions and notes in the project directory.

Run outside a Vapor session, with vapor-field on PATH.
  python3 field-transfer.py export board.json
  python3 field-transfer.py restore board.json
  python3 field-transfer.py restore board.json --apply

The helper works offline. Review the file for private text before sharing it.
"""

import sys

# A project file next to a downloaded helper must not shadow a library module.
if __name__ == "__main__" and not (sys.flags.isolated or getattr(sys.flags, "safe_path", False)):
    del sys.path[0]

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


MAX_BYTES = 256 * 1024
MAX_ENTRIES = 200
KEYS = ("kind", "topic", "text", "file", "source", "at")
TOO_LARGE = "Export up to 200 records and 256 KiB. Narrow the selection with --topic or --file."
CHANGED = "The local board changed between pages. Pause other writers and try again."
INVALID = "Expected one complete Field export. Check the file or export the board again."


class TransferError(Exception):
    pass


def unique_keys(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise TransferError(INVALID)
    return obj


def decode(data):
    try:
        page = json.loads(data.decode("utf-8"), object_pairs_hook=unique_keys)
    except (ValueError, RecursionError):
        raise TransferError(INVALID) from None
    if (not isinstance(page, dict) or not isinstance(page.get("entries"), list)
            or not isinstance(page.get("more"), bool)):
        raise TransferError(INVALID)
    return page


def encode(entries):
    payload = json.dumps({"entries": entries, "more": False}, ensure_ascii=False, separators=(",", ":"))
    data = payload.encode("utf-8")
    if len(data) > MAX_BYTES:
        raise TransferError(TOO_LARGE)
    return data


# Match packages/contracts/src/hosted-field.ts and the standalone argument parser.
def line(value, limit):
    return (isinstance(value, str) and value and value.strip() == value
            and not value.startswith(("-", "\ufeff")) and not value.endswith("\ufeff")
            and not re.search(r"[\x00-\x1f\x7f-\x9f\ud800-\udfff\u061c\u200e\u200f\u2028-\u202e\u2066-\u206f]", value)
            and len(value.encode("utf-8")) <= limit)


def topic_ok(value):
    return isinstance(value, str) and re.fullmatch(r"[a-z0-9][a-z0-9._-]{0,79}", value)


def file_ok(value):
    # spec[impl field.excludes.raw-files]
    return (line(value, 512) and not value.startswith("~") and not re.search(r"[\\:]", value)
            and all(part not in ("", ".", "..", ".git") for part in value.split("/")))


def source_ok(value):
    if not line(value, 1024) or not value.startswith("https://") or re.search(r"[?@\\\s\ufeff]", value):
        return False
    host = re.split(r"[/#]", value[8:], maxsplit=1)[0]
    return "." in host and all(
        re.fullmatch("[A-Za-z0-9-]+", part) and not part.startswith("-") and not part.endswith("-")
        for part in host.split(".")
    )


def record(row, local=False):
    if not isinstance(row, dict) or not set(KEYS).issubset(row) or (not local and len(row) != len(KEYS)):
        raise TransferError(INVALID)
    entry = {key: row[key] for key in KEYS}
    source = entry["source"]
    if local and isinstance(source, str) and re.fullmatch("ch-[0-9a-f]{32}", source):
        entry["source"] = None
    if (entry["kind"] not in ("decision", "note") or not topic_ok(entry["topic"])
            or not line(entry["text"], 2048)
            or (entry["file"] is not None and not file_ok(entry["file"]))
            or (entry["source"] is not None and not source_ok(entry["source"]))
            or type(entry["at"]) is not int or not 0 <= entry["at"] <= 8_640_000_000_000):
        raise TransferError(INVALID)
    return entry


def field(binary, *args):
    try:
        result = subprocess.run(
            [binary, *args, "--json"], stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=30,
        )
    except (subprocess.TimeoutExpired, OSError, UnicodeError):
        raise TransferError("Could not run vapor-field. Check vapor-field --version and try again.") from None
    if result.returncode:
        raise TransferError("vapor-field refused the operation. Check the project and the selected records.")
    return decode(result.stdout)


def local_board(binary, filters=(), topics=None):
    # Each CLI read is a snapshot of one page. Repeat a multi-page read to
    # detect an insertion, replacement, or expiry that shifted an offset.
    def scan():
        records, ids, seen = [], [], set()
        number = 1
        while True:
            page = field(binary, "--page", str(number), *filters)
            for row in page["entries"]:
                if (not isinstance(row, dict) or type(row.get("id")) is not int or row["id"] <= 0
                        or not isinstance(row.get("topic"), str)):
                    raise TransferError(INVALID)
                if row["id"] in seen:
                    raise TransferError(CHANGED)
                ids.append(row["id"])
                seen.add(row["id"])
                if row.get("kind") == "work" or row.get("ended") is not None:
                    continue
                if topics is None or row.get("topic") in topics:
                    records.append(record(row, local=True))
                if topics is None and len(records) > MAX_ENTRIES:
                    raise TransferError(TOO_LARGE)
            if not page["more"]:
                return records, ids, number
            if not page["entries"]:
                raise TransferError(CHANGED)
            number += 1

    result = scan()
    if result[2] > 1 and result != scan():
        raise TransferError(CHANGED)
    return result[0]


def export(binary, args):
    filters = []
    if args.topic is not None:
        if not topic_ok(args.topic):
            raise TransferError("Give a topic such as upload.retry.")
        filters.extend(["--topic", args.topic])
    if args.file is not None:
        if not file_ok(args.file):
            raise TransferError("Give a project path such as src/upload.rs.")
        filters.extend(["--file", args.file])
    entries = local_board(binary, filters)
    if not entries:
        raise TransferError("No current decisions or notes matched. Check the project and filters.")
    data = encode(entries)
    # Publish only a complete owner-readable file. link() fails if another
    # process creates the destination first, including a dangling symlink.
    with tempfile.NamedTemporaryFile(dir=args.path.parent) as output:
        output.write(data)
        output.flush()
        os.fsync(output.fileno())
        os.link(output.name, args.path)
    print(f"Exported {count(len(entries))}. Review the text, paths, and links before sharing.")


def content(entry):
    # Field assigns local times and writer names on restore.
    return tuple(entry[key] for key in KEYS if key != "at")


def count(n):
    return f"{n} record" if n == 1 else f"{n} records"


def restore(binary, args):
    if not args.path.is_file():
        raise TransferError("Choose a downloaded board file.")
    # Allow indentation in a download while enforcing the compact JSON limit.
    with args.path.open("rb") as source:
        data = source.read(2 * MAX_BYTES + 1)
    if len(data) > 2 * MAX_BYTES:
        raise TransferError(TOO_LARGE)
    board = decode(data)
    if (set(board) != {"entries", "more"} or board["more"]
            or not 1 <= len(board["entries"]) <= MAX_ENTRIES):
        raise TransferError(INVALID)
    entries = [record(row) for row in board["entries"]]
    encode(entries)
    current = local_board(binary, topics={entry["topic"] for entry in entries})
    seen = {content(row) for row in current}
    decisions = {row["topic"] for row in current if row["kind"] == "decision"}
    pending = []
    for number, entry in enumerate(entries, 1):
        if content(entry) in seen:
            continue
        if entry["kind"] == "decision":
            if entry["topic"] in decisions:
                raise TransferError(f"Record {number} conflicts with a decision on the same topic. "
                                    "Review both decisions. Nothing was written.")
            decisions.add(entry["topic"])
        pending.append(entry)
        seen.add(content(entry))

    print(f"Add {count(len(pending))}. Skip {count(len(entries) - len(pending))} with matching content.")
    if not pending:
        return
    print("Field writes one record at a time as local:imported with a new timestamp.")
    print("The record text appears in local process arguments. Keep other writers paused.", flush=True)
    if not args.apply:
        print("Preview only. Review the file and add --apply to write to this project.")
        return
    try:
        # Field lists newer writes first. Reverse ties so notes from one second keep that order.
        for entry in sorted(reversed(pending), key=lambda row: row["at"]):
            verb = "decide" if entry["kind"] == "decision" else "note"
            command = ["--as", "imported", verb, entry["topic"], entry["text"]]
            for key in ("file", "source"):
                if entry[key] is not None:
                    command.extend(["--" + key, entry[key]])
            saved = field(binary, *command)["entries"]
            if len(saved) != 1 or content(record(saved[0], local=True)) != content(entry):
                raise TransferError("Could not verify the last write.")
    except (TransferError, KeyboardInterrupt):
        print("Some records may have been written. Run restore without --apply to see what remains.", file=sys.stderr)
        raise
    print(f"Restored {count(len(pending))}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    actions = parser.add_subparsers(required=True)
    save = actions.add_parser("export", allow_abbrev=False, help="Save a private copy to a new file.")
    save.add_argument("path", type=Path)
    save.add_argument("--topic")
    save.add_argument("--file")
    save.set_defaults(run=export)
    load = actions.add_parser("restore", allow_abbrev=False, help="Preview missing records in this project.")
    load.add_argument("path", type=Path)
    load.add_argument("--apply", action="store_true", help="Write each missing record.")
    load.set_defaults(run=restore)
    args = parser.parse_args()
    if "VAPOR_SESSION_ID" in os.environ:
        raise TransferError("Run this command from the project directory in a terminal outside Vapor.")
    binary = shutil.which("vapor-field")
    if not binary or not os.path.isabs(binary):
        raise TransferError("Install vapor-field in a directory on PATH and check vapor-field --version.")
    args.run(binary, args)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except FileExistsError:
        sys.exit("The destination exists. Choose a new file name.")
    except OSError:
        sys.exit("Could not access the file. Check the path, permissions, and available space.")
    except TransferError as error:
        sys.exit(str(error))
