// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { APP_FIELDS, type AppDefinition, type AppRelease, type SpaceItem } from "@vaportown/contracts";

export interface Edition {
  view: AppDefinition;
  release: AppRelease | null;
}
export interface Installation extends Edition {
  previous: Edition[];
}
export interface Book {
  profile: string;
  id: string;
  generation: number;
  name: string;
  items: SpaceItem[];
  favorites: string[];
  aliases: Record<string, string>;
  apps: Installation[];
  active: string | null;
}
export interface Library {
  books: Book[];
  releases: AppRelease[];
}

export function newBook(profile: string, id: string, name = ""): Book {
  return { profile, id, generation: 0, name, items: [], favorites: [], aliases: {}, apps: [], active: null };
}

export function blankApp(): AppDefinition {
  return {
    format: "vapor-app-v1", id: "view-" + crypto.randomUUID(), version: 1, name: "My list",
    itemLabel: "Post", query: "items.list", layout: "list", fields: [...APP_FIELDS],
  };
}

export function identity(app: Edition): string {
  return (app.release?.publisher ?? "draft") + "/" + app.view.id;
}

// spec[impl app.install.binding]
// Installation history belongs to this collection. Replacing a draft with its first release
// also replaces its identity. A new publisher can only create a separate installation.
export function install(book: Book, edition: Edition, prior?: Installation): Book {
  const id = identity(edition);
  const priorId = prior && identity(prior);
  if (priorId && prior?.release && priorId !== id) throw new Error("The publisher or app changed.");
  if (book.apps.some(a => identity(a) === id && identity(a) !== priorId)) throw new Error("Review the update to this app.");
  const previous = prior ? [{ view: prior.view, release: prior.release }, ...prior.previous].slice(0, 20) : [];
  const app = { ...edition, previous };
  return { ...book, apps: [app, ...book.apps.filter(a => identity(a) !== priorId)], active: id };
}

// spec[impl shared-space.copy.empty]
export function copySetup(profile: string, id: string, name: string, app: Installation): Book {
  const release = app.release;
  if (!release?.reusable) throw new Error("Choose a reusable release.");
  return install(newBook(profile, id, name), { release, view: release.definition });
}

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("vapor-spaces", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("books", { keyPath: ["profile", "id"] }).createIndex("profile", "profile");
      db.createObjectStore("releases").createIndex("profile", "profile");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadLibrary(profile: string): Promise<Library> {
  const db = await openLibrary();
  try {
    return await new Promise<Library>((resolve, reject) => {
      const tx = db.transaction(["books", "releases"]);
      const books = tx.objectStore("books").index("profile").getAll(profile);
      const releases = tx.objectStore("releases").index("profile").getAll(profile);
      tx.oncomplete = () => resolve({ books: books.result, releases: releases.result.map(row => row.file) });
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// spec[impl shared-space.private.choices]
// spec[impl app.revision.signed]
// Compare the reviewed generation and reserve each accepted release in the same transaction.
// The receipt outlives removal of an app so a different file cannot take its version later.
export async function saveBook(book: Book, remove = false): Promise<void> {
  const snapshot = structuredClone(book);
  if (snapshot.profile !== "local" && (snapshot.items.length || snapshot.name)) {
    throw new Error("Shared posts and space names must stay out of browser storage.");
  }
  const db = await openLibrary();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["books", "releases"], "readwrite");
      const books = tx.objectStore("books");
      const releases = tx.objectStore("releases");
      const key = [snapshot.profile, snapshot.id];
      const current = books.get(key);
      let reason = "";
      current.onsuccess = () => {
        if ((current.result?.generation ?? 0) !== snapshot.generation) {
          reason = "This collection changed in another tab. Refresh before editing it again.";
          tx.abort();
          return;
        }
        if (remove) {
          books.delete(key);
          return;
        }
        for (const { release: file } of snapshot.apps) {
          if (!file) continue;
          const ref = [snapshot.profile, file.publisher, file.definition.id, file.definition.version];
          const known = releases.get(ref);
          known.onsuccess = () => {
            if (known.result && known.result.file.digest !== file.digest) {
              reason = "A different file already uses this publisher, app ID, and version.";
              tx.abort();
            } else if (!known.result) {
              releases.add({ profile: snapshot.profile, file }, ref);
            }
          };
        }
        books.put({ ...snapshot, generation: snapshot.generation + 1 });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(new Error(reason || "Could not save the change in this browser."));
    });
  } finally {
    db.close();
  }
}
