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
      { rootMargin: "700px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  useEffect(() => {
    const overlay = footer.current;
    const scene = world.current;
    if (!scene || !overlay) return;
    const measure = () => {
      scene.style.setProperty("--vt-stage-bleed-bottom", `${overlay.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(overlay);
    return () => observer.disconnect();
  }, [footer]);

  const fallback = <div className="home-showcase-preview" aria-hidden="true" />;

  return (
    <section ref={world} aria-label="Vapor 3D workstation showcase" className="home-showcase-stage">
      {shouldLoad ? (
        <StageErrorBoundary name="LaptopByTheSeaStage" fallback={fallback}>
          <Suspense fallback={fallback}>
            <LaptopByTheSeaStage />
          </Suspense>
        </StageErrorBoundary>
      ) : (
        fallback
      )}
    </section>
  );
}
