// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  Component,
  lazy,
  useEffect,
  useLayoutEffect,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { showPage } from "./initial-page";
import {
  attemptChunkRecoveryReload,
  captureException,
  extractAssetUrl,
  isChunkLoadErrorMessage,
} from "./analytics";

/**
 * Bulletproof `React.lazy` wrapper for route and 3D stage chunks:
 * 1. Retries transient network blips once after 350ms.
 * 2. On stale-deploy chunk 404/MIME failures, logs to PostHog and triggers at most
 *    one cache-busting reload per 30s so visitors transparently receive the fresh build.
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

interface StageBoundaryProps {
  readonly name: string;
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

interface StageBoundaryState {
  readonly hasError: boolean;
}

/**
 * Isolates optional interactive/3D sections (e.g. hero seascape, live terminal mockups)
 * so a WebGL or lazy chunk failure can NEVER crash the landing page.
 */
export class StageErrorBoundary extends Component<StageBoundaryProps, StageBoundaryState> {
  override state: StageBoundaryState = { hasError: false };

  static getDerivedStateFromError(): StageBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    captureException(error, {
      source: `StageErrorBoundary:${this.props.name}`,
      handled: true,
      chunkName: this.props.name,
      extra: {
        component_stack: info.componentStack?.slice(0, 800),
      },
    });
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Branded TanStack Router `defaultErrorComponent` — replaces the default grey
 * "Something went wrong!" crash screen with automatic chunk-reload recovery,
 * PostHog exception tracking, and a clean Vapor recovery UI.
 */
export function AppErrorView({
  error,
  reset,
}: {
  readonly error: unknown;
  readonly reset?: () => void;
}) {
  useLayoutEffect(showPage, []);
  const message = error instanceof Error ? error.message : String(error ?? "Unexpected error");
  const isChunk = isChunkLoadErrorMessage(message);

  useEffect(() => {
    captureException(error, {
      source: "RouterErrorComponent",
      handled: true,
    });
    if (isChunk) {
      attemptChunkRecoveryReload("RouterErrorComponent", extractAssetUrl(message));
    }
  }, [error, isChunk, message]);

  return (
    <section className="panel t-dark" role="alert">
      <div className="panel-inner" style={{ maxWidth: 680, paddingBlock: 56 }}>
        <div className="eyebrow-quiet">
          {isChunk ? "New deployment detected" : "Page recovery"}
        </div>
        <h1 className="hero-claim" style={{ fontSize: "clamp(24px, 3vw, 34px)", marginTop: 10 }}>
          {isChunk
            ? "Refreshing to the latest version of Vapor…"
            : "This view ran into a loading snag."}
        </h1>
        <p className="hero-sub" style={{ marginTop: 12 }}>
          {isChunk
            ? "A newer build was deployed while this page was open. Reloading fetches the updated scripts cleanly."
            : "We logged the issue automatically. Reload the page or return to the homepage to continue."}
        </p>
        <div className="cta-row" style={{ marginTop: 22 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Reload page
          </button>
          {reset && !isChunk && (
            <button type="button" className="btn" onClick={reset}>
              Try again
            </button>
          )}
          <a href="/" className="btn">
            Back to home
          </a>
        </div>
      </div>
    </section>
  );
}
