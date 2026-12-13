// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";
import { references } from "./references";

export const DESIGN_INTERACTION_TERMS: readonly VocabTerm[] = [
  {
    slug: "affordance",
    term: "Affordance",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "An affordance is a possibility for action in the relationship between a person and an object. A divider you can drag to resize a pane affords resizing with a pointer. For someone using a keyboard, that possibility depends on the controls you provide.",
    whenToUse: ["Ask what people can actually do with the input method available to them. Try performing the action before choosing how to draw the control."],
    whenNotToUse: ["If the action works but people do not discover it, examine the cues around it. Giving the divider a larger grip icon cannot add keyboard support."],
    anatomy: [
      { id: "person", label: "Person", role: "Identify the person’s goal and available means of input." },
      {
        id: "object",
        label: "Object",
        role: "Inspect which actions the divider supports, including alternatives to dragging.",
      },
      {
        id: "result",
        label: "Result",
        role: "Confirm that the pane changes size enough to make the content usable.",
      },
    ],
    confusedWith: [
      {
        slug: "signifier",
        difference: "The ability to resize is an affordance. A handle, cursor, or instruction that points it out is a signifier.",
      },
      {
        slug: "hit-slop",
        difference: "Extending the hit area can make an action physically easier without changing the visible mark.",
      },
    ],
    manualCheck: "Try resizing with each input method while ignoring the artwork. Then show the resting interface to a new reader and ask how they would widen the preview. Record ability and discovery separately.",
    vlintRules: [],
    agentPrompts: {
      vague: "Improve the affordance.",
      precise: "Let someone widen the preview by dragging the divider, using arrow keys on the separator, or choosing Wide preview. Make all three paths reach the same usable width.",
    },
    faq: [
      {
        q: "Is a button’s raised appearance an affordance?",
        a: "The appearance can suggest pressing. Whether a person can activate it depends on the target, available input, and implementation. A picture of a button can suggest an action it cannot perform.",
      },
    ],
    primaryKeyword: "affordance in design",
    specimenKind: "affordance",
    sources: [references["ixdf-affordances"], references["ixdf-signifiers"], references["wcag-2-5-7"]],
  },
  {
    slug: "signifier",
    term: "Signifier",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "A signifier is a cue that helps someone recognize where or how to act. An underline points out a link. A pair of short lines on a divider can suggest where to drag.",
    whenToUse: ["Draw attention to a supported action that is easy to overlook. A cue that appears before interaction can help someone decide what to try."],
    whenNotToUse: ["Avoid making a read-only label look draggable or clickable. Removing a misleading cue may help more than adding another one."],
    anatomy: [
      {
        id: "location",
        label: "Location",
        role: "Place the cue close to the place where the action works.",
      },
      {
        id: "action",
        label: "Action",
        role: "Choose a word, shape, or familiar convention that suggests the intended operation.",
      },
      {
        id: "modality",
        label: "Modality",
        role: "Provide a cue available before hover and a name that communicates the action without sight.",
      },
    ],
    confusedWith: [
      {
        slug: "affordance",
        difference: "An affordance is the action available to someone. A signifier points it out.",
      },
      {
        slug: "focus-ring",
        difference: "A focus ring identifies the current keyboard target. A signifier can help someone find a target before it has focus.",
      },
    ],
    manualCheck: "Show a screenshot to someone unfamiliar with the list and ask which parts they would try. Compare their predictions with the working hit areas. Check the same controls without a pointer.",
    vlintRules: [],
    agentPrompts: {
      vague: "Make the row look interactive.",
      precise: "Underline the project link and label the adjacent actions button. Keep the timestamp as ordinary text. Give the button a name that includes the project, and expose the cues before hover.",
    },
    faq: [
      {
        q: "Can color alone identify every link?",
        a: "People may not perceive a color difference. A persistent underline is one way to identify links inside prose without asking the reader to distinguish colors. Check the relevant WCAG guidance in context.",
      },
    ],
    primaryKeyword: "signifiers in design",
    specimenKind: "affordance",
    sources: [references["ixdf-signifiers"], references["ixdf-affordances"], references["wcag-1-4-1"]],
  },
  {
    slug: "focus-trap",
    term: "Focus trap",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "A focus trap keeps keyboard focus within a region. A modal editor needs that boundary while it is open and a working way out. A page that traps Tab in an ordinary sidebar strands the reader.",
    whenToUse: ["Contain focus while a modal blocks the rest of the document. Prefer a native modal dialog when its behavior fits the workflow."],
    whenNotToUse: ["Keep a persistent sidebar or modeless inspector in the page’s focus order. Someone may need to move between it and the item it describes."],
    anatomy: [
      {
        id: "entry",
        label: "Entry",
        role: "Put focus on a useful control or a heading that introduces a long dialog.",
      },
      {
        id: "boundary",
        label: "Boundary",
        role: "Keep Tab and Shift+Tab inside the active modal. Reevaluate the available stops as controls change.",
      },
      {
        id: "exit",
        label: "Exit",
        role: "Provide a keyboard-operable close action. Restore focus to the opener or a logical successor.",
      },
    ],
    confusedWith: [
      {
        slug: "inert-background",
        difference: "Inert makes one subtree unavailable. A modal also needs initial focus, an exit, and a return path.",
      },
      {
        slug: "escape-to-dismiss",
        difference: "Escape can dismiss a dialog. The focus boundary controls what happens before dismissal.",
      },
    ],
    manualCheck: "Open the dialog without a mouse. Go one stop beyond each end. Remove the currently focused field, close the dialog with Escape, and verify the next keystroke reaches the expected row.",
    vlintRules: [],
    agentPrompts: {
      vague: "Lock focus in this popup.",
      precise: "Open the editing form as a modal dialog. Focus the name field, keep Tab inside while it is open, and support Cancel and Escape. Return to the row’s Edit button unless the row was removed.",
    },
    faq: [
      {
        q: "Does containing focus violate the no keyboard trap criterion?",
        a: "A modal may contain focus while it is active if someone can leave it using a keyboard. Keep a close control reachable and explain any unusual exit method.",
      },
      {
        q: "What if a second dialog opens?",
        a: "Keep interaction with the top dialog. On dismissal, restore a sensible position in the first dialog before returning to the main page.",
      },
    ],
    primaryKeyword: "focus trap",
    specimenKind: "focus-trap",
    sources: [
      references["apg-modal-dialog"],
      references["wcag-2-1-2"],
      references["mdn-html-dialog"],
      references["wcag-2-4-3"],
    ],
  },
  {
    slug: "roving-tabindex",
    term: "Roving tabindex",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "Roving tabindex gives a group one entry in the page’s Tab order. Arrow keys move focus among its items. The current item has tabindex=\"0\" and its peers have tabindex=\"-1\".",
    whenToUse: ["Use it in composite widgets with established directional navigation, such as a tab list. Tab can then move past the whole group in one step."],
    whenNotToUse: ["Leave ordinary links and independent form fields in their usual order. People may never think to use the arrow keys to find a hidden focus stop."],
    anatomy: [
      {
        id: "entry",
        label: "Entry",
        role: "Choose the initial item according to the widget pattern, often the selected tab.",
      },
      {
        id: "move",
        label: "Move",
        role: "Change the old tab stop to −1 and the next to 0, then call focus() on the next element.",
      },
      {
        id: "recovery",
        label: "Recovery",
        role: "If that item disappears, restore one reachable stop and choose a useful focus destination.",
      },
    ],
    confusedWith: [
      {
        slug: "keyboard-navigation",
        difference: "Keyboard navigation is the whole path. Roving tabindex is one technique within a group.",
      },
      {
        slug: "combobox",
        difference: "An editable combobox often keeps DOM focus on the input and uses aria-activedescendant for the active option.",
      },
    ],
    manualCheck: "Inspect document.activeElement before and after each arrow. Count the group’s zero tabindex values, then remove the focused item and Tab back into the group.",
    vlintRules: [],
    cssPrimitives: [":focus-visible"],
    agentPrompts: {
      vague: "Reduce the number of tabs.",
      precise: "Use one Tab stop for the view tabs. Let Left and Right move focus, Enter choose the panel, and Tab leave the group. Keep the active tab reachable after reordering.",
    },
    faq: [
      {
        q: "Does changing tabindex move focus?",
        a: "No. Calling focus() moves DOM focus. Updating tabindex changes which item participates in the next sequential navigation.",
      },
      {
        q: "Can focus and selection differ?",
        a: "Yes. In a manually activated tab list, arrow keys can move the focus ring while the selected panel stays put until Enter or Space.",
      },
    ],
    primaryKeyword: "roving tabindex",
    specimenKind: "keyboard-roving",
    sources: [
      references["apg-keyboard-interface-design"],
      references["apg-tabs"],
      references["apg-radio-group"],
      references["mdn-htmlelement-focus"],
      references["mdn-tabindex"],
    ],
  },
  {
    slug: "touch-target-size",
    term: "Touch target size",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "A touch target is the area in which a tap activates a control. A 16px icon with 14px padding on each side can occupy a 44px target. The same icon with 14px margins has extra space around a smaller target.",
    whenToUse: ["Give frequently used actions enough room for an imprecise tap. Check the gap between neighbors as well as the size of each target."],
    whenNotToUse: ["Avoid making the drawing itself enormous when padding on its button would provide the missing space. Keep enlarged targets from overlapping."],
    anatomy: [
      {
        id: "boundary",
        label: "Boundary",
        role: "Measure the element that accepts the tap, including active padding or an associated label.",
      },
      {
        id: "neighbors",
        label: "Neighbors",
        role: "Inspect the next control in every direction, including a close button above a link.",
      },
      {
        id: "standard",
        label: "Standard",
        role: "WCAG 2.2 AA uses 24 by 24 CSS pixels as the minimum unless an exception applies. The spacing exception has its own geometry.",
      },
    ],
    confusedWith: [
      {
        slug: "hit-slop",
        difference: "Hit slop extends a receiver beyond its visible bounds. Padding grows the button’s own box.",
      },
      {
        slug: "cramped-touch-target",
        difference: "A cramped target combines a small active area with too little separation from its neighbor.",
      },
    ],
    manualCheck: "Measure the button and its icon separately. Tap immediately inside each corner, then between the two controls. Test the densest row in both orientations.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "Small buttons sit too close together",
        status: "enforced",
        expectedSignal: "On touch views the default threshold is 24px. A small target needs a nearby target for this finding. An absence of findings cannot settle every WCAG exception.",
      },
    ],
    cssPrimitives: ["min-inline-size", "min-block-size", "padding"],
    agentPrompts: {
      vague: "Make these icons touch friendly.",
      precise: "Keep the artwork 16px square. Make each icon button at least 44px square and keep the two hit areas separate. Preserve the focus outline and visible meaning at zoom.",
    },
    faq: [
      {
        q: "Is 44px the WCAG AA minimum?",
        a: "No. The AA minimum is generally 24 by 24 CSS pixels with defined exceptions. The higher target size criterion uses 44 by 44 with its own exceptions. A project can choose a larger working target.",
      },
      {
        q: "How does the spacing exception work?",
        a: "Center a circle 24 CSS pixels in diameter on the bounding box of each undersized target. Check whether it intersects another target or another such circle. A nominal gap between icons is insufficient evidence.",
      },
    ],
    primaryKeyword: "touch target size",
    specimenKind: "touch-target",
    sources: [
      references["wcag-2-5-8"],
      references["web-dev-accessible-tap-targets"],
      references["jetpack-compose-accessible-controls"],
      references["wcag-2-5-7"],
      references["wcag-2-5-5"],
    ],
  },
  {
    slug: "keyboard-navigation",
    term: "Keyboard navigation",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "Keyboard navigation is the route through an interface without a pointing device. To rename a file, you need to reach the row, open its actions, type a name, save, and find the renamed item again.",
    whenToUse: ["Map the whole operation, including exits, errors, and updates that remove or move the current control. Start with native links, buttons, and fields."],
    whenNotToUse: ["Avoid making someone memorize shortcuts to reach basic commands. Give the command a discoverable keyboard route even when a shortcut exists."],
    anatomy: [
      {
        id: "order",
        label: "Order",
        role: "Keep sequential focus in an order that preserves meaning and operation.",
      },
      {
        id: "indicator",
        label: "Indicator",
        role: "Make the current control visible against every state it can occupy.",
      },
      {
        id: "recovery",
        label: "Recovery",
        role: "After a change, put focus where the next keyboard action makes sense.",
      },
    ],
    confusedWith: [
      {
        slug: "roving-tabindex",
        difference: "Roving tabindex manages movement inside a group. The overall route includes entering and leaving that group.",
      },
      {
        slug: "focus-ring",
        difference: "A visible focus ring shows the current location. It cannot supply a missing keyboard action.",
      },
    ],
    manualCheck: "Disconnect the mouse. Start at the address bar and complete the route in both directions. Try a duplicate filename, correct it, then cancel a second rename.",
    vlintRules: [],
    agentPrompts: {
      vague: "Make the list keyboard friendly.",
      precise: "Let someone open row actions with Enter, choose Rename, edit the name, and save. If the new name moves the row after sorting, keep focus with the renamed file and bring it into view.",
    },
    faq: [
      {
        q: "Can I fix the order with positive tabindex values?",
        a: "They can pull controls ahead of the rest of the page and become difficult to maintain. Put the elements in a useful document order. Use the established keyboard pattern for each composite control.",
      },
      {
        q: "Should every control accept Enter and Space?",
        a: "Match the native behavior people expect. Buttons support both. Links normally activate with Enter. Forcing Space on links can take away a familiar scrolling action.",
      },
    ],
    primaryKeyword: "keyboard navigation",
    specimenKind: "keyboard-roving",
    sources: [
      references["apg-keyboard-interface-design"],
      references["wcag-2-4-3"],
      references["wcag-2-1-1"],
      references["wcag-2-4-7"],
      references["mdn-tabindex"],
    ],
  },
  {
    slug: "aria-live-region",
    term: "ARIA live region",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "A live region tells assistive technology about a change elsewhere on the page. Someone can keep typing in a search field while a status area reports “12 projects found.” The words can update without moving keyboard focus.",
    whenToUse: ["Report a result, a completed operation, or an important change that the reader would otherwise have to go looking for."],
    whenNotToUse: ["Avoid announcing the entire result list on each keystroke. If a decision requires immediate input, provide an accessible dialog with the appropriate focus behavior."],
    anatomy: [
      {
        id: "region",
        label: "Region",
        role: "Place a status element in the document before the message arrives.",
      },
      {
        id: "priority",
        label: "Priority",
        role: "Use polite for routine results. Reserve assertive for urgent changes where interrupting speech is justified.",
      },
      {
        id: "unit",
        label: "Unit",
        role: "Update a meaningful phrase. aria-atomic can ask for the whole region to be presented together.",
      },
    ],
    confusedWith: [
      {
        slug: "toast-notification",
        difference: "A toast describes where and for how long a message appears. A live region describes how a change can be announced.",
      },
      {
        slug: "alert-banner",
        difference: "An alert banner may remain visible long after the announcement.",
      },
    ],
    manualCheck: "With a screen reader running, type two queries quickly and return the first response last. Listen for the new count once. Observe focus, then repeat with no results and a failed request.",
    vlintRules: [],
    cssPrimitives: ["[role=\"status\"]"],
    agentPrompts: {
      vague: "Read search results aloud.",
      precise: "Keep focus in the project filter. Once the latest query completes, update one polite status with its result count. Include the unit, handle zero results, and ignore replies to earlier queries.",
    },
    faq: [
      {
        q: "How do polite and assertive differ?",
        a: "Polite requests an announcement at a suitable pause. Assertive can interrupt other speech. Actual delivery depends on the browser and assistive technology, so listen on the combinations you support.",
      },
      {
        q: "Can a DOM test prove the announcement happened?",
        a: "It can verify the changed text, role, timing, and focus. To verify what someone hears, run the flow with a screen reader and record the result.",
      },
    ],
    primaryKeyword: "aria live",
    specimenKind: "toast",
    sources: [
      references["mdn-aria-live-regions"],
      references["wcag-4-1-3"],
      references["mdn-aria-live"],
      references["mdn-aria-atomic"],
    ],
  },
  {
    slug: "optimistic-ui",
    term: "Optimistic UI",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "An optimistic interface shows the requested result before the server confirms it. Star a project and the star fills immediately. If the save fails, the interface must reconcile what you saw with what was saved.",
    whenToUse: ["Use it for a change with a predictable outcome and a good recovery path, such as pinning an item or editing a label."],
    whenNotToUse: ["Wait for authoritative confirmation before presenting a completed transfer or a successful deployment. A prompt acknowledgment can say the request was received."],
    anatomy: [
      {
        id: "confirmed-state",
        label: "Confirmed state",
        role: "Keep the most recent value the server accepted.",
      },
      {
        id: "pending-intent",
        label: "Pending intent",
        role: "Track the local change and identify the request that carries it.",
      },
      {
        id: "reconciliation",
        label: "Reconciliation",
        role: "Apply the reply to the matching request. Keep newer choices intact when an older operation fails.",
      },
    ],
    confusedWith: [
      {
        slug: "switch-toggle",
        difference: "A switch is a control. It can display either a pending choice or the last confirmed setting.",
      },
      {
        slug: "microinteractions",
        difference: "Press feedback acknowledges the input. An optimistic update also changes the displayed data.",
      },
    ],
    manualCheck: "Star and unstar quickly. Resolve the requests out of order and reject one. Reload from the server and compare the saved value with the last confirmed choice.",
    vlintRules: [],
    agentPrompts: {
      vague: "Make starring a project feel instant.",
      precise: "Fill the star as soon as the user selects it. Identify pending changes. Restore the last confirmed value on failure unless a later change supersedes it. Offer Retry and keep focus on the star.",
    },
    faq: [
      {
        q: "Is ignoring a late response enough?",
        a: "It can prevent an old response from repainting the page. The server may have applied the operations in a different order. Check the write protocol or reconcile against a fresh read.",
      },
      {
        q: "What should happen to unsaved text?",
        a: "Keep a recoverable copy when the user invested effort. A message that a save failed is more useful alongside the text and a way to retry it.",
      },
    ],
    primaryKeyword: "optimistic ui",
    specimenKind: "affordance",
    sources: [references["react-useoptimistic"], references["wcag-4-1-3"]],
  },
  {
    slug: "progressive-disclosure",
    term: "Progressive disclosure",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "Progressive disclosure puts common choices in view and lets someone reveal detail when it becomes relevant. A backup form can start with destination and schedule, then let the reader open retention settings.",
    whenToUse: ["Use it when a small group of people needs an extra choice and everyone else can proceed safely with the visible defaults."],
    whenNotToUse: ["Keep the consequence of a hidden choice visible. “Older backups are deleted after 30 days” belongs beside the final action even when the retention field is collapsed."],
    anatomy: [
      {
        id: "default-view",
        label: "Default view",
        role: "Show enough information to make a good decision without opening every panel.",
      },
      {
        id: "trigger",
        label: "Trigger",
        role: "Name the additional setting. Retention policy gives a better clue than More.",
      },
      {
        id: "summary",
        label: "Summary",
        role: "When the choice changes, keep its effect visible in the collapsed state.",
      },
    ],
    confusedWith: [
      {
        slug: "accordion",
        difference: "An accordion is one possible control for revealing detail. Progressive disclosure is the decision about what to defer.",
      },
      {
        slug: "undo-vs-confirm",
        difference: "A confirmation can ask for a final decision. Disclosure should make the consequences visible before that point.",
      },
    ],
    manualCheck: "Change the period from 30 days to 7 and collapse the section. Read the summary without reopening it. Try saving an invalid value and verify that the hidden error becomes reachable.",
    vlintRules: [],
    agentPrompts: {
      vague: "Hide the advanced settings.",
      precise: "Show destination, schedule, and the current retention period in the backup summary. Put the period editor under Retention policy. Keep the deletion date visible after the panel closes.",
    },
    faq: [
      {
        q: "How do I know I hid too much?",
        a: "Ask someone to predict the outcome before pressing the final button. If they miss a cost, deletion, audience, or permission change, bring that consequence into the main view.",
      },
      {
        q: "Can a disclosure hide a required field?",
        a: "Keep the requirement visible before submission. If the field depends on a previous answer, reveal it when that answer makes it necessary and connect any error to the field.",
      },
    ],
    primaryKeyword: "progressive disclosure",
    specimenKind: "accordion",
    sources: [
      references["nng-progressive-disclosure"],
      references["gov-uk-details"],
      references["apg-disclosure"],
    ],
  },
  {
    slug: "undo-vs-confirm",
    term: "Undo or confirmation",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "Undo lets someone reverse an action after it happens. Confirmation asks for a decision before it happens. Moving a draft to Trash can be undone. Sending the draft to a mailing list has consequences even if you later delete your copy.",
    whenToUse: ["Offer Undo when the system can restore the important state and the person can find the recovery path. Ask for confirmation before a consequential change that cannot be recalled."],
    whenNotToUse: ["Avoid routine confirmation for every small edit. Repeated prompts can train people to accept the next one without reading."],
    anatomy: [
      { id: "scope", label: "Scope", role: "List the data, people, and external effects involved." },
      { id: "recovery", label: "Recovery", role: "Define exactly what can come back and for how long." },
      {
        id: "decision",
        label: "Decision",
        role: "Put the scope and the irreversible parts where the person can review them before committing.",
      },
    ],
    confusedWith: [
      {
        slug: "destructive-action-guard",
        difference: "A destructive action guard can include permissions, a preview, a delay, or a confirmation. Undo concerns recovery after the operation.",
      },
      {
        slug: "toast-notification",
        difference: "A toast can offer a shortcut to Undo. A lasting recovery path helps someone who missed it.",
      },
    ],
    manualCheck: "Undo immediately, then restore another draft after leaving the page. Check attachments and sharing settings as well as content. Cancel a permanent deletion and verify nothing was submitted.",
    vlintRules: [],
    agentPrompts: {
      vague: "Ask if they are sure.",
      precise: "Move drafts to Trash with Undo and a visible Restore action. Before permanent removal, show the draft name and what will be lost. Offer Cancel and Delete permanently.",
    },
    faq: [
      {
        q: "Can I undo sending an email?",
        a: "A short send delay can let someone cancel delivery before it starts. Once other systems receive the message, deleting a local copy cannot guarantee its removal from recipients’ inboxes.",
      },
      {
        q: "Does a confirm button satisfy every error-prevention requirement?",
        a: "The relevant WCAG criterion covers specific kinds of submissions and allows several approaches. Check whether the person can review and correct the actual data or reverse the operation.",
      },
    ],
    primaryKeyword: "undo vs confirmation",
    specimenKind: "destructive-guard",
    sources: [references["wcag-3-3-4"], references["apg-alert-dialog"], references["w3c-user-notifications"]],
  },
  {
    slug: "destructive-action-guard",
    term: "Safeguards for destructive actions",
    aka: ["Destructive action guard"],
    discipline: "design",
    pillar: "interaction",
    summary: "A safeguard gives someone a chance to catch a costly mistake. Before deleting a workspace, show its name, the projects it contains, who loses access, and which parts can be restored.",
    whenToUse: ["Match the safeguard to what can go wrong. Use a review step for mistaken scope and a recovery window when deletion can be reversed."],
    whenNotToUse: ["Avoid asking someone to type a name as a substitute for explaining the consequence. A confirmation also cannot grant authority to perform the operation."],
    anatomy: [
      {
        id: "target",
        label: "Target",
        role: "Show the exact item, count, and affected people at the decision point.",
      },
      {
        id: "consequence",
        label: "Consequence",
        role: "Distinguish removing a shortcut, revoking access, and deleting shared data.",
      },
      {
        id: "exit",
        label: "Exit",
        role: "Provide a visible, safe cancellation and return to the original context.",
      },
    ],
    confusedWith: [
      {
        slug: "undo-vs-confirm",
        difference: "Undo and confirmation are two possible safeguards. Recovery, scope review, and access checks solve different problems.",
      },
      {
        slug: "modal-dialog",
        difference: "A modal can hold a review step. The wording and available choices determine whether the step helps.",
      },
    ],
    manualCheck: "On disposable data, cancel from the keyboard, then change the target in another view before confirming. Verify the operation affects only the reviewed target and offers the promised recovery.",
    vlintRules: [],
    agentPrompts: {
      vague: "Add a scary delete warning.",
      precise: "Before deleting a shared workspace, show its name, project count, and restore period. Focus Cancel and label the other action Delete workspace. If the target changes during review, refresh the scope before submitting.",
    },
    faq: [
      {
        q: "When should someone type a name to confirm?",
        a: "Consider it when confusing two similar targets would have serious consequences and the name helps identify the right one. Give people an accessible way to cancel and explain exactly what will happen.",
      },
    ],
    primaryKeyword: "delete confirmation dialog",
    specimenKind: "destructive-guard",
    sources: [
      references["apg-alert-dialog"],
      references["wcag-3-3-4"],
      references["apg-modal-dialog"],
      references["wcag-2-1-2"],
    ],
  },
  {
    slug: "focus-visible",
    term: "The :focus-visible selector",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "An element matches :focus while it has focus. It matches :focus-visible when the browser also judges that the user needs a visible indication. Text fields can match after a pointer click as well as after Tab.",
    whenToUse: ["Use the selector for a custom focus indication that follows browser heuristics. Keep an accessible default for any path your styles do not cover."],
    whenNotToUse: ["Avoid treating it as a test for a particular device. Scripted focus, keyboard input, text entry, and browser settings can all affect the result."],
    anatomy: [
      {
        id: "focus-owner",
        label: "Focus owner",
        role: "Check document.activeElement to see what currently receives keyboard input.",
      },
      {
        id: "match",
        label: "Match",
        role: "Inspect whether the focused element matches :focus-visible before diagnosing the outline style.",
      },
      {
        id: "indicator",
        label: "Indicator",
        role: "Give the matching control a visible outline that survives changes of surface.",
      },
    ],
    confusedWith: [
      {
        slug: "focus-ring",
        difference: "A focus ring is the visible result. The selector is one way to decide when to apply it.",
      },
      {
        slug: "keyboard-navigation",
        difference: "A visible focus style cannot make an unreachable control keyboard operable.",
      },
    ],
    manualCheck: "Tab to a button, click it, and move to it from another focused control by script. Repeat with a text field. Compare the focused element, selector match, and visible result in each case.",
    vlintRules: [],
    cssPrimitives: [":focus", ":focus-visible", "outline"],
    agentPrompts: {
      vague: "Hide the ugly outline.",
      precise: "Keep a visible keyboard focus indicator. Style :focus-visible with an outline that works on both card and page backgrounds. Preserve native focus behavior for text inputs and unsupported browsers.",
    },
    faq: [
      {
        q: "Why did the ring appear after I clicked?",
        a: "An input that needs typing can merit a visible indicator even after pointer focus. The browser also considers user preferences. A pointer click alone cannot predict the match.",
      },
    ],
    primaryKeyword: "focus visible",
    specimenKind: "focus-ring",
    sources: [references["mdn-focus-visible"], references["wcag-2-4-7"], references["mdn-outline"]],
  },
  {
    slug: "inert-background",
    term: "Inert background",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "An inert subtree is unavailable for interaction. Its controls leave the tab order and its content is removed from the accessibility tree. A visible page behind a modal can therefore behave as if it were set aside.",
    whenToUse: ["Use a native modal dialog to let the browser handle the surrounding document. Consider inert for an inactive region that remains rendered, such as an offscreen panel."],
    whenNotToUse: ["Avoid applying inert to an ancestor that contains the active custom dialog. Give people a visible reason why the background cannot respond."],
    anatomy: [
      {
        id: "boundary",
        label: "Boundary",
        role: "Identify the part of the document that should be unavailable.",
      },
      {
        id: "active-region",
        label: "Active region",
        role: "Keep the active controls reachable and make the current interaction evident visually.",
      },
      {
        id: "restoration",
        label: "Restoration",
        role: "Remove only the restrictions introduced by this interaction. Preserve any earlier inactive state.",
      },
    ],
    confusedWith: [
      {
        slug: "focus-trap",
        difference: "Inert removes a set of destinations. A modal focus policy also chooses where to start, how to leave, and where to return.",
      },
      {
        slug: "scroll-chaining",
        difference: "Scroll containment handles a gesture at the end of a panel. Inert affects a wider set of interactions.",
      },
    ],
    manualCheck: "Open a second dialog from the first. Try pointer input, Tab, and screen reader navigation outside the active one. Close them in turn and check which controls return each time.",
    vlintRules: [],
    cssPrimitives: ["[inert]", ":modal"],
    agentPrompts: {
      vague: "Disable the background.",
      precise: "Open settings with a native modal dialog. While it is active, keep the page behind it out of keyboard and assistive navigation. Close the dialog and restore the opener without enabling an unrelated locked panel.",
    },
    faq: [
      {
        q: "How does inert differ from aria-hidden?",
        a: "Aria-hidden changes exposure to assistive technology but does not remove keyboard or pointer interaction. A focusable control inside an aria-hidden subtree can leave someone on an unnamed stop.",
      },
      {
        q: "Does inert dim the background?",
        a: "It has no built-in dimming treatment. Supply a visual cue such as a dialog backdrop, and ensure that the currently active controls are distinguishable.",
      },
    ],
    primaryKeyword: "html inert",
    specimenKind: "focus-trap",
    sources: [references["mdn-inert"], references["mdn-htmlelement-inert"], references["mdn-aria-hidden"]],
  },
  {
    slug: "escape-to-dismiss",
    term: "Escape to dismiss",
    aka: [],
    discipline: "design",
    pillar: "interaction",
    summary: "Escape offers a keyboard route out of a temporary interaction. In a dialog with an open suggestion list, the first Escape can close the list. A second can close the dialog.",
    whenToUse: ["Give each dismissible layer a cancellation path and define which layer owns the key. Keep a visible close or cancel action too."],
    whenNotToUse: ["Avoid binding a document-wide handler that closes every panel at once. Escape in an editor or an input method can already have a local meaning."],
    anatomy: [
      {
        id: "owner",
        label: "Owner",
        role: "Identify the innermost active interaction, including native control behavior.",
      },
      {
        id: "outcome",
        label: "Outcome",
        role: "Separate cancelling a tentative selection from discarding a saved change.",
      },
      {
        id: "return",
        label: "Return",
        role: "After dismissal, restore a meaningful focus destination in the layer that remains.",
      },
    ],
    confusedWith: [
      {
        slug: "focus-trap",
        difference: "Focus containment determines which controls are reachable while a dialog stays open. Escape can end the interaction.",
      },
      {
        slug: "combobox",
        difference: "A combobox can consume Escape to dismiss its own popup and leave the surrounding dialog active.",
      },
    ],
    manualCheck: "Open a dialog and its popup. Press Escape once, pause, and inspect focus and field value. Press it again, then repeat using the visible controls on a phone.",
    vlintRules: [],
    agentPrompts: {
      vague: "Close on Escape.",
      precise: "Inside the edit dialog, let Escape dismiss the open suggestion list before it can cancel the form. Preserve the committed value and put focus back in the field. Keep a visible Cancel button.",
    },
    faq: [
      {
        q: "Should I listen for keydown on every dialog?",
        a: "A native modal dialog has a cancel event for close requests. Start with its behavior and add handling only for the workflow you need. Test nested controls for duplicate dismissals.",
      },
      {
        q: "What about unsaved work?",
        a: "Decide what cancellation preserves. If closing would discard substantial changes, keep a recoverable draft or let the person review the consequence before losing it.",
      },
    ],
    primaryKeyword: "escape key close modal",
    specimenKind: "modal-dialog",
    sources: [
      references["apg-modal-dialog"],
      references["mdn-the-dialog-cancel-event"],
      references["apg-combobox"],
      references["mdn-popover-api"],
    ],
  },
  {
    slug: "hit-slop",
    term: "Hit slop",
    aka: ["Extended hit area"],
    discipline: "design",
    pillar: "interaction",
    summary: "Hit slop extends the area that can start a press beyond the visible bounds of a control. A thin drag handle can have a larger hit area without drawing a thicker divider.",
    whenToUse: ["Help someone start a gesture on a small mark where there is enough surrounding room. On the web, start by increasing the padding of the actual button."],
    whenNotToUse: ["If neighboring controls already touch, invisible expansion can make one steal presses from the other. Change the layout or group less frequent actions."],
    anatomy: [
      {
        id: "visible-mark",
        label: "Visible mark",
        role: "Identify what draws attention, such as a 12px close icon.",
      },
      {
        id: "receiver",
        label: "Receiver",
        role: "Measure the effective press area and the bounds of its parent.",
      },
      {
        id: "conflict",
        label: "Conflict",
        role: "Check which control receives a press in the space between two targets.",
      },
    ],
    confusedWith: [
      {
        slug: "touch-target-size",
        difference: "Target size describes the whole active region. Hit slop describes the extra reach beyond the visible control.",
      },
      {
        slug: "kinetic-feedback",
        difference: "Press feedback tells someone which target responded after the press began.",
      },
    ],
    manualCheck: "Tap outside the ink but inside the intended target. Try the boundary with the adjacent action and the edge of the parent. Record which action fires at each point.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "The active area is smaller than the visual spacing suggests",
        status: "enforced",
        expectedSignal: "On a touch view, inspect the button and its neighbors. Test any platform-specific extension on that platform.",
      },
    ],
    cssPrimitives: ["padding", "min-block-size"],
    agentPrompts: {
      vague: "Make the icon easier to tap.",
      precise: "Keep the close icon at 12px and center it in a 44px button. Keep the button inside the card, preserve separate space for the next action, and show focus around the whole button.",
    },
    faq: [
      {
        q: "Does a margin enlarge the button?",
        a: "A CSS margin separates boxes. Padding inside a button can enlarge its active box. In React Native, Pressable exposes hitSlop and constrains the extension to parent bounds.",
      },
    ],
    primaryKeyword: "hit slop",
    specimenKind: "touch-target",
    sources: [
      references["react-native-pressable"],
      references["wcag-2-5-8"],
      references["jetpack-compose-accessible-controls"],
    ],
  },
];
