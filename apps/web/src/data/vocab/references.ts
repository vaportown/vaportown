// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabSource } from "@vaportown/contracts";

export const references = {
  "adobe-spectrum-design-tokens": {
    title: "Adobe Spectrum · Design tokens",
    href: "https://spectrum.adobe.com/page/design-tokens/",
  },
  "adobe-spectrum-typography": {
    title: "Adobe Spectrum · Typography",
    href: "https://spectrum.adobe.com/page/typography/",
  },
  "apg-accordion": {
    title: "ARIA Authoring Practices · Accordion",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/accordion/",
  },
  "apg-alert": {
    title: "ARIA Authoring Practices · Alert",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/alert/",
  },
  "apg-alert-dialog": {
    title: "ARIA Authoring Practices · Alert dialog",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/",
  },
  "apg-breadcrumb": {
    title: "ARIA Authoring Practices · Breadcrumb",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/breadcrumb/",
  },
  "apg-button": {
    title: "ARIA Authoring Practices · Button",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/button/",
  },
  "apg-checkbox": {
    title: "ARIA Authoring Practices · Checkbox",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/",
  },
  "apg-combobox": {
    title: "ARIA Authoring Practices · Combobox",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/combobox/",
  },
  "apg-disclosure": {
    title: "ARIA Authoring Practices · Disclosure",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/",
  },
  "apg-grid": {
    title: "ARIA Authoring Practices · Grid",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/grid/",
  },
  "apg-keyboard-interface-design": {
    title: "ARIA Authoring Practices · Keyboard interface design",
    href: "https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/",
  },
  "apg-listbox": {
    title: "ARIA Authoring Practices · Listbox",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/listbox/",
  },
  "apg-menu-and-menubar": {
    title: "ARIA Authoring Practices · Menu and menubar",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/menubar/",
  },
  "apg-menu-button": {
    title: "ARIA Authoring Practices · Menu button",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/",
  },
  "apg-modal-dialog": {
    title: "ARIA Authoring Practices · Modal dialog",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/",
  },
  "apg-radio-group": {
    title: "ARIA Authoring Practices · Radio group",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/radio/",
  },
  "apg-switch": {
    title: "ARIA Authoring Practices · Switch",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/switch/",
  },
  "apg-table": {
    title: "ARIA Authoring Practices · Table",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/table/",
  },
  "apg-tabs": {
    title: "ARIA Authoring Practices · Tabs",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/tabs/",
  },
  "apg-tooltip": {
    title: "ARIA Authoring Practices · Tooltip",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/",
  },
  "apg-tree-view": {
    title: "ARIA Authoring Practices · Tree view",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/treeview/",
  },
  "apg-window-splitter": {
    title: "ARIA Authoring Practices · Window splitter",
    href: "https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/",
  },
  "chrome-developers-same-document-transitions": {
    title: "Chrome Developers · Same-document transitions",
    href: "https://developer.chrome.com/docs/web-platform/view-transitions/same-document",
  },
  "flip-by-paul-lewis": {
    title: "FLIP by Paul Lewis",
    href: "https://aerotwist.com/blog/flip-your-animations/",
  },
  "github-command-palette": {
    title: "GitHub command palette",
    href: "https://docs.github.com/en/get-started/accessibility/github-command-palette",
  },
  "gov-uk-accordion": {
    title: "GOV.UK · Accordion",
    href: "https://design-system.service.gov.uk/components/accordion/",
  },
  "gov-uk-details": {
    title: "GOV.UK · Details",
    href: "https://design-system.service.gov.uk/components/details/",
  },
  "gov-uk-notification-banner": {
    title: "GOV.UK · Notification banner",
    href: "https://design-system.service.gov.uk/components/notification-banner/",
  },
  "gov-uk-pagination": {
    title: "GOV.UK · Pagination",
    href: "https://design-system.service.gov.uk/components/pagination/",
  },
  "gov-uk-spacing": {
    title: "GOV.UK · Spacing",
    href: "https://design-system.service.gov.uk/styles/spacing/",
  },
  "gov-uk-tabs": {
    title: "GOV.UK · Tabs",
    href: "https://design-system.service.gov.uk/components/tabs/",
  },
  "gov-uk-tag": {
    title: "GOV.UK · Tag",
    href: "https://design-system.service.gov.uk/components/tag/",
  },
  "ixdf-affordances": {
    title: "Interaction Design Foundation · Affordances",
    href: "https://ixdf.org/literature/topics/affordances",
  },
  "ixdf-signifiers": {
    title: "Interaction Design Foundation · Signifiers",
    href: "https://ixdf.org/literature/topics/signifiers",
  },
  "jetpack-compose-accessible-controls": {
    title: "Jetpack Compose · Accessible controls",
    href: "https://developer.android.com/develop/ui/compose/accessibility/api-defaults",
  },
  "jetpack-compose-badges": {
    title: "Jetpack Compose · Badges",
    href: "https://developer.android.com/develop/ui/compose/components/badges",
  },
  "jetpack-compose-bottom-sheets": {
    title: "Jetpack Compose · Bottom sheets",
    href: "https://developer.android.com/develop/ui/compose/components/bottom-sheets",
  },
  "jetpack-compose-card": {
    title: "Jetpack Compose · Card",
    href: "https://developer.android.com/develop/ui/compose/components/card",
  },
  "jetpack-compose-chip": {
    title: "Jetpack Compose · Chip",
    href: "https://developer.android.com/develop/ui/compose/components/chip",
  },
  "jetpack-compose-customizing-animations": {
    title: "Jetpack Compose · Customizing animations",
    href: "https://developer.android.com/develop/ui/compose/animation/customize",
  },
  "jetpack-compose-navigation-drawer": {
    title: "Jetpack Compose · Navigation drawer",
    href: "https://developer.android.com/develop/ui/compose/components/drawer",
  },
  "jetpack-compose-segmented-button": {
    title: "Jetpack Compose · Segmented button",
    href: "https://developer.android.com/develop/ui/compose/components/segmented-button",
  },
  "mdn-align-items": {
    title: "MDN · align-items",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/align-items",
  },
  "mdn-animation-cancel": {
    title: "MDN · Animation.cancel()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Animation/cancel",
  },
  "mdn-animation-finished": {
    title: "MDN · Animation.finished",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Animation/finished",
  },
  "mdn-animation-reverse": {
    title: "MDN · Animation.reverse()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Animation/reverse",
  },
  "mdn-animation-timeline": {
    title: "MDN · animation-timeline",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-timeline",
  },
  "mdn-animation-timing-function": {
    title: "MDN · animation-timing-function",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/animation-timing-function",
  },
  "mdn-aria-atomic": {
    title: "MDN · aria-atomic",
    href: "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-atomic",
  },
  "mdn-aria-hidden": {
    title: "MDN · aria-hidden",
    href: "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-hidden",
  },
  "mdn-aria-live": {
    title: "MDN · aria-live",
    href: "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-live",
  },
  "mdn-aria-live-regions": {
    title: "MDN · ARIA live regions",
    href: "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions",
  },
  "mdn-aspect-ratio": {
    title: "MDN · aspect-ratio",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/aspect-ratio",
  },
  "mdn-backdrop-filter": {
    title: "MDN · backdrop-filter",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter",
  },
  "mdn-border-radius": {
    title: "MDN · border-radius",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/border-radius",
  },
  "mdn-border-width": {
    title: "MDN · border-width",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/border-width",
  },
  "mdn-box-shadow": {
    title: "MDN · box-shadow",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/box-shadow",
  },
  "mdn-box-sizing": {
    title: "MDN · box-sizing",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/box-sizing",
  },
  "mdn-checkbox-inputs": {
    title: "MDN · Checkbox inputs",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/checkbox",
  },
  "mdn-clamp": {
    title: "MDN · clamp()",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/clamp",
  },
  "mdn-clientwidth": {
    title: "MDN · clientWidth",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Element/clientWidth",
  },
  "mdn-color-mix": {
    title: "MDN · color-mix()",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/color-mix",
  },
  "mdn-color-scheme": {
    title: "MDN · color-scheme",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme",
  },
  "mdn-container-queries": {
    title: "MDN · Container queries",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_queries",
  },
  "mdn-css-color-values": {
    title: "MDN · CSS color values",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value",
  },
  "mdn-css-easing-functions": {
    title: "MDN · CSS easing functions",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/easing-function",
  },
  "mdn-css-lengths-and-viewport-units": {
    title: "MDN · CSS lengths and viewport units",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/length",
  },
  "mdn-document-startviewtransition": {
    title: "MDN · Document.startViewTransition()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition",
  },
  "mdn-element-animate": {
    title: "MDN · Element.animate()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Element/animate",
  },
  "mdn-elementfrompoint": {
    title: "MDN · elementFromPoint()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Document/elementFromPoint",
  },
  "mdn-env": {
    title: "MDN · env()",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/env",
  },
  "mdn-file-drag-and-drop": {
    title: "MDN · File drag and drop",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API/File_drag_and_drop",
  },
  "mdn-file-inputs": {
    title: "MDN · File inputs",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/file",
  },
  "mdn-filter": {
    title: "MDN · filter",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/filter",
  },
  "mdn-fit-content": {
    title: "MDN · fit-content",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/fit-content",
  },
  "mdn-flex-shrink": {
    title: "MDN · flex-shrink",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/flex-shrink",
  },
  "mdn-focus-visible": {
    title: "MDN · :focus-visible",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:focus-visible",
  },
  "mdn-font-family": {
    title: "MDN · font-family",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-family",
  },
  "mdn-font-kerning": {
    title: "MDN · font-kerning",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-kerning",
  },
  "mdn-font-variant": {
    title: "MDN · font-variant",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-variant",
  },
  "mdn-font-variant-numeric": {
    title: "MDN · font-variant-numeric",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-variant-numeric",
  },
  "mdn-forced-colors": {
    title: "MDN · forced-colors",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/forced-colors",
  },
  "mdn-gap": {
    title: "MDN · gap",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/gap",
  },
  "mdn-getboundingclientrect": {
    title: "MDN · getBoundingClientRect()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Element/getBoundingClientRect",
  },
  "mdn-grid-auto-flow": {
    title: "MDN · grid-auto-flow",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/grid-auto-flow",
  },
  "mdn-grid-template-areas": {
    title: "MDN · grid-template-areas",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/grid-template-areas",
  },
  "mdn-grid-template-columns": {
    title: "MDN · grid-template-columns",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/grid-template-columns",
  },
  "mdn-grid-template-rows": {
    title: "MDN · grid-template-rows",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/grid-template-rows",
  },
  "mdn-html-datalist": {
    title: "MDN · HTML datalist",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/datalist",
  },
  "mdn-html-details": {
    title: "MDN · HTML details",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details",
  },
  "mdn-html-dialog": {
    title: "MDN · HTML dialog",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog",
  },
  "mdn-html-images": {
    title: "MDN · HTML images",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/img",
  },
  "mdn-html-progress-element": {
    title: "MDN · HTML progress element",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/progress",
  },
  "mdn-html-select": {
    title: "MDN · HTML select",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/select",
  },
  "mdn-htmlelement-focus": {
    title: "MDN · HTMLElement.focus()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/focus",
  },
  "mdn-htmlelement-inert": {
    title: "MDN · HTMLElement.inert",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/inert",
  },
  "mdn-inert": {
    title: "MDN · inert",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inert",
  },
  "mdn-letter-spacing": {
    title: "MDN · letter-spacing",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/letter-spacing",
  },
  "mdn-line-clamp": {
    title: "MDN · line-clamp",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/line-clamp",
  },
  "mdn-line-height": {
    title: "MDN · line-height",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/line-height",
  },
  "mdn-matchmedia": {
    title: "MDN · matchMedia()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Window/matchMedia",
  },
  "mdn-max-content": {
    title: "MDN · max-content",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/max-content",
  },
  "mdn-min-content": {
    title: "MDN · min-content",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/min-content",
  },
  "mdn-min-width": {
    title: "MDN · min-width",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/min-width",
  },
  "mdn-object-fit": {
    title: "MDN · object-fit",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/object-fit",
  },
  "mdn-object-position": {
    title: "MDN · object-position",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/object-position",
  },
  "mdn-oklch": {
    title: "MDN · oklch()",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/oklch",
  },
  "mdn-outline": {
    title: "MDN · outline",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/outline",
  },
  "mdn-outline-offset": {
    title: "MDN · outline-offset",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/outline-offset",
  },
  "mdn-overflow": {
    title: "MDN · overflow",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow",
  },
  "mdn-overflow-wrap": {
    title: "MDN · overflow-wrap",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow-wrap",
  },
  "mdn-overflow-x": {
    title: "MDN · overflow-x",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow-x",
  },
  "mdn-overflow-y": {
    title: "MDN · overflow-y",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow-y",
  },
  "mdn-overscroll-behavior": {
    title: "MDN · overscroll-behavior",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overscroll-behavior",
  },
  "mdn-pointer-events": {
    title: "MDN · pointer-events",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/pointer-events",
  },
  "mdn-popover-api": {
    title: "MDN · Popover API",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Popover_API",
  },
  "mdn-position": {
    title: "MDN · position",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position",
  },
  "mdn-position-anchor": {
    title: "MDN · position-anchor",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position-anchor",
  },
  "mdn-prefers-color-scheme": {
    title: "MDN · prefers-color-scheme",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-color-scheme",
  },
  "mdn-prefers-reduced-motion": {
    title: "MDN · prefers-reduced-motion",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-motion",
  },
  "mdn-prefers-reduced-transparency": {
    title: "MDN · prefers-reduced-transparency",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-reduced-transparency",
  },
  "mdn-radio-inputs": {
    title: "MDN · Radio inputs",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/radio",
  },
  "mdn-scroll-driven-timelines": {
    title: "MDN · Scroll-driven timelines",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Scroll-driven_animations/Timelines",
  },
  "mdn-scroll-margin": {
    title: "MDN · scroll-margin",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-margin",
  },
  "mdn-scroll-padding": {
    title: "MDN · scroll-padding",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-padding",
  },
  "mdn-scroll-snap-align": {
    title: "MDN · scroll-snap-align",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-snap-align",
  },
  "mdn-scroll-snap-stop": {
    title: "MDN · scroll-snap-stop",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-snap-stop",
  },
  "mdn-scroll-snap-type": {
    title: "MDN · scroll-snap-type",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/scroll-snap-type",
  },
  "mdn-scrollintoview": {
    title: "MDN · scrollIntoView()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollIntoView",
  },
  "mdn-scrollwidth": {
    title: "MDN · scrollWidth",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollWidth",
  },
  "mdn-setpointercapture": {
    title: "MDN · setPointerCapture()",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture",
  },
  "mdn-stacking-contexts": {
    title: "MDN · Stacking contexts",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Positioned_layout/Stacking_context",
  },
  "mdn-sticky-footers": {
    title: "MDN · Sticky footers",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/How_to/Layout_cookbook/Sticky_footers",
  },
  "mdn-subgrid": {
    title: "MDN · Subgrid",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout/Subgrid",
  },
  "mdn-tabindex": {
    title: "MDN · tabindex",
    href: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/tabindex",
  },
  "mdn-text-overflow": {
    title: "MDN · text-overflow",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-overflow",
  },
  "mdn-text-wrap": {
    title: "MDN · text-wrap",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-wrap",
  },
  "mdn-the-alert-role": {
    title: "MDN · The alert role",
    href: "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/alert_role",
  },
  "mdn-the-dialog-cancel-event": {
    title: "MDN · The dialog cancel event",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/cancel_event",
  },
  "mdn-the-status-role": {
    title: "MDN · The status role",
    href: "https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/status_role",
  },
  "mdn-touch-action": {
    title: "MDN · touch-action",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action",
  },
  "mdn-transform": {
    title: "MDN · transform",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/transform",
  },
  "mdn-transition-behavior": {
    title: "MDN · transition-behavior",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/transition-behavior",
  },
  "mdn-using-view-transitions": {
    title: "MDN · Using view transitions",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API/Using",
  },
  "mdn-view-transition-name": {
    title: "MDN · view-transition-name",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/view-transition-name",
  },
  "mdn-viewtransition-finished": {
    title: "MDN · ViewTransition.finished",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/ViewTransition/finished",
  },
  "mdn-viewtransition-ready": {
    title: "MDN · ViewTransition.ready",
    href: "https://developer.mozilla.org/en-US/docs/Web/API/ViewTransition/ready",
  },
  "mdn-will-change": {
    title: "MDN · will-change",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/will-change",
  },
  "mdn-z-index": {
    title: "MDN · z-index",
    href: "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/z-index",
  },
  "motion-animatepresence": {
    title: "Motion · AnimatePresence",
    href: "https://motion.dev/docs/react-animate-presence",
  },
  "motion-configuring-transitions": {
    title: "Motion · Configuring transitions",
    href: "https://motion.dev/docs/react-transitions",
  },
  "motion-drag-gestures": {
    title: "Motion · Drag gestures",
    href: "https://motion.dev/docs/react-drag",
  },
  "motion-gesture-animations": {
    title: "Motion · Gesture animations",
    href: "https://motion.dev/docs/react-gestures",
  },
  "motion-layout-animation": {
    title: "Motion · Layout animation",
    href: "https://motion.dev/docs/react-layout-animations",
  },
  "motion-stagger": {
    title: "Motion · stagger()",
    href: "https://motion.dev/docs/stagger",
  },
  "motion-usespring": {
    title: "Motion · useSpring",
    href: "https://motion.dev/docs/react-use-spring",
  },
  "nng-animation-and-attention": {
    title: "Nielsen Norman Group · Animation and attention",
    href: "https://www.nngroup.com/articles/animation-usability/",
  },
  "nng-empty-states": {
    title: "Nielsen Norman Group · Empty states",
    href: "https://www.nngroup.com/articles/empty-state-interface-design/",
  },
  "nng-five-principles-of-visual-design": {
    title: "Nielsen Norman Group · Five principles of visual design",
    href: "https://www.nngroup.com/articles/principles-visual-design/",
  },
  "nng-glassmorphism": {
    title: "Nielsen Norman Group · Glassmorphism",
    href: "https://www.nngroup.com/articles/glassmorphism/",
  },
  "nng-progressive-disclosure": {
    title: "Nielsen Norman Group · Progressive disclosure",
    href: "https://www.nngroup.com/articles/progressive-disclosure/",
  },
  "nng-skeleton-screens": {
    title: "Nielsen Norman Group · Skeleton screens",
    href: "https://www.nngroup.com/articles/skeleton-screens/",
  },
  "nng-visual-hierarchy": {
    title: "Nielsen Norman Group · Visual hierarchy",
    href: "https://www.nngroup.com/articles/visual-hierarchy-ux-definition/",
  },
  "polypane-debugging-sticky-positioning": {
    title: "Polypane · Debugging sticky positioning",
    href: "https://polypane.app/blog/getting-stuck-all-the-ways-position-sticky-can-fail/",
  },
  "primer-avatar": {
    title: "Primer · Avatar",
    href: "https://primer.style/product/components/avatar/",
  },
  "primer-toggle-switch": {
    title: "Primer · Toggle switch",
    href: "https://primer.style/product/components/toggle-switch/",
  },
  "react-native-pressable": {
    title: "React Native · Pressable",
    href: "https://reactnative.dev/docs/pressable",
  },
  "react-useoptimistic": {
    title: "React · useOptimistic",
    href: "https://react.dev/reference/react/useOptimistic",
  },
  "tokens-design-tokens-format-2025-10": {
    title: "Design Tokens Community Group · Design tokens format 2025.10",
    href: "https://www.designtokens.org/tr/2025.10/format/",
  },
  "typography-for-lawyers-letterspacing": {
    title: "Typography for Lawyers · Letterspacing",
    href: "https://typographyforlawyers.com/letterspacing.html",
  },
  "w3c-accessible-tables": {
    title: "W3C · Accessible tables",
    href: "https://www.w3.org/WAI/tutorials/tables/",
  },
  "w3c-choosing-alternative-text": {
    title: "W3C · Choosing alternative text",
    href: "https://www.w3.org/WAI/tutorials/images/decision-tree/",
  },
  "w3c-css-grid-level-3-draft": {
    title: "W3C · CSS Grid Level 3 draft",
    href: "https://www.w3.org/TR/css-grid-3/",
  },
  "w3c-css-view-transitions-level-1": {
    title: "W3C · CSS View Transitions Level 1",
    href: "https://www.w3.org/TR/css-view-transitions-1/",
  },
  "w3c-grouping-controls": {
    title: "W3C · Grouping controls",
    href: "https://www.w3.org/WAI/tutorials/forms/grouping/",
  },
  "w3c-labeling-controls": {
    title: "W3C · Labeling controls",
    href: "https://www.w3.org/WAI/tutorials/forms/labels/",
  },
  "w3c-multiple-page-forms": {
    title: "W3C · Multiple-page forms",
    href: "https://www.w3.org/WAI/tutorials/forms/multi-page/",
  },
  "w3c-user-notifications": {
    title: "W3C · User notifications",
    href: "https://www.w3.org/WAI/tutorials/forms/notifications/",
  },
  "wcag-1-4-1": {
    title: "WCAG 2.2 · 1.4.1 · Use of color",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html",
  },
  "wcag-1-4-10": {
    title: "WCAG 2.2 · 1.4.10 · Reflow",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/reflow.html",
  },
  "wcag-1-4-11": {
    title: "WCAG 2.2 · 1.4.11 · Non-text contrast",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html",
  },
  "wcag-1-4-12": {
    title: "WCAG 2.2 · 1.4.12 · Text spacing",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html",
  },
  "wcag-1-4-13": {
    title: "WCAG 2.2 · 1.4.13 · Content on hover or focus",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html",
  },
  "wcag-1-4-3": {
    title: "WCAG 2.2 · 1.4.3 · Contrast (minimum)",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html",
  },
  "wcag-1-4-6": {
    title: "WCAG 2.2 · 1.4.6 · Contrast (enhanced)",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html",
  },
  "wcag-2-1-1": {
    title: "WCAG 2.2 · 2.1.1 · Keyboard",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html",
  },
  "wcag-2-1-2": {
    title: "WCAG 2.2 · 2.1.2 · No keyboard trap",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html",
  },
  "wcag-2-2-2": {
    title: "WCAG 2.2 · 2.2.2 · Pause, stop, hide",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html",
  },
  "wcag-2-3-3": {
    title: "WCAG 2.2 · 2.3.3 · Animation from interactions",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html",
  },
  "wcag-2-4-11": {
    title: "WCAG 2.2 · 2.4.11 · Focus not obscured (minimum)",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html",
  },
  "wcag-2-4-13": {
    title: "WCAG 2.2 · 2.4.13 · Focus appearance",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html",
  },
  "wcag-2-4-3": {
    title: "WCAG 2.2 · 2.4.3 · Focus order",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html",
  },
  "wcag-2-4-7": {
    title: "WCAG 2.2 · 2.4.7 · Focus visible",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html",
  },
  "wcag-2-5-2": {
    title: "WCAG 2.2 · 2.5.2 · Pointer cancellation",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html",
  },
  "wcag-2-5-3": {
    title: "WCAG 2.2 · 2.5.3 · Label in name",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html",
  },
  "wcag-2-5-5": {
    title: "WCAG 2.2 · 2.5.5 · Target size (enhanced)",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html",
  },
  "wcag-2-5-7": {
    title: "WCAG 2.2 · 2.5.7 · Dragging movements",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html",
  },
  "wcag-2-5-8": {
    title: "WCAG 2.2 · 2.5.8 · Target size (minimum)",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html",
  },
  "wcag-3-3-4": {
    title: "WCAG 2.2 · 3.3.4 · Error prevention (legal, financial, data)",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html",
  },
  "wcag-4-1-2": {
    title: "WCAG 2.2 · 4.1.2 · Name, role, value",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html",
  },
  "wcag-4-1-3": {
    title: "WCAG 2.2 · 4.1.3 · Status messages",
    href: "https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html",
  },
  "web-dev-accessible-tap-targets": {
    title: "web.dev · Accessible tap targets",
    href: "https://web.dev/articles/accessible-tap-targets",
  },
  "web-dev-animation-performance": {
    title: "web.dev · Animation performance",
    href: "https://web.dev/articles/animations-guide",
  },
  "web-dev-building-a-toast": {
    title: "web.dev · Building a toast",
    href: "https://web.dev/articles/building/a-toast-component",
  },
  "web-dev-color-roles": {
    title: "web.dev · Color roles",
    href: "https://material-web.dev/theming/color/",
  },
  "web-dev-elevation": {
    title: "web.dev · Elevation",
    href: "https://material-web.dev/components/elevation/",
  },
  "web-dev-measuring-cls": {
    title: "web.dev · Measuring CLS",
    href: "https://web.dev/articles/cls",
  },
  "web-dev-reducing-cls": {
    title: "web.dev · Reducing CLS",
    href: "https://web.dev/articles/optimize-cls",
  },
  "web-dev-ten-css-layouts": {
    title: "web.dev · Ten CSS layouts",
    href: "https://web.dev/articles/one-line-layouts",
  },
  "web-dev-why-are-some-animations-slow": {
    title: "web.dev · Why are some animations slow?",
    href: "https://web.dev/articles/animations-overview",
  },
  "webkit-device-safe-areas": {
    title: "WebKit · Device safe areas",
    href: "https://webkit.org/blog/7929/designing-websites-for-iphone-x/",
  },
  "webkit-masonry-and-reading-order": {
    title: "WebKit · Masonry and reading order",
    href: "https://webkit.org/blog/15269/help-us-invent-masonry-layouts-for-css-grid-level-3/",
  },
} as const satisfies Record<string, VocabSource>;
