// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";

export const DESIGN_MOTION_TERMS: readonly VocabTerm[] = [
  {
    slug: "microinteractions",
    term: "Microinteractions",
    aka: ["tactile micro-motion", "control state motion"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Microinteractions are single-purpose UI responses lasting 80 to 220 milliseconds that confirm a discrete user action such as toggling a switch, copying a snippet, or expanding a disclosure row. Each response pairs a trigger, deterministic state rules, and a compositor-only visual change so interfaces acknowledge input without blocking the next click.",
    whenToUse: [
      "Confirming state changes on buttons, checkboxes, switches, and copy controls within 100 to 180 milliseconds.",
      "Showing validation rejection or save completion directly at the control that received input.",
      "Bridging focus, hover, and active press states so interactive controls distinguish themselves from static text.",
    ],
    whenNotToUse: [
      "Long ambient loops that draw peripheral attention away from reading or editing text.",
      "Full-page route transitions or multi-panel layout reorganizations that span the entire viewport.",
      "High-frequency keyboard workflows such as terminal palettes where added delay slows repeated keystrokes.",
    ],
    anatomy: [
      { id: "trigger", label: "Trigger", role: "User pointer, keyboard, or system state event that starts the transition." },
      { id: "rules", label: "State rules", role: "Deterministic mapping from previous state to target state and duration." },
      { id: "feedback", label: "Visual feedback", role: "Compositor-only transform, opacity, or stroke change scoped to the control." },
      { id: "rest", label: "Rest state", role: "Settled final geometry and ARIA state that matches the committed value." },
    ],
    confusedWith: [
      {
        slug: "kinetic-feedback",
        difference: "Kinetic feedback transfers gesture velocity and spring momentum into motion; microinteractions cover any brief state confirmation, including timed opacity or icon swaps.",
      },
      {
        slug: "shared-element-transition",
        difference: "Shared element transitions morph an object across two distinct views; microinteractions stay localized to one control in place.",
      },
      {
        slug: "optimistic-ui",
        difference: "Optimistic UI updates application data before a server responds; microinteractions communicate that state flip visually on the control.",
      },
    ],
    agentPrompts: {
      vague: "Make the buttons and toggles feel nicer when clicked.",
      precise:
        "Add a 140ms cubic-bezier(0.2, 0, 0, 1) microinteraction to the toggle thumb using transform: translateX() and a 120ms opacity crossfade on the copy checkmark, disabled under prefers-reduced-motion: reduce.",
      verifyCmd: "ra look http://localhost:5173/vocab/microinteractions --view desktop --view phone",
    },
    raRules: [
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Unbounded control motion ignores reduced-motion preference",
        expectedSignal: "Transition duration collapses to 0.01ms or switches to an instant opacity change under prefers-reduced-motion: reduce.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Scaled or translated indicator collides with sibling label",
        expectedSignal: "Animated thumb, badge, or icon stays inside its control bounds with zero sibling bounding-box overlap.",
      },
    ],
    specimenKind: "motion-easing",
    tokensUsed: ["--accent", "--ok", "--paper", "--dark", "--radius"],
    cssPrimitives: ["transition", "transform: translateX()", "cubic-bezier(0.2, 0, 0, 1)", "@media (prefers-reduced-motion: reduce)"],
    faq: [
      {
        q: "How long should a button or toggle microinteraction last?",
        a: "Keep press and toggle responses between 80ms and 180ms. Below 60ms the eye misses the state change; above 250ms repeated interactions feel sluggish.",
      },
      {
        q: "Which CSS properties are safe inside a microinteraction?",
        a: "Animate only transform, opacity, filter, and clip-path. Mutating width, height, padding, or margin triggers synchronous layout recalculation on every frame.",
      },
    ],
    primaryKeyword: "UI microinteractions design engineering",
    secondaryKeywords: ["button microinteraction duration", "CSS toggle microinteraction", "control state feedback"],
  },
  {
    slug: "easing-functions",
    term: "Easing Functions",
    aka: ["timing functions", "cubic-bezier curves", "velocity curves"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Easing functions define how an animation's rate of change evolves over normalized time from 0 to 1, expressed in CSS through cubic-bezier(x1, y1, x2, y2) control points or linear() piecewise stops. Choosing ease-out for entrances and ease-in for exits aligns screen motion with physical deceleration instead of robotic constant velocity.",
    whenToUse: [
      "Entering drawers, popovers, and panels with fast-out deceleration such as cubic-bezier(0.16, 1, 0.3, 1).",
      "Dismissing overlays with subtle ease-in acceleration such as cubic-bezier(0.4, 0, 1, 1) over 120 to 180 milliseconds.",
      "State-to-state in-place shifts using symmetric ease-in-out curves like cubic-bezier(0.4, 0, 0.2, 1).",
    ],
    whenNotToUse: [
      "Continuous spinner rotations, marquee progress ticks, or audio scrubbers where linear constant speed represents steady time.",
      "Pointer-driven drags that must preserve release velocity, which require spring physics rather than fixed-duration curves.",
      "Color or opacity changes under 100 milliseconds where aggressive overshoot curves introduce visible flicker.",
    ],
    anatomy: [
      { id: "p0", label: "Origin (0, 0)", role: "Starting time and initial property value at frame zero." },
      { id: "p1", label: "Control point P1", role: "Sets initial slope and launch acceleration via (x1, y1)." },
      { id: "p2", label: "Control point P2", role: "Controls landing deceleration and optional overshoot via (x2, y2)." },
      { id: "p3", label: "Terminal (1, 1)", role: "Final target value reached when elapsed time equals duration." },
    ],
    confusedWith: [
      {
        slug: "spring-physics",
        difference: "Easing functions finish in a fixed millisecond duration independent of travel distance or velocity; springs derive duration from stiffness, damping, and initial velocity.",
      },
      {
        slug: "interruptible-animation",
        difference: "Easing curves describe one trajectory from start to end; interruptible animation governs how velocity carries over when a target changes mid-flight.",
      },
      {
        slug: "exit-animation",
        difference: "Exit animation is the lifecycle phase of unmounting an element; easing functions supply the acceleration curve used during that phase.",
      },
    ],
    agentPrompts: {
      vague: "Give the drawer a responsive animation curve.",
      precise:
        "Animate the drawer entrance with transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1) and its dismissal with 150ms cubic-bezier(0.4, 0, 1, 1); never use CSS linear for UI panel entrances.",
      verifyCmd: "ra look http://localhost:5173/vocab/easing-functions --view desktop",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Panel transitions settle outside expected bounds or stall mid-transition",
        expectedSignal: "After the easing duration completes, the element rests at its exact final translate offset with zero leftover clipping.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Overshoot cubic-bezier curve remains active when reduced motion is requested",
        expectedSignal: "Curves with y > 1 overshoot are replaced with instant transitions under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "motion-easing",
    tokensUsed: ["--accent", "--paper", "--dark", "--rule-on-light"],
    cssPrimitives: ["cubic-bezier(0.16, 1, 0.3, 1)", "cubic-bezier(0.4, 0, 0.2, 1)", "linear()", "transition-timing-function"],
    faq: [
      {
        q: "Why should UI entrances use ease-out instead of ease-in?",
        a: "Ease-out moves the element immediately after input, creating low perceived latency, then settles gradually into place. Ease-in starts slowly and makes the interface feel unresponsive.",
      },
      {
        q: "When is the CSS linear() function better than cubic-bezier()?",
        a: "Use CSS linear() with sampled stops when you need multi-bounce or damped spring curves in pure CSS without JavaScript animation loops, since cubic-bezier supports only two control points.",
      },
    ],
    primaryKeyword: "CSS easing functions cubic-bezier",
    secondaryKeywords: ["ease-out vs ease-in UI", "CSS linear() timing function", "animation velocity curves"],
  },
  {
    slug: "spring-physics",
    term: "Spring Physics",
    aka: ["damped harmonic oscillator", "spring animation", "RK4 spring solver"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Spring physics simulates a damped harmonic oscillator parameterized by stiffness (k), damping (c), and mass (m), or by perceptual bounce and settling duration, instead of fixed millisecond curves. Because springs integrate initial velocity from pointer gestures or mid-flight retargeting, motion reverses direction without sudden velocity discontinuities.",
    whenToUse: [
      "Interactive sheets, sliders, and swipe cards that inherit release velocity from a touch or trackpad gesture.",
      "Interruptible UI state toggles such as segmented controls and tab indicators that users click rapidly.",
      "Direct-manipulation reordering lists where displaced items settle organically around a dragged card.",
    ],
    whenNotToUse: [
      "Opacity fades or color transitions where elastic overshoot past 1.0 or below 0.0 gets clamped and looks broken.",
      "High-density enterprise data tables where bouncy settling delays reading refreshed rows.",
      "CSS-only hover highlights that never receive gesture velocity or mid-flight retargeting.",
    ],
    anatomy: [
      { id: "stiffness", label: "Stiffness (k)", role: "Restoring force pulling the object toward its target position." },
      { id: "damping", label: "Damping (c)", role: "Friction opposing velocity; controls overshoot versus critical settling." },
      { id: "mass", label: "Mass (m)", role: "Inertia resisting acceleration; higher mass produces slower, heavier travel." },
      { id: "velocity", label: "Initial velocity", role: "Starting speed in pixels per second inherited from pointer release or prior motion." },
    ],
    confusedWith: [
      {
        slug: "easing-functions",
        difference: "Easing functions enforce a fixed duration regardless of initial velocity; springs adapt duration and trajectory from physical parameters and current velocity.",
      },
      {
        slug: "drag-detents",
        difference: "Drag detents are the discrete rest positions a sheet can occupy; spring physics is the integrator that carries the sheet into the selected detent.",
      },
      {
        slug: "interruptible-animation",
        difference: "Interruptible animation is the requirement to retarget mid-motion without snapping; spring physics is the primary mathematical model that satisfies it.",
      },
    ],
    agentPrompts: {
      vague: "Use a spring so the indicator bounces nicely.",
      precise:
        "Drive the segmented-control thumb with a critically damped spring (stiffness: 420, damping: 34, mass: 1, restDelta: 0.5px) animating only transform: translateX(), passing current velocity on mid-flight clicks.",
      verifyCmd: "ra look http://localhost:5173/vocab/spring-physics --view desktop --view phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Underdamped spring overshoot clips against overflow: hidden container edge",
        expectedSignal: "Spring container reserves padding or uses critical damping (zeta >= 1) so overshoot never clips active content.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Spring oscillation runs when user enabled reduced motion",
        expectedSignal: "Spring animations bypass oscillation and snap or crossfade immediately under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "motion-spring",
    tokensUsed: ["--accent", "--paper", "--dark", "--radius"],
    cssPrimitives: ["transform: translate3d()", "linear()", "requestAnimationFrame", "prefers-reduced-motion"],
    faq: [
      {
        q: "What damping ratio prevents unwanted bounce in production UI?",
        a: "A damping ratio (zeta = c / (2 * sqrt(k * m))) of 1.0 is critically damped: it reaches the target in minimum time with zero overshoot. Values between 0.75 and 0.9 give subtle tactile bounce for sheets.",
      },
      {
        q: "Why must a spring specify a rest threshold?",
        a: "A mathematical spring approaches its target asymptotically and never reaches zero velocity on its own. Setting restDelta (such as 0.5px) and restSpeed stops the animation loop deterministically.",
      },
    ],
    primaryKeyword: "spring physics UI animation",
    secondaryKeywords: ["stiffness damping mass UI", "critically damped spring CSS", "gesture velocity spring"],
  },
  {
    slug: "shared-element-transition",
    term: "Shared Element Transition",
    aka: ["hero transition", "magic move", "morph transition"],
    discipline: "design",
    pillar: "motion",
    summary:
      "A shared element transition morphs a visual object such as a card thumbnail, avatar, or heading from its bounding box in a source view to its new bounding box in a destination view. Preserving spatial continuity helps users track context across list-to-detail navigation without re-parsing the entire screen.",
    whenToUse: [
      "Navigating from a media grid or catalog card into a detail view that displays the same cover image and title.",
      "Expanding an inline preview pill or docked mini-player into a full workspace panel.",
      "Moving an active tab indicator bar horizontally between sibling tabs in the same bar.",
    ],
    whenNotToUse: [
      "Switching between unrelated routes that share no persistent visual anchor.",
      "Transforming elements with mismatched aspect ratios where stretching distorts text or photography.",
      "Low-end mobile views where morphing dozens of overlapping layers drops below 60 frames per second.",
    ],
    anatomy: [
      { id: "source", label: "Source snapshot", role: "Outgoing element rect and painted pixels captured before state change." },
      { id: "target", label: "Target snapshot", role: "Incoming element rect and layout in the destination view." },
      { id: "pair-id", label: "Shared identifier", role: "Unique key such as view-transition-name or layoutId linking both elements." },
      { id: "interpolator", label: "Geometry morph", role: "Transform scale, translation, and crossfade interpolating source to target." },
    ],
    confusedWith: [
      {
        slug: "view-transitions-api",
        difference: "The View Transitions API is the browser primitive that captures snapshots and runs CSS pseudo-element animations; shared element transition is the cross-platform pattern implementable with View Transitions, FLIP, or layout projection.",
      },
      {
        slug: "flip-animation",
        difference: "FLIP is a specific four-step DOM measurement technique for animating layout changes; shared element transitions can also rely on browser-captured pixel snapshots across document navigations.",
      },
      {
        slug: "layout-projection",
        difference: "Layout projection corrects child aspect-ratio scale distortion inside a shared DOM tree; shared element transitions describe the higher-level visual continuity across views.",
      },
    ],
    agentPrompts: {
      vague: "Make the card expand into the detail page.",
      precise:
        "Assign a unique view-transition-name to the clicked card image and its detail header image so clicking triggers a 260ms cubic-bezier(0.2, 0, 0, 1) shared element transition while crossfading surrounding text.",
      verifyCmd: "ra look http://localhost:5173/vocab/shared-element-transition --view desktop",
    },
    raRules: [
      {
        finding: "image",
        status: "enforced",
        defectLabel: "Shared image morph leaves distorted aspect ratio on target view",
        expectedSignal: "Destination image preserves natural aspect ratio with object-fit: cover and zero stretched-image findings.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Elevated shared element remains stacked over sticky header after transition",
        expectedSignal: "After transition settlement, normal stacking context order holds with zero occluded controls.",
      },
    ],
    specimenKind: "motion-shared",
    tokensUsed: ["--paper", "--dark", "--accent", "--radius"],
    cssPrimitives: ["view-transition-name", "::view-transition-group()", "transform-origin", "object-fit: cover"],
    faq: [
      {
        q: "How do you avoid stretching text during a shared element transition?",
        a: "Keep the shared element name on the background card surface or media frame rather than wrapping variable-width paragraphs, or crossfade the text layers while only scaling the container.",
      },
      {
        q: "Why must every active shared element have a unique name?",
        a: "Duplicate view-transition-name values in the same document abort the browser view transition immediately and fall back to an abrupt swap.",
      },
    ],
    primaryKeyword: "shared element transition web UI",
    secondaryKeywords: ["hero transition CSS", "list to detail morph", "shared element continuity"],
  },
  {
    slug: "view-transitions-api",
    term: "View Transitions API",
    aka: ["document.startViewTransition", "CSS View Transitions", "MPA view transitions"],
    discipline: "design",
    pillar: "motion",
    summary:
      "The View Transitions API is a native browser specification that captures rasterized old-state snapshots and live new-state frames, then animates named pseudo-element pairs in the top layer. Calling document.startViewTransition() for single-page updates or declaring @view-transition { navigation: auto; } enables hardware-composited transitions without external animation runtimes.",
    whenToUse: [
      "Crossfading route navigations and list-to-detail views in modern browsers with progressive fallback.",
      "Animating DOM reordering, filter changes, or theme switches where full-document raster snapshots simplify choreography.",
      "Coordinating multi-page static or server-rendered navigations with CSS @view-transition { navigation: auto; }.",
    ],
    whenNotToUse: [
      "Continuous gesture-driven drags that must track a finger or pointer frame-by-frame, because view transitions freeze the old snapshot.",
      "Rapid text input or live search filtering where blocking DOM updates behind startViewTransition adds input latency.",
      "Browsers without feature detection fallback if your code calls document.startViewTransition without checking availability.",
    ],
    anatomy: [
      { id: "capture", label: "Snapshot capture", role: "Browser rasterizes ::view-transition-old(name) before mutating the DOM." },
      { id: "update", label: "DOM callback", role: "Async callback passed to startViewTransition that applies the new UI state." },
      { id: "tree", label: "Pseudo-element tree", role: "Top-layer ::view-transition-group, -image-pair, -old, and -new nodes." },
      { id: "fallback", label: "Feature guard", role: "Conditional check running the DOM update directly when API is absent." },
    ],
    confusedWith: [
      {
        slug: "shared-element-transition",
        difference: "Shared element transition is the visual pattern of morphing one anchor across views; the View Transitions API is the W3C browser mechanism that implements it natively.",
      },
      {
        slug: "flip-animation",
        difference: "FLIP measures DOM rects in JavaScript and animates live nodes; the View Transitions API captures compositor bitmaps and animates top-layer pseudo-elements.",
      },
      {
        slug: "exit-animation",
        difference: "Exit animation animates a single unmounting node inside its stacking context; View Transitions snapshot the entire named subtree in the top layer.",
      },
    ],
    agentPrompts: {
      vague: "Use native browser transitions when changing routes.",
      precise:
        "Wrap the state switch in document.startViewTransition with a feature-detection fallback, assign unique view-transition-name identifiers to persistent elements, and disable animations inside @media (prefers-reduced-motion: reduce).",
      verifyCmd: "ra look http://localhost:5173/vocab/view-transitions-api --view desktop",
    },
    raRules: [
      {
        finding: "console",
        status: "enforced",
        defectLabel: "Duplicate view-transition-name throws or aborts transition promise",
        expectedSignal: "Zero console errors or unhandled AbortError rejections during rapid repeated transitions.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "View transition pseudo-elements animate under reduced motion",
        expectedSignal: "Set animation-duration: 0.01ms on ::view-transition-group(*) under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "motion-shared",
    tokensUsed: ["--paper", "--dark", "--accent", "--ink-light"],
    cssPrimitives: ["document.startViewTransition()", "view-transition-name", "::view-transition-old()", "::view-transition-new()", "@view-transition"],
    faq: [
      {
        q: "What happens if a browser does not support document.startViewTransition?",
        a: "Check `if ('startViewTransition' in document)` before calling the API, and run the DOM update callback synchronously in the fallback branch. Progressive enhancement keeps navigation functional everywhere while upgrading supported engines.",
      },
      {
        q: "Why does pointer interaction pause during a view transition?",
        a: "The ::view-transition pseudo-element layer renders in the browser top layer above the page. Keep transition durations short (180ms to 280ms) or call transition.skipTransition() on immediate re-navigation.",
      },
    ],
    primaryKeyword: "View Transitions API CSS",
    secondaryKeywords: ["document.startViewTransition", "view-transition-name", "MPA @view-transition"],
  },
  {
    slug: "stagger-animation",
    term: "Stagger Animation",
    aka: ["choreographed cascade", "sequential delay", "list stagger"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Stagger animation offsets the start time of sibling elements entering or updating in sequence, typically by 20 to 50 milliseconds per item with a hard cap on total choreography duration. Short staggers reveal list hierarchy and reading order without forcing users to wait for long waterfall cascades.",
    whenToUse: [
      "Revealing 3 to 8 cards, bento tiles, or summary metrics on initial view mount.",
      "Guiding visual scan order across a structured navigation menu or stepped onboarding checklist.",
      "Introducing grouped toast or notification items that arrive in one batch.",
    ],
    whenNotToUse: [
      "Long tables or feeds with 50 rows where linear per-item delays push the last visible row past 400 milliseconds.",
      "Keyboard-driven command palettes or autocomplete popups where any entry delay degrades typing throughput.",
      "Repeated tab switches that users toggle back and forth dozens of times per session.",
    ],
    anatomy: [
      { id: "step-delay", label: "Step interval", role: "Per-item offset (typically 25ms to 45ms) derived from element index." },
      { id: "duration-cap", label: "Total cap", role: "Upper ceiling (250ms to 400ms) clamping delay for items beyond index N." },
      { id: "origin", label: "Spatial origin", role: "Direction of cascade matching reading order or trigger location." },
      { id: "item-motion", label: "Item trajectory", role: "Small translateY(6px to 12px) and opacity 0 to 1 transition per item." },
    ],
    confusedWith: [
      {
        slug: "microinteractions",
        difference: "Microinteractions respond to one control trigger in isolation; stagger animation coordinates timing across a group of sibling elements.",
      },
      {
        slug: "scroll-driven-animations",
        difference: "Scroll-driven animations tie progress to scroll offset; stagger animations run on elapsed time from a mount or state event.",
      },
      {
        slug: "skeleton-shimmer",
        difference: "Skeleton shimmer signals pending data fetch across placeholders; stagger animation choreographs the entrance of resolved items.",
      },
    ],
    agentPrompts: {
      vague: "Animate the cards in one after another.",
      precise:
        "Stagger the visible cards with transition-delay: calc(min(var(--index), 6) * 35ms), animating opacity and translateY(8px) over 220ms cubic-bezier(0.16, 1, 0.3, 1), and zero out delays under prefers-reduced-motion: reduce.",
      verifyCmd: "ra look http://localhost:5173/vocab/stagger-animation --view desktop --view phone",
    },
    raRules: [
      {
        finding: "blank",
        status: "enforced",
        defectLabel: "Items stay stuck at opacity: 0 when stagger trigger fails to fire",
        expectedSignal: "Every rendered list item reaches opacity: 1 and visible geometry without depending on missing intersection callbacks.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Cascading stagger delays persist under reduced-motion preference",
        expectedSignal: "Per-item delay collapses to 0ms when prefers-reduced-motion: reduce matches.",
      },
    ],
    specimenKind: "motion-stagger",
    tokensUsed: ["--paper", "--dark", "--accent", "--gutter"],
    cssPrimitives: ["animation-delay", "calc(min(var(--i), 6) * 35ms)", "opacity", "transform: translateY()"],
    faq: [
      {
        q: "How do you prevent stagger animations from feeling slow on long lists?",
        a: "Clamp the index with `min(var(--index), 6)` or use a decaying curve so the total cascade delay never exceeds 250ms, even when 30 items render.",
      },
      {
        q: "Should exit animations also stagger?",
        a: "Usually no. Dismissing a list simultaneously in 120ms to 150ms gets stale items out of the way faster than reversing a long stagger.",
      },
    ],
    primaryKeyword: "stagger animation CSS choreography",
    secondaryKeywords: ["CSS stagger delay cap", "list entrance choreography", "calc animation-delay"],
  },
  {
    slug: "flip-animation",
    term: "FLIP Animation",
    aka: ["First Last Invert Play", "inverse transform layout animation"],
    discipline: "design",
    pillar: "motion",
    summary:
      "FLIP stands for First, Last, Invert, Play: measure an element's starting rect, commit its final DOM layout, apply an inverted transform delta so it visually remains at the start position, then animate the transform back to identity. FLIP converts expensive layout reflows into 60 or 120 fps GPU-composited transforms.",
    whenToUse: [
      "Sorting, filtering, or reordering cards in a CSS Grid or Flexbox container without animating top, left, width, or height.",
      "Expanding an inline card from a compact grid cell to a wider featured slot inside the same document.",
      "Animating list insertion and removal where surrounding siblings shift positions.",
    ],
    whenNotToUse: [
      "Simple hover or press states where the element's DOM layout position never changes.",
      "Multi-page navigations across separate HTML documents where the View Transitions API handles snapshot handoff natively.",
      "Elements with complex child typography when naive scale(sx, sy) without child counter-scaling would squash letters.",
    ],
    anatomy: [
      { id: "first", label: "First (measure)", role: "Read starting bounding rect with getBoundingClientRect() before DOM update." },
      { id: "last", label: "Last (commit)", role: "Apply the target DOM state and read the settled final bounding rect." },
      { id: "invert", label: "Invert (offset)", role: "Compute dx, dy, sx, sy and snap element visually back via transform." },
      { id: "play", label: "Play (animate)", role: "Remove inverted transform with CSS transition or Web Animations API to identity." },
    ],
    confusedWith: [
      {
        slug: "layout-projection",
        difference: "Layout projection extends FLIP across nested parent-child trees by applying inverse scale correction to children so borders and text stay undistorted.",
      },
      {
        slug: "view-transitions-api",
        difference: "The View Transitions API uses browser-captured bitmaps in the top layer; FLIP animates live interactive DOM nodes directly in place.",
      },
      {
        slug: "compositor-properties",
        difference: "Compositor properties are the GPU-safe CSS attributes; FLIP is the measurement-and-inversion algorithm that maps layout changes onto those properties.",
      },
    ],
    agentPrompts: {
      vague: "Animate the grid items when the sort order changes.",
      precise:
        "Implement a FLIP transition on grid reorder: capture each item's getBoundingClientRect() before state update, compute deltaX and deltaY after commit, apply transform: translate3d(dx, dy, 0) with transition: none, force a frame, and animate to translate3d(0, 0, 0) over 240ms cubic-bezier(0.2, 0, 0, 1).",
      verifyCmd: "ra look http://localhost:5173/vocab/flip-animation --view desktop",
    },
    raRules: [
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Stale inverted transform remains applied after reorder completes",
        expectedSignal: "Every reordered tile settles at identity transform with zero overlapping grid cells.",
      },
      {
        finding: "layout-shift",
        status: "planned",
        defectLabel: "Unmeasured siblings jump abruptly instead of interpolating along compositor transforms",
        expectedSignal: "Measured nodes interpolate along compositor transforms instead of jumping abruptly with Cumulative Layout Shift.",
      },
    ],
    specimenKind: "motion-shared",
    tokensUsed: ["--paper", "--dark", "--accent", "--gutter", "--radius"],
    cssPrimitives: ["getBoundingClientRect()", "Element.animate()", "transform: translate3d()", "transform-origin: 0 0"],
    faq: [
      {
        q: "Does FLIP cause layout thrashing during animation?",
        a: "No. FLIP performs one batched read before mutation and one batched read right after mutation. Once the Play step begins, only transform animates on the compositor thread.",
      },
      {
        q: "How do you prevent border-radius distortion when FLIP scales a box?",
        a: "When width and height change non-uniformly, prefer translating position only or switch to layout projection that computes inverse child scales and adjusted border-radius values per frame.",
      },
    ],
    primaryKeyword: "FLIP animation First Last Invert Play",
    secondaryKeywords: ["FLIP CSS transform reorder", "getBoundingClientRect layout animation", "GPU layout transition"],
  },
  {
    slug: "prefers-reduced-motion",
    term: "prefers-reduced-motion",
    aka: ["reduced motion media query", "vestibular-safe motion", "WCAG 2.3.3 motion"],
    discipline: "design",
    pillar: "motion",
    summary:
      "The prefers-reduced-motion CSS media feature detects when a user has enabled reduced motion in operating system accessibility settings. Respecting prefers-reduced-motion: reduce replaces parallax, zooming, spinning, and large spatial translations with instant state updates or subtle opacity crossfades to prevent vestibular nausea and disorientation.",
    whenToUse: [
      "Gating every keyframe animation, CSS transition, spring solver, and scroll-driven effect across an application.",
      "Checking window.matchMedia('(prefers-reduced-motion: reduce)') before starting requestAnimationFrame or Web Animations loops.",
      "Swapping smooth scrolling (`scroll-behavior: smooth`) to `auto` when the user prefers reduced motion.",
    ],
    whenNotToUse: [
      "Hiding essential functional feedback such as a progress bar width update or loading text indicator; replace motion with a non-vestibular cue instead of removing status.",
      "Hardcoding animations to off for all users when a progressive `@media (prefers-reduced-motion: no-preference)` wrapper preserves motion for users who want it.",
    ],
    anatomy: [
      { id: "os-setting", label: "OS preference", role: "System setting exposed to browsers via the prefers-reduced-motion media query." },
      { id: "css-gate", label: "CSS media gate", role: "No-preference opt-in or reduce override collapsing spatial transforms." },
      { id: "js-listener", label: "JS matchMedia hook", role: "Runtime subscription disabling spring physics, scroll scrubbers, and auto-play." },
      { id: "static-cue", label: "Non-motion cue", role: "Opacity fade, border highlight, or text badge preserving state visibility." },
    ],
    confusedWith: [
      {
        slug: "microinteractions",
        difference: "Microinteractions are short control feedback transitions; prefers-reduced-motion is the accessibility contract that constrains or replaces spatial movement inside them.",
      },
      {
        slug: "scroll-driven-animations",
        difference: "Scroll-driven animations tie motion to scroll offset and are a frequent vestibular trigger; prefers-reduced-motion turns off scroll-linked parallax and scaling.",
      },
      {
        slug: "skeleton-shimmer",
        difference: "Skeleton shimmer sweeps a moving gradient across placeholders; under prefers-reduced-motion, replace the sweep with a static surface tone or gentle opacity state.",
      },
    ],
    agentPrompts: {
      vague: "Support reduced motion accessibility.",
      precise:
        "Wrap spatial transforms, parallax, and spring transitions in @media (prefers-reduced-motion: no-preference), add a reduce fallback with instant opacity feedback, and read window.matchMedia('(prefers-reduced-motion: reduce)') in JS animation loops.",
      verifyCmd: "ra look http://localhost:5173/vocab/prefers-reduced-motion --view desktop",
    },
    raRules: [
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Spatial animation or parallax runs despite reduced-motion emulation",
        expectedSignal: "Under emulated prefers-reduced-motion: reduce, spatial animations collapse to 0.01ms or static states while content stays visible.",
      },
      {
        finding: "blank",
        status: "enforced",
        defectLabel: "Elements starting at opacity: 0 never appear when entrance animation is disabled",
        expectedSignal: "Disabling entrance keyframes leaves all content at opacity: 1 and final resting geometry.",
      },
    ],
    specimenKind: "motion-reduced",
    tokensUsed: ["--paper", "--dark", "--ink-dark", "--ok"],
    cssPrimitives: ["@media (prefers-reduced-motion: reduce)", "@media (prefers-reduced-motion: no-preference)", "window.matchMedia()", "scroll-behavior: auto"],
    faq: [
      {
        q: "Does prefers-reduced-motion mean zero animation everywhere?",
        a: "No. Reduced motion targets spatial movement, parallax, scaling, and looping motion that triggers vestibular symptoms. Short opacity crossfades (under 150ms) and color state shifts remain safe.",
      },
      {
        q: "Why is setting animation-duration: 0ms dangerous for JavaScript listeners?",
        a: "Setting duration to 0ms can prevent animationend or transitionend events from firing. Using 0.01ms ensures completion listeners still run while eliminating visible motion.",
      },
    ],
    primaryKeyword: "prefers-reduced-motion CSS accessibility",
    secondaryKeywords: ["WCAG 2.3.3 animation from interactions", "reduced motion matchMedia", "vestibular safe web UI"],
  },
  {
    slug: "scroll-driven-animations",
    term: "Scroll-Driven Animations",
    aka: ["CSS scroll timeline", "view timeline", "scroll-linked motion"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Scroll-driven animations bind an animation's progress directly to a scroll container's offset (`animation-timeline: scroll()`) or an element's visibility inside a scrollport (`animation-timeline: view()`) rather than wall-clock time. Running natively on the browser compositor eliminates scroll-event main-thread jank and synchronizes progress bars or sticky headers with scroll inertia.",
    whenToUse: [
      "Reading progress bars pinned to a top header that scale from 0 to 1 across document scroll height.",
      "Header shadow or hairline elevation transitions that appear strictly after the page scrolls past 8 pixels.",
      "Subtle sticky section indicators synchronized with scrollport position under prefers-reduced-motion: no-preference.",
    ],
    whenNotToUse: [
      "Hijacking native wheel or touch scroll velocity with custom JavaScript inertia wrappers.",
      "Large multi-layer parallax backgrounds that move opposite to scroll direction and trigger motion sickness.",
      "Hiding core documentation copy at opacity: 0 until scrolled, which breaks deep links, print, and Ctrl+F find.",
    ],
    anatomy: [
      { id: "timeline", label: "Scroll or view timeline", role: "Progress source defined via scroll(), view(), or named scroll-timeline-name." },
      { id: "range", label: "Animation range", role: "Start and end thresholds such as entry 0% to cover 35%." },
      { id: "keyframes", label: "Compositor keyframes", role: "Transform or opacity stops scrubbed proportionally to scroll position." },
      { id: "fallback", label: "Static fallback", role: "@supports (animation-timeline: view()) guard keeping elements visible everywhere." },
    ],
    confusedWith: [
      {
        slug: "sticky-positioning",
        difference: "Sticky positioning pins an element's layout box within its scroll ancestor; scroll-driven animations scrub visual properties like transform or opacity as scroll advances.",
      },
      {
        slug: "stagger-animation",
        difference: "Stagger animation advances on wall-clock milliseconds after a trigger; scroll-driven animations reverse and pause strictly with scroll position.",
      },
      {
        slug: "prefers-reduced-motion",
        difference: "Scroll-driven animations are high-risk vestibular triggers that must be gated behind prefers-reduced-motion: no-preference.",
      },
    ],
    agentPrompts: {
      vague: "Add a scroll animation to the reading bar and section headers.",
      precise:
        "Bind the top reading progress bar to animation-timeline: scroll(root block) scaling scaleX(0) to scaleX(1) with transform-origin: left, guarded by @supports (animation-timeline: scroll()) and @media (prefers-reduced-motion: no-preference).",
      verifyCmd: "ra look http://localhost:5173/vocab/scroll-driven-animations --view desktop",
    },
    raRules: [
      {
        finding: "blank",
        status: "enforced",
        defectLabel: "Scroll-revealed text remains invisible without @supports fallback",
        expectedSignal: "Content stays visible at opacity: 1 when scroll timelines are unsupported or scrolled directly via anchor.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Scroll-linked parallax remains active under reduced motion",
        expectedSignal: "Spatial scroll-driven transforms disable automatically when prefers-reduced-motion: reduce is set.",
      },
    ],
    specimenKind: "motion-easing",
    tokensUsed: ["--accent", "--paper", "--dark", "--rule-on-light"],
    cssPrimitives: ["animation-timeline: scroll()", "animation-timeline: view()", "animation-range", "@supports (animation-timeline: scroll())"],
    faq: [
      {
        q: "Why are CSS scroll timelines faster than window scroll event listeners?",
        a: "JavaScript scroll listeners run on the main thread and lag at least one frame behind touch or wheel compositing. Native CSS scroll timelines execute on the compositor thread in lockstep with scrolling.",
      },
      {
        q: "How do you safely handle browsers without animation-timeline support?",
        a: "Style elements in their readable resting state by default, then apply scroll-driven keyframes exclusively inside `@supports (animation-timeline: view())` and `@media (prefers-reduced-motion: no-preference)`.",
      },
    ],
    primaryKeyword: "CSS scroll-driven animations",
    secondaryKeywords: ["animation-timeline scroll()", "animation-timeline view()", "compositor scroll progress bar"],
  },
  {
    slug: "interruptible-animation",
    term: "Interruptible Animation",
    aka: ["retargetable motion", "mid-flight retargeting", "non-blocking animation"],
    discipline: "design",
    pillar: "motion",
    summary:
      "An interruptible animation lets users redirect, reverse, or cancel an active transition mid-flight without snapping to a start frame or locking pointer input. Retargeting from the element's live interpolated position and velocity keeps navigation drawers, tabs, and modals responsive when users change their mind mid-gesture.",
    whenToUse: [
      "Every interactive disclosure, drawer, accordion, tab bar, or tooltip that a user can trigger rapidly.",
      "Hover-to-open navigation menus where the pointer crosses multiple triggers within 200 milliseconds.",
      "Touch gestures such as catching a dismissing bottom sheet mid-fall and dragging it back up.",
    ],
    whenNotToUse: [
      "Non-interactive loading spinners or indeterminate progress bars that accept no direct manipulation.",
      "Irreversible post-commit receipts where the action has already finished and cannot be reversed by clicking.",
    ],
    anatomy: [
      { id: "live-state", label: "Live position", role: "Current interpolated transform and velocity sampled at interruption time." },
      { id: "retarget", label: "Target update", role: "New destination value applied without resetting elapsed progress to zero." },
      { id: "input-open", label: "Active hit target", role: "Pointer and keyboard events remain enabled throughout the transition." },
      { id: "cancel-safe", label: "Cancel handler", role: "Cleanup logic that ignores stale animationend events from superseded runs." },
    ],
    confusedWith: [
      {
        slug: "spring-physics",
        difference: "Spring physics preserves velocity continuously across retargets; interruptible animation is the broader UX property that also covers CSS transitions reversing from their current computed value.",
      },
      {
        slug: "exit-animation",
        difference: "Exit animation handles unmounting a node; if a user re-opens the panel during exit, interruptible animation cancels unmount and reverses from the current position.",
      },
      {
        slug: "easing-functions",
        difference: "CSS transitions with easing functions automatically reverse from their current value, whereas CSS @keyframes restart from 0% unless managed via Web Animations API.",
      },
    ],
    agentPrompts: {
      vague: "Make sure clicking fast does not break the drawer animation.",
      precise:
        "Use CSS transitions or a stateful spring instead of restartable @keyframes, keep pointer-events active during motion, and guard unmount timers with a monotonic transition token so re-opening mid-exit cancels removal without flicker.",
      verifyCmd: "ra look http://localhost:5173/vocab/interruptible-animation --view desktop",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Stale invisible overlay or pointer-events lock blocks underlying controls after rapid toggle",
        expectedSignal: "Rapid open-close-open sequences leave no invisible backdrop intercepting clicks.",
      },
      {
        finding: "console",
        status: "enforced",
        defectLabel: "Aborted animation promise throws unhandled rejection on fast retargeting",
        expectedSignal: "Zero unhandled promise rejections or React state warnings during rapid consecutive clicks.",
      },
    ],
    specimenKind: "motion-spring",
    tokensUsed: ["--accent", "--paper", "--dark", "--radius"],
    cssPrimitives: ["transition", "Element.getAnimations()", "Animation.reverse()", "pointer-events"],
    faq: [
      {
        q: "Why do CSS transitions handle interruption better than CSS @keyframes?",
        a: "When a CSS transition's target property changes mid-flight, the browser starts a new curve from the current computed value. Swapping @keyframes classes snaps back to the 0% keyframe.",
      },
      {
        q: "What causes ghost backdrops when users click rapidly?",
        a: "An unguarded setTimeout or animationend callback from the first close event fires after the user already re-opened the modal. Cancel pending unmount timers on every open transition.",
      },
    ],
    primaryKeyword: "interruptible UI animation",
    secondaryKeywords: ["retargetable animation", "CSS transition vs keyframes interruption", "non-blocking UI motion"],
  },
  {
    slug: "layout-projection",
    term: "Layout Projection",
    aka: ["scale-corrected FLIP", "projected bounding box", "hierarchical layout motion"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Layout projection is a hierarchical extension of FLIP that animates container size and position changes via GPU transforms while computing per-frame inverse transforms for nested children. Counter-scaling children and adjusting border-radius prevents text stretching, squashed icons, and warped corners during container expansion.",
    whenToUse: [
      "Expanding a compact card or pill into a larger container while keeping inner headings, badges, and corner radii crisp.",
      "Animating responsive grid refits where both container aspect ratio and inner child alignment change simultaneously.",
      "Building shared layout animations across nested component trees without snapping typography.",
    ],
    whenNotToUse: [
      "Pure translation reorders where element width and height stay identical and simple translate3d FLIP suffices.",
      "Static CSS Grid or Flexbox layouts that never animate dimension changes.",
      "Text blocks that intentionally reflow line wraps mid-transition, which transform projection cannot interpolate across line breaks per frame.",
    ],
    anatomy: [
      { id: "parent-delta", label: "Parent delta", role: "Transform translate and scale mapping parent container from source to target box." },
      { id: "child-inverse", label: "Child inverse scale", role: "Reciprocal scale(1 / sx, 1 / sy) keeping child text and icons undistorted." },
      { id: "radius-fix", label: "Radius correction", role: "Dividing border-radius by current scaleX and scaleY per frame." },
      { id: "tree-order", label: "Projection tree", role: "Top-down measurement pass resolving nested transforms without cumulative drift." },
    ],
    confusedWith: [
      {
        slug: "flip-animation",
        difference: "Standard FLIP applies an inverse transform to one box and distorts children when aspect ratio changes; layout projection adds recursive child scale and border-radius correction.",
      },
      {
        slug: "shared-element-transition",
        difference: "Shared element transitions can crossfade raster snapshots via the browser; layout projection transforms live DOM subtrees frame by frame.",
      },
      {
        slug: "border-radius-nesting",
        difference: "Border-radius nesting sets static concentric corner math between parent and child; layout projection dynamically corrects corner radii while a container scales.",
      },
    ],
    agentPrompts: {
      vague: "Expand the card into a larger panel without stretching the text inside.",
      precise:
        "Animate the container expansion with layout projection: interpolate the outer transform delta while applying inverse scale correction to inner text nodes and scaling border-radius by 1 / scaleX and 1 / scaleY.",
      verifyCmd: "ra look http://localhost:5173/vocab/layout-projection --view desktop",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Projected child overflows or clips against container bounds after expansion",
        expectedSignal: "Settled parent and child bounding boxes align with zero text clipping or residual scale transform.",
      },
      {
        finding: "image",
        status: "enforced",
        defectLabel: "Child image stays visually squashed from uncompensated scale factor",
        expectedSignal: "Settled media renders at its exact natural aspect ratio.",
      },
    ],
    specimenKind: "motion-shared",
    tokensUsed: ["--paper", "--dark", "--radius", "--accent"],
    cssPrimitives: ["transform: translate3d() scale()", "border-radius", "getBoundingClientRect()", "transform-origin"],
    faq: [
      {
        q: "Why does naive CSS transform: scale() warp rounded corners?",
        a: "Scaling an element horizontally by 2x and vertically by 1x doubles the horizontal corner radius while leaving the vertical radius unchanged, turning circular arcs into ellipses.",
      },
      {
        q: "When should you crossfade instead of projecting layout?",
        a: "Crossfade when text wraps to a different number of lines between compact and expanded states, since scaling a two-line block into a single-line block cannot interpolate line breaks.",
      },
    ],
    primaryKeyword: "layout projection scale correction",
    secondaryKeywords: ["counter-scale FLIP children", "border-radius scale correction", "hierarchical layout animation"],
  },
  {
    slug: "kinetic-feedback",
    term: "Kinetic Feedback",
    aka: ["velocity-driven motion", "rubber-banding", "tactile physics response"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Kinetic feedback translates the speed, direction, and force of a user's pointer or touch gesture directly into motion parameters such as spring launch velocity, rubber-band resistance past a boundary, or directional press tilt. Motion feels connected to the user's hand instead of playing a pre-baked video clip.",
    whenToUse: [
      "Swipe-to-dismiss cards and bottom sheets where flick velocity determines whether the gesture commits or snaps back.",
      "Pull-to-refresh or overscroll resistance using logarithmic damping when dragging past scroll limits.",
      "Tactile press-down feedback (`scale(0.97)`) on primary action buttons that releases immediately on pointerup.",
    ],
    whenNotToUse: [
      "Keyboard-only navigation where pointer velocity is zero; provide deterministic duration or critically damped spring defaults.",
      "High-precision canvas tools, code editors, or data grids where rubber-band wobble interferes with exact cursor placement.",
      "Reduced-motion environments where elastic bounce or tilt triggers vestibular discomfort.",
    ],
    anatomy: [
      { id: "velocity-sample", label: "Velocity sampler", role: "Rolling pointer delta over the last 30 to 60 milliseconds before release." },
      { id: "resistance", label: "Boundary resistance", role: "Damping curve (such as delta / (1 + abs(delta) / c)) applied past limits." },
      { id: "projection", label: "Decay projection", role: "Predicted rest offset from release velocity to pick the nearest target." },
      { id: "settle", label: "Spring settle", role: "Damped spring carrying the element from release point into final rest." },
    ],
    confusedWith: [
      {
        slug: "microinteractions",
        difference: "Microinteractions include timed state shifts with no gesture velocity; kinetic feedback specifically couples motion trajectory to input speed and force.",
      },
      {
        slug: "drag-detents",
        difference: "Drag detents define the snap stops along a gesture axis; kinetic feedback governs rubber-banding and momentum projection between those stops.",
      },
      {
        slug: "spring-physics",
        difference: "Spring physics is the mathematical solver; kinetic feedback is the interaction design pattern combining velocity sampling, resistance, and spring handoff.",
      },
    ],
    agentPrompts: {
      vague: "Make dragging the sheet feel physical and responsive.",
      precise:
        "Track pointer velocity over the final 50ms of drag, apply rubber-band resistance (offset * 0.25) past the top detent, and launch a critically damped spring using the release velocity to commit or return.",
      verifyCmd: "ra look http://localhost:5173/vocab/kinetic-feedback --view phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Overscroll rubber-band pushes container outside viewport causing horizontal scroll",
        expectedSignal: "Dragged element stays clipped within its gesture rail with zero document horizontal overflow.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Rubber-band recoil and bounce persist under reduced motion",
        expectedSignal: "Gesture commits with direct position tracking and instant detent settlement under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "motion-spring",
    tokensUsed: ["--accent", "--paper", "--dark", "--radius"],
    cssPrimitives: ["touch-action: none", "setPointerCapture()", "transform: translate3d()", "overscroll-behavior"],
    faq: [
      {
        q: "How do you distinguish a slow short drag from a fast flick?",
        a: "Project the landing point using `projected = offset + velocity * decayFactor` (typically 0.15 to 0.25 seconds). A short 40px drag at 900px/s projects past the threshold and commits.",
      },
      {
        q: "Why should press scale stay around 0.96 to 0.98?",
        a: "Shrinking a button more than 4 percent shifts its hit edge noticeably under the pointer and makes text visibly blur during subpixel rasterization.",
      },
    ],
    primaryKeyword: "kinetic feedback UI gesture physics",
    secondaryKeywords: ["rubber-banding drag UI", "pointer velocity projection", "tactile spring feedback"],
  },
  {
    slug: "skeleton-shimmer",
    term: "Skeleton Shimmer",
    aka: ["shimmer loading placeholder", "sheen animation", "bone placeholder sweep"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Skeleton shimmer is a low-contrast directional gradient or opacity pulse moving across geometry-matched placeholder blocks while asynchronous data loads. Using a compositor-animated pseudo-element sweep instead of animating background-position avoids repainting pixels every frame and preserves layout dimensions to prevent Cumulative Layout Shift.",
    whenToUse: [
      "Waiting 300 milliseconds to 3 seconds for structured cards, lists, or metrics whose final row height is known.",
      "Communicating active network progress when a static gray box might look like a broken or empty block.",
      "Reserving exact media aspect ratios and text line heights before content hydrates.",
    ],
    whenNotToUse: [
      "Fast responses under 200 milliseconds where flashing a skeleton for three frames makes perceived load time feel worse.",
      "Indeterminate long-running background jobs over 5 seconds where a labeled progress bar or status message is required.",
      "Motion-sensitive sessions: under prefers-reduced-motion: reduce, render static placeholder surfaces with no sweep.",
    ],
    anatomy: [
      { id: "bone", label: "Placeholder bone", role: "Geometry-matched block reserving the exact width, height, and radius of loaded content." },
      { id: "sheen", label: "Compositor sheen", role: "Pseudo-element gradient translated across the bone via transform: translateX()." },
      { id: "aria-busy", label: "ARIA loading state", role: "Container aria-busy='true' and screen-reader status announcement." },
      { id: "reduce-rule", label: "Static fallback", role: "Media query stopping the sheen animation under prefers-reduced-motion: reduce." },
    ],
    confusedWith: [
      {
        slug: "skeleton-loader",
        difference: "Skeleton loader is the structural placeholder component and geometry contract; skeleton shimmer is specifically the moving sheen animation applied on top of those bones.",
      },
      {
        slug: "progress-bar",
        difference: "Progress bars report determinate completion percentage or staged workflows; skeleton shimmer masks initial content fetch in place.",
      },
      {
        slug: "cumulative-layout-shift",
        difference: "Cumulative Layout Shift is the layout jump defect; matching skeleton dimensions to loaded content prevents CLS when data arrives.",
      },
    ],
    agentPrompts: {
      vague: "Add a loading shimmer to the cards.",
      precise:
        "Render skeleton bones matching the card title and metric row heights, animate a ::after gradient sheen with transform: translateX(-100%) to translateX(100%) over 1.4s ease-in-out infinite, and freeze it to a static surface under prefers-reduced-motion: reduce.",
      verifyCmd: "ra look http://localhost:5173/vocab/skeleton-shimmer --view desktop --view dark",
    },
    raRules: [
      {
        finding: "layout-shift",
        status: "planned",
        defectLabel: "Skeleton placeholder height differs from loaded content height",
        expectedSignal: "Bone dimensions match resolved card heights so content replacement produces zero vertical shift.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Shimmer gradient keeps sweeping under reduced-motion preference",
        expectedSignal: "Sheen keyframes stop and placeholder remains visible with static surface tokens under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "skeleton",
    tokensUsed: ["--paper", "--light", "--dark", "--rule-on-light", "--rule-on-dark", "--radius"],
    cssPrimitives: ["transform: translateX()", "linear-gradient()", "overflow: hidden", "@media (prefers-reduced-motion: reduce)"],
    faq: [
      {
        q: "Why animate a pseudo-element transform instead of background-position for shimmer?",
        a: "Animating background-position triggers main-thread paint on every frame across every visible bone. Translating an ::after layer with transform: translateX() stays strictly on the GPU compositor.",
      },
      {
        q: "Should shimmer delay before appearing?",
        a: "Yes. Delaying skeleton rendering by 150ms to 200ms avoids jarring flicker on cached or fast responses while appearing promptly on slower network calls.",
      },
    ],
    primaryKeyword: "skeleton shimmer CSS compositor animation",
    secondaryKeywords: ["transform translateX shimmer", "skeleton loading reduced motion", "prevent CLS skeleton"],
  },
  {
    slug: "drag-detents",
    term: "Drag Detents",
    aka: ["snap points", "sheet detents", "magnetic rest stops"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Drag detents are predefined resting heights or positions along a draggable surface such as a bottom sheet, split pane, or drawer (for example, collapsed 120px, half 50vh, and expanded 90vh). When the user releases a drag, velocity projection selects the nearest detent and a spring carries the panel into that exact stop.",
    whenToUse: [
      "Mobile bottom sheets that need a peek state for context, a half-height browsing state, and a full-height reading state.",
      "Resizable split views that snap to preset column ratios or collapse a sidebar at a threshold.",
      "Media players and map drawers that let users inspect the canvas behind them while keeping controls docked.",
    ],
    whenNotToUse: [
      "Desktop modal dialogs that have only open and closed states and no direct-manipulation drag handle.",
      "Nested scrollable lists without scroll-chaining coordination, where downward scroll fights the drag gesture.",
      "Interfaces with five or more closely spaced detents that make landing on a specific stop unpredictable.",
    ],
    anatomy: [
      { id: "handle", label: "Grab handle", role: "Visible pill signifier with at least 44px touch hit target at the top edge." },
      { id: "stops", label: "Detent array", role: "Ordered list of rest offsets in pixels or viewport percentages (2 to 3 stops)." },
      { id: "resolver", label: "Velocity resolver", role: "Picks target detent from release position plus velocity projection." },
      { id: "keyboard", label: "Keyboard step", role: "Button or ArrowUp/ArrowDown control cycling detents without pointer dragging." },
    ],
    confusedWith: [
      {
        slug: "bottom-sheet",
        difference: "Bottom sheet is the overlay component anchored to the bottom viewport edge; drag detents are the discrete rest heights that sheet snaps between.",
      },
      {
        slug: "scroll-snap",
        difference: "Scroll snap aligns items inside a scrolling container using CSS scroll-snap-type; drag detents govern direct pointer-dragged surfaces with velocity-aware spring snapping.",
      },
      {
        slug: "kinetic-feedback",
        difference: "Kinetic feedback covers rubber-banding and velocity handoff; drag detents define the structural coordinate stops the gesture resolves to.",
      },
    ],
    agentPrompts: {
      vague: "Let the user drag the bottom sheet to half or full height.",
      precise:
        "Configure bottom-sheet drag detents at [0.25, 0.55, 0.9] of dynamic viewport height (dvh), project release velocity to pick the nearest detent, hand off to a critically damped spring, and expose a 44px handle button that cycles detents on keyboard activation.",
      verifyCmd: "ra look http://localhost:5173/vocab/drag-detents --view phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Visual grab pill is only 4px tall with no expanded touch target",
        expectedSignal: "Drag handle interactive wrapper meets at least 44x44px hit area for touch and click control.",
      },
      {
        finding: "safe-area",
        status: "planned",
        defectLabel: "Lowest peek detent hides controls behind iOS home indicator",
        expectedSignal: "Detent height accounts for env(safe-area-inset-bottom) so actions remain tappable.",
      },
    ],
    specimenKind: "motion-spring",
    tokensUsed: ["--paper", "--dark", "--rule-on-light", "--radius"],
    cssPrimitives: ["touch-action: none", "100dvh", "env(safe-area-inset-bottom)", "transform: translateY()"],
    faq: [
      {
        q: "How many drag detents should a bottom sheet expose?",
        a: "Limit sheets to two or three detents (such as peek, half, and full). Adding more stops forces users to hunt for tiny targets and breaks flick predictability.",
      },
      {
        q: "How do keyboard and screen-reader users change detents?",
        a: "Make the grab handle a focusable `<button>` with `aria-label` describing the next detent state so pressing Enter or Space cycles heights without requiring a drag gesture.",
      },
    ],
    primaryKeyword: "drag detents bottom sheet snap points",
    secondaryKeywords: ["sheet detent physics", "snap points mobile UI", "accessible bottom sheet handle"],
  },
  {
    slug: "exit-animation",
    term: "Exit Animation",
    aka: ["unmount animation", "dismissal transition", "outro motion"],
    discipline: "design",
    pillar: "motion",
    summary:
      "An exit animation transitions a departing element such as a modal, toast, or popover out of view before removing it from the DOM or hiding it with display: none. Exits run faster than entrances (typically 100 to 160 milliseconds with ease-in acceleration) and use CSS transition-behavior: allow-discrete or controlled unmount delays.",
    whenToUse: [
      "Dismissing modals, drawers, popovers, and toast notifications so closure confirms direction without lingering.",
      "Removing a deleted list item by fading it out before collapsing row height.",
      "Coordinating top-layer `<dialog>` and `[popover]` exits using CSS `@starting-style` and `overlay` transitions.",
    ],
    whenNotToUse: [
      "Destructive or urgent cancellations where a slow 400ms exit makes the interface feel unresponsive.",
      "Blocking focus restoration until the animation finishes; move focus back to the trigger immediately or at transition start.",
      "Leaving `pointer-events: auto` on an exiting overlay, which swallows clicks meant for elements underneath.",
    ],
    anatomy: [
      { id: "state-flag", label: "Exiting phase", role: "Intermediate state keeping the node mounted while exit frames play." },
      { id: "curve", label: "Exit curve", role: "Faster duration (60% to 75% of entrance) with ease-in or swift ease-out." },
      { id: "pointer-pass", label: "Pointer passthrough", role: "pointer-events: none applied immediately so clicks reach underlying UI." },
      { id: "unmount", label: "Cleanup unmount", role: "DOM removal or display: none once exit finishes, cancellable on re-open." },
    ],
    confusedWith: [
      {
        slug: "interruptible-animation",
        difference: "Exit animation is the dismissal sequence itself; interruptible animation guarantees that re-triggering the component mid-exit cancels removal without flicker.",
      },
      {
        slug: "easing-functions",
        difference: "Easing functions provide the timing curve (usually ease-in for exits); exit animation manages the DOM lifecycle and discrete display transitions.",
      },
      {
        slug: "escape-to-dismiss",
        difference: "Escape to dismiss is the keyboard shortcut triggering closure; exit animation is the visual transition that runs after dismissal is triggered.",
      },
    ],
    agentPrompts: {
      vague: "Fade out the popover when it closes.",
      precise:
        "Animate popover dismissal over 130ms cubic-bezier(0.4, 0, 1, 1) using opacity and translateY(-4px) with transition-behavior: allow-discrete on display and overlay, setting pointer-events: none immediately on close.",
      verifyCmd: "ra look http://localhost:5173/vocab/exit-animation --view desktop",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Exiting backdrop keeps pointer-events active or fails to reach display: none",
        expectedSignal: "Closed overlay is inert or removed from layout with zero occluded controls underneath.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Spatial slide-out exit plays when reduced motion is requested",
        expectedSignal: "Exit closes immediately without translation under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "motion-easing",
    tokensUsed: ["--paper", "--dark", "--rule-on-light", "--radius"],
    cssPrimitives: ["@starting-style", "transition-behavior: allow-discrete", "overlay", "pointer-events: none"],
    faq: [
      {
        q: "Why should exit animations be shorter than entrance animations?",
        a: "Users have already finished interacting with a departing element. Short exits (100ms to 150ms) confirm the dismissal without delaying the next workflow underneath.",
      },
      {
        q: "How do pure CSS exit animations work on native popover and dialog elements?",
        a: "Combine `@starting-style` for the entry keyframe with `transition: opacity 150ms, overlay 150ms allow-discrete, display 150ms allow-discrete` so the browser keeps the top-layer node painted until the exit finishes.",
      },
    ],
    primaryKeyword: "CSS exit animation allow-discrete",
    secondaryKeywords: ["@starting-style dialog exit", "unmount animation React", "popover dismissal transition"],
  },
  {
    slug: "compositor-properties",
    term: "Compositor Properties",
    aka: ["GPU-accelerated properties", "compositor-only animations", "non-layout CSS properties"],
    discipline: "design",
    pillar: "motion",
    summary:
      "Compositor properties are the narrow set of CSS properties (primarily transform, opacity, clip-path, and filter) that browser rendering engines can animate on the compositor thread without triggering main-thread Layout or Paint stages. Restricting animations to these properties sustains steady 60 Hz and 120 Hz frame budgets even under heavy JavaScript load.",
    whenToUse: [
      "Every CSS transition, keyframe, spring loop, and scroll-driven animation in interactive UI.",
      "Moving elements with transform: translate3d(x, y, 0) instead of mutating top, left, margin, or padding.",
      "Scaling containers or progress fills with transform: scaleX() instead of animating width or height.",
    ],
    whenNotToUse: [
      "Applying will-change: transform globally to hundreds of elements, which exhausts GPU tile memory and degrades scrolling.",
      "Animating box-shadow blur radius directly on large surfaces; fade opacity on a pre-rendered shadow pseudo-element instead.",
    ],
    anatomy: [
      { id: "layer", label: "Compositor layer", role: "Promoted GPU texture updated independently of main-thread DOM layout." },
      { id: "transform", label: "Transform matrix", role: "Hardware translate, scale, and rotate operations skipping reflow and repaint." },
      { id: "opacity", label: "Alpha compositing", role: "Layer transparency blended directly during GPU composite pass." },
      { id: "budget", label: "Frame budget", role: "16.67ms at 60 Hz or 8.33ms at 120 Hz budget preserved by avoiding Layout/Paint." },
    ],
    confusedWith: [
      {
        slug: "flip-animation",
        difference: "FLIP is the technique for translating layout changes into compositor-only transforms; compositor properties are the underlying CSS attributes the GPU thread handles.",
      },
      {
        slug: "stacking-context",
        difference: "Promoting an element with transform or opacity also creates a new CSS stacking context, which can affect z-index layering with sibling overlays.",
      },
      {
        slug: "cumulative-layout-shift",
        difference: "Animating layout properties like top or height triggers layout shifts and main-thread reflows; compositor properties never contribute to CLS.",
      },
    ],
    agentPrompts: {
      vague: "Optimize the animations so they do not lag.",
      precise:
        "Replace animated width, top, left, and box-shadow transitions with transform: translate3d(), transform: scaleX(), and opacity on a pseudo-element, and restrict will-change to the active animating element only.",
      verifyCmd: "ra look http://localhost:5173/vocab/compositor-properties --view desktop",
    },
    raRules: [
      {
        finding: "layout-shift",
        status: "planned",
        defectLabel: "Animating top, margin, or height causes frame drops and layout shifts",
        expectedSignal: "Transitions animate only transform and opacity with zero layout shift during playback.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Unexpected stacking context from transform traps sibling popover behind panel",
        expectedSignal: "Layer promotion does not trap menus or tooltips underneath neighboring containers.",
      },
    ],
    specimenKind: "motion-easing",
    tokensUsed: ["--paper", "--dark", "--accent", "--ok"],
    cssPrimitives: ["transform", "opacity", "clip-path", "filter", "will-change"],
    faq: [
      {
        q: "Why does animating box-shadow drop frames compared to opacity?",
        a: "Changing box-shadow forces the browser to repaint the Gaussian blur mask on every frame. Place the elevated shadow on a static ::after pseudo-element and transition its opacity from 0 to 1.",
      },
      {
        q: "When should you add will-change: transform?",
        a: "Add will-change sparingly right before an animation starts (or on a small number of known interactive layers like a drawer) and remove it afterward so the browser does not hold gigabytes of idle raster textures.",
      },
    ],
    primaryKeyword: "CSS compositor properties transform opacity",
    secondaryKeywords: ["GPU accelerated CSS animation", "avoid layout thrashing CSS", "120Hz frame budget UI"],
  },
];
