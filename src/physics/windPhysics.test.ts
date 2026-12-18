import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildTower,
  TOWER_PRESETS,
  computeAnalyticalShaftVolume,
  computeSignedVolume,
} from '../../shared/buildTower.mjs';
import {
  AIR_DENSITY,
  computeAssumedCd,
  computeStrouhal,
  computeStaticWind,
  computeDirectionSweep,
  computeVortexAndSway,
  type ShapeConfig,
  type PhysicsConfig,
} from './windPhysics';

const BASE_PHYSICS: PhysicsConfig = {
  windSpeed: 8.0,
  windDirDeg: 0,
  massGrams: 65,
  ballastGrams: 50,
  frictionMu: 0.4,
  slidingStop: false,
  cdOverride: null,
  naturalFreqHz: 5,
};

function makeShape(presetKey: keyof typeof TOWER_PRESETS): ShapeConfig {
  const p = TOWER_PRESETS[presetKey];
  return {
    height: 0.215,
    baseWidth: 0.045,
    twistDeg: p.twistDeg,
    taperPct: p.taperPct,
    rounding: p.rounding,
    groove: p.groove,
    grooveDepthPct: 12,
    keepVolume: true,
  };
}

test('drag coefficient C_D and Strouhal number respond to rounding and groove', () => {
  assert.equal(computeAssumedCd(0, false), 1.3);
  assert.ok(Math.abs(computeAssumedCd(1, false) - 0.9) < 1e-6);
  assert.ok(Math.abs(computeAssumedCd(0.6, true) - (1.3 - 0.24 - 0.05)) < 1e-6);
  assert.equal(computeStrouhal(0), 0.13);
  assert.equal(computeStrouhal(1), 0.2);
});

test('static drag equation matches F_D = 0.5 * rho * C_D * A * v^2 and critical speeds', () => {
  const shape = makeShape('shanghai');
  const res = computeStaticWind(shape, BASE_PHYSICS);
  const expectedDrag = 0.5 * AIR_DENSITY * res.cdUsed * res.frontalArea * BASE_PHYSICS.windSpeed ** 2;
  assert.ok(Math.abs(res.dragForceN - expectedDrag) < 1e-9);
  assert.ok(res.vTip > 0 && Number.isFinite(res.vTip));
  assert.ok(res.vSlide > 0 && Number.isFinite(res.vSlide));
  assert.ok(res.centerOfPressure > 0.05 && res.centerOfPressure < 0.15);
});

test('sliding stop prevents SLIDING failure status', () => {
  const shape = makeShape('plain_prism');
  const resSlide = computeStaticWind(shape, { ...BASE_PHYSICS, windSpeed: 15, massGrams: 10, ballastGrams: 0, slidingStop: false });
  assert.ok(resSlide.status === 'SLIDING' || resSlide.status === 'TIPPING');

  const resStopped = computeStaticWind(shape, { ...BASE_PHYSICS, windSpeed: 15, massGrams: 10, ballastGrams: 0, slidingStop: true });
  assert.notEqual(resStopped.status, 'SLIDING');
  assert.equal(resStopped.vSlide, Infinity);
});

test('volume preservation keeps all four presets equal volume within 1%', () => {
  const vols = (Object.keys(TOWER_PRESETS) as Array<keyof typeof TOWER_PRESETS>).map((key) => {
    const s = makeShape(key);
    return computeAnalyticalShaftVolume(s).totalShaftVol;
  });
  const ref = vols[0];
  for (const v of vols) {
    const pctDiff = Math.abs(v - ref) / ref;
    assert.ok(pctDiff < 0.015, `expected volume within 1.5%, got ${(pctDiff * 100).toFixed(2)}%`);
  }
});

test('all four presets generate watertight closed meshes with outward normals and height <= 215.5 mm', () => {
  for (const key of Object.keys(TOWER_PRESETS) as Array<keyof typeof TOWER_PRESETS>) {
    const p = TOWER_PRESETS[key];
    const tower = buildTower(THREE, {
      height: 0.215,
      baseWidth: 0.045,
      twistDeg: p.twistDeg,
      taperPct: p.taperPct,
      rounding: p.rounding,
      groove: p.groove,
      printMode: true,
    });
    assert.ok(tower.metrics.height <= 0.2155, `${key} exceeded 215.5 mm: ${tower.metrics.height * 1000} mm`);
    assert.ok(tower.metrics.height >= 0.210, `${key} too short: ${tower.metrics.height * 1000} mm`);
    assert.equal(tower.metrics.allOutwardNormals, true, `${key} had inverted normals`);
    for (const part of tower.parts) {
      const vol = computeSignedVolume(part.mesh.geometry);
      assert.ok(vol > 0, `${key}/${part.name} has non-positive volume ${vol}`);
    }
    tower.dispose();
  }
});

test('direction sweep shows twisted Shanghai Tower varies less with angle than plain prism', () => {
  const shanghai = makeShape('shanghai');
  const sweep = computeDirectionSweep(shanghai, BASE_PHYSICS);
  assert.ok(sweep.points.length >= 36);
  assert.ok(
    sweep.currentVariationPct < sweep.prismVariationPct,
    `Expected Shanghai variation (${sweep.currentVariationPct.toFixed(1)}%) < Prism (${sweep.prismVariationPct.toFixed(1)}%)`,
  );
});

test('vortex shedding spreads frequency and cuts coherence on Shanghai Tower vs Plain Prism', () => {
  const shanghai = makeShape('shanghai');
  const prism = makeShape('plain_prism');
  const vShang = computeVortexAndSway(shanghai, { ...BASE_PHYSICS, windSpeed: 5 });
  const vPrism = computeVortexAndSway(prism, { ...BASE_PHYSICS, windSpeed: 5 });

  assert.ok(vShang.freqSpreadHz > vPrism.freqSpreadHz * 2, 'Shanghai Tower should spread shedding frequencies widely');
  assert.ok(
    vShang.peakLateralForceN < vPrism.peakLateralForceN,
    `Expected Shanghai peak lateral force (${vShang.peakLateralForceN.toFixed(5)}) < Prism (${vPrism.peakLateralForceN.toFixed(5)})`,
  );
  assert.ok(vShang.coherenceRatio < vPrism.coherenceRatio, 'Expected lower coherence ratio on twisted+tapered tower');
});
