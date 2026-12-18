/**
 * Pure rigid-body wind physics, orthographic silhouette projection,
 * direction sweep, vortex-shedding coherence, and cross-wind SDOF sway engine.
 * Zero DOM or Three.js dependencies — deterministic and unit-tested via node:test.
 */

import {
  samplePlanRadius,
  taperScaleAt,
  twistAngleAt,
  computePlanScale,
  computeAnalyticalShaftVolume,
  TOWER_PRESETS,
  type TowerParams,
} from '../../shared/buildTower.mjs';

export const AIR_DENSITY = 1.225; // kg/m^3 at sea level, 15°C
export const GRAVITY = 9.81; // m/s^2
export const DEFAULT_LIFT_COEFF = 0.3; // C_L per slice
export const DEFAULT_DAMPING = 0.02; // 2% critical damping ratio

export type StabilityStatus = 'STABLE' | 'WARNING' | 'TIPPING' | 'SLIDING';

export interface ShapeConfig {
  height: number;      // meters (default 0.215)
  baseWidth: number;   // meters (default 0.045)
  twistDeg: number;    // 0-180
  taperPct: number;    // 40-100
  rounding: number;    // 0-1
  groove: boolean;
  grooveDepthPct: number;
  keepVolume: boolean;
}

export interface PhysicsConfig {
  windSpeed: number;         // m/s (0-15)
  windDirDeg: number;        // 0-359 deg
  massGrams: number;         // model mass (g)
  ballastGrams: number;      // added base ballast (g)
  frictionMu: number;        // static friction coefficient (default 0.4)
  slidingStop: boolean;      // mechanical stop prevents sliding
  cdOverride: number | null; // manual C_D override
  naturalFreqHz: number;     // building fundamental frequency f_b (1-30 Hz, default 5)
}

export interface SliceProjection {
  index: number;
  yFrac: number;        // normalized height [0..1]
  yMeters: number;      // physical height (m)
  tNorm: number;        // shaft-normalized height [0..1]
  widthMeters: number;  // projected frontal width D(z) as wind sees it
  areaMeters2: number;  // slice frontal area
  twistRad: number;     // slice twist angle
  sheddingFreqHz: number;
  phaseOffsetRad: number;
}

export interface StaticWindResults {
  cdAssumed: number;
  cdUsed: number;
  strouhal: number;
  frontalArea: number;        // A (m^2)
  centerOfPressure: number;   // h_cp (m)
  leverArm: number;           // L (m), center to leeward base edge along wind
  totalMassKg: number;
  weightN: number;            // mg
  dragForceN: number;         // F_D
  overturningTorqueNm: number;// F_D * h_cp
  restoringTorqueNm: number;  // m g L
  frictionForceN: number;     // mu * m g
  vTip: number;               // m/s
  vSlide: number;             // m/s
  sfTip: number;              // safety factor against tipping
  sfSlide: number;            // safety factor against sliding
  safetyFactor: number;       // governing SF
  status: StabilityStatus;
  failureMode: 'NONE' | 'TIP' | 'SLIDE';
  slices10: SliceProjection[];
  volumeCm3: number;
}

export interface DirectionSweepPoint {
  angleDeg: number;
  currentDragN: number;
  prismDragN: number;
  currentArea: number;
  prismArea: number;
}

export interface DirectionSweepSummary {
  points: DirectionSweepPoint[];
  currentMax: number;
  currentMin: number;
  currentVariationPct: number;
  prismMax: number;
  prismMin: number;
  prismVariationPct: number;
}

export interface VortexAndSwayResults {
  slices20: SliceProjection[];
  minFreqHz: number;
  maxFreqHz: number;
  freqSpreadHz: number;
  coherenceRatio: number;      // 0..1 relative to fully in-phase prism
  peakLateralForceN: number;
  rmsLateralForceN: number;
  peakSwayMm: number;          // unmagnified tip deflection in mm
  visualSwayMm: number;        // drawn at 4x
  resonanceSpeedMin: number;   // wind speed where tallest/narrowest slice hits f_b
  resonanceSpeedMax: number;   // wind speed where widest slice hits f_b
  isResonating: boolean;
  timeSeries: Array<{ t: number; totalForceN: number; swayMm: number }>;
}

export interface DragCurvePoint {
  speed: number;
  dragN: number;
  prismDragN: number;
}

/**
 * Assumed drag coefficient C_D based on corner rounding and vertical groove.
 * Sharp triangular prism = 1.30, falling linearly/smoothly to ~0.90 at full rounding.
 * Groove reduces C_D by 0.05.
 */
export function computeAssumedCd(rounding: number, groove: boolean): number {
  const r = Math.max(0, Math.min(1, rounding));
  const base = 1.30 - 0.40 * r;
  return Math.max(0.75, base - (groove ? 0.05 : 0));
}

/**
 * Strouhal number St: 0.13 for sharp corners rising smoothly to 0.20 for rounded ones.
 */
export function computeStrouhal(rounding: number): number {
  const r = Math.max(0, Math.min(1, rounding));
  return 0.13 + 0.07 * r;
}

/**
 * Computes the projected width D of a unit cross-section perpendicular to windDirRad,
 * plus the leeward distance from center (0,0) along windDirRad.
 * Samples the exact same polar plan equation used by buildTower().
 */
export function projectPlanAlongWind(
  windDirRad: number,
  twistRad: number,
  rounding: number,
  groove: boolean,
  grooveDepthPct: number,
  planScale: number,
  taperScale: number,
  angularSamples = 144,
): { width: number; leewardEdge: number; windwardEdge: number } {
  // Wind travels along direction (cos d, -sin d) in XZ; perpendicular axis is (sin d, cos d).
  const dirX = Math.cos(windDirRad);
  const dirZ = -Math.sin(windDirRad);
  const perpX = Math.sin(windDirRad);
  const perpZ = Math.cos(windDirRad);

  let minPerp = Infinity;
  let maxPerp = -Infinity;
  let maxAlong = -Infinity;
  let minAlong = Infinity;

  const scale = planScale * taperScale;
  for (let i = 0; i < angularSamples; i++) {
    const theta = (i / angularSamples) * Math.PI * 2;
    const r = samplePlanRadius(theta, rounding, groove, grooveDepthPct) * scale;
    const wAng = theta + twistRad;
    const x = r * Math.cos(wAng);
    const z = -r * Math.sin(wAng);
    const p = x * perpX + z * perpZ;
    const a = x * dirX + z * dirZ;
    if (p < minPerp) minPerp = p;
    if (p > maxPerp) maxPerp = p;
    if (a > maxAlong) maxAlong = a;
    if (a < minAlong) minAlong = a;
  }

  return {
    width: maxPerp - minPerp,
    leewardEdge: maxAlong,
    windwardEdge: -minAlong,
  };
}

/**
 * Computes projected frontal slices over the building height (matching orthographic silhouette).
 */
export function computeProjectedSlices(
  shape: ShapeConfig,
  windDirDeg: number,
  windSpeed: number,
  sliceCount: number,
  strouhal: number,
): SliceProjection[] {
  const windDirRad = (windDirDeg * Math.PI) / 180;
  const planScale = computePlanScale(shape as Partial<TowerParams>);
  const dy = shape.height / sliceCount;
  const yPodiumTop = 0.03 * shape.height;
  const shaftH = 0.90 * shape.height;

  const slices: SliceProjection[] = [];
  for (let i = 0; i < sliceCount; i++) {
    const yMid = (i + 0.5) * dy;
    const yFrac = yMid / shape.height;
    let widthMeters = 0;
    let twistRad = 0;
    let tNorm = 0;

    if (yMid < yPodiumTop) {
      // Podium shell (wider, untwisted, rounded)
      const proj = projectPlanAlongWind(
        windDirRad,
        0,
        Math.max(0.55, shape.rounding * 0.85),
        false,
        0,
        planScale,
        1.18,
        96,
      );
      widthMeters = proj.width;
    } else {
      tNorm = Math.min(1.06, (yMid - yPodiumTop) / shaftH);
      twistRad = twistAngleAt(tNorm, shape.twistDeg);
      const taper = taperScaleAt(tNorm, shape.taperPct);
      const proj = projectPlanAlongWind(
        windDirRad,
        twistRad,
        shape.rounding,
        shape.groove,
        shape.grooveDepthPct,
        planScale,
        taper,
        96,
      );
      widthMeters = proj.width;
    }

    const areaMeters2 = widthMeters * dy;
    const sheddingFreqHz = widthMeters > 1e-6 ? (strouhal * windSpeed) / widthMeters : 0;
    // Phase offset driven by slice twist angle (each corner rotation shifts shedding phase across 3-fold symmetry)
    const phaseOffsetRad = twistRad * 2.0;

    slices.push({
      index: i,
      yFrac,
      yMeters: yMid,
      tNorm,
      widthMeters,
      areaMeters2,
      twistRad,
      sheddingFreqHz,
      phaseOffsetRad,
    });
  }
  return slices;
}

/**
 * Full rigid-body static wind stability analysis.
 */
export function computeStaticWind(shape: ShapeConfig, physics: PhysicsConfig): StaticWindResults {
  const cdAssumed = computeAssumedCd(shape.rounding, shape.groove);
  const cdUsed = physics.cdOverride !== null ? physics.cdOverride : cdAssumed;
  const strouhal = computeStrouhal(shape.rounding);
  const planScale = computePlanScale(shape as Partial<TowerParams>);
  const volInfo = computeAnalyticalShaftVolume(shape as Partial<TowerParams>);

  // High-resolution 40-slice orthographic silhouette integration for A and h_cp
  const slicesFine = computeProjectedSlices(shape, physics.windDirDeg, physics.windSpeed, 40, strouhal);
  let frontalArea = 0;
  let momentArea = 0;
  for (const s of slicesFine) {
    frontalArea += s.areaMeters2;
    momentArea += s.areaMeters2 * s.yMeters;
  }
  const centerOfPressure = frontalArea > 1e-9 ? momentArea / frontalArea : shape.height * 0.5;

  // 10-slice bar chart data
  const slices10 = computeProjectedSlices(shape, physics.windDirDeg, physics.windSpeed, 10, strouhal);

  // Lever arm L: distance from center to leeward edge of base along wind direction
  const baseProj = projectPlanAlongWind(
    (physics.windDirDeg * Math.PI) / 180,
    0,
    Math.max(0.55, shape.rounding * 0.85),
    false,
    0,
    planScale,
    1.18,
    144,
  );
  const leverArm = Math.max(0.008, baseProj.leewardEdge);

  const totalMassKg = Math.max(0.001, (physics.massGrams + physics.ballastGrams) / 1000);
  const weightN = totalMassKg * GRAVITY;
  const dragForceN = 0.5 * AIR_DENSITY * cdUsed * frontalArea * physics.windSpeed * physics.windSpeed;
  const overturningTorqueNm = dragForceN * centerOfPressure;
  const restoringTorqueNm = weightN * leverArm;
  const frictionForceN = physics.frictionMu * weightN;

  const vTip =
    frontalArea * centerOfPressure > 1e-12
      ? Math.sqrt((2 * weightN * leverArm) / (AIR_DENSITY * cdUsed * frontalArea * centerOfPressure))
      : Infinity;
  const vSlide =
    frontalArea > 1e-12 && !physics.slidingStop
      ? Math.sqrt((2 * frictionForceN) / (AIR_DENSITY * cdUsed * frontalArea))
      : Infinity;

  const sfTip = overturningTorqueNm > 1e-9 ? restoringTorqueNm / overturningTorqueNm : 99;
  const sfSlide = physics.slidingStop
    ? 99
    : dragForceN > 1e-9
      ? frictionForceN / dragForceN
      : 99;

  const safetyFactor = Math.min(sfTip, sfSlide);

  let status: StabilityStatus = 'STABLE';
  let failureMode: 'NONE' | 'TIP' | 'SLIDE' = 'NONE';
  if (sfTip < 1.0 && (physics.slidingStop || vTip <= vSlide)) {
    status = 'TIPPING';
    failureMode = 'TIP';
  } else if (!physics.slidingStop && sfSlide < 1.0) {
    status = 'SLIDING';
    failureMode = 'SLIDE';
  } else if (safetyFactor < 1.35) {
    status = 'WARNING';
  }

  return {
    cdAssumed,
    cdUsed,
    strouhal,
    frontalArea,
    centerOfPressure,
    leverArm,
    totalMassKg,
    weightN,
    dragForceN,
    overturningTorqueNm,
    restoringTorqueNm,
    frictionForceN,
    vTip,
    vSlide,
    sfTip,
    sfSlide,
    safetyFactor,
    status,
    failureMode,
    slices10,
    volumeCm3: volInfo.totalShaftVol * 1e6,
  };
}

/**
 * Returns a Plain Prism ShapeConfig matching the user's height & baseWidth (and equal-volume ref).
 */
export function makePlainPrismShape(refShape: ShapeConfig): ShapeConfig {
  return {
    height: refShape.height,
    baseWidth: refShape.baseWidth,
    twistDeg: TOWER_PRESETS.plain_prism.twistDeg,
    taperPct: TOWER_PRESETS.plain_prism.taperPct,
    rounding: TOWER_PRESETS.plain_prism.rounding,
    groove: TOWER_PRESETS.plain_prism.groove,
    grooveDepthPct: refShape.grooveDepthPct,
    keepVolume: refShape.keepVolume,
  };
}

/**
 * Sweeps wind direction 0 -> 360 deg (every 5 deg) comparing current shape vs plain prism.
 */
export function computeDirectionSweep(shape: ShapeConfig, physics: PhysicsConfig): DirectionSweepSummary {
  const prismShape = makePlainPrismShape(shape);
  const points: DirectionSweepPoint[] = [];
  let currentMax = -Infinity;
  let currentMin = Infinity;
  let prismMax = -Infinity;
  let prismMin = Infinity;

  for (let angle = 0; angle <= 360; angle += 10) {
    const pCur = { ...physics, windDirDeg: angle };
    const pPri = { ...physics, windDirDeg: angle, cdOverride: null };
    const curRes = computeStaticWind(shape, pCur);
    const priRes = computeStaticWind(prismShape, pPri);

    if (curRes.dragForceN > currentMax) currentMax = curRes.dragForceN;
    if (curRes.dragForceN < currentMin) currentMin = curRes.dragForceN;
    if (priRes.dragForceN > prismMax) prismMax = priRes.dragForceN;
    if (priRes.dragForceN < prismMin) prismMin = priRes.dragForceN;

    points.push({
      angleDeg: angle,
      currentDragN: curRes.dragForceN,
      prismDragN: priRes.dragForceN,
      currentArea: curRes.frontalArea,
      prismArea: priRes.frontalArea,
    });
  }

  return {
    points,
    currentMax,
    currentMin,
    currentVariationPct: currentMin > 1e-9 ? ((currentMax - currentMin) / currentMin) * 100 : 0,
    prismMax,
    prismMin,
    prismVariationPct: prismMin > 1e-9 ? ((prismMax - prismMin) / prismMin) * 100 : 0,
  };
}

/**
 * Generates drag force vs wind speed curve (0 to 15 m/s).
 */
export function computeDragCurve(shape: ShapeConfig, physics: PhysicsConfig): DragCurvePoint[] {
  const prismShape = makePlainPrismShape(shape);
  const points: DragCurvePoint[] = [];
  for (let v = 0; v <= 15; v += 0.5) {
    const curRes = computeStaticWind(shape, { ...physics, windSpeed: v });
    const priRes = computeStaticWind(prismShape, { ...physics, windSpeed: v, cdOverride: null });
    points.push({
      speed: v,
      dragN: curRes.dragForceN,
      prismDragN: priRes.dragForceN,
    });
  }
  return points;
}

/**
 * Evaluates instantaneous summed vortex-shedding lateral force across all 20 slices.
 */
export function evaluateLateralForceAt(
  slices20: SliceProjection[],
  windSpeed: number,
  timeSec: number,
  liftCoeff = DEFAULT_LIFT_COEFF,
): number {
  const q = 0.5 * AIR_DENSITY * windSpeed * windSpeed;
  let total = 0;
  for (let i = 0; i < slices20.length; i++) {
    const s = slices20[i];
    if (s.sheddingFreqHz <= 0) continue;
    const fSlice = q * liftCoeff * s.areaMeters2;
    total += fSlice * Math.sin(2 * Math.PI * s.sheddingFreqHz * timeSec + s.phaseOffsetRad);
  }
  return total;
}

/**
 * 20-slice vortex shedding coherence & single-degree-of-freedom (SDOF) cross-wind sway simulation.
 */
export function computeVortexAndSway(
  shape: ShapeConfig,
  physics: PhysicsConfig,
  liftCoeff = DEFAULT_LIFT_COEFF,
  damping = DEFAULT_DAMPING,
): VortexAndSwayResults {
  const strouhal = computeStrouhal(shape.rounding);
  const slices20 = computeProjectedSlices(shape, physics.windDirDeg, physics.windSpeed, 20, strouhal);

  let minFreqHz = Infinity;
  let maxFreqHz = -Infinity;
  let maxSliceWidth = 0;
  let minSliceWidth = Infinity;
  let maxPossibleForce = 0;
  const q = 0.5 * AIR_DENSITY * physics.windSpeed * physics.windSpeed;

  for (const s of slices20) {
    if (s.yFrac > 0.04) {
      if (s.sheddingFreqHz < minFreqHz) minFreqHz = s.sheddingFreqHz;
      if (s.sheddingFreqHz > maxFreqHz) maxFreqHz = s.sheddingFreqHz;
      if (s.widthMeters > maxSliceWidth) maxSliceWidth = s.widthMeters;
      if (s.widthMeters < minSliceWidth) minSliceWidth = s.widthMeters;
    }
    maxPossibleForce += q * liftCoeff * s.areaMeters2;
  }

  if (!Number.isFinite(minFreqHz)) minFreqHz = 0;
  if (!Number.isFinite(maxFreqHz)) maxFreqHz = 0;

  const fb = Math.max(1, physics.naturalFreqHz);
  const resonanceSpeedMin = minSliceWidth < Infinity ? (fb * minSliceWidth) / strouhal : 0;
  const resonanceSpeedMax = maxSliceWidth > 0 ? (fb * maxSliceWidth) / strouhal : 0;
  const isResonating =
    physics.windSpeed >= resonanceSpeedMin * 0.9 &&
    physics.windSpeed <= resonanceSpeedMax * 1.1 &&
    physics.windSpeed > 0.2;

  // Integrate SDOF oscillator: m_eff * x'' + c * x' + k * x = F_lat(t)
  // Effective modal mass for a cantilever first mode is roughly 0.25–0.35 * total mass
  const totalMassKg = Math.max(0.005, (physics.massGrams + physics.ballastGrams) / 1000);
  const mEff = totalMassKg * 0.35;
  const omega = 2 * Math.PI * fb;
  const k = mEff * omega * omega;
  const c = 2 * damping * mEff * omega;

  const dt = 0.004;
  const simDuration = 2.0; // seconds of simulated response
  const steps = Math.floor(simDuration / dt);
  let x = 0;
  let v = 0;
  let peakForce = 0;
  let sumForceSq = 0;
  let peakSwayM = 0;

  const timeSeries: Array<{ t: number; totalForceN: number; swayMm: number }> = [];
  const sampleEvery = Math.max(1, Math.floor(steps / 160));

  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const fLat = evaluateLateralForceAt(slices20, physics.windSpeed, t, liftCoeff);
    // Semi-implicit Euler step
    const acc = (fLat - c * v - k * x) / mEff;
    v += acc * dt;
    x += v * dt;

    if (Math.abs(fLat) > peakForce) peakForce = Math.abs(fLat);
    sumForceSq += fLat * fLat;
    if (i > steps * 0.2 && Math.abs(x) > peakSwayM) {
      peakSwayM = Math.abs(x);
    }
    if (i % sampleEvery === 0) {
      timeSeries.push({
        t: Number(t.toFixed(3)),
        totalForceN: fLat,
        swayMm: x * 1000,
      });
    }
  }

  const rmsLateralForceN = Math.sqrt(sumForceSq / Math.max(1, steps));
  const coherenceRatio = maxPossibleForce > 1e-9 ? Math.min(1, peakForce / maxPossibleForce) : 0;
  const peakSwayMm = peakSwayM * 1000;

  return {
    slices20,
    minFreqHz,
    maxFreqHz,
    freqSpreadHz: Math.max(0, maxFreqHz - minFreqHz),
    coherenceRatio,
    peakLateralForceN: peakForce,
    rmsLateralForceN,
    peakSwayMm,
    visualSwayMm: peakSwayMm * 4, // explicitly drawn at 4x
    resonanceSpeedMin,
    resonanceSpeedMax,
    isResonating,
    timeSeries,
  };
}
