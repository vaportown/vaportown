// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import * as THREE from "three";
import { Kbd } from "@vaportown/ui";
import {
  CLOUD_FORMATION_PROFILES,
  evaluateSolarState,
  generateBathymetryTextureData,
  toFftEngineParams,
  type LeonidaOceanParams,
} from "@vaportown/mockups/leonida-ocean";
import { OceanFftGpuEngine } from "./ocean-fft-gpu";
import { OceanPdeGpuEngine } from "./ocean-pde-gpu";
import { SkyAtmosphereGpuEngine } from "./sky-atmosphere-gpu";
import { VolumetricCloudsGpuEngine } from "./volumetric-clouds-gpu";
import { LeonidaPostPipeline } from "./leonida-postprocess";

const DISPLAY_INSPECT_INDEX: Record<LeonidaOceanParams["displayMode"], number> = {
  "cinema-agx": 0,
  "pbr-neutral": 0,
  "inspect-bathymetry": 1,
  "inspect-seabed": 2,
  "inspect-normals": 3,
  "inspect-biolum": 4,
};


import {
  STAR_SPHERE_VERT,
  STAR_SPHERE_FRAG,
  LEONIDA_SKY_VERT,
  LEONIDA_SKY_FRAG,
  LEONIDA_OCEAN_VERT,
  LEONIDA_OCEAN_FRAG,
  buildRadialOceanGeometry,
  buildAllSkyStarGeometry,
} from "@vaportown/seascape/open-ocean-shaders";
export {
  STAR_SPHERE_VERT,
  STAR_SPHERE_FRAG,
  LEONIDA_SKY_VERT,
  LEONIDA_SKY_FRAG,
  LEONIDA_OCEAN_VERT,
  LEONIDA_OCEAN_FRAG,
  buildRadialOceanGeometry,
  buildAllSkyStarGeometry,
};

export interface LeonidaEngineStats {
  readonly fps: number;
  readonly fftSupported: boolean;
  readonly maxDepthM: number;
  readonly varianceM0: number;
  readonly meanDepthM: number;
  readonly simTimeSec: number;
  readonly frameMs: number;
  readonly minDepthM: number;
}

export interface LeonidaOceanStageHandle {
  readonly getCanvas: () => HTMLCanvasElement | null;
  readonly clearPde: () => void;
  readonly stepFrame: (deltaSec: number) => void;
  readonly dropImpulse: () => void;
  readonly capturePngDataUrl: () => string | null;
  readonly setTimeSec: (t: number) => void;
}

export interface LeonidaOceanStageProps {
  readonly onStats?: (stats: LeonidaEngineStats) => void;
  readonly autoOrbit: boolean;
  readonly playing: boolean;
  readonly onCameraChange?: (patch: {
    readonly cameraPitchDeg: number;
    readonly cameraYawDeg: number;
    readonly cameraDistM: number;
  }) => void;
  readonly params: LeonidaOceanParams;
  readonly clickToRipple: boolean;
  readonly wireframe: boolean;
}

function hexToLinearVec3(hex: string, out: THREE.Vector3): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return out.set(c.r, c.g, c.b);
}

export const LeonidaOceanStage = forwardRef<LeonidaOceanStageHandle, LeonidaOceanStageProps>(
  function LeonidaOceanStage(
    {
      params,
      playing,
      wireframe,
      autoOrbit,
      clickToRipple,
      onCameraChange,
      onStats,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const paramsRef = useRef(params);
    const playingRef = useRef(playing);
    const wireframeRef = useRef(wireframe);
    const autoOrbitRef = useRef(autoOrbit);
    const clickToRippleRef = useRef(clickToRipple);
    const onCamRef = useRef(onCameraChange);
    const onStatsRef = useRef(onStats);

    const simTimeRef = useRef<number>(4.2);
    const forceRenderRef = useRef<boolean>(true);
    const forceEnvRef = useRef<boolean>(true);
    const pdeRef = useRef<OceanPdeGpuEngine | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const [webglError, setWebglError] = useState<string | null>(null);

    paramsRef.current = params;
    playingRef.current = playing;
    wireframeRef.current = wireframe;
    autoOrbitRef.current = autoOrbit;
    clickToRippleRef.current = clickToRipple;
    onCamRef.current = onCameraChange;
    onStatsRef.current = onStats;

    useImperativeHandle(
      ref,
      () => ({
        setTimeSec(t: number) {
          simTimeRef.current = Math.max(0, t);
          forceRenderRef.current = true;
          forceEnvRef.current = true;
        },
        stepFrame(deltaSec: number) {
          simTimeRef.current = Math.max(0, simTimeRef.current + deltaSec);
          forceRenderRef.current = true;
          forceEnvRef.current = true;
        },
        dropImpulse() {
          if (pdeRef.current) {
            const rx = 0.34 + Math.random() * 0.32;
            const ry = 0.34 + Math.random() * 0.32;
            pdeRef.current.addImpulse(rx, ry, 0.022, 0.95);
            forceRenderRef.current = true;
          }
        },
        clearPde() {
          pdeRef.current?.clear();
          forceRenderRef.current = true;
        },
        capturePngDataUrl() {
          const r = rendererRef.current;
          if (!r) return null;
          forceRenderRef.current = true;
          return r.domElement.toDataURL("image/png");
        },
        getCanvas() {
          return rendererRef.current?.domElement ?? null;
        },
      }),
      [],
    );

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
          preserveDrawingBuffer: true,
        });
      } catch {
        setWebglError("WebGL 2 context unavailable in this browser.");
        return;
      }
      rendererRef.current = renderer;

      const initW = Math.max(container.clientWidth || 960, 64);
      const initH = Math.max(container.clientHeight || 540, 64);
      const initialDpr = Math.min(window.devicePixelRatio || 1, paramsRef.current.dprCap);
      const pixelW = Math.round(initW * initialDpr);
      const pixelH = Math.round(initH * initialDpr);

      renderer.setPixelRatio(initialDpr);
      renderer.setSize(initW, initH, false);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const fftEngine = new OceanFftGpuEngine(renderer, toFftEngineParams(paramsRef.current));
      const pdeEngine = new OceanPdeGpuEngine(renderer, 256);
      pdeRef.current = pdeEngine;
      const atmosEngine = new SkyAtmosphereGpuEngine(renderer);
      const cloudEngine = new VolumetricCloudsGpuEngine(renderer, pixelW, pixelH);
      const postPipeline = new LeonidaPostPipeline(renderer, pixelW, pixelH);

      let bathResult = generateBathymetryTextureData(paramsRef.current, 256);
      let lastBathKey = `${paramsRef.current.bathymetryMap}|${paramsRef.current.bathymetrySeed}|${paramsRef.current.shelfDepthScale.toFixed(2)}|${paramsRef.current.sandbarRelief.toFixed(2)}|${paramsRef.current.seagrassCoverage.toFixed(2)}`;
      const bathTex = new THREE.DataTexture(
        bathResult.data,
        bathResult.size,
        bathResult.size,
        THREE.RGBAFormat,
        THREE.FloatType,
      );
      bathTex.minFilter = THREE.LinearFilter;
      bathTex.magFilter = THREE.LinearFilter;
      bathTex.wrapS = THREE.ClampToEdgeWrapping;
      bathTex.wrapT = THREE.ClampToEdgeWrapping;
      bathTex.needsUpdate = true;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(paramsRef.current.fovDeg, initW / initH, 0.25, 4200);

      const eqToLocalMat = new THREE.Matrix3();
      const localToEqMat = new THREE.Matrix3();

      const sharedFogUniforms = {
        uFogNoise3DTex: { value: cloudEngine.shape3DTex },
        uFogDensity: { value: 0.04 },
        uFogHeightM: { value: 16.0 },
        uFogWindVel: { value: new THREE.Vector2(1.0, 0.3) },
      };

      const skyUniforms = {
        ...sharedFogUniforms,
        uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
        uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
        uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
        uViewportSize: { value: new THREE.Vector2(pixelW, pixelH) },
        uLocalToEq: { value: localToEqMat },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uMoonIllum: { value: 0.2 },
        uNightFactor: { value: 0 },
        uTime: { value: 0 },
      };

      const skyGeo = new THREE.SphereGeometry(2400, 40, 24);
      const skyMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: LEONIDA_SKY_VERT,
        fragmentShader: LEONIDA_SKY_FRAG,
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      skyMesh.renderOrder = 0;
      scene.add(skyMesh);

      // Real All-Earth J2000 3D Star Sphere (additive over sky dome, occluded by clouds & fog!)
      const starGeo = buildAllSkyStarGeometry();
      const starUniforms = {
        uEqToLocal: { value: eqToLocalMat },
        uPixelRatio: { value: initialDpr },
        uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
        uViewportSize: { value: skyUniforms.uViewportSize.value },
        uNightFactor: { value: 0 },
        uMoonIllum: { value: 0.2 },
        uFogDensity: { value: 0.04 },
        uTime: { value: 0 },
      };
      const starMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: STAR_SPHERE_VERT,
        fragmentShader: STAR_SPHERE_FRAG,
        uniforms: starUniforms,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        depthWrite: false,
        depthTest: false,
      });
      const starPoints = new THREE.Points(starGeo, starMat);
      starPoints.frustumCulled = false;
      starPoints.renderOrder = 1;
      scene.add(starPoints);

      const oceanGeo = buildRadialOceanGeometry(136, 176);
      const oceanUniforms = {
        ...sharedFogUniforms,
        uDisp0: { value: null as THREE.Texture | null },
        uDisp1: { value: null as THREE.Texture | null },
        uDisp2: { value: null as THREE.Texture | null },
        uDeriv0: { value: null as THREE.Texture | null },
        uDeriv1: { value: null as THREE.Texture | null },
        uDeriv2: { value: null as THREE.Texture | null },
        uPdeTex: { value: pdeEngine.getTexture() },
        uBathymetryTex: { value: bathTex },
        uSkyEnvTex: { value: cloudEngine.skyEnvRT.texture },
        uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
        uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
        uWeatherTex: { value: cloudEngine.weatherTex },
        uCascadeLengths: { value: new THREE.Vector3(236, 41.3, 6.7) },
        uCamXZ: { value: new THREE.Vector2(0, 0) },
        uWindDir: { value: new THREE.Vector2(0.9, 0.4) },
        uWindSpeedMps: { value: 7.4 },
        uPdeOriginXZ: { value: new THREE.Vector2(0, 0) },
        uPdeSpanM: { value: 84 },
        uBathymetryOriginXZ: { value: new THREE.Vector2(0, -32) },
        uBathymetrySpanM: { value: bathResult.spanMeters },
        uDeepShelfM: { value: 26 },
        uCrestBreaking: { value: 0.88 },
        uFftActive: { value: fftEngine.supported ? 1 : 0 },
        uInspectMode: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uMoonIllum: { value: 0.2 },
        uNightFactor: { value: 0 },
        uBiolumMoonContrast: { value: 1.2 },
        uCloudBaseKm: { value: 0.8 },
        uWeatherScale: { value: 0.036 },
        uCloudCoverage: { value: 0.58 },
        uCloudShadows: { value: 0.8 },
        uCloudWindOffset: { value: new THREE.Vector2(0, 0) },
        uSandColor: { value: new THREE.Vector3() },
        uWaterClarity: { value: 1.08 },
        uChlorophyll: { value: 0.24 },
        uCausticIntensity: { value: 1.15 },
        uChromaticCaustics: { value: 0.75 },
        uSssIntensity: { value: 1.25 },
        uBioluminescence: { value: 1.48 },
        uBioShearThreshold: { value: 0.14 },
        uBioColor: { value: new THREE.Vector3() },
        uBioAmbientPlankton: { value: 0.82 },
        uFoamIntensity: { value: 0.68 },
        uSelfReflection: { value: 0.76 },
        uSelfShadow: { value: 0.62 },
        uMicroDetail: { value: 0.95 },
        uTurbulence: { value: 0.94 },
        uRain: { value: 0 },
        uPdeStrength: { value: 0.92 },
        uTime: { value: 0 },
      };

      const oceanMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: LEONIDA_OCEAN_VERT,
        fragmentShader: LEONIDA_OCEAN_FRAG,
        uniforms: oceanUniforms,
        wireframe: false,
      });
      const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
      oceanMesh.frustumCulled = false;
      oceanMesh.renderOrder = 2;
      scene.add(oceanMesh);

      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let yawDeg = paramsRef.current.cameraYawDeg;
      let pitchDeg = paramsRef.current.cameraPitchDeg;
      let distM = paramsRef.current.cameraDistM;
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPt = new THREE.Vector3();

      const injectAtClient = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
        ndc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.ray.intersectPlane(waterPlane, hitPt)) {
          const origin = oceanUniforms.uPdeOriginXZ.value;
          const span = oceanUniforms.uPdeSpanM.value;
          const u = (hitPt.x - origin.x) / span + 0.5;
          const v = (hitPt.z - origin.y) / span + 0.5;
          pdeEngine.addImpulse(u, v, 0.017, 0.78);
          forceRenderRef.current = true;
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        renderer.domElement.setPointerCapture(e.pointerId);
        if (clickToRippleRef.current && !e.shiftKey) {
          injectAtClient(e.clientX, e.clientY);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) return;
        if (clickToRippleRef.current && !e.shiftKey) {
          injectAtClient(e.clientX, e.clientY);
          return;
        }
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        yawDeg = ((yawDeg - dx * 0.28 + 540) % 360) - 180;
        pitchDeg = Math.max(4, Math.min(84, pitchDeg + dy * 0.22));
        forceRenderRef.current = true;
        onCamRef.current?.({
          cameraPitchDeg: Math.round(pitchDeg),
          cameraYawDeg: Math.round(yawDeg),
          cameraDistM: Math.round(distM),
        });
      };

      const onPointerUp = (e: PointerEvent) => {
        dragging = false;
        try {
          renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if already released.
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        distM = Math.max(6, Math.min(65, distM + e.deltaY * 0.025));
        forceRenderRef.current = true;
        onCamRef.current?.({
          cameraPitchDeg: Math.round(pitchDeg),
          cameraYawDeg: Math.round(yawDeg),
          cameraDistM: Math.round(distM),
        });
      };

      renderer.domElement.addEventListener("pointerdown", onPointerDown);
      renderer.domElement.addEventListener("pointermove", onPointerMove);
      renderer.domElement.addEventListener("pointerup", onPointerUp);
      renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

      let lastDprCap = paramsRef.current.dprCap;
      let lastCloudQuality = paramsRef.current.cloudQuality;
      const syncSize = () => {
        const w = Math.max(container.clientWidth || 960, 64);
        const h = Math.max(container.clientHeight || 540, 64);
        const dpr = Math.min(window.devicePixelRatio || 1, paramsRef.current.dprCap);
        const pw = Math.round(w * dpr);
        const ph = Math.round(h * dpr);
        lastDprCap = paramsRef.current.dprCap;
        lastCloudQuality = paramsRef.current.cloudQuality;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        postPipeline.resize(pw, ph);
        cloudEngine.resize(pw, ph, paramsRef.current.cloudQuality);
        skyUniforms.uViewportSize.value.set(pw, ph);
        starUniforms.uPixelRatio.value = dpr;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        forceRenderRef.current = true;
      };

      const resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(container);

      let lastNow = performance.now();
      let frames = 0;
      let statAccumMs = 0;
      let rafId = 0;

      const syncBathymetryIfNeeded = (p: LeonidaOceanParams) => {
        const key = `${p.bathymetryMap}|${p.bathymetrySeed}|${p.shelfDepthScale.toFixed(2)}|${p.sandbarRelief.toFixed(2)}|${p.seagrassCoverage.toFixed(2)}`;
        if (key === lastBathKey) return;
        lastBathKey = key;
        bathResult = generateBathymetryTextureData(p, 256);
        (bathTex.image.data as Float32Array).set(bathResult.data);
        bathTex.needsUpdate = true;
      };

      const renderFrame = (dtSec: number) => {
        const p = paramsRef.current;
        const t = simTimeRef.current;

        if (p.dprCap !== lastDprCap || p.cloudQuality !== lastCloudQuality) {
          syncSize();
        }
        if (Math.abs(camera.fov - p.fovDeg) > 0.1) {
          camera.fov = p.fovDeg;
          camera.updateProjectionMatrix();
        }
        if (!dragging && !autoOrbitRef.current) {
          yawDeg = p.cameraYawDeg;
          pitchDeg = p.cameraPitchDeg;
          distM = p.cameraDistM;
        }

        const pRad = (pitchDeg * Math.PI) / 180;
        const yRad = (yawDeg * Math.PI) / 180;
        // Buoyant sea-state height clearance so camera rides safely above tall gale swells (never clips underwater!)
        const waveSafeFloor = 1.45 + Math.max(0, (p.windSpeedMps - 8.5) * 0.24) * Math.max(0.5, p.turbulence);
        const eyeY = Math.max(waveSafeFloor, Math.sin(pRad) * distM);
        const hR = Math.cos(pRad) * distM;
        camera.position.set(Math.sin(yRad) * hR, eyeY, Math.cos(yRad) * hR);
        // Natural human-scale horizon framing: low boat-deck vantage looks across rolling swells!
        const lookAhead = Math.max(18, distM * 1.55);
        camera.lookAt(
          -Math.sin(yRad) * Math.cos(pRad) * lookAhead,
          Math.max(-0.2, eyeY * 0.18 - 0.35),
          -Math.cos(yRad) * Math.cos(pRad) * lookAhead,
        );
        camera.updateMatrixWorld();

        syncBathymetryIfNeeded(p);

        const atmosDirty = atmosEngine.update(p);
        const refreshEnv = atmosDirty || forceEnvRef.current;
        forceEnvRef.current = false;
        cloudEngine.update(
          camera,
          p,
          t,
          atmosEngine.skyViewRT.texture,
          atmosEngine.transmittanceRT.texture,
          refreshEnv,
        );

        const fftParams = toFftEngineParams(p);
        if (fftEngine.supported) {
          fftEngine.update(t, dtSec, fftParams);
        }
        if (dtSec !== 0 && p.pdeStrength > 0.01) {
          pdeEngine.step(t, dtSec, p.kelvinWake, p.rainAmount);
        }

        const solar = evaluateSolarState(p);
        const cloudProf = CLOUD_FORMATION_PROFILES[p.cloudFormation];
        const [cwx, cwz] = cloudEngine.getWindOffset(t, p);
        const wRad = (p.windAngleDeg * Math.PI) / 180;
        const wxDir = Math.cos(wRad);
        const wzDir = Math.sin(wRad);

        // Update exact J2000 Equatorial <-> Local Horizontal 3x3 rotation matrices
        eqToLocalMat.fromArray(solar.eqToLocalMat3);
        localToEqMat.copy(eqToLocalMat).transpose();

        // Update shared 3D volumetric marine vapor fog uniforms
        sharedFogUniforms.uFogDensity.value = p.fogDensity;
        sharedFogUniforms.uFogHeightM.value = p.fogHeightM;
        sharedFogUniforms.uFogWindVel.value.set(
          wxDir * (0.6 + p.windSpeedMps * 0.25),
          wzDir * (0.6 + p.windSpeedMps * 0.25),
        );

        skyUniforms.uCloudViewTex.value = cloudEngine.cloudViewRT.texture;
        skyUniforms.uSunDir.value.set(solar.sunDir[0], solar.sunDir[1], solar.sunDir[2]);
        skyUniforms.uMoonDir.value.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]);
        skyUniforms.uMoonIllum.value = solar.moonIllumination;
        skyUniforms.uNightFactor.value = solar.nightFactor;
        skyUniforms.uTime.value = t;

        starUniforms.uCloudViewTex.value = cloudEngine.cloudViewRT.texture;
        starUniforms.uNightFactor.value = solar.nightFactor;
        starUniforms.uMoonIllum.value = solar.moonIllumination;
        starUniforms.uFogDensity.value = p.fogDensity;
        starUniforms.uTime.value = t;

        oceanMat.wireframe = wireframeRef.current;
        oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
        oceanUniforms.uMoonDir.value.copy(skyUniforms.uMoonDir.value);
        oceanUniforms.uMoonIllum.value = solar.moonIllumination;
        oceanUniforms.uNightFactor.value = solar.nightFactor;
        oceanUniforms.uBiolumMoonContrast.value = solar.biolumMoonContrast;
        oceanUniforms.uCloudBaseKm.value = Math.max(0.55, cloudProf.baseKm - p.rainAmount * 0.25);
        oceanUniforms.uWeatherScale.value = cloudProf.weatherScale;
        oceanUniforms.uCloudCoverage.value = p.cloudCoverage;
        oceanUniforms.uCloudShadows.value = p.cloudShadows;
        oceanUniforms.uCloudWindOffset.value.set(cwx, cwz);

        hexToLinearVec3(p.sandColorHex, oceanUniforms.uSandColor.value);
        oceanUniforms.uWaterClarity.value = p.waterClarity;
        oceanUniforms.uChlorophyll.value = p.chlorophyllMgM3;
        oceanUniforms.uCausticIntensity.value = p.causticIntensity;
        oceanUniforms.uChromaticCaustics.value = p.chromaticCaustics;
        oceanUniforms.uSssIntensity.value = p.sssIntensity;
        oceanUniforms.uBioluminescence.value = p.bioluminescence;
        oceanUniforms.uBioShearThreshold.value = p.bioShearThreshold;
        hexToLinearVec3(p.bioColorHex, oceanUniforms.uBioColor.value);
        oceanUniforms.uBioAmbientPlankton.value = p.bioAmbientPlankton;

        oceanUniforms.uFoamIntensity.value = p.foamIntensity;
        oceanUniforms.uCrestBreaking.value = p.crestBreaking;
        oceanUniforms.uSelfReflection.value = p.selfReflection;
        oceanUniforms.uSelfShadow.value = p.selfShadow;
        oceanUniforms.uMicroDetail.value = p.microDetail;
        oceanUniforms.uTurbulence.value = p.turbulence;
        oceanUniforms.uRain.value = p.rainAmount;
        oceanUniforms.uPdeStrength.value = p.pdeStrength;
        oceanUniforms.uPdeTex.value = pdeEngine.getTexture();
        oceanUniforms.uDeepShelfM.value = Math.max(18, 28 * p.shelfDepthScale);
        oceanUniforms.uInspectMode.value = DISPLAY_INSPECT_INDEX[p.displayMode];
        oceanUniforms.uTime.value = t;
        oceanUniforms.uWindDir.value.set(wxDir, wzDir);
        oceanUniforms.uWindSpeedMps.value = p.windSpeedMps;

        if (fftEngine.supported) {
          const cascades = fftEngine.getCascades();
          oceanUniforms.uDisp0.value = cascades[0]!.displacement;
          oceanUniforms.uDisp1.value = cascades[1]!.displacement;
          oceanUniforms.uDisp2.value = cascades[2]!.displacement;
          oceanUniforms.uDeriv0.value = cascades[0]!.derivatives;
          oceanUniforms.uDeriv1.value = cascades[1]!.derivatives;
          oceanUniforms.uDeriv2.value = cascades[2]!.derivatives;
          oceanUniforms.uCascadeLengths.value.set(
            cascades[0]!.spec.lengthM,
            cascades[1]!.spec.lengthM,
            cascades[2]!.spec.lengthM,
          );
        }

        oceanUniforms.uCamXZ.value.set(camera.position.x, camera.position.z);
        skyMesh.position.copy(camera.position);

        renderer.setRenderTarget(postPipeline.sceneRT);
        renderer.clear();
        renderer.render(scene, camera);
        postPipeline.render(p, t, yawDeg);
      };

      renderFrame(0.016);

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(now - lastNow, 50);
        lastNow = now;
        const p = paramsRef.current;

        let simDt = 0;
        if (playingRef.current) {
          // Calibrated heavy ocean inertia (0.58x) so swells and ripples roll at true physical scale!
          simDt = (dtMs * 0.001) * p.timeScale * 0.58;
          simTimeRef.current = Math.max(0, simTimeRef.current + simDt);
          if (autoOrbitRef.current && !dragging) {
            yawDeg = ((yawDeg + dtMs * 0.008 + 540) % 360) - 180;
          }
          renderFrame(simDt);
        } else if (forceRenderRef.current) {
          forceRenderRef.current = false;
          renderFrame(0);
        }

        frames += 1;
        statAccumMs += dtMs;
        if (statAccumMs >= 500) {
          onStatsRef.current?.({
            fps: Math.round((frames * 1000) / statAccumMs),
            frameMs: Number((statAccumMs / frames).toFixed(1)),
            simTimeSec: simTimeRef.current,
            varianceM0: fftEngine.getVarianceM0(),
            fftSupported: fftEngine.supported,
            minDepthM: bathResult.minDepthM,
            maxDepthM: bathResult.maxDepthM,
            meanDepthM: bathResult.meanDepthM,
          });
          frames = 0;
          statAccumMs = 0;
        }
      };

      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener("pointerdown", onPointerDown);
        renderer.domElement.removeEventListener("pointermove", onPointerMove);
        renderer.domElement.removeEventListener("pointerup", onPointerUp);
        renderer.domElement.removeEventListener("wheel", onWheel);
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        cloudEngine.dispose();
        postPipeline.dispose();
        bathTex.dispose();
        skyGeo.dispose();
        skyMat.dispose();
        starGeo.dispose();
        starMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        renderer.dispose();
        rendererRef.current = null;
        pdeRef.current = null;
      };
    }, []);

    useEffect(() => {
      forceRenderRef.current = true;
      forceEnvRef.current = true;
    }, [params, wireframe, playing]);

    if (webglError) {
      return (
        <div className="ripple-cinema-canvas" style={{ display: "grid", placeItems: "center", padding: 28 }}>
          <p className="ps-note" style={{ margin: 0 }}>{webglError}</p>
        </div>
      );
    }

    return (
      <div
        className="ripple-cinema-canvas"
        data-ripple-mode={clickToRipple ? "true" : undefined}
      >
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
        <span className="ripple-canvas-hint">
          {clickToRipple ? (
            <>
              Click/drag water for GPU 2D PDE wakes &amp; bioluminescent trails ·{" "}
              <Kbd keys="shift" />+drag to orbit
            </>
          ) : (
            <>
              Drag to orbit · Scroll to zoom · <Kbd>Space</Kbd> pause ·{" "}
              <Kbd>←</Kbd>/<Kbd>→</Kbd> step · <Kbd>R</Kbd> drop splash
            </>
          )}
        </span>
      </div>
    );
  },
);
