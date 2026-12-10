// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

declare module "vapor-music" {
  export interface VaporRenderMix {
    readonly left: Float32Array;
    readonly right: Float32Array;
    readonly rate: number;
  }
  export interface VaporSpectrogramResult {
    readonly data: Float32Array;
    readonly columns: number;
    readonly rows: number;
    readonly low: number;
    readonly high: number;
  }
  export function render(
    score: string,
    options?: { readonly rate?: number },
  ): VaporRenderMix;
  export function spectrogram(
    left: Float32Array,
    right: Float32Array,
    rate: number,
    options?: {
      readonly columns?: number;
      readonly rows?: number;
      readonly low?: number;
      readonly high?: number;
      readonly size?: number;
    },
  ): VaporSpectrogramResult;
}
