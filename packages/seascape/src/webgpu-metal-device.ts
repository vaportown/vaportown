// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * WebGPU / Apple Metal hardware capability probe, device bootstrap, and
 * shared Nanite-inspired 4×4×4 64-bit voxel brick math utilities.
 *
 * WebGPU maps directly onto Apple Metal (MTLDevice / MSL) on macOS & iOS
 * (Safari/WebKit and Chromium/Dawn), Vulkan on Linux/Android, and D3D12 on Windows.
 */

import { isSoftwareRendererLabel } from "./render-governor.js";

export interface MetalWebGpuCapabilities {
  readonly available: boolean;
  readonly isAppleMetal: boolean;
  readonly backendLabel: string;
  readonly vendor: string;
  readonly architecture: string;
  readonly description: string;
  readonly hasF16: boolean;
  readonly hasSubgroups: boolean;
  readonly hasTimestampQuery: boolean;
  readonly preferredFormat: string;
  readonly maxStorageBufferBindingSize: number;
  readonly maxComputeWorkgroupSizeX: number;
  readonly reason?: string;
}

export interface MetalWebGpuHandle {
  readonly adapter: GPUAdapterLike;
  readonly device: GPUDeviceLike;
  readonly caps: MetalWebGpuCapabilities;
}

/* Minimal structural WebGPU types so apps/web compiles cleanly without @webgpu/types */
export interface GPUAdapterInfoLike {
  readonly vendor?: string;
  readonly architecture?: string;
  readonly device?: string;
  readonly description?: string;
}

export interface GPUAdapterLike {
  readonly features: ReadonlySet<string>;
  readonly limits: {
    readonly maxStorageBufferBindingSize: number;
    readonly maxComputeWorkgroupSizeX: number;
  };
  readonly info?: GPUAdapterInfoLike;
  readonly isFallbackAdapter?: boolean;
  requestDevice(descriptor?: {
    readonly requiredFeatures?: readonly string[];
    readonly requiredLimits?: Record<string, number>;
  }): Promise<GPUDeviceLike>;
}

export interface GPUDeviceLike {
  readonly features: ReadonlySet<string>;
  readonly limits: {
    readonly maxStorageBufferBindingSize: number;
    readonly maxComputeWorkgroupSizeX: number;
  };
  readonly queue: GPUQueueLike;
  readonly lost: Promise<{ readonly message: string; readonly reason?: string }>;
  createShaderModule(desc: { readonly label?: string; readonly code: string }): unknown;
  createBuffer(desc: {
    readonly label?: string;
    readonly size: number;
    readonly usage: number;
    readonly mappedAtCreation?: boolean;
  }): GPUBufferLike;
  createTexture(desc: {
    readonly label?: string;
    readonly size: readonly [number, number] | readonly [number, number, number];
    readonly format: string;
    readonly usage: number;
    readonly dimension?: "2d" | "3d";
    readonly mipLevelCount?: number;
  }): GPUTextureLike;
  createSampler(desc?: {
    readonly magFilter?: "nearest" | "linear";
    readonly minFilter?: "nearest" | "linear";
    readonly mipmapFilter?: "nearest" | "linear";
    readonly maxAnisotropy?: number;
    readonly addressModeU?: "clamp-to-edge" | "repeat" | "mirror-repeat";
    readonly addressModeV?: "clamp-to-edge" | "repeat" | "mirror-repeat";
    readonly addressModeW?: "clamp-to-edge" | "repeat" | "mirror-repeat";
  }): unknown;
  createBindGroupLayout(desc: unknown): unknown;
  createPipelineLayout(desc: unknown): unknown;
  createBindGroup(desc: unknown): unknown;
  createComputePipeline(desc: unknown): GPUComputePipelineLike;
  createRenderPipeline(desc: unknown): GPURenderPipelineLike;
  createComputePipelineAsync?(desc: unknown): Promise<GPUComputePipelineLike>;
  createRenderPipelineAsync?(desc: unknown): Promise<GPURenderPipelineLike>;
  createCommandEncoder(desc?: { readonly label?: string }): GPUCommandEncoderLike;
  createQuerySet?(desc: { readonly type: "timestamp"; readonly count: number }): unknown;
  destroy(): void;
}

export interface GPUBufferLike {
  readonly size: number;
  readonly mapState: "unmapped" | "pending" | "mapped";
  mapAsync(mode: number): Promise<void>;
  getMappedRange(offset?: number, size?: number): ArrayBuffer;
  unmap(): void;
  destroy(): void;
}

export interface GPUTextureLike {
  createView(desc?: unknown): unknown;
  destroy(): void;
}

export interface GPUQueueLike {
  writeBuffer(
    buffer: GPUBufferLike,
    bufferOffset: number,
    data: ArrayBufferView | ArrayBuffer,
    dataOffset?: number,
    size?: number,
  ): void;
  copyExternalImageToTexture(
    source: { readonly source: HTMLCanvasElement | OffscreenCanvas; readonly flipY?: boolean },
    destination: { readonly texture: GPUTextureLike; readonly mipLevel?: number },
    copySize: readonly [number, number],
  ): void;
  writeTexture?(
    destination: { readonly texture: GPUTextureLike; readonly mipLevel?: number },
    data: ArrayBufferView | ArrayBuffer,
    dataLayout: { readonly bytesPerRow: number; readonly rowsPerImage?: number },
    size: readonly [number, number] | readonly [number, number, number],
  ): void;
  submit(commandBuffers: readonly unknown[]): void;
  onSubmittedWorkDone(): Promise<void>;
}

export interface GPUComputePipelineLike {
  getBindGroupLayout(index: number): unknown;
}

export interface GPURenderPipelineLike {
  getBindGroupLayout(index: number): unknown;
}

export interface GPUComputePassEncoderLike {
  setPipeline(pipeline: GPUComputePipelineLike): void;
  setBindGroup(index: number, bindGroup: unknown): void;
  dispatchWorkgroups(x: number, y?: number, z?: number): void;
  end(): void;
}

export interface GPURenderPassEncoderLike {
  setPipeline(pipeline: GPURenderPipelineLike): void;
  setBindGroup(index: number, bindGroup: unknown): void;
  setVertexBuffer(slot: number, buffer: GPUBufferLike): void;
  setIndexBuffer(buffer: GPUBufferLike, format: "uint16" | "uint32"): void;
  draw(vertexCount: number, instanceCount?: number, firstVertex?: number, firstInstance?: number): void;
  drawIndexed(indexCount: number, instanceCount?: number): void;
  end(): void;
}

export interface GPUCommandEncoderLike {
  beginComputePass(desc?: unknown): GPUComputePassEncoderLike;
  beginRenderPass(desc: unknown): GPURenderPassEncoderLike;
  copyBufferToBuffer(
    src: GPUBufferLike,
    srcOffset: number,
    dst: GPUBufferLike,
    dstOffset: number,
    size: number,
  ): void;
  resolveQuerySet?(
    querySet: unknown,
    firstQuery: number,
    queryCount: number,
    destination: GPUBufferLike,
    destinationOffset: number,
  ): void;
  finish(): unknown;
}

export interface GPUCanvasContextLike {
  configure(config: {
    readonly device: GPUDeviceLike;
    readonly format: string;
    readonly alphaMode?: "opaque" | "premultiplied";
  }): void;
  getCurrentTexture(): GPUTextureLike;
}

interface NavigatorGpuLike {
  requestAdapter(opts?: { readonly powerPreference?: "high-performance" | "low-power" }): Promise<GPUAdapterLike | null>;
  getPreferredCanvasFormat(): string;
}

export const GPU_BUFFER_USAGE = {
  MAP_READ: 0x0001,
  MAP_WRITE: 0x0002,
  COPY_SRC: 0x0004,
  COPY_DST: 0x0008,
  INDEX: 0x0010,
  VERTEX: 0x0020,
  UNIFORM: 0x0040,
  STORAGE: 0x0080,
  INDIRECT: 0x0100,
  QUERY_RESOLVE: 0x0200,
} as const;

export const GPU_TEXTURE_USAGE = {
  COPY_SRC: 0x01,
  COPY_DST: 0x02,
  TEXTURE_BINDING: 0x04,
  STORAGE_BINDING: 0x08,
  RENDER_ATTACHMENT: 0x10,
} as const;

export const GPU_MAP_MODE_READ = 0x0001;

function getNavigatorGpu(): NavigatorGpuLike | null {
  if (typeof navigator === "undefined") return null;
  const gpu = (navigator as unknown as { gpu?: NavigatorGpuLike }).gpu;
  return gpu && typeof gpu.requestAdapter === "function" ? gpu : null;
}

export function isWebGpuSupportedInBrowser(): boolean {
  return getNavigatorGpu() !== null;
}

/**
 * Compiles a WebGPU compute pipeline off the main thread when the browser
 * supports `createComputePipelineAsync`, falling back synchronously otherwise.
 */
export function createComputePipelineCompat(
  device: GPUDeviceLike,
  desc: unknown,
): Promise<GPUComputePipelineLike> {
  if (typeof device.createComputePipelineAsync === "function") {
    return device.createComputePipelineAsync(desc);
  }
  return Promise.resolve(device.createComputePipeline(desc));
}

/**
 * Compiles a WebGPU render pipeline off the main thread when the browser
 * supports `createRenderPipelineAsync`, falling back synchronously otherwise.
 */
export function createRenderPipelineCompat(
  device: GPUDeviceLike,
  desc: unknown,
): Promise<GPURenderPipelineLike> {
  if (typeof device.createRenderPipelineAsync === "function") {
    return device.createRenderPipelineAsync(desc);
  }
  return Promise.resolve(device.createRenderPipeline(desc));
}

export async function acquireMetalWebGpuDevice(): Promise<MetalWebGpuHandle | null> {
  const gpu = getNavigatorGpu();
  if (!gpu) return null;

  try {
    const adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return null;

    const info = adapter.info ?? {};
    const vendor = String(info.vendor || "").trim();
    const architecture = String(info.architecture || "").trim();
    const description = String(info.description || info.device || "").trim();

    // Detect software WebGPU fallback adapters (SwiftShader/llvmpipe/lavapipe/etc.)
    // so software environments stay on the calibrated WebGL 2 path.
    const combinedDesc = `${vendor} ${architecture} ${description}`;
    if (adapter.isFallbackAdapter || isSoftwareRendererLabel(combinedDesc)) {
      return null;
    }

    const wantFeatures: string[] = [];
    for (const feat of ["shader-f16", "subgroups", "timestamp-query"]) {
      if (adapter.features.has(feat)) {
        wantFeatures.push(feat);
      }
    }

    const device = await adapter.requestDevice({
      requiredFeatures: wantFeatures,
    });

    const isMacOrIos =
      typeof navigator !== "undefined" &&
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
    const isAppleMetal =
      isMacOrIos || /apple|metal/i.test(combinedDesc);

    const preferredFormat = gpu.getPreferredCanvasFormat();
    const backendLabel = isAppleMetal
      ? `Apple Metal · WebGPU${architecture ? ` (${architecture})` : ""}`
      : `WebGPU${vendor ? ` (${vendor})` : ""}`;

    return {
      adapter,
      device,
      caps: {
        available: true,
        isAppleMetal,
        backendLabel,
        vendor: vendor || (isAppleMetal ? "apple" : "gpu"),
        architecture: architecture || (isAppleMetal ? "apple-gpu" : "unknown"),
        description: description || backendLabel,
        hasF16: device.features.has("shader-f16"),
        hasSubgroups: device.features.has("subgroups"),
        hasTimestampQuery: device.features.has("timestamp-query"),
        preferredFormat,
        maxStorageBufferBindingSize: device.limits.maxStorageBufferBindingSize,
        maxComputeWorkgroupSizeX: device.limits.maxComputeWorkgroupSizeX,
      },
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Shared Pure Math: Nanite 4×4×4 64-Bit Brick Bitmasks & SSE LOD Heuristic  */
/* -------------------------------------------------------------------------- */

export interface BrickBitmask64 {
  readonly lo: number;
  readonly hi: number;
}

/** Maps a local (x, y, z) coordinate in [0..3]^3 to its bit index [0..63]. */
export function voxelIndexInBrick(x: number, y: number, z: number): number {
  const cx = Math.max(0, Math.min(3, x | 0));
  const cy = Math.max(0, Math.min(3, y | 0));
  const cz = Math.max(0, Math.min(3, z | 0));
  return cx + (cy << 2) + (cz << 4);
}

/** Sets a voxel bit inside a 4×4×4 64-bit brick occupancy mask (two unsigned 32-bit halves). */
export function setBrickBit(mask: BrickBitmask64, x: number, y: number, z: number): BrickBitmask64 {
  const idx = voxelIndexInBrick(x, y, z);
  if (idx < 32) {
    return { lo: (mask.lo | (1 << idx)) >>> 0, hi: mask.hi >>> 0 };
  }
  return { lo: mask.lo >>> 0, hi: (mask.hi | (1 << (idx - 32))) >>> 0 };
}

/** Tests whether a local (x, y, z) voxel is occupied in a 4×4×4 64-bit brick mask. */
export function hasBrickBit(mask: BrickBitmask64, x: number, y: number, z: number): boolean {
  const idx = voxelIndexInBrick(x, y, z);
  if (idx < 32) {
    return (((mask.lo >>> idx) & 1) !== 0);
  }
  return (((mask.hi >>> (idx - 32)) & 1) !== 0);
}

function popcount32(v: number): number {
  let x = v >>> 0;
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** Counts total occupied micro-voxels in a 4×4×4 64-bit brick (range 0..64). */
export function popcountBrick(mask: BrickBitmask64): number {
  return popcount32(mask.lo) + popcount32(mask.hi);
}

/**
 * Computes exact projected screen-space pixel size of a single fine micro-voxel
 * at world distance `depth` for Nanite SSE LOD selection.
 */
export function computeVoxelScreenSpaceErrorPx(
  voxelSizeWorld: number,
  depthWorld: number,
  viewportHeightPx: number,
  fovYDeg: number,
): number {
  const safeDepth = Math.max(depthWorld, 1e-3);
  const halfTan = Math.tan(((fovYDeg * Math.PI) / 180) * 0.5);
  const focalPx = (viewportHeightPx * 0.5) / Math.max(halfTan, 1e-4);
  return (voxelSizeWorld * focalPx) / safeDepth;
}

/** Classifies a brick into Fine (1×1×1 micro-voxels) vs Coarse (4×4×4 Nanite proxy). */
export function classifyNaniteBrickLod(
  voxelSizeWorld: number,
  depthWorld: number,
  viewportHeightPx: number,
  fovYDeg: number,
  sseThresholdPx: number,
): "fine" | "coarse" {
  const px = computeVoxelScreenSpaceErrorPx(voxelSizeWorld, depthWorld, viewportHeightPx, fovYDeg);
  return px >= sseThresholdPx ? "fine" : "coarse";
}
