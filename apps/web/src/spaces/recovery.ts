// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { AppRelease } from "@vaportown/contracts";
import { verifyAppRelease, verifyLinkedApp } from "../lib/portable-app";

interface Backup {
  books: unknown[];
  releases: AppRelease[];
}

// Read only the unauthenticated profile in the original v1 schema. The separate signing
// database and all sign-in-specific rows stay out of the backup.
async function readLocalBackup(): Promise<Backup | null> {
  const name = "vapor-spaces";
  if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === name)) return null;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    // The store can disappear after enumeration. Never create one, even on older browsers.
    request.onupgradeneeded = () => {
      request.transaction!.abort();
      resolve(null);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        if (db.version !== 1) throw new Error("Unknown collection format.");
        const tx = db.transaction(["books", "releases"], "readonly");
        const local = (store: string) => tx.objectStore(store).index("profile").getAll("local");
        const books = local("books");
        const releases = local("releases");
        tx.oncomplete = () => resolve({
          books: books.result, releases: releases.result.map(row => row.file),
        });
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

const heading = document.querySelector("h1")!;
const local = document.getElementById("local")!;
const find = document.querySelector("button")!;
const status = document.querySelector('[role="status"]')!;
const downloads = document.getElementById("downloads")!;

function download(label: string, filename: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = filename;
  link.textContent = label;
  downloads.append(link);
}

function appFile(file: AppRelease) {
  const { id, name, version } = file.definition;
  download("Download app · " + name + " · v" + version, id + "-v" + version + ".vapor-app.json", JSON.stringify(file));
}

// A new fragment can arrive while a signature check or local read is in flight.
let generation = 0;
async function recover() {
  const current = ++generation;
  const hash = location.hash;
  for (const link of downloads.querySelectorAll("a")) URL.revokeObjectURL(link.href);
  downloads.replaceChildren();
  local.hidden = !!hash && !hash.startsWith("#local/");
  find.disabled = false;
  status.textContent = "";
  heading.textContent = local.hidden ? "Signed app file" : "Recover saved items";
  if (!local.hidden) return;
  status.textContent = "Verifying the signed app…";
  try {
    const release = await verifyLinkedApp(hash);
    if (generation !== current) return;
    status.textContent = "Compare this public key with the publisher’s key before using the file. " + release.publisher;
    appFile(release);
  } catch {
    if (generation === current) status.textContent = "This link has no verifiable app. Ask the sender for the signed file.";
  }
}

find.onclick = async () => {
  const current = ++generation;
  find.disabled = true;
  status.textContent = "Looking in this browser profile…";
  try {
    const backup = await readLocalBackup();
    if (current !== generation) return;
    if (!backup || (!backup.books.length && !backup.releases.length)) {
      status.textContent = "No saved items or apps in this profile. Try the browser where you saved them.";
      return;
    }
    status.textContent = "Your private backup is ready. You can read the JSON file in a text editor.";
    download("Download private backup", "vapor-items.private.json", JSON.stringify(backup, null, 2));
    find.hidden = true;
    for (const file of backup.releases) {
      const verified = await verifyAppRelease(JSON.stringify(file)).catch(() => null);
      if (current !== generation) return;
      if (verified) appFile(verified);
    }
  } catch {
    if (current === generation) status.textContent = "Could not read saved items. Allow site data in this profile and try again.";
  } finally {
    if (current === generation) find.disabled = false;
  }
};

window.addEventListener("hashchange", () => {
  find.hidden = false;
  void recover();
});
void recover();
