// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { installObjectHasOwnPolyfill } from "./lib/object-has-own-polyfill";
import { installObservability, trackPageView } from "./lib/analytics";

installObjectHasOwnPolyfill();
installObservability();
trackPageView("/404");
