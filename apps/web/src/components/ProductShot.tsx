// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { MacMenuBar, MacWindowTitleBar } from "@vaportown/mockups/mac-window";
import "@vaportown/phonemock/frame.css";

/**
 * Product pictures on this site are screenshots of the shipping UI, not drawings.
 * `app-*.webp` come from Vapor.app's real SwiftUI views (`scripts/render-marketing.sh` in
 * vaportown/vapor-mac) and `browser-*.webp` from Vapor Browser's real handoff window
 * (`scripts/render-marketing.sh` in vaportown/vapor-browser), both rendered over synthetic state.
 */
export type AppShotName =
  | "add-account"
  | "browser"
  | "account-menu"
  | "accounts"
  | "first-run"
  | "settings"
  | "dispatch"
  | "tasks";

export type BrowserShotName = "sign-in" | "two-factor" | "returned";
export type PhoneShotName = "tasks" | "pool";

export function PanelShot({
  name,
  alt,
  eager = false,
}: {
  readonly name: AppShotName;
  readonly alt: string;
  readonly eager?: boolean;
}) {
  const isWindow = name === "settings";
  return (
    <img
      className={isWindow ? "ps-panel ps-settings" : "ps-panel"}
      src={`/product/app-${name}.webp`}
      alt={alt}
      width={isWindow ? 960 : 396}
      height={isWindow ? 620 : 516}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}

/** One panel hanging from the menu bar on a desktop wallpaper. */
export function MenuBarPanel({
  name,
  alt,
  shot,
  wallpaper = "indigo",
  eager = false,
}: {
  readonly name: AppShotName;
  readonly alt: string;
  readonly shot?: string;
  readonly wallpaper?: "indigo" | "sage" | "amber";
  readonly eager?: boolean;
}) {
  return (
    <figure className="sl-desktop ps-solo" data-wallpaper={wallpaper} data-shot={shot}>
      <MacMenuBar activeVapor />
      <PanelShot name={name} alt={alt} eager={eager} />
    </figure>
  );
}

/** Real Vapor for iOS simulator capture inside the Phonemock phone frame. */
export function PhoneShot({
  name,
  alt,
  eager = false,
}: {
  readonly name: PhoneShotName;
  readonly alt: string;
  readonly eager?: boolean;
}) {
  return (
    <div className="ps-phone phonemock-frame">
      <div className="phonemock-frame-body">
        <img
          className="ps-phone-img"
          src={`/product/ios-${name}.webp`}
          srcSet={`/product/ios-${name}.webp 520w, /product/ios-${name}-native.webp 1179w`}
          sizes="(max-width: 720px) 224px, 248px"
          alt={alt}
          width={260}
          height={564}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
        />
      </div>
    </div>
  );
}

/** Mac menu bar panel beside the iOS companion app, rendered from both real apps' views. */
export function AppDevicesHero({
  shot,
  wallpaper = "indigo",
}: {
  readonly shot?: string;
  readonly wallpaper?: "indigo" | "sage" | "amber";
}) {
  return (
    <figure className="sl-desktop ps-duo" data-wallpaper={wallpaper} data-shot={shot}>
      <MacMenuBar activeVapor />
      <div className="ps-duo-stage">
        <PanelShot
          name="dispatch"
          eager
          alt="The Vapor menu with a prompt to add retries to a webhook sender, one session waiting for permission, three working sessions, and four usage meters."
        />
        <PhoneShot
          name="tasks"
          eager
          alt="Vapor for iOS showing live multi-Mac Tasks across Mac Studio and MacBook: one blocked session waiting for input and one working session, above the Tasks, Pool, Hosts and Settings tab bar."
        />
      </div>
    </figure>
  );
}

/** A Vapor Browser window: title bar drawn here, contents are the real page and footer. */
export function BrowserShot({
  name,
  alt,
  shot,
}: {
  readonly name: BrowserShotName;
  readonly alt: string;
  readonly shot?: string;
}) {
  return (
    <figure className="ps-win" data-shot={shot}>
      <MacWindowTitleBar title="Fernhill Console — work [tab_1]" />
      <img
        src={`/product/browser-${name}.webp`}
        alt={alt}
        width={1040}
        height={700}
        loading="lazy"
        decoding="async"
      />
    </figure>
  );
}

/** Copy on one side, a product picture on the other. */
export function FeatureRow({
  title,
  children,
  figure,
  flip = false,
  wide = false,
}: {
  readonly title: ReactNode;
  readonly children: ReactNode;
  readonly figure: ReactNode;
  readonly flip?: boolean;
  readonly wide?: boolean;
}) {
  return (
    <div className="ps-row" data-flip={flip || undefined} data-wide={wide || undefined}>
      <div className="ps-copy">
        <h3>{title}</h3>
        {children}
      </div>
      <div className="ps-fig">{figure}</div>
    </div>
  );
}
