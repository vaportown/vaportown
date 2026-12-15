// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { author, digest, LIMIT } from "./policy";
import { insist, protectedCall, type Verified } from "./types";

interface Exports {
  memory: WebAssembly.Memory;
  vapor_group_abi(): number;
  vapor_group_input(length: number): number;
  vapor_group_accept(): number;
  vapor_group_output(): number;
}

function parsed(value: Verified): Verified {
  insist(digest(value.groupId) && digest(value.head) && digest(value.epoch) && author(value.signer)
    && Number.isSafeInteger(value.version) && value.version > 0 && value.version <= 32
    && typeof value.legacyOff === "boolean" && Array.isArray(value.authors)
    && value.authors.length > 0 && value.authors.length <= 8
    && Array.isArray(value.freezes) && value.freezes.length <= 15, "invalid");
  const seen = new Set<string>();
  for (const member of value.authors) {
    insist(author(member.author) && digest(member.signKey) && !seen.has(member.author)
      && typeof member.fullReplica === "boolean" && typeof member.approves === "boolean"
      && typeof member.stampSuffix === "string" && /^[a-f0-9]{16}$/.test(member.stampSuffix), "invalid");
    seen.add(member.author);
  }
  insist(value.authors.some((member) => member.author === value.signer && member.approves), "invalid");
  for (const cut of value.freezes) {
    insist(author(cut.author) && !seen.has(cut.author) && digest(cut.ihash)
      && Number.isSafeInteger(cut.ictr) && cut.ictr >= 0 &&
      (cut.ictr === 0) === (cut.ihash === "0".repeat(64)), "invalid");
    seen.add(cut.author);
  }
  return value;
}

/** Only the deployed, source-pinned vapor-device module belongs here. The
 * relay neither accepts a verifier from a caller nor compiles Wasm at runtime. */
export class Replay {
  private readonly engine: Exports;
  constructor(module: WebAssembly.Module) {
    this.engine = protectedCall("unavailable", () => {
      insist(module instanceof WebAssembly.Module && WebAssembly.Module.imports(module).length === 0, "unavailable");
      const engine = new WebAssembly.Instance(module).exports as unknown as Exports;
      insist(engine.vapor_group_abi() === 1 && engine.memory instanceof WebAssembly.Memory
        && typeof engine.vapor_group_input === "function" && typeof engine.vapor_group_accept === "function"
        && typeof engine.vapor_group_output === "function", "unavailable");
      return engine;
    });
  }

  check(text: string): Verified {
    return protectedCall("invalid", () => {
      insist(text.length > 0 && text.length <= LIMIT, "invalid");
      const wire = new TextEncoder().encode(text);
      insist(wire.length === text.length, "invalid");
      const {engine} = this;
      const start = engine.vapor_group_input(wire.length);
      insist(start > 0, "invalid");
      new Uint8Array(engine.memory.buffer, start, wire.length).set(wire);
      const size = engine.vapor_group_accept();
      insist(size > 0 && size <= 8192, "invalid");
      // The allocator can grow memory during verification.
      const result = new Uint8Array(engine.memory.buffer, engine.vapor_group_output(), size);
      return parsed(JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(result)));
    });
  }
}
