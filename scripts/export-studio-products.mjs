// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Export native app icons so GitHub and product surfaces share one vector source.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { VaporBrowserIcon, VaporCanonicalTile } from "../apps/web/src/components/studio/ProductIcons.tsx";

for (const [name, component] of Object.entries({browser: VaporBrowserIcon, vapor: VaporCanonicalTile})) {
  const markup = renderToStaticMarkup(createElement(component, {size: 160}));
  const svg = markup.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
  writeFileSync(new URL(`../apps/web/public/studio-icons/${name}.svg`, import.meta.url), svg + "\n");
}
