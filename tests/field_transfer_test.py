# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

"""Exercise the downloaded helper with a disposable standalone command."""

import json
from pathlib import Path
import runpy
import stat
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest


HELPER = Path(__file__).resolve().parents[1] / "apps/site/public/field-transfer.py"
MOCK = """
import json
import os
from pathlib import Path
import sys

args = sys.argv[1:]
args.remove("--json")
def option(name):
    if name not in args:
        return None
    index = args.index(name)
    args.pop(index)
    return args.pop(index)

board = Path("local")
rows = json.loads(board.read_text())
fault = os.environ.get("FAULT")
file = option("--file")
if args[0] == "--as":
    writer, verb, topic, text = args[1:5]
    source = option("--source")
    assert len(args) == 5 and writer == "imported" and verb in ("decide", "note")
    assert not text.startswith("-") and "--replaces" not in args
    if fault == "conflict" and verb == "decide":
        sys.exit("private CLI error")
    entry = dict(id=len(rows)+1, session="local:" + writer, at=10+len(rows),
                 kind="decision" if verb == "decide" else "note", topic=topic,
                 file=file, source=source, text=text)
    board.write_text(json.dumps([*rows, entry]))
    if fault == "lost":
        sys.exit("private CLI error")
    print(json.dumps(dict(entries=[entry], chapters=[], more=False)))
else:
    page = int(option("--page"))
    topic = option("--topic")
    assert args == [] and page >= 1
    if file is not None:
        rows = [row for row in rows if row["file"] == file]
    if topic is not None:
        rows = [row for row in rows if row["topic"] == topic]
    start = 25 * (page - 1)
    if fault == "break" and page == 2:
        sys.exit("private CLI error")
    if fault == "change" and page == 2:
        board.write_text(json.dumps([{**rows[0], "id": 998}, *rows[1:]]))
    print(json.dumps(dict(entries=rows[start:start+25], chapters=["private"], more=len(rows)>start+25)))
"""


def entry(**fields):
    default = dict(kind="note", topic="upload.retry", text="Wait for the lock.",
                   file="src/upload.rs", source="https://example.org/upload#retry", at=1)
    return {**default, **fields}


class FieldTransfer(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.project = Path(folder.name)
        self.local = self.project / "local"
        self.local.write_text("[]")
        self.path = self.project / "board.json"
        self.bin = self.project / "bin"
        self.bin.mkdir()
        binary = self.bin / "vapor-field"
        binary.write_text(f"#!{sys.executable} -I\n" + MOCK)
        binary.chmod(0o700)

    def command(self, action, *flags, ok=True, **env):
        result = subprocess.run(
            [sys.executable, "-B", str(HELPER), action, self.path.name, *flags],
            cwd=self.project, env={"PATH": str(self.bin), "HOME": str(self.project), **env},
            capture_output=True, text=True, timeout=15,
        )
        self.assertNotIn("Traceback", result.stderr)
        self.assertNotIn("private", result.stderr + result.stdout)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stdout + result.stderr

    def download(self, *records, more=False):
        self.path.write_text(json.dumps(dict(entries=records, more=more)))

    def test_export_all_pages_without_local_metadata_or_history(self):
        notes = [entry(text=f"Test {i}") for i in range(25)]
        decision = entry(kind="decision", source=None)
        rows = [entry(kind="work"), entry(ended=12), *notes,
                {**decision, "replaces": 5, "source": "ch-" + "a" * 32}]
        self.local.write_text(json.dumps([dict(row, id=i+1, session="private") for i, row in enumerate(rows)]))
        self.command("export")
        self.assertEqual(stat.S_IMODE(self.path.stat().st_mode), 0o600)
        self.assertEqual(json.loads(self.path.read_text()), dict(entries=[*notes, decision], more=False))
        self.local.write_text(json.dumps([entry(id=1)]))
        self.command("export", ok=False)
        self.assertEqual(len(json.loads(self.path.read_text())["entries"]), 26)

    def test_no_partial_export_on_page_change_or_failure(self):
        self.local.write_text(json.dumps([entry(id=i+1) for i in range(26)]))
        for fault in ("break", "change"):
            self.command("export", ok=False, FAULT=fault)
            self.assertFalse(self.path.exists())

    def test_dangling_destination_and_adjacent_modules(self):
        self.local.write_text(json.dumps([entry(id=1)]))
        destination = self.project / "elsewhere"
        self.path.symlink_to(destination)
        downloaded = self.project / HELPER.name
        downloaded.write_bytes(HELPER.read_bytes())
        (self.project / "json.py").write_text("raise RuntimeError('unexpected import')")
        result = subprocess.run(
            [sys.executable, "-B", str(downloaded), "export", self.path.name],
            cwd=self.project, env={"PATH": str(self.bin), "HOME": str(self.project)},
            capture_output=True, text=True, timeout=15,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn("Traceback", result.stderr)
        self.assertTrue(self.path.is_symlink())
        self.assertFalse(destination.exists())

    def test_both_limits_and_filters(self):
        rows = [entry(id=i+1, text="é" * 1024, topic="other") for i in range(200)]
        self.local.write_text(json.dumps(rows))
        self.assertIn("256 KiB", self.command("export", ok=False))
        self.local.write_text(json.dumps([*rows, entry(id=201)]))
        self.assertIn("--topic", self.command("export", ok=False))
        self.command("export", "--topic", "upload.retry", "--file", "src/upload.rs")
        self.assertEqual(json.loads(self.path.read_text())["entries"], [entry()])

    def test_restore_preview_literal_arguments_and_repeat(self):
        note = entry(text='private $(touch injected) "quoted" & > result')
        decision = entry(kind="decision", at=2, file=None, source=None)
        self.download(decision, note, {**note, "at": 3})
        self.assertIn("--apply", self.command("restore"))
        self.assertEqual(self.local.read_text(), "[]")
        self.command("restore", "--apply")
        saved = json.loads(self.local.read_text())
        self.assertEqual(len(saved), 2)
        for original, copy in zip((note, decision), saved):
            self.assertEqual(copy["session"], "local:imported")
            self.assertEqual({key: copy[key] for key in original if key != "at"},
                             {key: value for key, value in original.items() if key != "at"})
        self.assertFalse((self.project / "injected").exists())
        self.assertFalse((self.project / "result").exists())
        self.command("restore", "--apply")
        self.assertEqual(json.loads(self.local.read_text()), saved)

    def test_restore_keeps_same_second_notes_in_display_order(self):
        notes = [entry(text="Lock released.", at=2), entry(text="Waiting.", at=2),
                 entry(text="Lock held.", at=1)]
        self.download(*notes)
        self.command("restore", "--apply")
        # The fixture appends writes. Field lists notes by descending local ID.
        saved = json.loads(self.local.read_text())
        self.assertEqual([row["text"] for row in reversed(saved)], [row["text"] for row in notes])

    def test_conflict_stops_before_first_write(self):
        decision = entry(kind="decision")
        self.download(entry(), decision)
        for change in (dict(text="Other."), dict(file=None), dict(source=None)):
            local = [{**decision, **change, "id": 1}]
            self.local.write_text(json.dumps(local))
            self.command("restore", "--apply", ok=False)
            self.assertEqual(json.loads(self.local.read_text()), local)
        self.local.write_text("[]")
        self.download(decision, {**decision, "text": "Other."})
        self.command("restore", "--apply", ok=False)
        self.assertEqual(self.local.read_text(), "[]")

    def test_interruption_after_commit_and_racing_decision(self):
        self.download(entry(), entry(kind="decision", at=2))
        for fault in ("lost", "conflict"):
            self.assertIn("--apply", self.command("restore", "--apply", ok=False, FAULT=fault))
            self.assertEqual(len(json.loads(self.local.read_text())), 1)
        self.command("restore", "--apply")
        self.assertEqual(len(json.loads(self.local.read_text())), 2)

    def test_invalid_download_fails_before_writing(self):
        helper = runpy.run_path(str(HELPER))
        for invalid in (
            dict(source="https://user@example.org"), dict(source="https://example.org/?q=private"),
            dict(source="ch-" + "1" * 32), dict(file="../src"), dict(file=".git/config"),
            dict(text="--replaces"), dict(text="private\x1b[2J"), dict(text="private\u202e"),
            dict(text="é" * 1025), dict(text="\ud800"), dict(at=True), dict(kind="work"),
            dict(topic="--help"), dict(session="private"),
        ):
            with self.subTest(fields=list(invalid)):
                self.download(entry(), entry(**invalid))
                with self.assertRaisesRegex(helper["TransferError"], helper["INVALID"]):
                    helper["restore"](str(self.project / "missing"), SimpleNamespace(path=self.path, apply=True))
        self.download(entry(), more=True)
        self.command("restore", "--apply", ok=False)
        self.download(*[entry(text="x"*2048) for _ in range(130)])
        self.command("restore", "--apply", ok=False)
        for data in (b"{", b" " * 524289, b'{"entries":[],"more":true,"more":false}'):
            self.path.write_bytes(data)
            self.command("restore", "--apply", ok=False)
        self.assertEqual(self.local.read_text(), "[]")

    def test_missing_command_or_session(self):
        self.assertIn("vapor-field", self.command("export", ok=False, PATH=""))
        self.assertIn("outside Vapor", self.command("export", ok=False, VAPOR_SESSION_ID="private"))
        self.assertFalse(self.path.exists())


if __name__ == "__main__":
    unittest.main()
