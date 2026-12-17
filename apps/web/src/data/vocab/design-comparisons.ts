// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabComparison } from "@vaportown/contracts";

export const DESIGN_COMPARISONS: readonly VocabComparison[] = [
  {
    slug: "popover-vs-tooltip",
    leftSlug: "popover",
    rightSlug: "tooltip",
    discipline: "design",
    title: "Popover vs. tooltip",
    summary: "A tooltip can explain what a filter icon does. Add a Reset button and the reader needs a way to enter the panel, reach Reset, and get back. A popover gives those controls somewhere to live.",
    decisionRule: "Keep essential instructions visible. For an optional hint, use a tooltip. Give a panel with actions a button that opens it.",
    tryExamples: "Open Filter (0) and Tab to Status. Then focus the other Filter button. Can you move focus into the hint?",
    manualCheck: "Open the panel from the keyboard, reach Reset, and press Escape. For the tooltip, move the pointer from the control onto the hint and dismiss it without moving focus.",
    matrix: [
      {
        criterion: "What opens it",
        left: "In this example, pressing Filter",
        right: "Focusing the control or hovering over it",
      },
      {
        criterion: "Where focus goes",
        left: "Into the panel when its contents need immediate input, or there on the next Tab",
        right: "It stays on the control",
      },
      {
        criterion: "What goes inside",
        left: "A field, a link, or several actions",
        right: "A short description with no interactive children",
      },
      {
        criterion: "When space runs out",
        left: "Reposition the panel or give its contents room to scroll",
        right: "Shorten the hint and keep it readable at zoom",
      },
    ],
    faq: [
      {
        q: "Does a popover have to trap focus?",
        a: "No. A nonmodal popover can leave the rest of the page usable. If the user has to resolve a decision before continuing, consider a modal dialog.",
      },
      {
        q: "Can a tooltip be the only label for an icon?",
        a: "Give the button an accessible name of its own. A visible label helps people using touch who may never trigger the hint. Use the tooltip for additional information.",
      },
    ],
    agentPrompt: {
      vague: "Add a little popup to Filter.",
      precise: "Open a popover from Filter. Include a status field and Reset. Let Tab reach both controls and Escape return to Filter. Show the applied filter count on the closed button.",
    },
    primaryKeyword: "tooltip vs popover",
  },
  {
    slug: "modal-vs-drawer",
    leftSlug: "modal-dialog",
    rightSlug: "drawer",
    discipline: "design",
    title: "Modal dialog vs. drawer",
    summary: "You want to edit a customer’s address while reading an invoice. A drawer can leave the invoice available. A modal dialog makes the rest of the app unavailable until you close it. A drawer can be modal too.",
    decisionRule: "Decide whether people need to use the page behind the editor. Then choose where the editor opens.",
    tryExamples: "Open Discard draft and try to edit the trip notes. Press Escape. Open ticket.pdf and try to select map.svg. Narrow the window and try again.",
    manualCheck: "Use the keyboard to copy the invoice number into the wide editor. Narrow the window mid-edit. Verify that the text survives and Tab stays inside the modal until dismissal.",
    matrix: [
      {
        criterion: "What the name tells you",
        left: "Which part of the page accepts input",
        right: "Which edge the panel occupies",
      },
      {
        criterion: "Invoice example",
        left: "Confirm replacing a saved address",
        right: "Compare the address with the original invoice",
      },
      {
        criterion: "Keyboard behavior",
        left: "Place focus inside, contain it, and return it to a useful location on close",
        right: "For a persistent panel, provide a path back to the invoice",
      },
      {
        criterion: "Space",
        left: "Keep the title and actions reachable when the form scrolls",
        right: "Try long addresses with only part of the width available",
      },
    ],
    faq: [
      {
        q: "Can an overlay make a drawer modal?",
        a: "A dim backdrop changes how it looks. A modal drawer also blocks interaction outside and handles focus. A native dialog opened with showModal() supplies much of that behavior.",
      },
      {
        q: "What if the editor takes over the whole screen?",
        a: "A separate page can give a long form its own URL, history, and space for validation. Test Back and recovery of unsaved changes.",
      },
    ],
    agentPrompt: {
      vague: "Put the address form in a modal on the right.",
      precise: "On wide screens, open a side panel so I can select the invoice number while editing. On a phone, use a labeled modal drawer with Close and Save. Keep an unsaved address if the viewport changes.",
    },
    primaryKeyword: "modal vs drawer",
  },
  {
    slug: "modal-vs-bottom-sheet",
    leftSlug: "modal-dialog",
    rightSlug: "bottom-sheet",
    discipline: "design",
    title: "Modal dialog vs. bottom sheet",
    summary: "After tapping Share, a phone user might pick a destination from a panel at the bottom. That panel is a bottom sheet. If it prevents interaction with the document until dismissal, it also behaves as a modal dialog.",
    decisionRule: "Choose the sheet for a compact set of mobile choices. For a decision that must block the page, specify modal behavior regardless of position.",
    tryExamples: "Choose Discard draft and then Keep editing. Expand the bus times, then collapse them. What stays visible while you make each decision?",
    manualCheck: "Open Share with the software keyboard visible. Reach the last destination, dismiss without dragging, and verify that the document is unchanged.",
    matrix: [
      {
        criterion: "Purpose",
        left: "Resolve a decision while the page behind it is unavailable",
        right: "Bring a short list or a detail panel up from the lower edge",
      },
      {
        criterion: "Background",
        left: "Inert while the modal is open",
        right: "Can stay active in a persistent sheet, as on a map",
      },
      {
        criterion: "Dismissal",
        left: "Provide a visible way out and support Escape",
        right: "A swipe can supplement a visible close control",
      },
      {
        criterion: "Height",
        left: "Let long content scroll without hiding actions",
        right: "Account for browser controls, safe areas, and the keyboard",
      },
    ],
    faq: [
      {
        q: "Can the map move while a sheet is open?",
        a: "Yes, if the sheet is persistent and nonmodal. Keep the selected place visible as the sheet expands. Offer a way to move between the map and the details.",
      },
      {
        q: "Should tapping outside confirm a choice?",
        a: "A tap outside can dismiss a transient picker. Sending a document needs its own deliberate action. Tell the user what happens to a selection on dismissal.",
      },
    ],
    agentPrompt: {
      vague: "Use a modal for sharing on mobile.",
      precise: "Open Share as a modal bottom sheet on phones. Show the document title, recipients, and a Close button. Escape and Close must dismiss it without sending anything.",
    },
    primaryKeyword: "modal vs bottom sheet",
  },
  {
    slug: "drawer-vs-bottom-sheet",
    leftSlug: "drawer",
    rightSlug: "bottom-sheet",
    discipline: "design",
    title: "Drawer vs. bottom sheet",
    summary: "On a tablet, a list of folders can stay beside a document. On a phone, a sheet can offer Move, Copy, and Share while leaving the document title visible. Both patterns can place the same commands in reach.",
    decisionRule: "Reserve a side edge for a companion view that needs height. Use the lower edge for a short choice when horizontal space is scarce.",
    tryExamples: "Open map.svg and find its file size. Close it. Expand the bus times and find the next departure after 08:25. Which part of the map stays in view?",
    manualCheck: "Select a nested folder, rotate the device, and confirm the same folder remains selected. Open the last item with the keyboard.",
    matrix: [
      {
        criterion: "Typical contents",
        left: "A folder tree or inspector",
        right: "A short list of destinations or actions",
      },
      {
        criterion: "Space consumed",
        left: "Width next to the main view",
        right: "Height above the lower edge",
      },
      {
        criterion: "Main risk",
        left: "The remaining document becomes too narrow",
        right: "The keyboard covers the selected destination",
      },
      {
        criterion: "Alternative",
        left: "Give an extensive inspector its own page",
        right: "Use an inline action row for two frequent commands",
      },
    ],
    faq: [
      {
        q: "Do both panels block the rest of the app?",
        a: "Either can be modal. Make that decision separately and test what receives a tap and where Tab goes.",
      },
      {
        q: "What if the list is hundreds of folders long?",
        a: "Add search and show the path to the current folder. A full-screen picker can leave more room for results than either panel.",
      },
    ],
    agentPrompt: {
      vague: "Make the file panel responsive.",
      precise: "Keep folders beside the selected document on wide screens. On a phone, put the Move destinations in a bottom sheet. Keep the selected folder and provide Cancel without a swipe.",
    },
    primaryKeyword: "drawer vs bottom sheet",
  },
  {
    slug: "badge-vs-chip",
    leftSlug: "badge",
    rightSlug: "chip",
    discipline: "design",
    title: "Badge vs. chip",
    summary: "The number 12 beside Inbox tells you how many messages are unread. A pill labeled Unread above the results can limit what you see. The first is a badge. The second is a filter chip.",
    decisionRule: "Use a badge to annotate something. Use an interactive chip when the label itself represents a choice the reader can change.",
    tryExamples: "Set the unread count to 1, then to 107. Compare the badge with the total below it. Remove Owner Lee from the query and check which number changes.",
    manualCheck: "Tab through Inbox and the filter. Check that the count is announced once, toggling the filter changes the results, and clearing it restores the list.",
    matrix: [
      {
        criterion: "Question answered",
        left: "How many messages are waiting?",
        right: "Which messages am I looking at?",
      },
      {
        criterion: "Action",
        left: "The Inbox link opens the mailbox",
        right: "The chip toggles a filter",
      },
      {
        criterion: "Focus",
        left: "A count can be part of the link’s name or description",
        right: "A toggle needs its own focus stop and state",
      },
      {
        criterion: "At zero",
        left: "Decide whether 0 is useful or the count should disappear",
        right: "Keep a selected filter reachable even when no messages match",
      },
    ],
    faq: [
      {
        q: "Should a badge be clickable?",
        a: "A badge inside a link can share its action. If pressing the number should do something different, give that action its own named control.",
      },
      {
        q: "Can the badge say 99+?",
        a: "Yes, when an approximate count is enough. Provide the full count somewhere people can find it if it affects a decision.",
      },
    ],
    agentPrompt: {
      vague: "Make the unread count a pill.",
      precise: "Show the unread count beside Inbox. Add a separate Unread filter chip above the list. Expose its pressed state and leave the count unchanged when someone filters the list.",
    },
    primaryKeyword: "badge vs chip",
  },
  {
    slug: "chip-vs-tag",
    leftSlug: "chip",
    rightSlug: "tag",
    discipline: "design",
    title: "Chip vs. tag",
    summary: "A tag such as Finance classifies a document. A chip is a compact way to display or change a value. The same Finance tag can appear as a removable chip while editing and a link when reading.",
    decisionRule: "Name the underlying category first. Then decide whether the page needs a label, a link, a filter, or a removable choice.",
    tryExamples: "Remove the Type Bug filter and check how many filters remain. Choose Accessibility in the release notes. Which action changed the query?",
    manualCheck: "Remove the middle category with the keyboard. Verify that focus lands on a nearby control and opening the public category link leaves the document unchanged.",
    matrix: [
      {
        criterion: "Meaning",
        left: "A compact value or action in a control",
        right: "A category attached to an item",
      },
      {
        criterion: "Typical action",
        left: "Remove a recipient or toggle a filter",
        right: "Read the category or follow its archive",
      },
      {
        criterion: "Accessible name",
        left: "Remove Finance, if removal is the action",
        right: "Finance, if it opens the category page",
      },
      {
        criterion: "Long text",
        left: "Keep the removal control visible",
        right: "Wrap the list and preserve the complete category",
      },
    ],
    faq: [
      {
        q: "Can a tag be a button?",
        a: "Yes. For an in-place filter, use a button with a discernible state. Use a link for a destination someone could bookmark.",
      },
      {
        q: "Can one chip support two actions?",
        a: "Give each action its own control. A link and a neighboring Remove button can share a group. Nesting the button inside the link makes activation ambiguous.",
      },
    ],
    agentPrompt: {
      vague: "Turn each label into a clickable tag.",
      precise: "In the editor, give each category a Remove button named for that category. On the published page, link each category to its archive. Keep both views usable with long names.",
    },
    primaryKeyword: "chip vs tag",
  },
  {
    slug: "tabs-vs-segmented-control",
    leftSlug: "tabs",
    rightSlug: "segmented-control",
    discipline: "design",
    title: "Tabs vs. segmented control",
    summary: "A report can have Overview, Errors, and History panels. Within History, a Day or Week choice changes the time interval on one chart. Tabs suit the panels. A segmented control suits the interval.",
    decisionRule: "Use tabs when each label owns a panel. For one value from a few alternatives, start with a radio group styled as segments.",
    tryExamples: "Focus Files and press Right. Wait before pressing Enter. Then focus Week and press Right. Which control changes its content as soon as focus moves?",
    manualCheck: "Choose Week, visit Overview, then return to History. Check the retained interval. With a keyboard, move through each group and confirm that the selected item matches the visible content.",
    matrix: [
      { criterion: "What changes", left: "The panel in view", right: "A setting on the current view" },
      {
        criterion: "Semantics",
        left: "A tab list, its tabs, and the associated panels",
        right: "Radios for one choice or toggle buttons for independent choices",
      },
      {
        criterion: "Arrow keys",
        left: "Move between tabs. Activation can wait for Enter or Space.",
        right: "In a standard radio group, move and select within the group.",
      },
      {
        criterion: "When a choice is slow",
        left: "Use manual activation if opening a panel takes time",
        right: "Keep the selected interval visible while the chart reloads",
      },
    ],
    faq: [
      {
        q: "Does a rounded track make a group a tab list?",
        a: "No. Inspect what changes when someone presses an option. Sorting a list is a setting even when the buttons resemble browser tabs.",
      },
      {
        q: "What about page navigation?",
        a: "Give each destination a link. Use aria-current on the active page and let readers open a destination in another tab.",
      },
    ],
    agentPrompt: {
      vague: "Add tabs to switch the chart.",
      precise: "Use tabs for Overview, Errors, and History. In History, use a labeled radio group for Day and Week. Changing the interval must preserve the selected report and date.",
    },
    primaryKeyword: "tabs vs segmented control",
  },
  {
    slug: "checkbox-vs-switch-toggle",
    leftSlug: "checkbox",
    rightSlug: "switch-toggle",
    discipline: "design",
    title: "Checkbox vs. switch",
    summary: "In an email settings screen, Receive a daily digest might take effect on the next Save or as soon as the user changes it. Both controls can express a binary value. A switch often creates an expectation of immediate change.",
    decisionRule: "Use checkboxes for a group of choices or a partially selected set. Use a switch for a two-state setting when its on or off state is easy to verify.",
    tryExamples: "Select Security updates and inspect Select all. Choose Show selection. In the switch example, select Reject the save and try Email reminders. Which value does the server keep?",
    manualCheck: "Select one of three topics, inspect Select all, and press Space on it. Disconnect while changing the switch and verify that the displayed state agrees with the server after reconnecting.",
    matrix: [
      { criterion: "State", left: "Checked, unchecked, or mixed for an aggregate", right: "On or off" },
      {
        criterion: "Typical timing",
        left: "Often submitted with the rest of a form",
        right: "Often applied immediately",
      },
      {
        criterion: "Label",
        left: "Identify the choice or group being selected",
        right: "Keep a stable name such as Pause delivery",
      },
      {
        criterion: "Keyboard",
        left: "Space changes the focused checkbox",
        right: "Space changes the focused switch",
      },
    ],
    faq: [
      {
        q: "Does a switch save automatically?",
        a: "The application decides when to save. A switch supplies a state and an interaction. Explain any delay and report failures beside the control.",
      },
      {
        q: "Can a switch show a mixed value?",
        a: "The ARIA switch role has two states. Use a mixed checkbox to represent some selected children and decide what the next press will select.",
      },
    ],
    agentPrompt: {
      vague: "Add a toggle for everything.",
      precise: "Use checkboxes to choose digest topics and save them together. Give Pause delivery a switch that applies immediately. If the save fails, restore its previous state and explain how to retry.",
    },
    primaryKeyword: "checkbox vs switch",
  },
  {
    slug: "alert-banner-vs-toast-notification",
    leftSlug: "alert-banner",
    rightSlug: "toast-notification",
    discipline: "design",
    title: "Alert banner vs. toast notification",
    summary: "An export has finished. A report failed to save. Both events deserve feedback, but losing the second message could cost someone an afternoon of work.",
    decisionRule: "Keep an unresolved problem visible near the affected work. Use a brief toast when people can recover the information somewhere else.",
    tryExamples: "Choose Reconnect and retry one upload. Watch the remaining count. In the second example, select Simulate denial and try Copy link. How can you finish each job?",
    manualCheck: "Trigger a failure, continue typing, and return after a minute. Verify the message and draft remain. Retry and check that the success announcement occurs once.",
    matrix: [
      {
        criterion: "Lifetime",
        left: "Keep the message while action or context is needed",
        right: "Usually brief, with the result available elsewhere",
      },
      {
        criterion: "Placement",
        left: "By the affected form or at the top of a shared area",
        right: "Near an edge, away from controls people are using",
      },
      {
        criterion: "Action",
        left: "Retry, correct a field, or read details",
        right: "A shortcut to a result that is also reachable elsewhere",
      },
      {
        criterion: "Announcement",
        left: "Choose urgency from the consequence",
        right: "A routine completion can use a polite status",
      },
    ],
    faq: [
      {
        q: "Does a banner need role=alert?",
        a: "Use an assertive alert for urgent changes that merit interrupting the reader. A static notice present at page load can use a heading and ordinary text.",
      },
      {
        q: "Can a toast offer Undo?",
        a: "Keep recovery available long enough for people who need more time. A trash view or a persistent history can provide another route to restore the item.",
      },
    ],
    agentPrompt: {
      vague: "Show a toast after every save.",
      precise: "Announce successful saves quietly. If saving fails, keep the draft and show a persistent message with Retry above the editor. Clear it after the next confirmed save.",
    },
    primaryKeyword: "toast vs alert",
  },
  {
    slug: "dropdown-menu-vs-combobox",
    leftSlug: "dropdown-menu",
    rightSlug: "combobox",
    discipline: "design",
    title: "Dropdown menu vs. combobox",
    summary: "In a project picker, typing “pay” might narrow a list to Payments and Payroll. In the project’s actions menu, typing P might move focus to Print. One interaction edits a value. The other finds a command.",
    decisionRule: "For a short list of form values, try a native select. Use a combobox for a value with a popup, especially when typing should filter suggestions. Use a menu button to expose actions.",
    tryExamples: "Open More actions on Invoice 42 and choose Duplicate. In Airport, type Port, press Down twice, and press Escape. Submit the form. Repeat with Enter. Which airport code did each attempt send?",
    manualCheck: "Type pay, move to Payroll, and press Escape. Check the saved project. Repeat with Enter and verify the submitted value. Open Actions and confirm it acts on the chosen project.",
    matrix: [
      {
        criterion: "What the user leaves with",
        left: "An action taken or another menu opened",
        right: "A value for a field",
      },
      {
        criterion: "Typing",
        left: "Can move focus by matching the start of a command",
        right: "Can edit text and filter options in an editable combobox",
      },
      {
        criterion: "Keyboard path",
        left: "Activate the button and move between items with arrow keys",
        right: "For a listbox popup, keep focus on the input and identify the active suggestion",
      },
      {
        criterion: "Failure to catch",
        left: "A button opens a list that keyboard users cannot enter",
        right: "After Enter, the form submits a different project from the one you accepted",
      },
    ],
    faq: [
      {
        q: "Does a combobox always accept typing?",
        a: "No. A select-only combobox chooses from available values. A native select often covers that case with less custom keyboard code.",
      },
      {
        q: "Can a menu contain checkmarks?",
        a: "Yes. A menu can include checked commands such as Show grid. If the primary purpose is completing a form field, start with a form control.",
      },
    ],
    agentPrompt: {
      vague: "Put projects and project actions in a dropdown.",
      precise: "Use an editable combobox labeled Project. Filter options as I type. Escape closes the list without committing a different project. Put Rename and Archive in a separate Actions menu.",
    },
    primaryKeyword: "dropdown vs combobox",
  },
  {
    slug: "sticky-vs-fixed-positioning",
    leftSlug: "sticky-positioning",
    rightSlug: "fixed-positioning",
    discipline: "design",
    title: "Sticky vs. fixed positioning",
    summary: "An invoice table needs its column headings while you read the rows. After the table ends, those headings get in the way. A call control, by contrast, may need to stay in reach as you move between sections.",
    decisionRule: "Choose sticky for a control that belongs to one scrolling section. Choose fixed for a persistent overlay and budget space for what it can cover.",
    tryExamples: "Scroll from May to June. Watch the month name change at the top. Then scroll the address fields to Notes. Which edge does Save follow?",
    manualCheck: "Scroll the page, then the table, then tab to the final link at 200% zoom. Check which element scrolls and whether you can see and activate the link.",
    matrix: [
      {
        criterion: "Space in the layout",
        left: "Keeps its original space",
        right: "Removed from normal flow",
      },
      {
        criterion: "Reference",
        left: "The nearest scrollport, constrained by the containing block",
        right: "Often the viewport. A transformed ancestor can establish the containing block.",
      },
      {
        criterion: "When it moves",
        left: "After reaching a specified inset such as top",
        right: "It stays at its specified position within its containing block",
      },
      {
        criterion: "A common surprise",
        left: "An ancestor with overflow changes which box the element follows",
        right: "The last button scrolls underneath the overlay",
      },
    ],
    faq: [
      {
        q: "Why is my sticky heading scrolling away?",
        a: "Set an inset on the scrolling axis. Inspect the ancestors for a scrolling mechanism and check that the containing block gives the heading somewhere to travel.",
      },
      {
        q: "Will a larger z-index fix a covered link?",
        a: "It may change which item paints on top. Leave layout space for the bar and check scroll padding or scroll margin so keyboard navigation can reveal the link.",
      },
    ],
    agentPrompt: {
      vague: "Make the header float.",
      precise: "Keep invoice headings at the top while the rows scroll. Release them at the end of the table. Keep the call button in the viewport without hiding the last invoice or any keyboard focus ring.",
    },
    primaryKeyword: "sticky vs fixed",
  },
  {
    slug: "bento-grid-vs-masonry-layout",
    leftSlug: "bento-grid",
    rightSlug: "masonry-layout",
    discipline: "design",
    title: "Bento grid vs. masonry layout",
    summary: "A dashboard with one large report and four small counters benefits from deliberate spans. A gallery of photos with different heights can save space by placing the next image in a shorter column.",
    decisionRule: "Plan rows and spans when position communicates priority. Use masonry when the items stand on their own and variable heights would leave distracting gaps.",
    tryExamples: "Select Ten-digit order count, then shrink tile 2 in the other layout. Watch which cards move and Tab through them in order.",
    manualCheck: "Number the cards in source order, navigate by Tab, and resize. Check how far the eye has to travel between consecutive links when a tall title wraps.",
    matrix: [
      {
        criterion: "Organizing idea",
        left: "A shared grid with selected items spanning tracks",
        right: "Available space in columns of different heights",
      },
      {
        criterion: "Good input",
        left: "A few items with known priorities",
        right: "A stream of independent items with varied heights",
      },
      {
        criterion: "Content change",
        left: "A large title can enlarge a whole row",
        right: "Late image dimensions can move later items between columns",
      },
      {
        criterion: "Fallback",
        left: "One column in reading order",
        right: "A regular grid that tolerates empty space",
      },
    ],
    faq: [
      {
        q: "Does CSS Grid dense packing give me masonry?",
        a: "Dense placement can fill holes in a row and column grid with later items. That can change visual order, and the layout retains its row tracks.",
      },
      {
        q: "Should a timeline use masonry?",
        a: "If sequence matters, prefer a list or a grid with an obvious reading direction. Test with timestamps and check whether people can find the next entry.",
      },
    ],
    agentPrompt: {
      vague: "Make the cards look like a bento wall.",
      precise: "Give the daily report two columns and each counter one. At phone width, put the report first and stack counters in source order. Keep links in the same reading order as the cards.",
    },
    primaryKeyword: "bento grid vs masonry",
  },
  {
    slug: "flex-truncation-vs-line-clamp",
    leftSlug: "flex-truncation",
    rightSlug: "line-clamp",
    discipline: "design",
    title: "Flex truncation vs. line clamping",
    summary: "A filename in a toolbar competes with a Download button for one row. A story preview in a feed has room for three lines. The first problem is about how narrow a flex item can get. The second is about how many lines to display.",
    decisionRule: "Let the flex item shrink before asking for an ellipsis. Use a line clamp for a multiline excerpt with a route to the full text.",
    tryExamples: "Reveal the full filename, then expand the excerpt. Compare what each example keeps in view before you ask for the rest.",
    manualCheck: "Try one unbroken filename and a story with spaces. Increase text size, compare the visible endings, and open the full text without using a pointer.",
    matrix: [
      {
        criterion: "Constraint",
        left: "Available inline space on one row",
        right: "A chosen number of lines",
      },
      {
        criterion: "Typical CSS",
        left: "Set min-inline-size to 0 on the shrinking item. Set overflow, white-space, and text-overflow on the text box.",
        right: "Apply a supported line-clamp treatment to the excerpt. Check fallback behavior in each browser.",
      },
      {
        criterion: "Keep visible",
        left: "The action and enough of the name to distinguish files",
        right: "The title or link that leads to the whole story",
      },
      {
        criterion: "Failure to catch",
        left: "The flex item refuses to shrink and pushes its neighbor away",
        right: "The clamp hides a link or changes which word appears last",
      },
    ],
    faq: [
      {
        q: "Why does text-overflow alone do nothing?",
        a: "An ellipsis needs actual overflow in a constrained box. For a single line, also prevent wrapping and choose how to clip overflow. Check the minimum size of each flex ancestor.",
      },
      {
        q: "Should I clamp a validation error?",
        a: "Keep the full error and recovery steps available. A hidden final sentence may contain the one rule the user needs to satisfy.",
      },
    ],
    agentPrompt: {
      vague: "Cut the long text off.",
      precise: "Keep Download visible and let the filename shrink to a single line with an ellipsis. Show the full name in file details. Limit story previews to three lines and link the headline to the story.",
    },
    primaryKeyword: "text overflow ellipsis vs line clamp",
  },
  {
    slug: "easing-functions-vs-spring-physics",
    leftSlug: "easing-functions",
    rightSlug: "spring-physics",
    discipline: "design",
    title: "Easing functions vs. spring physics",
    summary: "A short fade can finish with the rest of a sequence. A card that follows a finger should react to how fast the finger was moving at release. Timing curves and springs give you different controls over those outcomes.",
    decisionRule: "Use an easing curve to schedule a transition. Use a spring when distance, velocity, or changing direction should affect the motion.",
    tryExamples: "Pause the timed movement at 150ms. Compare the two distances. Change the spring’s initial speed and press Release. With reduced motion enabled, check the final positions.",
    manualCheck: "Release slowly and quickly from the same point. Grab the sheet halfway through each return. Watch for a jump or a change of direction that happens before the pointer moves.",
    matrix: [
      {
        criterion: "Inputs",
        left: "Progress through a chosen duration and a timing curve",
        right: "Current position, target, velocity, and parameters such as damping",
      },
      {
        criterion: "Finish",
        left: "A specified time",
        right: "Often a threshold for remaining distance and speed",
      },
      {
        criterion: "Change of target",
        left: "Decide how to retime the remaining distance",
        right: "Carry velocity into the new trajectory if the implementation supports it",
      },
      {
        criterion: "Useful alternative",
        left: "A short linear fade for a secondary cue",
        right: "Direct manipulation with no movement after release",
      },
    ],
    faq: [
      {
        q: "Can a curve overshoot?",
        a: "Yes. A cubic Bézier curve can produce progress outside the usual range. The curve alone does not know how fast the user was dragging.",
      },
      {
        q: "Does a spring always bounce?",
        a: "Damping can reduce or remove oscillation. Compare settling time and overshoot at several distances before choosing the parameters.",
      },
    ],
    agentPrompt: {
      vague: "Give the sheet some bounce.",
      precise: "Keep the sheet attached to my finger. On release, settle it at the selected stop using the release velocity. Catch it under my finger if I drag again. With reduced motion, go straight to the chosen stop.",
    },
    primaryKeyword: "easing vs spring",
  },
  {
    slug: "affordance-vs-signifier",
    leftSlug: "affordance",
    rightSlug: "signifier",
    discipline: "design",
    title: "Affordance vs. signifier",
    summary: "A column can be resizable even when its edge is invisible. A grip on the edge tells people where to drag. The ability to resize is an affordance for someone who can operate that control. The grip is a signifier.",
    decisionRule: "If people miss the control, improve the cue. If they find it and cannot use it, change the interaction.",
    tryExamples: "Focus the divider and press Left or Right. In a narrow pane, use Show diff and Show files instead. In the next example, predict which words you can activate, then use Tab to check.",
    manualCheck: "Ask someone where they would change the width before they touch anything. Then ask them to resize using the keyboard. Record discovery and completion separately.",
    matrix: [
      {
        criterion: "Question",
        left: "What action is possible for this person?",
        right: "What suggests that the action is possible?",
      },
      {
        criterion: "Example",
        left: "A splitter that accepts arrow keys",
        right: "A visible grip, resize cursor, or label",
      },
      {
        criterion: "Failure",
        left: "A pointer user can drag, but a keyboard user cannot resize",
        right: "The divider works, but looks identical to every static border",
      },
      {
        criterion: "Evidence",
        left: "Can someone finish the adjustment?",
        right: "Can they predict how to begin?",
      },
    ],
    faq: [
      {
        q: "Does a hand cursor make an item clickable?",
        a: "It suggests an action to someone with a pointer. The element also needs the right semantics, keyboard behavior, and a working action.",
      },
      {
        q: "Is a label a signifier?",
        a: "Yes. A label like Resize columns can explain both the action and its scope. It can also give a control its accessible name.",
      },
    ],
    agentPrompt: {
      vague: "Make the divider feel draggable.",
      precise: "Put a visible grip on the resizable column boundary. Let me focus the handle and resize with arrow keys. Offer a width field for anyone who cannot drag precisely.",
    },
    primaryKeyword: "affordance vs signifier",
  },
  {
    slug: "elevation-and-shadow-vs-hairline-border",
    leftSlug: "elevation-and-shadow",
    rightSlug: "hairline-border",
    discipline: "design",
    title: "Shadow vs. hairline border",
    summary: "An open menu needs to stand out from the table behind it. Adjacent rows need a quieter boundary that helps the eye follow a record. A shadow can suggest depth. A thin border marks an edge.",
    decisionRule: "Use a border when the exact boundary matters. Try a shadow to suggest that one surface sits above another. A menu may benefit from both.",
    tryExamples: "Move the panel and switch off Shadow. Can you trace its edge across the fare table? Turn off Show dividers and compare the rows.",
    manualCheck: "Open the menu over a white row and a dark chart. Disable shadows, try forced colors, and check whether you can trace the menu edge and find the focused action.",
    matrix: [
      {
        criterion: "What it suggests",
        left: "Distance between surfaces",
        right: "Where one region ends",
      },
      {
        criterion: "Effect on layout",
        left: "A box shadow paints outside the box without reserving room",
        right: "A border contributes to box size and can change alignment",
      },
      {
        criterion: "Failure",
        left: "An ancestor clips the blur or the shadow disappears against a dark surface",
        right: "A faint line disappears at a particular zoom or pixel density",
      },
      {
        criterion: "Alternative",
        left: "Separate the layer with an opaque fill and space",
        right: "Use spacing alone when groups remain obvious",
      },
    ],
    faq: [
      {
        q: "Does a shadow put the menu above the header?",
        a: "No. Paint order depends on stacking contexts and the layer containing the menu. Inspect the element that receives a click where they overlap.",
      },
      {
        q: "Is a hairline always one device pixel?",
        a: "A CSS pixel can span several device pixels. Inspect the line at the zoom levels and screen densities your readers use.",
      },
    ],
    agentPrompt: {
      vague: "Make the cards pop more.",
      precise: "Keep the invoice rows flat and separate them with a thin rule. Give the open Actions menu an opaque surface, a visible outline, and a small shadow. Preserve a boundary in forced colors.",
    },
    primaryKeyword: "shadow vs border",
  },
  {
    slug: "focus-ring-vs-focus-visible",
    leftSlug: "focus-ring",
    rightSlug: "focus-visible",
    discipline: "design",
    title: "Focus ring vs. :focus-visible",
    summary: "A focus ring is what you see around a control. The :focus-visible selector lets CSS respond when the browser decides a focused element needs a visible cue. A text input can match even after a pointer click.",
    decisionRule: "Use the browser’s indicator or provide one of your own. Reach for :focus-visible when tailoring the style. Test the result on every surface the control can cross.",
    tryExamples: "Click Open map.pdf and then press Tab. Repeat in the second example. Look for an outline after each click and each keypress.",
    manualCheck: "Tab forward and backward, then click a text field. Inspect the active element and whether it matches :focus-visible. Repeat with forced colors and at high zoom.",
    matrix: [
      {
        criterion: "What to inspect",
        left: "The shape, offset, contrast, and visible area of the indicator",
        right: "Whether the focused control matches the selector",
      },
      {
        criterion: "What can fail",
        left: "The ring blends in or an ancestor clips it",
        right: "A rule removes the default outline before the replacement applies",
      },
      {
        criterion: "Who decides",
        left: "The browser, the page styles, and user preferences",
        right: "The browser uses its focus heuristics",
      },
      {
        criterion: "What to record",
        left: "A screenshot while the control has focus",
        right: "The focused element and selector match at the same instant",
      },
    ],
    faq: [
      {
        q: "Does :focus-visible mean keyboard only?",
        a: "No. The browser considers the element, interaction, and user preferences. A control that takes text input often needs a cue regardless of how it received focus.",
      },
      {
        q: "Does a passing text contrast check verify the ring?",
        a: "No. Check the focus indicator against adjacent colors and look for clipping and occlusion. The text can be readable even when the ring disappears.",
      },
    ],
    agentPrompt: {
      vague: "Hide that blue outline after a click.",
      precise: "Keep the browser’s default focus cue as a fallback. Style :focus-visible on the toolbar buttons so the current button stays visible on light and dark panels and against the sticky header.",
    },
    primaryKeyword: "focus vs focus visible",
  },
  {
    slug: "optical-alignment-vs-baseline-grid",
    leftSlug: "optical-alignment",
    rightSlug: "baseline-grid",
    discipline: "design",
    title: "Optical alignment vs. baseline grid",
    summary: "A play triangle centered in a square often looks slightly left of center. A caption beside it can drift because its line height differs from the next row. These are different alignment problems.",
    decisionRule: "Set the text rhythm first. Make a small optical adjustment only where a particular shape looks misplaced at its final size.",
    tryExamples: "Compare the two Play icons with Show centers selected. Change the line height against the 4px guides. What happens to the price rows?",
    manualCheck: "Compare Play and Pause at the same size. Turn on a baseline overlay, enlarge the text, and verify that labels remain aligned and the clickable area stays put.",
    matrix: [
      {
        criterion: "What to compare",
        left: "How the visible mass of a shape sits within its frame",
        right: "Where successive lines of type sit across columns",
      },
      {
        criterion: "Typical adjustment",
        left: "Shift the artwork within a stable control",
        right: "Set line height, spacing, and alignment of text boxes",
      },
      {
        criterion: "Failure",
        left: "A correction tuned to one icon moves the whole hit area",
        right: "A rigid row height clips a wrapped title",
      },
      {
        criterion: "Evidence",
        left: "Compare the shapes side by side at the intended size",
        right: "Check short, wrapped, and translated text on the same grid",
      },
    ],
    faq: [
      {
        q: "Should an alignment checker force every icon to the geometric center?",
        a: "Use its measurement to find large differences. Inspect the artwork and surrounding controls before changing an intentional optical offset.",
      },
      {
        q: "Does aligning the boxes align the letters?",
        a: "Fonts have different ascenders, descenders, and internal space. Baseline alignment can line up the text even when the boxes differ in height.",
      },
    ],
    agentPrompt: {
      vague: "Nudge everything until the rows look right.",
      precise: "Align track names and durations on a shared text baseline. Keep all play buttons the same size. Adjust only the triangle inside each button if it looks off center beside Pause.",
    },
    primaryKeyword: "optical alignment vs baseline grid",
  },
  {
    slug: "skeleton-loader-vs-progress-bar",
    leftSlug: "skeleton-loader",
    rightSlug: "progress-bar",
    discipline: "design",
    title: "Skeleton loader vs. progress bar",
    summary: "An empty inbox can look complete while messages are on their way. A skeleton shows where the rows will appear. A progress bar can tell you that 12 of 40 attachments have uploaded.",
    decisionRule: "Use a skeleton when you know the shape of the arriving content. Show measured progress when a person needs to track an operation. If the total is unknown, name the step in progress.",
    tryExamples: "Choose Error, then Retry, then Books. Send another 4,000 bytes in the upload example. Which one tells you how much work is left?",
    manualCheck: "Throttle the first load, refresh with invoices on screen, and fail the export halfway through. Check that the old rows stay readable and the failure replaces the progress message.",
    matrix: [
      { criterion: "Question", left: "What will appear here?", right: "How far has this operation got?" },
      {
        criterion: "Source of truth",
        left: "The expected page layout",
        right: "A count, a byte total, or an operation in progress",
      },
      {
        criterion: "Unknown duration",
        left: "Static placeholders can reserve space",
        right: "A named indeterminate bar can show that work continues",
      },
      {
        criterion: "Finish",
        left: "Show results, an empty state, or a recovery action",
        right: "Report completion or failure and make the result available",
      },
    ],
    faq: [
      {
        q: "Can I use both on one page?",
        a: "Yes. A library can load its initial grid while a separate upload reports bytes sent. Label the upload so people can tell which operation the bar describes.",
      },
      {
        q: "Should a progress bar reach 100% once all bytes are sent?",
        a: "That completes the transfer. If the server has to process the file, name the next step and keep the result unavailable until processing succeeds.",
      },
    ],
    agentPrompt: {
      vague: "Show something while it loads.",
      precise: "Reserve space for three recent invoices on the first load. Keep them visible during refresh. When exporting, show how many invoices the server has written, then offer the file once it is ready.",
    },
    primaryKeyword: "skeleton vs progress bar",
  },
  {
    slug: "accordion-vs-tabs",
    leftSlug: "accordion",
    rightSlug: "tabs",
    discipline: "design",
    title: "Accordion vs. tabs",
    summary: "A job candidate can compare benefits with working hours when two headings expand on the same page. A recruiter switching between applicants and interviews usually wants one view at a time.",
    decisionRule: "Use an accordion for a list of sections people scan by heading. Use tabs for peer views that share one space. Keep everything visible when a decision requires reading all the details.",
    tryExamples: "Open Saver and Flex together. Switch from Files to Activity. Which details can you read together, and which require a return trip?",
    manualCheck: "Open two invoices, then cross the tab list by keyboard. Check which panel is visible, where Tab goes next, and whether returning to Billing preserves the open invoices as intended.",
    matrix: [
      {
        criterion: "What stays visible",
        left: "Each heading sits next to its own section",
        right: "The row or column of choices stays beside one active panel",
      },
      {
        criterion: "Multiple open sections",
        left: "Possible when the design allows it",
        right: "One active panel per tab list",
      },
      {
        criterion: "Keyboard actions",
        left: "Tab reaches each heading button. Enter or Space toggles it",
        right: "Arrow keys move among tabs. Manual activation uses Enter or Space",
      },
      {
        criterion: "Narrow screens",
        left: "Expanding a section moves later headings down",
        right: "Long labels need space or an alternative navigation pattern",
      },
    ],
    faq: [
      {
        q: "Is a one-open accordion a vertical tab list?",
        a: "Look at the relationship between the controls and content. Each accordion button expands a section in place. A vertical tab list selects a shared display area and uses arrow navigation.",
      },
      {
        q: "Should arrow keys load tabs immediately?",
        a: "Automatic activation works well when panels appear without noticeable delay. With a network request per selection, let people move focus first and activate the tab they want.",
      },
    ],
    agentPrompt: {
      vague: "Make the settings more compact.",
      precise: "Put Billing and Usage in tabs. On Billing, let people expand several invoices at once so they can compare charges without losing the totals.",
    },
    primaryKeyword: "accordion vs tabs",
  },
  {
    slug: "context-menu-vs-dropdown-menu",
    leftSlug: "context-menu",
    rightSlug: "dropdown-menu",
    discipline: "design",
    title: "Context menu vs. dropdown menu",
    summary: "A file row can expose Rename on right-click and under a visible Actions button. Both can call the same command. The important difference is how the user finds the action and which file it acts on.",
    decisionRule: "Give important commands a visible entry point. Add a context menu when someone who already knows the action can work faster directly on its target.",
    tryExamples: "Select app.ts and open the menu on menu.ts. Choose Rename and check the field’s label. Cancel. Open More actions on Invoice 42 and choose Duplicate. Which item does the message name?",
    manualCheck: "Select one file and open the menu on another. Read the target before invoking Rename. Repeat with the button by touch and by keyboard, then cancel and check focus.",
    matrix: [
      {
        criterion: "Entry point",
        left: "A context action on an item or selection",
        right: "A button that reveals commands",
      },
      {
        criterion: "Discoverability",
        left: "People need to know the gesture or shortcut",
        right: "A visible trigger gives people a place to start",
      },
      {
        criterion: "Placement",
        left: "Near the pointer or the focused item",
        right: "Usually next to the button",
      },
      {
        criterion: "Failure to test",
        left: "The command changes a different item from the one under the pointer",
        right: "Several buttons announce the same name with no clue which row owns them",
      },
    ],
    faq: [
      {
        q: "Does every dropdown need the menu role?",
        a: "A list of links can be an ordinary disclosure. A country field can use a native select. An application menu needs its own focus handling and arrow-key behavior.",
      },
      {
        q: "Should I replace the browser context menu everywhere?",
        a: "Limit the custom menu to items that benefit from it. Preserve browser actions such as copying text and opening links in a new tab wherever possible.",
      },
    ],
    agentPrompt: {
      vague: "Put the commands in a menu.",
      precise: "Add an Actions button to each recording and use the recording name in its accessible label. Open the same commands on right-click. Keep the target fixed until the menu closes.",
    },
    primaryKeyword: "context menu vs dropdown menu",
  },
  {
    slug: "undo-vs-destructive-action-guard",
    leftSlug: "undo-vs-confirm",
    rightSlug: "destructive-action-guard",
    discipline: "design",
    title: "Undo vs. a destructive action guard",
    summary: "Archiving an email can offer a way back after the click. Deleting a shared archive may remove other people’s work. Decide what you can restore before choosing when to interrupt.",
    decisionRule: "Offer Undo when you can restore the affected state. Put a review step before an action whose consequences a user cannot reliably reverse.",
    tryExamples: "Move Trip notes to Trash and choose Undo. In the second example, choose Delete workspace and read the confirmation before canceling. Where does each choice give you a way back?",
    manualCheck: "Restore a draft after dismissing the notice. Then change what is in Trash from a second tab while the confirmation is open. Verify which drafts the final request would remove.",
    matrix: [
      {
        criterion: "When the user acts",
        left: "After the change, while recovery is possible",
        right: "Before committing a change with lasting consequences",
      },
      {
        criterion: "Implementation",
        left: "Keep enough state for a working restore operation",
        right: "Identify the affected objects and recheck the scope at commit time",
      },
      {
        criterion: "Failure to test",
        left: "The control vanishes before someone can find it",
        right: "The confirmation describes a different set of objects from the request",
      },
      {
        criterion: "Example",
        left: "Restore a locally archived message",
        right: "Review the recipients before sending a public announcement",
      },
    ],
    faq: [
      {
        q: "Does a confirmation dialog make deletion reversible?",
        a: "A dialog gives someone a chance to stop. Recovery after the operation depends on what was retained and who has permission to restore it.",
      },
      {
        q: "Can I combine a guard and Undo?",
        a: "Yes. A bulk archive can show the number of affected records first and offer a restore operation afterward. Test what happens if some records fail to move.",
      },
    ],
    agentPrompt: {
      vague: "Make deletes safer.",
      precise: "Move a draft to Trash and let the writer restore it from there. Before permanently emptying Trash, show the number of drafts, name the workspace, and offer Cancel and Delete permanently.",
    },
    primaryKeyword: "undo vs confirm",
  },
];
