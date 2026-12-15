// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const ENTERPRISE_PRICE = "From $5,000/month for small teams";
export const ENTERPRISE_SUPPORT = "helps your team set up Vapor and run several agents at once. Your support and feature requests get priority.";
export const ENTERPRISE_BEN = "https://www.linkedin.com/in/hraness";
export const PORTAL_PATH = "/account";
export const BOOKING_PATH = `${PORTAL_PATH}?enterprise=1`;
export const BOOKING_REQUIREMENT = "Booking requires Vapor Pro.";
export const COMMERCIAL_LICENSING = {
  title: "Commercial licensing",
  description: "Use Vapor locally for free at work. Need additional rights to embed or host Vapor for customers? We negotiate licenses separately from Enterprise support.",
  source: "Read the source license",
  action: "Discuss licensing",
} as const;
export const ENTERPRISE_STEPS = [
  "Create a Vapor account or sign in. Verify your email with the link we send.",
  "Subscribe to Vapor Pro. If you have Pro, skip checkout.",
  "Ben emails you his calendar link. Choose a time for your call.",
];
