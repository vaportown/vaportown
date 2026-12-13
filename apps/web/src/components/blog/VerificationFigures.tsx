// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { EvidenceSwitch } from "./EvidenceSwitch";

export function SplitByteExperiment() {
  const bytes = new TextEncoder().encode("■");
  function read(cut: number) {
    const d = new TextDecoder();
    const first = bytes.slice(0, cut);
    const rest = bytes.slice(cut);
    const separate = d.decode(first) + d.decode(rest);
    const joined = d.decode(first, { stream: true }) + d.decode(rest);
    const count = [...separate].filter(char => char === "\uFFFD").length;
    return {
      label: cut === 3 ? "All at once" : cut === 1 ? "1 then 2 bytes" : "2 then 1 byte",
      values: [
        ["Separate reads", count ? count + " replacement characters" : separate],
        ["Streaming decoder", joined],
      ] satisfies [string, string][],
      finding: !count
        ? "Both decoders see the complete square. This test alone would pass for either implementation."
        : cut === 1
          ? "The first read ends after E2. Decoding 96 and A0 without the leading byte produces two more replacements."
          : "The first read ends with one incomplete sequence. The last byte, A0, cannot start a character either.",
    };
  }
  return (
    <EvidenceSwitch
      id="fig-verification-funnel"
      topic="UTF-8 · E2 96 A0"
      question="Can a read boundary change the text?"
      instructions="Move the split across the same three bytes. Both paths use the browser’s TextDecoder."
      options={[read(3), read(1), read(2)]}
      caption="A replacement character is U+FFFD. The streaming path keeps incomplete bytes until the second read."
    />
  );
}

export function RotationExample() {
  return (
    <EvidenceSwitch
      id="fig-state-space-bridge"
      topic="One decision in the handoff model"
      question="What if the original session makes progress?"
      instructions="The replacement has accepted the handoff. The original reports a limit and its quota hasn’t reset."
      options={[
        {
          label: "No progress",
          values: [["Transcript", "Unchanged"], ["Next action", "Commit swap"]],
          finding: "Both versions allow the switch here, assuming the model has room for another swap.",
        },
        {
          label: "New work",
          values: [["Transcript", "Advanced"], ["Next action", "Withdraw"]],
          finding: "The replacement started from an older record. The guard keeps the original running.",
        },
        {
          label: "New work, guard removed",
          values: [["Transcript", "Advanced"], ["Next action", "Commit swap"]],
          finding: "TLC reports a violation when this action stops the original. That is state six in the counterexample.",
        },
      ]}
      caption={<>The choices summarize two runs of <a href="https://github.com/vaportown/vapor/blob/v0.7.24/specs/InPlaceRotation.tla">the handoff model</a>. Only the last case changes the rule.</>}
    />
  );
}
