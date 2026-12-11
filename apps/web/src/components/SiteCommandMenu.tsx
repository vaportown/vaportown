// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ComponentProps } from "react";
import { CommandMenu } from "@vaportown/ui/CommandMenu";
import { WORKFLOWS, workflowPath } from "../data/system-nav";

type Props = ComponentProps<typeof CommandMenu> & { go: (path: string) => void };

export default function SiteCommandMenu({ go, items, ...props }: Props) {
  const workflows = WORKFLOWS.map(item => ({
    id: "cmd-workflow-" + item.slug,
    label: item.title,
    description: item.summary,
    group: "Workflows",
    keywords: ["workflow", item.purpose, item.mode, item.host],
    onSelect: () => go(workflowPath(item)),
  }));
  return <CommandMenu {...props} items={[...items, ...workflows]} />;
}
