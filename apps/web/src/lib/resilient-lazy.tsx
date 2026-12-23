// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { lazy, useEffect, useLayoutEffect, type ComponentType } from "react";
import { showPage } from "./initial-page";
import {
  attemptChunkRecoveryReload,
  captureException,
  extractAssetUrl,
  isChunkLoadErrorMessage,
} from "./analytics";

/**
 * Loads a page's script. A failed request gets a second try after 350 ms. A page that a new deploy took away
 * reloads the browser instead, at most once in 30 seconds.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  chunkName: string,
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (firstError) {
      const msg = firstError instanceof Error ? firstError.message : String(firstError);
      // Wait briefly and retry once in case of a transient network drop
      await new Promise((r) => setTimeout(r, 350));
      try {
        return await factory();
      } catch (secondError) {
        const msg2 = secondError instanceof Error ? secondError.message : String(secondError);
        captureException(secondError, {
          source: "lazyWithRetry",
          handled: true,
          chunkName,
        });
        if (isChunkLoadErrorMessage(msg) || isChunkLoadErrorMessage(msg2)) {
          const reloading = attemptChunkRecoveryReload(
            `lazyWithRetry:${chunkName}`,
            extractAssetUrl(msg2) ?? extractAssetUrl(msg),
          );
          if (reloading) {
            // Keep Suspense fallback visible while the browser performs the clean reload.
            return await new Promise<{ default: T }>(() => {});
          }
        }
        throw secondError;
      }
    }
  });
}

/** What a person sees when a page fails to load or to draw. */
export function AppErrorView({ error, reset }: { readonly error: unknown; readonly reset?: () => void }) {
  useLayoutEffect(showPage, []);
  const message = error instanceof Error ? error.message : String(error ?? "Unexpected error");
  const isChunk = isChunkLoadErrorMessage(message);

  useEffect(() => {
    captureException(error, { source: "RouterErrorComponent", handled: true });
    if (isChunk) attemptChunkRecoveryReload("RouterErrorComponent", extractAssetUrl(message));
  }, [error, isChunk, message]);

  return (
    <section className="page prose app" role="alert">
      <h1>{isChunk ? "The site was updated" : "This page didn’t load"}</h1>
      <p>{isChunk ? "Reload the page to get the new version." : "Reload the page, or try again in a minute."}</p>
      <p>
        <button type="button" onClick={() => window.location.reload()}>Reload</button>{" "}
        {reset && !isChunk && <button type="button" className="plain" onClick={reset}>Try again</button>}
      </p>
    </section>
  );
}
