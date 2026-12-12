# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT

"""Regenerate the public example with Python 3.12+.

python3 scripts/generate-workflow-rehearsal.py ../vapor-spec > apps/web/src/data/workflow-packages/release-guide-rehearsal.json
"""

import argparse
import io
import json
import subprocess
import sys
import tarfile
import tempfile

PIN = "abfb3d78d87aea9a1ea1219818cf7d78ee2ec844"


def main():
    parser = argparse.ArgumentParser(description="Render the pinned public workflow fixture from a local vapor-spec checkout.")
    parser.add_argument("spec_checkout")
    args = parser.parse_args()
    archive = subprocess.check_output(["git", "-C", args.spec_checkout, "archive", PIN, "fixtures/workflows"])
    with tempfile.TemporaryDirectory() as work:
        with tarfile.open(fileobj=io.BytesIO(archive)) as source:
            source.extractall(work, filter="data")
        sys.path.insert(0, work)
        from fixtures.workflows.rehearsal import load_case, rehearse

        case = load_case()
        preview = rehearse(case, case["host"], 3)
        full = rehearse(case, case["host"], len(case["exercise"]))
        original = full["inputs"]["source.guide.exercise"]["lines"]
        print(json.dumps({"spec_commit": PIN, "preview": preview, "original": original}, indent=2))


if __name__ == "__main__":
    main()
