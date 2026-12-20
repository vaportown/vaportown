// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter } from "./atlas";
import { structureTop, type Ground } from "./ground";
import type { Camera } from "./render";

// DataSF address points (3mea-di5p), analysis neighborhoods (j2bu-swwd),
// and linked tenancy records as of 2026-12-20. Keep the original coordinates
// separate from the compressed block and frontage used in the game.
export const offices = [
  { name: "Cursor", address: "295 Bay St", area: "North Beach", status: "lease",
    lon: -122.411648603, lat: 37.805748652, base: 2, dx: -32, dz: -32,
    note: "Former Northpoint Theatre. JLL lists Cursor as the sole tenant.", source: "https://invest.jll.com/us/en/listings/office/295-bay-street" },
  { name: "Databricks", address: "1 Sansome St", area: "Financial District/South Beach", status: "observed",
    lon: -122.400940443, lat: 37.790485158, base: 0, dx: -16, dz: 16,
    note: "Opened its new headquarters in November 2026.", source: "https://www.databricks.com/blog/databricks-doubles-down-ai-products-opens-new-235000-square-foot-san-francisco-headquarters" },
  { name: "Salesforce", address: "415 Mission St", area: "Financial District/South Beach", status: "observed",
    lon: -122.397097479, lat: 37.78993419, base: 0, dx: 24, dz: 24,
    note: "Salesforce Tower is the global headquarters.", source: "https://www.salesforce.com/company/ohana-floors-san-francisco/" },
  { name: "Anthropic", address: "500 Howard St", area: "Financial District/South Beach", status: "observed",
    lon: -122.396689376, lat: 37.788433288, base: 0, dx: 16, dz: 64,
    note: "Headquarters at Foundry Square IV.", source: "https://www.sfchronicle.com/realestate/article/anthropic-office-lease-22192053.php" },
  { name: "Anthropic", address: "300 Howard St", area: "Financial District/South Beach", status: "planned",
    lon: -122.394525894, lat: 37.789916951, base: 0, dx: 64, dz: 32,
    note: "A headquarters move is expected in 2027.", source: "https://www.sfchronicle.com/realestate/article/anthropic-office-lease-22192053.php" },
  { name: "181 Fremont", address: "181 Fremont St", area: "Financial District/South Beach", status: "lease",
    lon: -122.395345839, lat: 37.789592307, base: 0, dx: 64, dz: 16,
    note: "Shared tower. Mercor and Anthropic registered here. Perplexity signed a sublease.", source: "https://www.sfchronicle.com/realestate/article/amazon-leaving-sf-office-22156355.php" },
  { name: "Google", address: "345 Spear St", area: "Financial District/South Beach", status: "observed",
    lon: -122.390082704, lat: 37.789546864, base: 0, dx: 80, dz: 32,
    note: "Hills Plaza offices on the waterfront.", source: "https://about.google/company-info/locations/" },
  { name: "Harvey", address: "201 Third St", area: "Financial District/South Beach", status: "observed",
    lon: -122.400057984, lat: 37.784862749, base: 0, dx: -16, dz: 80,
    note: "Legal AI headquarters near Yerba Buena Gardens.", source: "https://sfstandard.com/2026/04/07/i-leaderboard-san-francisco-office/" },
  { name: "NVIDIA", address: "1090 Dr Maya Angelou Ln", area: "Mission Bay", status: "lease",
    lon: -122.389125381, lat: 37.774863423, base: 10, dx: 32, dz: 16,
    note: "Mission Rock Building B. City registration began in November 2026.", source: "https://sfstandard.com/2025/11/20/nvidia-san-francisco-office-lease/" },
  { name: "OpenAI", address: "1455 Third St", area: "Mission Bay", status: "observed",
    lon: -122.388772581, lat: 37.770060965, base: 10, dx: 32, dz: 64,
    note: "Registered office on a two-building campus.", source: "https://openai.com/policies/privacy-policy/" },
  { name: "OpenAI", address: "1515 Third St", area: "Mission Bay", status: "observed",
    lon: -122.389064126, lat: 37.769096667, base: 10, dx: 32, dz: 80,
    note: "A pedestrian bridge connects the two buildings.", source: "https://www.sfchronicle.com/realestate/article/openai-s-f-uber-lease-18451102.php" },
  { name: "Scale AI", address: "650 Townsend St", area: "South of Market", status: "observed",
    lon: -122.403318267, lat: 37.770710342, base: 9, dx: 64, dz: 32,
    note: "Converted industrial building in Showplace Square.", source: "https://sfstandard.com/2026/04/07/i-leaderboard-san-francisco-office/" },
  { name: "Exa", address: "3180 18th St", area: "Mission", status: "observed",
    lon: -122.414600537, lat: 37.762384945, base: 4, dx: -16, dz: -16,
    note: "Exa took over the Pioneer Building in August 2026 after OpenAI and xAI.", source: "https://www.sfchronicle.com/realestate/article/sf-startup-exa-openai-elon-musk-22392207.php" },
  { name: "Thinking Machines Lab", address: "2300 Harrison St", area: "Mission", status: "lease",
    lon: -122.4128219, lat: 37.760513428, base: 4, dx: 16, dz: 16,
    note: "Full-building lease and city registration in the Mission.", source: "https://www.bizjournals.com/sanfrancisco/news/2025/08/05/thinking-machines-2300-harrison.html" },
] as const;

export function addressView(i: number, field: Ground, u: Int32Array): Camera {
  const { base, dx, dz } = offices[i]!, scale = field.side / 1024;
  const origin = base === 9 ? { x: 432 * scale, z: 560 * scale }
    : base === 10 ? { x: 576 * scale, z: 640 * scale } : districtCenter(u, base);
  // Only the intervening blocks expand. Each door keeps its offset from
  // its avenue, including on the larger map.
  const offset = (d: number) => d + (base > 8 ? (scale - 1) * Math.floor(d / 48) * 48 : 0);
  const x = origin.x + offset(dx), z = origin.z + offset(dz);
  const ground = Math.floor(field.orbitLevel(x, z));
  const top = structureTop(field, x, z, ground, 255, 5);
  return { x: x + .5, z: z + .5, y: ground + Math.max(5, (top - ground) * .72),
    yaw: dx < 0 ? -.54 : .6, pitch: .72, far: Math.max(72, (top - ground) * 1.53) };
}
