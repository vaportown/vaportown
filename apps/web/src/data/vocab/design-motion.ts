// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";
import { references } from "./references";

export const DESIGN_MOTION_TERMS: readonly VocabTerm[] = [
  {
    slug: "microinteractions",
    term: "Microinteraction",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A microinteraction is a small exchange between a person and a control. After you press Copy, the button can briefly say Copied. The timing matters. A click tells the page to try copying. Only the clipboard response tells it that copying worked.",
    whenToUse: ["Confirm a change someone could otherwise miss, such as whether a bookmark was added. Keep the response near the control."],
    whenNotToUse: ["If the operation takes a while or can block other work, give it a lasting status and a place to recover from failure."],
    anatomy: [
      { id: "trigger", label: "Trigger", role: "Identify the action that starts the exchange." },
      {
        id: "response",
        label: "Response",
        role: "Distinguish the request from the result, including a failure or cancellation.",
      },
      {
        id: "reset",
        label: "Reset",
        role: "Decide when the button can return to its initial label and how another press affects that timing.",
      },
    ],
    confusedWith: [
      {
        slug: "kinetic-feedback",
        difference: "Kinetic feedback uses motion to acknowledge input. A microinteraction can use a change of wording with no movement.",
      },
      {
        slug: "toast-notification",
        difference: "A toast can deliver the result at the edge of the page. An inline response keeps it at the button.",
      },
    ],
    manualCheck: "Deny clipboard access and press Copy. Then allow it and press twice in succession. Watch for the first timer clearing the second response.",
    vlintRules: [],
    agentPrompts: {
      vague: "Add a nice animation.",
      precise: "Keep the Copy button the same width. Show Copied only after a successful write, tell a screen reader once, and offer Select text if the clipboard request fails.",
    },
    faq: [
      {
        q: "Does a microinteraction need animation?",
        a: "A word change or a new selection mark can be enough. If motion helps explain the action, make sure the result remains available when motion is reduced.",
      },
    ],
    primaryKeyword: "microinteractions",
    specimenKind: "motion-easing",
    sources: [references["nng-animation-and-attention"], references["wcag-4-1-3"], references["wcag-2-5-2"]],
  },
  {
    slug: "easing-functions",
    term: "Easing functions",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "An easing function changes how far an animation has traveled at a given point in time. Halfway through a linear move, an object is halfway there. An ease-out move can already be close to its destination.",
    whenToUse: ["Use a timed curve when an action has a predictable start and finish. Try a fast start for a menu that should respond promptly and then settle."],
    whenNotToUse: ["When a dragged object should carry its release speed into the next movement, consider a spring that starts with that velocity."],
    anatomy: [
      {
        id: "time",
        label: "Time",
        role: "Normalize elapsed time to the duration of the relevant segment.",
      },
      {
        id: "progress",
        label: "Progress",
        role: "Map that time to an output value. A curve can move past its target before coming back.",
      },
      {
        id: "property",
        label: "Property",
        role: "Apply the progress to distance, opacity, or another changing value.",
      },
    ],
    confusedWith: [
      {
        slug: "spring-physics",
        difference: "A spring responds to displacement, velocity, and damping. An easing function maps a prescribed time interval to progress.",
      },
    ],
    manualCheck: "Pause at 150ms and compare the positions. Then change only the duration. Check the reduced-motion path without assuming the final event will fire.",
    vlintRules: [],
    cssPrimitives: ["transition-timing-function", "cubic-bezier()", "steps()"],
    agentPrompts: {
      vague: "Smooth out the entrance.",
      precise: "Move both markers 120px in 300ms. Give one linear timing and the other ease-out. Add a halfway pause so someone can compare distance with duration held constant.",
    },
    faq: [
      {
        q: "What do the four cubic-bezier numbers mean?",
        a: "They are the x and y coordinates of two control points. The x coordinates must lie between zero and one. The y coordinates can extend beyond that range, which can produce an overshoot.",
      },
      {
        q: "Why use steps()?",
        a: "Choose steps when the intermediate states are discrete, as in a sprite strip. Check which frame is visible at the boundaries of the interval.",
      },
    ],
    primaryKeyword: "css easing functions",
    specimenKind: "motion-easing",
    sources: [
      references["mdn-animation-timing-function"],
      references["mdn-css-easing-functions"],
      references["nng-animation-and-attention"],
    ],
  },
  {
    slug: "spring-physics",
    term: "Spring animation",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A spring animation moves a value toward a target using its current position and velocity. Release a sheet while pulling upward and it can keep moving in that direction as it settles.",
    whenToUse: ["Use a spring when the target can change during motion. Picking up a moving sheet again should feel continuous."],
    whenNotToUse: ["A timed fade may be enough for a hint. Use a prescribed duration when several events must finish together."],
    anatomy: [
      {
        id: "stiffness",
        label: "Stiffness",
        role: "Sets how strongly displacement pulls the value toward the target.",
      },
      {
        id: "damping",
        label: "Damping",
        role: "Opposes velocity. Less damping can let the value cross its target several times.",
      },
      {
        id: "initial-velocity",
        label: "Initial velocity",
        role: "Use the direction and speed at release in the units the animation library expects.",
      },
    ],
    confusedWith: [
      {
        slug: "easing-functions",
        difference: "A fixed easing curve specifies progress over time. A physical spring uses its state to determine the next movement.",
      },
      {
        slug: "interruptible-animation",
        difference: "An interruptible animation can also use a timed curve. A spring offers one way to preserve velocity.",
      },
    ],
    manualCheck: "Release twice from the same height, once slowly and once quickly. Reverse direction before settling. Inspect the first frame after each release for an unexpected jump.",
    vlintRules: [],
    agentPrompts: {
      vague: "Make this bounce.",
      precise: "Start the sheet at the point of release and preserve vertical velocity. Choose the destination separately. Increase damping until a second gesture can take over without a distracting rebound.",
    },
    faq: [
      {
        q: "Does critical damping rule out every overshoot?",
        a: "For the standard linear model released from rest it removes oscillation and reaches equilibrium without crossing. Sufficient velocity toward the target can carry the value across it. Try the fastest supported gesture.",
      },
      {
        q: "Can I copy constants between libraries?",
        a: "Check the model and units first. A physics configuration with mass, stiffness, and damping uses different inputs from an animation described by duration and bounce.",
      },
    ],
    primaryKeyword: "spring animation",
    specimenKind: "motion-spring",
    sources: [
      references["jetpack-compose-customizing-animations"],
      references["motion-configuring-transitions"],
      references["mdn-animation-reverse"],
      references["motion-usespring"],
    ],
  },
  {
    slug: "shared-element-transition",
    term: "Shared element transition",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A shared element transition connects the same item in two layouts. Open a photograph and the thumbnail appears to grow into the large image. The motion answers “Which photo did I open?”",
    whenToUse: ["Preserve the identity of a selected item as someone moves from a list to its details. The return path can also point back to the item."],
    whenNotToUse: ["Skip the effect when the two objects have different meanings, or when the old item disappeared while the reader was away."],
    anatomy: [
      {
        id: "identity",
        label: "Identity",
        role: "Use the item’s stable ID instead of its position in a sorted list.",
      },
      {
        id: "old-and-new-bounds",
        label: "Old and new bounds",
        role: "Match a single visible source to a single destination. Check both their crops.",
      },
      {
        id: "fallback",
        label: "Fallback",
        role: "Open the destination and manage focus even if the animation cannot run.",
      },
    ],
    confusedWith: [
      {
        slug: "view-transitions-api",
        difference: "The View Transition API is one browser mechanism for this effect. A library can also move a matching element between layouts.",
      },
      {
        slug: "flip-animation",
        difference: "FLIP describes a measurement and animation technique. A shared transition describes the visual continuity it can produce.",
      },
    ],
    manualCheck: "Open the third photo, change the sort order, then go back. Look for the same image rather than the third slot. Repeat after removing the photo from the list.",
    vlintRules: [],
    cssPrimitives: ["view-transition-name"],
    agentPrompts: {
      vague: "Zoom into a picture.",
      precise: "Connect the selected photo to its detail view by ID. Keep the same subject in frame. On Back, return focus to that thumbnail if it remains, and skip the zoom when motion is reduced.",
    },
    faq: [
      {
        q: "What if the item is outside the viewport on return?",
        a: "Bring the result back into view without a long flight across the screen. If the item cannot be found, restore focus to a useful list heading or nearby result.",
      },
    ],
    primaryKeyword: "shared element transition",
    specimenKind: "motion-shared",
    sources: [
      references["mdn-using-view-transitions"],
      references["mdn-view-transition-name"],
      references["motion-layout-animation"],
      references["chrome-developers-same-document-transitions"],
    ],
  },
  {
    slug: "view-transitions-api",
    term: "View Transition API",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "The View Transition API lets a browser animate between snapshots of two page states. For a same-document change, the browser captures the old state, runs your update, then captures the new state.",
    whenToUse: ["Use it when a change in layout is easier to follow with a moment of visual continuity, such as opening an album from a contact sheet."],
    whenNotToUse: ["If someone needs to steer the object at every moment of a drag, update its position from the input. A pair of snapshots serves a different purpose."],
    anatomy: [
      {
        id: "update",
        label: "Update",
        role: "Keep the state change in a function you can call with or without document.startViewTransition().",
      },
      {
        id: "names",
        label: "Names",
        role: "Give matching visible elements a common view-transition-name. Each name must be unique within a captured state.",
      },
      {
        id: "completion",
        label: "Completion",
        role: "Use the transition’s finished promise for work that depends on animation completion. Handle errors from the update itself.",
      },
    ],
    confusedWith: [
      {
        slug: "shared-element-transition",
        difference: "A shared element is one use of the API. The entire page can also transition as a unit.",
      },
      {
        slug: "layout-projection",
        difference: "Layout projection can move the rendered objects after measuring a layout change.",
      },
    ],
    manualCheck: "Use browser tools to pause the animation and inspect the old and new snapshots. Repeat with reduced motion. Verify that the destination heading receives focus exactly once in either case.",
    vlintRules: [],
    cssPrimitives: ["view-transition-name", "::view-transition-old(root)", "::view-transition-new(root)"],
    agentPrompts: {
      vague: "Add page transitions.",
      precise: "Put the album change in a single update function. Call it directly if the API is unavailable or reduced motion is active. Otherwise pass it to startViewTransition and wait for the new album markup inside the callback.",
    },
    faq: [
      {
        q: "Why did the page update without animating?",
        a: "Look for duplicate transition names among visible elements. A skipped transition can leave the DOM update intact. Inspect the ready promise and any browser diagnostics.",
      },
      {
        q: "Can the update be asynchronous?",
        a: "Yes. The browser waits for the callback’s promise before capturing the new view. Fetch slow data in advance where possible so the old picture does not linger.",
      },
    ],
    primaryKeyword: "view transitions api",
    specimenKind: "motion-shared",
    sources: [
      references["mdn-document-startviewtransition"],
      references["mdn-using-view-transitions"],
      references["mdn-view-transition-name"],
      references["mdn-viewtransition-ready"],
      references["mdn-viewtransition-finished"],
    ],
  },
  {
    slug: "stagger-animation",
    term: "Staggered animation",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A stagger starts related animations at different times. If three search results appear 40ms apart, the last begins 80ms after the first. With 100 results, the same spacing adds nearly four seconds.",
    whenToUse: ["Use a short sequence to explain an order, such as steps added to a timeline. Cap the total delay so a longer list remains usable."],
    whenNotToUse: ["When someone is actively typing, a fresh cascade on every keystroke can hide the result they need. Update changing results together."],
    anatomy: [
      { id: "duration", label: "Duration", role: "Time each item takes once it begins." },
      {
        id: "offset",
        label: "Offset",
        role: "Spacing between start times. With a fixed offset the last delay is the offset times the number of earlier items.",
      },
      {
        id: "limit",
        label: "Limit",
        role: "Bound the wait for late items or animate only the first group.",
      },
    ],
    confusedWith: [
      {
        slug: "easing-functions",
        difference: "Easing affects the movement inside one interval. A stagger determines when each interval starts.",
      },
      {
        slug: "prefers-reduced-motion",
        difference: "A reduced-motion path should remove unnecessary waits along with the movement.",
      },
    ],
    manualCheck: "Try one, five, and one hundred rows. Pause at 120ms and check that the last row has begun. Refresh the list halfway through and watch for waiting items that never appear.",
    vlintRules: [],
    cssPrimitives: ["animation-delay", "transition-delay"],
    agentPrompts: {
      vague: "Make the list cascade.",
      precise: "Fade the first five new timeline rows in 30ms apart and let later rows start with the fifth. Keep links usable immediately. Show everything at once when reduced motion is active.",
    },
    faq: [
      {
        q: "How long does the whole sequence take?",
        a: "With equal durations and no cap, add the last item’s delay to one item’s duration. Five 200ms animations starting 30ms apart finish in 320ms.",
      },
    ],
    primaryKeyword: "stagger animation",
    specimenKind: "motion-stagger",
    sources: [
      references["motion-stagger"],
      references["nng-animation-and-attention"],
      references["mdn-prefers-reduced-motion"],
    ],
  },
  {
    slug: "flip-animation",
    term: "FLIP animation in CSS and JavaScript",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "FLIP animates a layout change by measuring it twice. Move a card into its new slot, use a transform to make it appear back at its old position, then animate that transform away. The letters stand for First, Last, Invert, and Play.",
    whenToUse: ["Use it to keep track of an item as a list reorders or a panel changes size. Start with one rectangle that retains its identity."],
    whenNotToUse: ["When a small icon only needs to rotate, a CSS transition can express the entire effect without measuring layout."],
    anatomy: [
      {
        id: "first-and-last",
        label: "First and Last",
        role: "Read the original rectangle, apply the new layout, and read the final rectangle in the same coordinate system.",
      },
      {
        id: "invert",
        label: "Invert",
        role: "If the left edge went from 40px to 160px, translate the card by −120px relative to its final position.",
      },
      {
        id: "play",
        label: "Play",
        role: "Animate the offset to zero. The underlying layout is already in its final state.",
      },
    ],
    confusedWith: [
      {
        slug: "layout-projection",
        difference: "Layout projection can coordinate measurements for many related elements. FLIP is the four-step technique you can try on one card.",
      },
      {
        slug: "shared-element-transition",
        difference: "A shared element transition describes what appears to move between views. FLIP can produce that effect.",
      },
    ],
    manualCheck: "Move a row exactly 120px right and pause on the first frame. It should appear at the original x coordinate. Cancel the animation, then inspect the order with the keyboard.",
    vlintRules: [],
    cssPrimitives: ["transform-origin", "transform", "Element.animate()"],
    agentPrompts: {
      vague: "Animate the sort.",
      precise: "For the moved row, record getBoundingClientRect() before and after sorting. Animate from the old coordinates minus the new ones to zero using translation. Keep the new order if motion is disabled.",
    },
    faq: [
      {
        q: "What about a size change?",
        a: "With a top-left transform origin and nonzero final dimensions, divide the old width and height by their final values for the initial scale. Inspect text for distortion. A separate wrapper can carry the visual change.",
      },
      {
        q: "Why does the card jump when I scroll?",
        a: "getBoundingClientRect() reports viewport coordinates. If the page scrolls between measurements, the delta includes that scroll. Measure in the same frame or account for the change.",
      },
    ],
    primaryKeyword: "flip animation",
    specimenKind: "motion-shared",
    sources: [
      references["flip-by-paul-lewis"],
      references["mdn-getboundingclientrect"],
      references["mdn-element-animate"],
    ],
  },
  {
    slug: "prefers-reduced-motion",
    term: "Reduced motion in CSS",
    aka: ["prefers-reduced-motion"],
    discipline: "design",
    pillar: "motion",
    summary: "The prefers-reduced-motion media query tells a page that someone has requested less motion. An expanding map can open directly at its destination while keeping the selected place and the new zoom level.",
    whenToUse: ["Offer a quieter path for zooms, large movements, parallax, and repeating decoration. Apply the preference to JavaScript effects as well as CSS."],
    whenNotToUse: ["Keep meaningful state changes. A drawer must become visible and usable even when its entrance animation never runs."],
    anatomy: [
      {
        id: "default-state",
        label: "Default state",
        role: "Make the final layout and controls usable before adding an effect.",
      },
      {
        id: "css",
        label: "CSS",
        role: "Add optional travel inside prefers-reduced-motion: no-preference, or provide a reduced alternative.",
      },
      {
        id: "script",
        label: "Script",
        role: "Read matchMedia and handle preference changes for ongoing effects.",
      },
    ],
    confusedWith: [
      {
        slug: "skeleton-shimmer",
        difference: "Shimmer is one kind of motion a person may want to remove. The preference applies across many components.",
      },
      {
        slug: "exit-animation",
        difference: "An exit transition can be skipped. Cleanup and focus restoration must happen either way.",
      },
    ],
    manualCheck: "Change the preference before loading and again while the page is open. Start a transition, switch modes, and check that the selected control stays reachable and no animation loop keeps running.",
    vlintRules: [],
    cssPrimitives: ["@media (prefers-reduced-motion: reduce)", "matchMedia()"],
    agentPrompts: {
      vague: "Make animations accessible.",
      precise: "Open the detail pane at its destination under reduced motion. Remove the slide and stagger delay. Use the same path for focus and selection in both modes without waiting for transitionend.",
    },
    faq: [
      {
        q: "Does reduced motion mean every visual change must disappear?",
        a: "The preference asks for less motion. Preserve the information. A static state change may communicate the outcome on its own. Provide an independent stop control when ongoing movement requires one.",
      },
      {
        q: "Can I set every duration to zero?",
        a: "A blanket override can break code that waits for an animation event. Test each completion path with the animation entirely absent.",
      },
    ],
    primaryKeyword: "prefers reduced motion",
    specimenKind: "motion-reduced",
    sources: [
      references["mdn-prefers-reduced-motion"],
      references["wcag-2-3-3"],
      references["mdn-matchmedia"],
      references["wcag-2-2-2"],
    ],
  },
  {
    slug: "scroll-driven-animations",
    term: "Scroll-driven animation",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A scroll-driven animation uses a scroll position as its clock. A reading indicator might fill halfway when the article reaches half of its scroll range, whether you took a minute or an hour to get there.",
    whenToUse: ["Tie the effect to the thing that moves. A position marker can help readers locate themselves in a long document."],
    whenNotToUse: ["Keep explanatory text visible without requiring a scroll animation. A person following a deep link or using Find may arrive halfway through the page."],
    anatomy: [
      {
        id: "source",
        label: "Source",
        role: "Identify the scrolling box. A sidebar can scroll independently of the document.",
      },
      {
        id: "range",
        label: "Range",
        role: "A scroll timeline follows progress through the box. A view timeline follows the subject’s passage through a scrollport.",
      },
      {
        id: "output",
        label: "Output",
        role: "Map progress to a visual property, such as the horizontal scale of a bar.",
      },
    ],
    confusedWith: [
      {
        slug: "scroll-snap",
        difference: "Scroll snap influences where scrolling ends. A scroll-driven animation reflects the position during the journey.",
      },
      {
        slug: "prefers-reduced-motion",
        difference: "The reduced-motion version can use section headings or a static page position instead of moving scenery.",
      },
    ],
    manualCheck: "Scroll halfway and wait. The bar should stop. Scroll the navigation separately, then use a deep link into the article. Check a document with no overflow.",
    vlintRules: [],
    cssPrimitives: ["animation-timeline: scroll()", "animation-timeline: view()", "transform-origin"],
    agentPrompts: {
      vague: "Tie this animation to the page.",
      precise: "Fill a thin bar as the article scrolls, starting from its inline start edge. Keep the article readable without animation support. Leave out the effect when reduced motion is requested.",
    },
    faq: [
      {
        q: "Why does my animation run on time instead of scroll position?",
        a: "Inspect the computed animation-timeline on the animated element. The animation shorthand can reset it. Set the timeline after the shorthand and check whether the intended container actually scrolls.",
      },
    ],
    primaryKeyword: "css scroll driven animations",
    specimenKind: "motion-easing",
    sources: [
      references["mdn-scroll-driven-timelines"],
      references["mdn-animation-timeline"],
      references["mdn-prefers-reduced-motion"],
    ],
  },
  {
    slug: "interruptible-animation",
    term: "Interruptible animation",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "An interruptible animation can respond to another input before the first movement finishes. Press Expand, then Collapse halfway through. The panel should turn around from its current height.",
    whenToUse: ["Allow interruption on controls people can reverse quickly, such as expandable rows, side panels, and dismissible menus."],
    whenNotToUse: ["Prevent duplicate submissions at the operation itself. Making a loading animation impossible to interrupt provides no guarantee about requests already sent."],
    anatomy: [
      {
        id: "intent",
        label: "Intent",
        role: "Store the latest open or closed decision independently from the animated position.",
      },
      {
        id: "current-state",
        label: "Current state",
        role: "Reverse the running effect or start from the value being displayed.",
      },
      {
        id: "completion",
        label: "Completion",
        role: "Cancel obsolete cleanup and ignore a late completion that belongs to an earlier state.",
      },
    ],
    confusedWith: [
      {
        slug: "spring-physics",
        difference: "A spring can preserve velocity when interrupted. A timed animation can reverse at its current time.",
      },
      {
        slug: "exit-animation",
        difference: "An exit effect needs a policy for what happens if the item returns before removal.",
      },
    ],
    manualCheck: "Run open, close, open faster than the normal duration. Wait for every old timer to expire and inspect both the panel and the keyboard order. Repeat with motion disabled.",
    vlintRules: [],
    cssPrimitives: ["Animation.reverse()", "Animation.cancel()", "Animation.currentTime"],
    agentPrompts: {
      vague: "Stop the animation glitch.",
      precise: "Let a second click reverse the running panel animation without jumping to an endpoint. If the panel reopens, prevent the earlier completion handler from removing it. Keep aria-expanded in sync with the current decision.",
    },
    faq: [
      {
        q: "Why does cancelling an animation throw an error?",
        a: "Cancelling a running Web Animation can reject its current finished promise with AbortError. Handle the expected cancellation and let unrelated errors surface.",
      },
      {
        q: "Is reversing the same as starting over?",
        a: "Reversing changes the direction of a running animation. Restarting from the end can introduce a jump when the first run had only reached the middle.",
      },
    ],
    primaryKeyword: "interruptible animation",
    specimenKind: "motion-spring",
    sources: [
      references["mdn-animation-reverse"],
      references["mdn-animation-cancel"],
      references["mdn-animation-finished"],
    ],
  },
  {
    slug: "layout-projection",
    term: "Layout projection",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "Layout projection makes a box appear to move from its previous layout to its new one. A list can switch to a grid immediately while each item appears to travel to its own cell. Motion uses transforms to bridge the measured positions.",
    whenToUse: ["Use it when several elements change position together, especially across layout changes that are awkward to express as one interpolated CSS property."],
    whenNotToUse: ["If you know a single offset in advance, animate that offset directly. Avoid measuring a large list for a decoration on one row."],
    anatomy: [
      {
        id: "identity",
        label: "Identity",
        role: "Keep each item’s key attached to the item when the order changes.",
      },
      {
        id: "measurement",
        label: "Measurement",
        role: "Read where the item was and where layout places it after the change.",
      },
      {
        id: "projection",
        label: "Projection",
        role: "Apply the difference as a temporary transform. Check whether a parent’s scaling also distorts a child.",
      },
    ],
    confusedWith: [
      {
        slug: "flip-animation",
        difference: "FLIP gives a sequence for moving one item from an old measurement to a new one. A projection system can coordinate nested items and shared layout changes.",
      },
    ],
    manualCheck: "Use a tall photo followed by a wide one. Switch layouts halfway through a sort and inspect the labels for stretching. Compare the final keyboard order with the grid.",
    vlintRules: [],
    cssPrimitives: ["transform", "transform-origin"],
    agentPrompts: {
      vague: "Make the grid rearrange smoothly.",
      precise: "Keep photo IDs stable when switching from list to grid. Animate position changes while preserving the shape of the captions. Use the final grid directly when reduced motion is on.",
    },
    faq: [
      {
        q: "Why does the text stretch even when its font size stays the same?",
        a: "A transform on an ancestor scales the painted text too. Try projecting position alone or separating the changing frame from the contents that need to keep their proportions.",
      },
    ],
    primaryKeyword: "layout projection",
    specimenKind: "motion-shared",
    sources: [
      references["motion-layout-animation"],
      references["flip-by-paul-lewis"],
      references["mdn-transform"],
    ],
  },
  {
    slug: "kinetic-feedback",
    term: "Kinetic feedback",
    aka: ["Press feedback"],
    discipline: "design",
    pillar: "motion",
    summary: "Kinetic feedback uses movement to acknowledge an input. A button can depress while a pointer is down and return to rest when released. That movement confirms contact. It says nothing about whether a server accepted the action.",
    whenToUse: ["Help someone feel the connection between a gesture and the item it affects. Keep the response close in time and space to the input."],
    whenNotToUse: ["Avoid moving the only target under the pointer. Use a stable hit area and animate a child inside it. Keep the success message tied to the completed operation."],
    anatomy: [
      { id: "contact", label: "Contact", role: "Show which object received the press." },
      {
        id: "response",
        label: "Response",
        role: "Move or scale the inner artwork while the control keeps its dimensions.",
      },
      {
        id: "cancellation",
        label: "Cancellation",
        role: "Restore the resting appearance after a cancelled pointer sequence, an outside release, or a lost gesture.",
      },
    ],
    confusedWith: [
      {
        slug: "microinteractions",
        difference: "A microinteraction includes the whole exchange from input to result. Movement is one channel for immediate feedback.",
      },
      {
        slug: "hit-slop",
        difference: "A larger hit area changes where a press begins. Feedback shows which control received it.",
      },
    ],
    manualCheck: "Press, move off the button, and release. Watch for a stuck pressed style or an action after cancellation. Activate once with the keyboard and check for a single request.",
    vlintRules: [],
    cssPrimitives: ["transform", ":active"],
    agentPrompts: {
      vague: "Make the button feel physical.",
      precise: "Give the inner icon a short press effect. Trigger the action on activation and clear the effect on a cancelled gesture. Keep keyboard focus visible and use a color change for reduced motion.",
    },
    faq: [
      {
        q: "Should a press animation wait for the network?",
        a: "Acknowledge the input promptly. Show a pending state during the request and a distinct result when the response arrives.",
      },
    ],
    primaryKeyword: "gesture animation",
    specimenKind: "motion-spring",
    sources: [references["motion-gesture-animations"], references["wcag-2-5-2"], references["wcag-2-3-3"]],
  },
  {
    slug: "skeleton-shimmer",
    term: "Skeleton shimmer",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A skeleton shimmer is a moving highlight on a loading placeholder. The pale band sweeping across an empty album cover signals activity. Its position says nothing about bytes received.",
    whenToUse: ["Consider it when a short wait could make a static placeholder look like the final image. Keep the loading status available while the picture is missing."],
    whenNotToUse: ["Use static placeholders for reduced motion. For a long wait, explain the operation and provide an escape or retry path."],
    anatomy: [
      {
        id: "base",
        label: "Base",
        role: "Reserve the final image area even before the highlight begins.",
      },
      {
        id: "sweep",
        label: "Sweep",
        role: "Move a narrow highlight across the base. Keep it separate from text and controls.",
      },
      {
        id: "stop",
        label: "Stop",
        role: "Stop the movement on success, empty results, and errors. Limit the duration of an unattended loop.",
      },
    ],
    confusedWith: [
      {
        slug: "skeleton-loader",
        difference: "A skeleton can reserve space while remaining entirely static. Shimmer adds a moving highlight.",
      },
      {
        slug: "progress-bar",
        difference: "A bar can report measurable completion. Shimmer repeats regardless of how much work remains.",
      },
    ],
    manualCheck: "Throttle image loading and disable the network after the first sweep. Verify the status eventually changes and no repeating effect survives the error.",
    vlintRules: [],
    cssPrimitives: ["linear-gradient()", "transform", "prefers-reduced-motion"],
    agentPrompts: {
      vague: "Make loading look alive.",
      precise: "Reserve the cover size, add one soft sweep, and leave a static placeholder until the request resolves. Skip the sweep under reduced motion. Replace a failed image with Retry.",
    },
    faq: [
      {
        q: "Can I animate the background position?",
        a: "You can. Check paint activity on the actual list. Compare it with moving a separate highlight using a transform, and keep the simpler version if the cost is acceptable.",
      },
    ],
    primaryKeyword: "css skeleton loader",
    specimenKind: "skeleton",
    sources: [
      references["nng-skeleton-screens"],
      references["wcag-2-2-2"],
      references["mdn-prefers-reduced-motion"],
      references["web-dev-animation-performance"],
    ],
  },
  {
    slug: "drag-detents",
    term: "Drag detents",
    aka: ["Snap points"],
    discipline: "design",
    pillar: "motion",
    summary: "A detent is a position where a draggable control can settle. A map sheet can rest at a small preview, half height, or a full list while moving freely between those points during a drag.",
    whenToUse: ["Offer stops that expose a useful amount of information. A preview can show the next departure and the middle position can show several stops."],
    whenNotToUse: ["Avoid fixed fractions that cut off a label or an essential action. If people need any height, a freely adjustable divider may fit better."],
    anatomy: [
      { id: "stops", label: "Stops", role: "Calculate useful heights from content and available room." },
      {
        id: "release-rule",
        label: "Release rule",
        role: "Choose a destination using distance, direction, and any velocity threshold you support.",
      },
      {
        id: "alternative",
        label: "Alternative",
        role: "Give each position an equivalent button or another single-pointer action without dragging.",
      },
    ],
    confusedWith: [
      {
        slug: "bottom-sheet",
        difference: "A bottom sheet is the container. Detents are the places it can settle.",
      },
      {
        slug: "spring-physics",
        difference: "The detent selects a target. A spring can carry the sheet there after release.",
      },
    ],
    manualCheck: "Drag to either side of each midpoint. Lift slowly, flick, and cancel midway. Reach the same three stops with a single tap each. Check the list’s own scrolling at the top stop.",
    vlintRules: [],
    cssPrimitives: ["touch-action", "setPointerCapture()"],
    agentPrompts: {
      vague: "Make the sheet snap.",
      precise: "Offer Preview, Timetable, and Full list. A slow release settles at the closest position. Let buttons reach all three without dragging. Recalculate positions after rotation and preserve the selected state.",
    },
    faq: [
      {
        q: "How should a sheet respond to an interrupted drag?",
        a: "Specify what cancellation means. Returning to the previous detent is predictable if no choice was committed. Release pointer capture and restore the control state before the next gesture.",
      },
    ],
    primaryKeyword: "bottom sheet snap points",
    specimenKind: "motion-spring",
    sources: [
      references["jetpack-compose-bottom-sheets"],
      references["motion-drag-gestures"],
      references["wcag-2-5-7"],
      references["mdn-setpointercapture"],
    ],
  },
  {
    slug: "exit-animation",
    term: "Exit animation",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "An exit animation keeps a visual trace of an item briefly after dismissal. Delete a row and it can fade away while the rows below move up. Keyboard users need a valid next focus target as soon as the row stops being available.",
    whenToUse: ["Help someone see what changed after removing an item or closing a panel. Separate the visual effect from the operation that caused it."],
    whenNotToUse: ["Avoid making navigation, cancellation, or a data update depend on the final frame. Motion can be interrupted or skipped entirely."],
    anatomy: [
      {
        id: "decision",
        label: "Decision",
        role: "Determine when the item stops accepting input and where focus goes.",
      },
      {
        id: "visual-lifetime",
        label: "Visual lifetime",
        role: "Keep only the appearance needed for the effect, without a second focusable copy.",
      },
      {
        id: "cleanup",
        label: "Cleanup",
        role: "Remove the departing element after completion or cancellation. Support an immediate path.",
      },
    ],
    confusedWith: [
      {
        slug: "interruptible-animation",
        difference: "Interruption handles a second request during an animation. Exit handling also determines when to remove something from the document.",
      },
    ],
    manualCheck: "Delete the first and last rows from the keyboard. Tab during the fade. Trigger Undo before the fade ends and check that the restored row survives cleanup.",
    vlintRules: [],
    cssPrimitives: ["transition-behavior: allow-discrete", "opacity"],
    agentPrompts: {
      vague: "Fade it away when deleted.",
      precise: "After removal, focus the next row or the list heading if it was the last row. Fade the departing copy without leaving an active Delete button. Remove the copy immediately under reduced motion.",
    },
    faq: [
      {
        q: "Why does a row vanish before the transition starts?",
        a: "Removing its DOM node removes the box the browser would animate. Keep a visual copy for the transition or use an API that captures the old view before the update.",
      },
    ],
    primaryKeyword: "css exit animation",
    specimenKind: "motion-easing",
    sources: [
      references["motion-animatepresence"],
      references["mdn-transition-behavior"],
      references["mdn-animation-finished"],
      references["w3c-css-view-transitions-level-1"],
    ],
  },
  {
    slug: "compositor-properties",
    term: "Compositor animations",
    aka: [],
    discipline: "design",
    pillar: "motion",
    summary: "A compositor animation can move or fade pixels the browser has already painted. Sliding a badge with a transform may reuse its image across frames. Changing a layout dimension can also move neighboring content and require fresh paint.",
    whenToUse: ["Try transform or opacity for movement or fading when the layout can stay put. Record a performance trace to see what the browser actually did."],
    whenNotToUse: ["If a panel has to make room for its neighbors, a translation alone can leave the old space behind. Choose the correct layout first and measure the expensive part."],
    anatomy: [
      { id: "layout", label: "Layout", role: "The browser determines the sizes and positions of boxes." },
      {
        id: "paint",
        label: "Paint",
        role: "It prepares the pixels for those boxes. Changing a shadow or a background can require new paint.",
      },
      {
        id: "composition",
        label: "Composition",
        role: "The compositor assembles layers for a frame. Large layers also take memory.",
      },
    ],
    confusedWith: [
      {
        slug: "layout-projection",
        difference: "Layout projection can use transforms to bridge layouts. Compositing describes how the browser renders the frames.",
      },
      {
        slug: "skeleton-shimmer",
        difference: "A shimmer may use either a moving layer or a repeatedly painted gradient.",
      },
    ],
    manualCheck: "Record three runs after warm-up. Turn on paint flashing, repeat with several panels, and compare memory use. Check the first frame separately for setup work.",
    vlintRules: [],
    cssPrimitives: ["transform", "opacity", "will-change"],
    agentPrompts: {
      vague: "Put this animation on the GPU.",
      precise: "Record the panel opening on a representative phone. Compare animating left with translating a wrapper over the same distance. Keep the same duration and report layout, paint, and missed frames.",
    },
    faq: [
      {
        q: "Does will-change guarantee a faster animation?",
        a: "It is a hint. Extra layers can cost memory and the hint can affect stacking. Use it for a measured problem, give the browser time to prepare, and remove it when the need passes.",
      },
    ],
    primaryKeyword: "css animation performance",
    specimenKind: "motion-easing",
    sources: [
      references["web-dev-animation-performance"],
      references["web-dev-why-are-some-animations-slow"],
      references["mdn-will-change"],
    ],
  },
];
