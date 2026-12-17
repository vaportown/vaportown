// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { startNotFoundOcean } from "./lib/not-found-ocean";

const ocean = document.querySelector<HTMLDivElement>(".not-found-ocean");
if (ocean) startNotFoundOcean(ocean);
