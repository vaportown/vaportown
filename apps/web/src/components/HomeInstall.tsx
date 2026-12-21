// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState, type ReactNode } from "react";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { CLI_QUICK_HOSTS, CLI_QUICK_SETUP, MAC_DMG_URL, MAC_VERSION } from "../data/product";
import { trackEvent } from "../lib/analytics";
import { SETUP } from "../data/guide-setup";
import { ProductSetup } from "./AgentSetup";
import { TerminalFrame } from "./TerminalFrame";

export function MacDownload({ location }: { readonly location: string }) {
  return (
    <a href={MAC_DMG_URL} className="btn btn-primary" data-type={location === "home_hero_mac_card" ? "reading" : "ui"}
      onClick={() => void trackEvent("download_cta_clicked", { cta_location: location, cta_target: "mac_dmg" })}>
      <NerdGlyph name="apple" />
      <span>Download Vapor for Mac</span>
    </a>
  );
}

export function MacInstall({ interactive, location, children }: {
  readonly interactive: boolean;
  readonly location: string;
  readonly children?: ReactNode;
}) {
  return (
    <>
      <p data-type={location === "home_hero_mac_card" ? "reading" : "ui"}>Apple silicon, macOS 14+ · v{MAC_VERSION}</p>
      <MacDownload location={location} />
      {children}
      <ProductSetup request={SETUP.mac} interactive={interactive} />
    </>
  );
}

export function CliInstall({ interactive = true, anchor = false, title = CLI_QUICK_HOSTS, children }: {
  readonly interactive?: boolean;
  readonly anchor?: boolean;
  readonly title?: string;
  readonly children?: ReactNode;
}) {
  return (
    <>
      <TerminalFrame
        title={title}
        commands={[CLI_QUICK_SETUP]}
        copyEventTarget="cli"
        interactive={interactive}
      />
      {children}
      <ProductSetup request={SETUP.vapor} interactive={interactive} anchor={anchor} />
    </>
  );
}

export function HomeInstall({ interactive = true }: { readonly interactive?: boolean }) {
  const [selected, select] = useState("mac");
  const mac = (
    <div className="home-install-mac">
      <MacInstall location="home_hero_mac_card" interactive={interactive} />
    </div>
  );
  const options = [
    { id: "mac", label: <span data-type="reading">Mac app</span>, content: mac },
    { id: "cli", label: <span data-type="reading">CLI only</span>, content: <CliInstall interactive={interactive} /> },
  ];
  if (!interactive) {
    return (
      <div className="home-install">
        {options.map(({ id, label, content }) => (
          <div key={id}>
            <h2 className="eyebrow-quiet">{label}</h2>
            {content}
          </div>
        ))}
      </div>
    );
  }
  return <Tabs className="home-install" ariaLabel="Install Vapor" selectedKey={selected} onSelectionChange={select} items={options} />;
}
