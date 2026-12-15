// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The homepage, its static HTML, and the guides introduce the same concepts.
export const WORK = {
  // claim[work.missions]
  mission: "A Mission is a unit of work with one or more sessions. It can start from one prompt and continue on its own when you give it a trigger.",
  // claim[work.missions]
  session: "A harness is one AI subscription profile on a host. A session is one conversation with a harness. Its trail is the portable record of that conversation, even if Vapor switches harnesses.",
  // claim[work.field]
  field: "Your Field is the work and knowledge you share with your agents. Forum is the discussion view in your Field.",
  // claim[work.missions]
  workflow: "A Workflow is a reusable procedure a Mission can follow.",
} as const;

export const SHARE_APP = [
  // claim[work.apps]
  "Share the design of a reading list. Anyone with the signed file can reuse and share the design. Review the text before sending it. Your items and favorites stay on your device.",
  "On Mac, open **Settings** and choose **Tools**. Select **Open Apps on this Mac**, then choose **New app**. Name it Books and choose **Create app**. Choose **Add item**, enter a title, and click **Save**. Click **Share**, review the design, then click **Share app**. Send the file to a friend.",
  "Your friend chooses **Open app**, reviews the file, and chooses **Add app**. Their copy starts empty.",
  "In your own terminal on the default local host, run `vapor tui` and press `6` for **Apps**. Press `n`, type a name, and press Enter. Press `n` again, type a title, and press Enter. Press `s` to review the design, then press Enter. Type a new file path ending in `.json`, such as `books.vapor-app.json`, and press Enter to save. To receive a design, press `o` in **Apps**, enter the file path, and press Enter. Review it, then press `a` for **Add app**.",
] as const;
