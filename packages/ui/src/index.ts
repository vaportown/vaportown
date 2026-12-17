// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export { Accordion, type AccordionItem, type AccordionProps } from "./Accordion.js";
export {
  APPEARANCE_MODES,
  APPEARANCE_PALETTES,
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  applyAppearanceToDocument,
  formatAppearanceLabel,
  isAppearanceMode,
  isAppearancePalette,
  parseStoredAppearance,
  readStoredAppearance,
  readSystemPrefersDark,
  resolveAppearanceMode,
  setAppearancePreference,
  useAppearance,
  type AppearanceMode,
  type AppearancePalette,
  type AppearancePreference,
  type ResolvedAppearanceMode,
} from "./appearance.js";
export { AppearanceMenu } from "./AppearanceMenu.js";
export {
  AnnouncementBanner,
  Callout,
  StatusBadge,
  type AnnouncementBannerProps,
  type BadgeTone,
  type CalloutProps,
  type CalloutTone,
  type StatusBadgeProps,
} from "./Banner.js";
export {
  BottomSheet,
  type BottomSheetDetent,
  type BottomSheetProps,
} from "./BottomSheet.js";
export {
  Breadcrumb,
  collapseBreadcrumbItems,
  type BreadcrumbEntry,
  type BreadcrumbItem,
  type BreadcrumbProps,
} from "./Breadcrumb.js";
export { Chip, type ChipProps, type ChipTone } from "./Chip.js";
export { CommandMenu, type CommandItem, type CommandMenuProps } from "./CommandMenu.js";
export { Drawer, type DrawerProps, type DrawerSide } from "./Drawer.js";
export {
  DropdownMenu,
  type DropdownGroup,
  type DropdownItem,
  type DropdownMenuProps,
} from "./DropdownMenu.js";
export {
  EmptyState,
  type EmptyStateAction,
  type EmptyStateActionSlot,
  type EmptyStateProps,
} from "./EmptyState.js";
export { AnchoredPopover, ModalSheet, remapModalReturnFocus } from "./primitives.js";
export {
  Kbd,
  ShortcutText,
  detectIsMac,
  matchWholeShortcut,
  parseShortcutText,
  type KbdPlatform,
  type KbdProps,
  type ShortcutTextProps,
  type ShortcutTextSegment,
} from "./Kbd.js";
export {
  NERD_GLYPHS,
  NerdGlyph,
  type NerdGlyphName,
  type NerdGlyphProps,
  type NerdGlyphSize,
} from "./NerdGlyph.js";
export {
  Popover,
  type PopoverPlacement,
  type PopoverProps,
} from "./Popover.js";
export {
  ProgressBar,
  computeProgressMetrics,
  type ProgressBarProps,
  type ProgressMetrics,
} from "./ProgressBar.js";
export {
  SegmentedControl,
  nextSegmentedIndex,
  type SegmentedControlProps,
  type SegmentedOption,
  type SegmentedSize,
} from "./SegmentedControl.js";
export {
  ShortcutCheatsheet,
  type ShortcutCheatsheetProps,
} from "./ShortcutCheatsheet.js";
export {
  createShortcutMachineState,
  DEFAULT_CHORD_TIMEOUT_MS,
  formatShortcutKeys,
  stepShortcutMachine,
  type KeyEventInput,
  type ShortcutBinding,
  type ShortcutMachineState,
  type ShortcutStepResult,
} from "./shortcuts-machine.js";
export {
  SiteFooter,
  type FooterColumn,
  type FooterLinkItem,
  type SiteFooterProps,
} from "./SiteFooter.js";
export {
  SiteHeader,
  measureSiteHeader,
  type BrandMenuAction,
  type HeaderNavDropdown,
  type HeaderNavLink,
  type SiteHeaderProps,
} from "./SiteHeader.js";
export {
  Skeleton,
  clampSkeletonLines,
  formatSkeletonSize,
  type SkeletonProps,
  type SkeletonVariant,
} from "./Skeleton.js";
export {
  SplitView,
  clampSplitRatio,
  normalizeSplitBounds,
  stepSplitRatio,
  type SplitViewProps,
} from "./SplitView.js";
export {
  Stepper,
  getStepperStepState,
  type StepperOrientation,
  type StepperProps,
  type StepperStep,
  type StepperStepState,
} from "./Stepper.js";
export { Switch, type SwitchProps } from "./Switch.js";
export { Tabs, type TabItem, type TabsProps } from "./Tabs.js";
export {
  ToastProvider,
  useToast,
  type ToastInput,
  type ToastTone,
} from "./Toast.js";
export { Tooltip, type TooltipProps } from "./Tooltip.js";
export {
  useGlobalShortcuts,
  type ShortcutHandlerBinding,
} from "./useGlobalShortcuts.js";
