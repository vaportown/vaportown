// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";

const LaptopByTheSeaStage = lazyWithRetry(
  () => import("./LaptopByTheSeaStage"),
  "LaptopByTheSeaStage",
);

export function CoastalWorld({ footer }: { readonly footer: RefObject<HTMLDivElement | null> }) {
  const world = useRef<HTMLElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return;
    const el = world.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "250px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  useEffect(() => {
    const scene = world.current;
    if (!scene) return;
    scene.style.setProperty("--vt-stage-bleed-bottom", "0px");
  }, [footer]);

  // Fetch a single still only when the desk approaches the viewport.
  // It covers shader compilation and stays if graphics are unavailable.
  const poster = (
    <picture className="home-showcase-preview">
      <source media="(max-width: 640px)" srcSet="/product/seaside-phone.webp" />
      <img src="/product/seaside.webp" alt="A laptop and a glass of water facing the sun over the ocean" />
    </picture>
  );

  return (
    <section id="seascape" ref={world} aria-label="Vapor 3D workstation showcase" className="home-showcase-stage">
      {shouldLoad ? (
        <StageErrorBoundary name="LaptopByTheSeaStage" fallback={poster}>
          <Suspense fallback={poster}>
            <LaptopByTheSeaStage poster={poster} />
          </Suspense>
        </StageErrorBoundary>
      ) : (
        <div className="home-showcase-preview" aria-hidden="true" />
      )}
    </section>
  );
}
