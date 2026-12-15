// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useState } from "react";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { CLI_QUICK_HOSTS, CLI_QUICK_SETUP, MAC_DMG_URL, MAC_VERSION } from "../data/product";
import { trackEvent } from "../lib/analytics";
import { SETUP } from "../data/guide-setup";
import { ProductSetup } from "./AgentSetup";
import { TerminalFrame } from "./TerminalFrame";

export function MacDownload({ location }: { readonly location: string }) {
  return (
    <a href={MAC_DMG_URL} className="btn btn-primary"
      onClick={() => void trackEvent("download_cta_clicked", { cta_location: location, cta_target: "mac_dmg" })}>
      <NerdGlyph name="apple" />
      <span>Download Vapor for Mac</span>
    </a>
  );
}

export function CliInstall({ interactive = true, anchor = false }: {
  readonly interactive?: boolean;
  readonly anchor?: boolean;
}) {
  return (
    <>
      <TerminalFrame
        title={CLI_QUICK_HOSTS}
        commands={[CLI_QUICK_SETUP]}
        copyEventTarget="cli"
        interactive={interactive}
      />
      <ProductSetup request={SETUP.vapor} interactive={interactive} anchor={anchor} />
    </>
  );
}

export function HomeInstall({ interactive = true, download = false }: {
  readonly interactive?: boolean;
  readonly download?: boolean;
}) {
  const [selected, select] = useState<string>(() =>
    interactive && download && typeof window !== "undefined" && window.location.hash === "#cli" ? "cli" : "mac",
  );
  useEffect(() => {
    if (!download) return;
    const useBookmark = () => {
      const hash = window.location.hash;
      if (hash === "#mac" || hash === "#cli") select(hash.slice(1));
    };
    useBookmark();
    window.addEventListener("hashchange", useBookmark);
    return () => window.removeEventListener("hashchange", useBookmark);
  }, [download]);
  const mac = (
    <div className="home-install-mac">
      <p>Apple silicon, macOS 14+ · v{MAC_VERSION}</p>
      <MacDownload location={download ? "download_mac_option" : "home_hero_mac_card"} />
      <ProductSetup request={SETUP.mac} interactive={interactive} />
    </div>
  );
  const options = [
    { id: "mac", anchorId: download ? "mac" : undefined, label: "Mac app", content: mac },
    { id: "cli", anchorId: download ? "cli" : undefined, label: "CLI only", content: <CliInstall interactive={interactive} /> },
  ];
  if (!interactive) {
    return (
      <div className="home-install">
        {options.map(({ id, anchorId, label, content }) => (
          <div key={id} id={anchorId}>
            <h2 className="eyebrow-quiet">{label}</h2>
            {content}
          </div>
        ))}
      </div>
    );
  }
  return <Tabs className="home-install" ariaLabel="Install Vapor" selectedKey={selected} onSelectionChange={select} items={options} />;
}
