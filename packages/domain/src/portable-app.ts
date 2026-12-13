// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  APP_PROPERTIES,
  validateAppDefinition,
  validateAppEdits,
  type AppDefinition,
  type AppEdits,
  type AppProperty,
  type AppProposal,
  type AppRelease,
} from "@vaportown/contracts";

export interface AppMerge {
  readonly definition: AppDefinition;
  readonly edits: AppEdits;
  readonly conflicts: readonly AppProperty[];
}

function differs(left: AppDefinition, right: AppDefinition, key: AppProperty): boolean {
  if (key !== "fields") return left[key] !== right[key];
  return left.fields.length !== right.fields.length || left.fields.some((field, i) => field !== right.fields[i]);
}

export function selectAppEdits(edits: AppEdits, selected: readonly AppProperty[]): AppEdits {
  const valid = validateAppEdits(edits);
  if (selected.length > APP_PROPERTIES.length || new Set(selected).size !== selected.length ||
    selected.some(key => !APP_PROPERTIES.includes(key) || !Object.hasOwn(valid, key))) {
    throw new TypeError("Select each changed app property once.");
  }
  return validateAppEdits(Object.fromEntries(selected.map(key => [key, valid[key]])));
}

export function applyAppEdits(base: AppDefinition, edits: AppEdits): AppDefinition {
  return validateAppDefinition({ ...validateAppDefinition(base), ...validateAppEdits(edits) });
}

export function appChanges(base: AppDefinition, edited: AppDefinition): AppEdits {
  const original = validateAppDefinition(base);
  const next = validateAppDefinition(edited);
  if (original.id !== next.id || original.version !== next.version) {
    throw new TypeError("An edit must keep the app ID and base version.");
  }
  const changed = APP_PROPERTIES.filter(key => differs(original, next, key));
  return validateAppEdits(Object.fromEntries(changed.map(key => [key, next[key]])));
}

// Each property is one decision. In particular, merging two different lists of columns
// by union could expose fields that a person deliberately removed.
export function mergeAppEdits(base: AppDefinition, current: AppDefinition, edits: AppEdits): AppMerge {
  const original = validateAppDefinition(base);
  const head = validateAppDefinition(current);
  if (head.id !== original.id || head.version < original.version) throw new TypeError("Invalid app edit base.");
  const proposal = applyAppEdits(original, edits);
  const changes = appChanges(original, proposal);
  const conflicts = APP_PROPERTIES.filter(key =>
    Object.hasOwn(changes, key) && differs(original, head, key) && differs(head, proposal, key));
  const definition = conflicts.length ? head : applyAppEdits(head, changes);
  return { definition, edits: appChanges(head, definition), conflicts };
}

function samePublisher(base: AppRelease, current: AppRelease): void {
  if (current.publisher !== base.publisher || current.definition.id !== base.definition.id ||
    current.definition.version < base.definition.version ||
    (current.definition.version === base.definition.version && current.digest !== base.digest)) {
    throw new TypeError("The publisher, app ID, or release history differs.");
  }
}

// spec[impl app.revision.update]
// The caller verifies the files before preview and checks the installation generation at save.
// Declining a preview writes nothing. A conflict keeps the entire previous edition active.
export function previewAppUpdate(base: AppRelease, local: AppDefinition, incoming: AppRelease): AppMerge {
  samePublisher(base, incoming);
  if (base.definition.version === incoming.definition.version) throw new TypeError("Select a newer app version.");
  const mine = appChanges(base.definition, local);
  const merged = mergeAppEdits(base.definition, incoming.definition, mine);
  return merged.conflicts.length ? { ...merged, definition: validateAppDefinition(local), edits: mine } : merged;
}

// spec[impl app.revision.proposal]
export function previewAppProposal(base: AppRelease, current: AppRelease, proposal: AppProposal): AppMerge {
  samePublisher(base, current);
  const ref = proposal.base;
  if (ref.publisher !== base.publisher || ref.id !== base.definition.id ||
    ref.version !== base.definition.version || ref.digest !== base.digest) {
    throw new TypeError("The proposal needs its exact base release.");
  }
  const edits = validateAppEdits(proposal.edits);
  const changed = appChanges(base.definition, applyAppEdits(base.definition, edits));
  if (!Object.keys(edits).length || Object.keys(changed).length !== Object.keys(edits).length) {
    throw new TypeError("Each selected edit must change the base release.");
  }
  return mergeAppEdits(base.definition, current.definition, edits);
}
