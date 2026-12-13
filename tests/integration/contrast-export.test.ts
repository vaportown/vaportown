// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { THEME_CONTRAST_PRESETS, evaluateThemeContrast, generateContrastNodeTest } from "../../apps/web/src/lib/theme-contrast.ts";

it("the downloadable test reads the example stylesheets and reports the same first failure as the checker", () => {
  const cwd = mkdtempSync(join(tmpdir(), "theme-export-"));
  try {
    const readable = {
      css: ":root { --ink: light-dark(black,white); --paper: light-dark(#fff,#000); }",
      pairs: [{ label: "Text", fg: "--ink", bg: "--paper" }],
    };
    const printOnly = {
      ...readable,
      css: ":root { --paper: white; --ink: white; } @media print { :root { --ink: black; } }",
    };
    const nested = {
      ...readable,
      css: [
        ":root { --paper: black; --ink: black; }",
        "@supports (display: grid) { @media print { :root { --ink: white; } } }",
        ":root { --paper: white; --ink: ; }",
      ].join("\n"),
    };
    assert.ok(evaluateThemeContrast({ ...printOnly, minWcag: 4.5, minApca: 45 }).rows.every(row => !row.passes));
    const justUnder = {
      ...readable,
      css: ":root { --paper: #fff; --ink: #01829b; }",
    };
    const sample = THEME_CONTRAST_PRESETS[0]!;
    const adjusted = { ...sample, css: sample.css.replace("#f2784b", "#f77c50") };
    for (const preset of [printOnly, nested, readable, justUnder, adjusted, ...THEME_CONTRAST_PRESETS]) {
      const limits = { minWcag: 4.5, minApca: 45 };
      const audit = evaluateThemeContrast({ ...preset, ...limits });
      assert.deepEqual(audit.parseErrors, []);
      const expected = audit.rows.find((row) => !row.passes);
      if (preset === sample || preset === adjusted) {
        const row = audit.rows.find((r) =>
          r.palette === "paper" && r.polarity === "dark" && r.fgToken === "--vb-rust-ink"
        );
        assert.ok(row);
        const values = [row.wcagRatio.toFixed(2), row.apcaLc.toFixed(1), audit.passingChecks];
        assert.deepEqual(values, preset === sample ? ["4.94", "-44.3", 109] : ["5.16", "-46.4", 110]);
      }
      const source = generateContrastNodeTest({
        cssPath: "tokens.css", palettes: audit.palettes, pairs: preset.pairs, ...limits,
      });
      writeFileSync(join(cwd, "tokens.css"), preset.css);
      writeFileSync(join(cwd, "check.mjs"), source);
      const trial = spawnSync(process.execPath, ["check.mjs"], { cwd, encoding: "utf8", env: {} });
      const output = trial.stdout + trial.stderr;
      assert.equal(trial.status, expected ? 1 : 0, output);
      if (preset === justUnder) {
        assert.match(output, /WCAG 4\.499\d*:1 < 4\.5:1/);
      }
      if (expected) {
        const where = `${expected.palette}/${expected.polarity} ${expected.fgToken} on ${expected.bgToken}`;
        assert.ok(output.includes(where), output);
        assert.ok(output.includes(expected.passesWcag ? "APCA " : "WCAG "), output);
      }
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
