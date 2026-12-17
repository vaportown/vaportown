// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as music from '../index.mjs';
import {exportFile} from './export-files.mjs';

self.onmessage = ({data}) => {
  try {
    // A Blob is immutable. Structured cloning lets the browser share its backing store.
    self.postMessage({blob: exportFile(data, music)});
  } catch (error) {
    self.postMessage({error: error?.message || 'Audio export failed. Shorten the score and try again.'});
  }
};
