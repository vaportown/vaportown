// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import fc from "fast-check";
import { verifyMacBundlePin } from "../../scripts/content-examples.mjs";

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "mac-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const mac = join(root, "mac");
  const data = join(root, "apps/web/src/data");
  const scripts = join(mac, "scripts");
  mkdirSync(data, { recursive: true });
  mkdirSync(scripts, { recursive: true });
  const product = (text: string) => writeFileSync(join(data, "product.ts"), text);
  const installer = (text: string) => writeFileSync(join(scripts, "install.sh"), text);
  const helpers = join(mac, "Resources/Builtins");
  mkdirSync(helpers, { recursive: true });
  const manifest = (data: object) => writeFileSync(join(helpers, "browser-release.json"), JSON.stringify(data));
  return { root, product, installer, manifest, check: () => verifyMacBundlePin(root, mac) };
}

const version = fc.tuple(fc.nat(999999999), fc.nat(999999999), fc.nat(999999999)).map((v) => v.join("."));
const declaration = (release: string) => 'export const MAC_CLI_VERSION = "' + release + '";';
const pin = (release: string) => 'VAPOR_PINNED_RELEASE="v' + release + '"';

const browserDeclaration = (release: string) => 'export const MAC_BROWSER_VERSION = "' + release + '";';

it("checks the nested Browser against the Mac manifest even when the standalone version differs", (t) => {
  const { product, installer, manifest, check } = fixture(t);
  const cli = "0.7.26";
  const site = (browser: string) => [declaration(cli), browserDeclaration(browser)].join("\n");
  installer(pin(cli));
  product(site("0.9.2"));
  assert.throws(check, /browser-release\.json/);
  fc.assert(fc.property(version, version, (bundled, standalone) => {
    fc.pre(bundled !== standalone);
    manifest({ version: bundled });
    product(site(bundled) + '\nexport const BROWSER_VERSION = "' + standalone + '";');
    check();
    product(site(standalone));
    assert.throws(check, /MAC_BROWSER_VERSION/);
    product(site(bundled) + "\n" + browserDeclaration(bundled));
    assert.throws(check, /MAC_BROWSER_VERSION/);
    product(declaration(cli));
    assert.throws(check, /MAC_BROWSER_VERSION/);
  }), { numRuns: 40 });
  product(site("0.9.2"));
  for (const invalid of [{}, { version: ["0.9.2"] }, { version: "v0.9.2" }]) {
    manifest(invalid);
    assert.throws(check, /MAC_BROWSER_VERSION/);
  }
});

it("compares the Mac installer's default with the site independently of the standalone CLI", (t) => {
  const { root, product, installer, manifest, check } = fixture(t);
  manifest({ version: "0.9.2" });
  const marker = join(root, "ran");
  fc.assert(fc.property(version, version, fc.constantFrom("\n", "\r\n"), (bundled, standalone, eol) => {
    fc.pre(bundled !== standalone);
    product(['export const CLI_VERSION = "' + standalone + '";', declaration(bundled), browserDeclaration("0.9.2")].join(eol));
    installer(["#!/bin/sh", "set -eu", pin(bundled), 'VAPOR_TAG="$VAPOR_PINNED_RELEASE"', 'touch "' + marker + '"'].join(eol));
    check();
    assert.equal(existsSync(marker), false);
    installer(pin(standalone));
    assert.throws(check, /MAC_CLI_VERSION.*VAPOR_PINNED_RELEASE/);
  }));
});

it("requires both files and rejects ambiguous, partial, and computed releases", (t) => {
  const { product, installer, check } = fixture(t);
  assert.throws(check, /product\.ts/);
  product(declaration("0.7.24"));
  assert.throws(check, /install\.sh/);
  for (const value of ["", "1", "1.0", "01.0.0", "1.0.0.0", "1.0.1000000000"]) {
    product(declaration(value));
    installer(pin(value));
    assert.throws(check, /MAC_CLI_VERSION/);
  }
  fc.assert(fc.property(version, fc.constantFrom("-rc1", "+build", ".0", " ", "x", "\u2028"), (release, suffix) => {
    const site = declaration(release);
    const mac = pin(release);
    installer(mac);
    for (const text of ["", "// " + site, site + "\n" + site, site + "\nconst MAC_CLI_VERSION /* default */ = other;",
      site + " extra", declaration(release + suffix), "export const MAC_CLI_VERSION = CLI_VERSION;"]) {
      product(text);
      assert.throws(check, /MAC_CLI_VERSION/);
    }
    product(site);
    for (const text of ["", "# " + mac, mac + "\n" + mac, mac + "\nexport VAPOR_PINNED_RELEASE=$other",
      mac + " extra", pin(release + suffix), 'VAPOR_PINNED_RELEASE="$(version)"', mac.replace('"v', '"')]) {
      installer(text);
      assert.throws(check, /VAPOR_PINNED_RELEASE/);
    }
    product(declaration(release + suffix));
    installer(pin(release + suffix));
    assert.throws(check, /MAC_CLI_VERSION/);
  }), { numRuns: 40 });
});
