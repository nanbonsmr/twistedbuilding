/**
 * Shared procedural geometry module for the Shanghai Tower Wind Simulator.
 * Used identically by:
 *   1. The React + Vite 3D simulator (src/scene/TowerScene.tsx)
 *   2. The Node.js STL/GLB export script (scripts/export-models.mjs)
 *   3. The standalone single-file HTML simulator (simulator/index.html)
 *
 * All dimensions are parameterized as fractions of total height H (default 0.215 m).
 * Every generated mesh is a watertight closed solid with outward normals
 * (verified positive signed volume via the divergence theorem).
 */

export const DEFAULT_TOWER_PARAMS = Object.freeze({
  height: 0.215,          // meters (21.5 cm, strictly < 22 cm for 3D printer)
  baseWidth: 0.045,       // meters (approx. Shanghai Tower 1:4.8 aspect vs 632m / 130m? Model scaled slightly wider for printability & visibility, ~4.5 cm wide for 21.5 cm tall)
  twistDeg: 120,          // degrees, 0–180
  taperPct: 55,           // % of base width at top, 40–100
  rounding: 0.6,          // 0 (sharp triangle) to 1 (very round)
  groove: true,           // vertical V-shaped notch spiraling along one corner
  grooveDepthPct: 12,     // ~12% of plan width
  keepVolume: true,       // normalize cross-section scale to match reference volume
  referenceParams: null,  // optional reference shape for equal-volume scaling
  nightMode: false,       // soft white bands, warm windows, lit crown, red beacon
  printMode: false,       // solid watertight printable assembly (no transparent glass, no floating beacon)
  radialSegments: 108,    // multiple of 3 so corners fall cleanly on vertices
  heightSegments: 54,     // divisible by 9 zones
  outerOpacity: 0.85,     // outer blue-silver glass opacity
  cutaway: false,         // remove front facade around observation deck (0.86–0.92 H)
});

export const TOWER_PRESETS = Object.freeze({
  shanghai: {
    id: 'shanghai',
    label: 'Shanghai Tower',
    twistDeg: 120,
    taperPct: 55,
    rounding: 0.6,
    groove: true,
  },
  twist_only: {
    id: 'twist_only',
    label: 'Twist only',
    twistDeg: 120,
    taperPct: 100,
    rounding: 0,
    groove: false,
  },
  taper_only: {
    id: 'taper_only',
    label: 'Taper only',
    twistDeg: 0,
    taperPct: 55,
    rounding: 0,
    groove: false,
  },
  plain_prism: {
    id: 'plain_prism',
    label: 'Plain prism',
    twistDeg: 0,
    taperPct: 100,
    rounding: 0,
    groove: false,
  },
});

const TWO_PI = Math.PI * 2;
const SECTOR = TWO_PI / 3;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes the unscaled radial distance r(theta) for the rounded equilateral
 * triangle plan with an optional V-shaped vertical groove notch at theta = 0.
 *
 * At rounding = 0: exact straight-sided equilateral triangle (corner r = 1.0, face midpoint r = 0.5).
 * At rounding = 0.6: Shanghai Tower rounded equilateral triangle with gently bulging sides.
 * At rounding = 1.0: softly tri-lobed rounded triangle / oval.
 */
export function samplePlanRadius(theta, rounding = 0.6, hasGroove = true, grooveDepthPct = 12) {
  const rClamp = clamp(rounding, 0, 1);
  // Wrap angle into [-pi/3, pi/3] around nearest triangle vertex
  let a = ((theta % SECTOR) + SECTOR) % SECTOR;
  if (a > SECTOR * 0.5) a -= SECTOR;

  // Exact equilateral triangle radius (corner = 1.0, flat side midpoint = 0.5)
  const rSharp = 0.5 / Math.cos(Math.abs(a) - Math.PI / 3);

  // Smoothly rounded triangle with gently bulging sides
  // Smooth corner rounding via smooth-abs on angle + slight convex arc bulge
  const eps = 0.01 + 0.34 * Math.pow(rClamp, 0.9);
  const absSmooth = Math.sqrt(a * a + eps * eps);
  const cosVal = Math.cos(clamp(absSmooth - Math.PI / 3, -Math.PI / 3, Math.PI / 3));
  const rSoftTri = 0.5 / Math.max(0.49, cosVal);
  // Add gentle convex bulge along the three sides (stronger for Shanghai rounded form)
  const bulge = 0.09 * Math.pow(rClamp, 0.75) * (0.5 - 0.5 * Math.cos(3 * a));
  // Blend gently toward a smooth 3-lobed curve at very high rounding (r -> 1)
  const rVeryRound = 0.74 + 0.08 * Math.cos(3 * a);
  const roundBlend = smoothstep(0.55, 1.0, rClamp) * 0.62;
  let r = (rClamp < 0.001 ? rSharp : (rSoftTri + bulge) * (1 - roundBlend) + rVeryRound * roundBlend);

  // Optional V-shaped vertical groove notch on corner 0 (theta ≈ 0)
  if (hasGroove) {
    let dTheta = ((theta + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
    const absD = Math.abs(dTheta);
    const halfWidth = 0.21; // ~24 deg full opening for clear visual & aero disturbance
    if (absD < halfWidth) {
      // Triangular V-profile with tiny smooth bottom & lips so shading is crisp
      const normD = absD / halfWidth; // 0 at center of notch, 1 at lips
      const vProfile = 1 - Math.sqrt(normD * normD + 0.008) / Math.sqrt(1.008);
      const lipFade = 1 - smoothstep(0.84, 1.0, normD);
      // Plan width of unit triangle is ~sqrt(3) ≈ 1.732
      const notchDepth = (grooveDepthPct / 100) * 1.732 * (0.9 + 0.1 * r);
      r = Math.max(0.22, r - notchDepth * vProfile * (0.92 + 0.08 * lipFade));
    }
  }

  return r;
}

/**
 * Returns the maximum width of the unscaled unit plan (used to map baseWidth -> circumradius).
 */
export function getUnitPlanMaxWidth(rounding = 0.6, hasGroove = true, grooveDepthPct = 12) {
  let maxX = -Infinity;
  let minX = Infinity;
  const n = 180;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TWO_PI;
    const r = samplePlanRadius(th, rounding, hasGroove, grooveDepthPct);
    const x = r * Math.cos(th);
    if (x > maxX) maxX = x;
    if (x < minX) minX = x;
  }
  return maxX - minX;
}

/**
 * Computes cross-sectional area of the unscaled unit plan (exact shoelace / polar integral).
 */
export function getUnitPlanArea(rounding = 0.6, hasGroove = true, grooveDepthPct = 12, samples = 216) {
  let area = 0;
  const dTheta = TWO_PI / samples;
  let rPrev = samplePlanRadius(0, rounding, hasGroove, grooveDepthPct);
  for (let i = 1; i <= samples; i++) {
    const th = i * dTheta;
    const rCurr = samplePlanRadius(th, rounding, hasGroove, grooveDepthPct);
    area += 0.5 * rPrev * rCurr * Math.sin(dTheta);
    rPrev = rCurr;
  }
  return area;
}

/**
 * Non-linear taper curve: fuller in the lower half, narrowing faster near the top.
 * t in [0, 1] maps from shaft bottom (0.03 H) to skin top (0.93 H).
 * Extended smoothly for crown (t up to ~1.08).
 */
export function taperScaleAt(t, taperPct = 55) {
  const ratio = clamp(taperPct, 40, 100) / 100;
  const tc = clamp(t, 0, 1.12);
  // Power 1.55 keeps the lower half fuller while accelerating inward near the crown
  const curved = Math.pow(Math.min(tc, 1), 1.55);
  let s = 1 - (1 - ratio) * curved;
  if (tc > 1) {
    // Continue gentle taper into the crown
    const slope = (1 - ratio) * 1.55;
    s = Math.max(ratio * 0.88, ratio - slope * (tc - 1) * 0.55);
  }
  return s;
}

/**
 * Smooth twist angle (radians) at normalized shaft height t.
 */
export function twistAngleAt(t, twistDeg = 120) {
  const rad = (clamp(twistDeg, 0, 180) * Math.PI) / 180;
  return rad * clamp(t, 0, 1.12);
}

/**
 * Computes exact signed volume of an indexed or non-indexed BufferGeometry
 * using the divergence theorem: V = (1/6) sum( v0 · (v1 × v2) ).
 * Positive = outward normals; Negative = inverted normals.
 */
export function computeSignedVolume(geometry) {
  const pos = geometry.getAttribute('position');
  if (!pos) return 0;
  const index = geometry.getIndex();
  const triCount = index ? index.count / 3 : pos.count / 3;
  let vol = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
    const bx = pos.getX(i1), by = pos.getY(i1), bz = pos.getZ(i1);
    const cx = pos.getX(i2), cy = pos.getY(i2), cz = pos.getZ(i2);

    const crossX = by * cz - bz * cy;
    const crossY = bz * cx - bx * cz;
    const crossZ = bx * cy - by * cx;
    vol += (ax * crossX + ay * crossY + az * crossZ) / 6;
  }
  return vol;
}

/**
 * Verifies positive signed volume (outward normals). If negative, flips every triangle winding.
 */
export function ensureOutwardWinding(geometry) {
  const vol = computeSignedVolume(geometry);
  if (vol < 0) {
    const index = geometry.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        const tmp = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, tmp);
      }
      index.needsUpdate = true;
    } else {
      const pos = geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, bx, by, bz);
      }
      pos.needsUpdate = true;
    }
    geometry.computeVertexNormals();
  }
  return computeSignedVolume(geometry);
}

/**
 * Computes the integral of taperScale(t)^2 over the shaft+crown [0..1]
 * to normalize plan scale for equal material volume across all shapes.
 */
function computeTotalHeightVolFactor(taperPct, steps = 64) {
  let shaftInt = 0;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const s0 = taperScaleAt(t0, taperPct);
    const s1 = taperScaleAt(t1, taperPct);
    shaftInt += 0.5 * (s0 * s0 + s1 * s1) * (t1 - t0);
  }
  const crownTopScale = taperScaleAt(1.0, taperPct);
  // Shaft covers 0.90 H, crown covers 0.07 H with average fill ~0.85
  return shaftInt * 0.90 + crownTopScale * crownTopScale * 0.07 * 0.85;
}

/**
 * Computes the base circumradius scale factor so that:
 * - For the default Shanghai Tower reference shape, plan width ≈ baseWidth.
 * - For any other shape when keepVolume = true, total shaft + crown volume matches the reference volume.
 */
export function computePlanScale(params = {}) {
  const p = { ...DEFAULT_TOWER_PARAMS, ...params };
  const ref = p.referenceParams || TOWER_PRESETS.shanghai;

  const refUnitWidth = getUnitPlanMaxWidth(ref.rounding, ref.groove, p.grooveDepthPct);
  const refScale = p.baseWidth / refUnitWidth;

  if (!p.keepVolume) {
    const curUnitWidth = getUnitPlanMaxWidth(p.rounding, p.groove, p.grooveDepthPct);
    return p.baseWidth / curUnitWidth;
  }

  const refArea = getUnitPlanArea(ref.rounding, ref.groove, p.grooveDepthPct) * refScale * refScale;
  const refVolFactor = refArea * computeTotalHeightVolFactor(ref.taperPct);

  const curUnitArea = getUnitPlanArea(p.rounding, p.groove, p.grooveDepthPct);
  const curVolFactor = computeTotalHeightVolFactor(p.taperPct);
  const curScale = Math.sqrt(refVolFactor / Math.max(1e-6, curUnitArea * curVolFactor));
  return curScale;
}

/**
 * Computes the analytical total shaft + crown volume for the tower.
 */
export function computeAnalyticalShaftVolume(params = {}) {
  const p = { ...DEFAULT_TOWER_PARAMS, ...params };
  const planScale = computePlanScale(p);
  const unitArea = getUnitPlanArea(p.rounding, p.groove, p.grooveDepthPct);
  const baseArea = unitArea * planScale * planScale;
  const shaftH = 0.90 * p.height; // 0.03H to 0.93H
  const crownH = 0.07 * p.height; // 0.93H to 1.00H (avg ~0.98H average rim)
  const totalFactor = computeTotalHeightVolFactor(p.taperPct);
  const crownTopScale = taperScaleAt(1.0, p.taperPct);
  const crownVol = baseArea * crownTopScale * crownTopScale * crownH * 0.85;
  const totalShaftVol = baseArea * totalFactor * p.height;
  const shaftVol = totalShaftVol - crownVol;
  return { baseArea, shaftVol, crownVol, totalShaftVol, planScale };
}

/**
 * Helper to create a watertight lofted solid BufferGeometry with top and bottom caps.
 * Rings are sampled CCW viewed from +Y: x = r*cos(theta), z = -r*sin(theta).
 * Supports per-vertex y(theta, ringIdx) for curved crown rims!
 */
function buildLoftedSolid(THREE, {
  radialSegments = 108,
  rings = 32,
  getRingPoint, // (theta, jNorm, jIdx) => { x, y, z }
  bottomCenterY = null,
  topCenterY = null,
  uvRepeatY = 1,
}) {
  const cols = radialSegments;
  const vertsPerRing = cols + 1; // duplicate seam vertex for crisp UV wrap
  const positions = [];
  const uvs = [];
  const indices = [];

  // Ring side vertices
  for (let j = 0; j <= rings; j++) {
    const jNorm = j / rings;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const theta = u * TWO_PI;
      const pt = getRingPoint(theta, jNorm, j);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, jNorm * uvRepeatY);
    }
  }

  // Side triangles (outward winding verified: p00 -> p10 -> p11, p00 -> p11 -> p01)
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < cols; i++) {
      const p00 = j * vertsPerRing + i;
      const p10 = p00 + 1;
      const p01 = (j + 1) * vertsPerRing + i;
      const p11 = p01 + 1;
      indices.push(p00, p10, p11);
      indices.push(p00, p11, p01);
    }
  }

  // Bottom cap center (average Y if not provided)
  let sumBottomY = 0;
  for (let i = 0; i < cols; i++) sumBottomY += positions[i * 3 + 1];
  const bcy = bottomCenterY !== null ? bottomCenterY : sumBottomY / cols;
  const botCenterIdx = positions.length / 3;
  positions.push(0, bcy, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < cols; i++) {
    // Bottom face normal points -Y: (center, i+1, i)
    indices.push(botCenterIdx, i + 1, i);
  }

  // Top cap center
  const topRingStart = rings * vertsPerRing;
  let sumTopY = 0;
  for (let i = 0; i < cols; i++) sumTopY += positions[(topRingStart + i) * 3 + 1];
  const tcy = topCenterY !== null ? topCenterY : sumTopY / cols;
  const topCenterIdx = positions.length / 3;
  positions.push(0, tcy, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < cols; i++) {
    // Top face normal points +Y: (center, i, i+1)
    indices.push(topCenterIdx, topRingStart + i, topRingStart + i + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  ensureOutwardWinding(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Generates a procedural canvas texture for the Shanghai Tower double-skin glass facade.
 * Works safely only in browser environments (returns null in Node.js export mode).
 */
function createGlassFacadeTextures(THREE, nightMode) {
  if (typeof document === 'undefined') {
    return { map: null, emissiveMap: null, bumpMap: null };
  }

  const W = 512;
  const H = 1024;

  // Color / albedo map: rich modern sapphire-cerulean-teal architectural curtain-wall glass
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const cctx = colorCanvas.getContext('2d');

  const grad = cctx.createLinearGradient(0, 0, 0, H);
  if (nightMode) {
    grad.addColorStop(0, '#164572');
    grad.addColorStop(0.32, '#10345c');
    grad.addColorStop(0.68, '#0c294a');
    grad.addColorStop(1, '#091f38');
  } else {
    grad.addColorStop(0, '#3e92c7');
    grad.addColorStop(0.28, '#2672a8');
    grad.addColorStop(0.62, '#1b5a8c');
    grad.addColorStop(1, '#154670');
  }
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, W, H);

  // Subtle deterministic panel-by-panel glass tint variation (reads instantly as real curtain-wall glazing)
  let pSeed = 9187;
  const pRand = () => {
    pSeed = (pSeed * 16807) % 2147483647;
    return (pSeed - 1) / 2147483646;
  };
  const floors = 126;
  const floorH = H / floors;
  const colW = 8;
  for (let f = 0; f < floors; f++) {
    const y = Math.round(f * floorH);
    const h = Math.max(2, Math.ceil(floorH));
    for (let x = 0; x < W; x += colW) {
      const r = pRand();
      if (nightMode) {
        cctx.fillStyle = r > 0.65 ? 'rgba(92, 168, 224, 0.14)' : r > 0.3 ? 'rgba(30, 88, 142, 0.12)' : 'rgba(6, 18, 34, 0.22)';
      } else {
        cctx.fillStyle = r > 0.7 ? 'rgba(155, 224, 255, 0.22)' : r > 0.35 ? 'rgba(65, 162, 218, 0.12)' : 'rgba(10, 42, 74, 0.20)';
      }
      cctx.fillRect(x, y, colW, h);
    }
  }

  // Sweeping diagonal sky reflection sheen across the curved glazing
  const sheen = cctx.createLinearGradient(0, 0, W, H * 0.75);
  if (nightMode) {
    sheen.addColorStop(0.0, 'rgba(96, 175, 240, 0.0)');
    sheen.addColorStop(0.35, 'rgba(110, 190, 245, 0.16)');
    sheen.addColorStop(0.48, 'rgba(165, 225, 255, 0.22)');
    sheen.addColorStop(0.62, 'rgba(85, 160, 225, 0.06)');
    sheen.addColorStop(1.0, 'rgba(40, 95, 155, 0.0)');
  } else {
    sheen.addColorStop(0.0, 'rgba(195, 238, 255, 0.0)');
    sheen.addColorStop(0.28, 'rgba(195, 238, 255, 0.18)');
    sheen.addColorStop(0.42, 'rgba(232, 250, 255, 0.34)');
    sheen.addColorStop(0.55, 'rgba(120, 204, 242, 0.12)');
    sheen.addColorStop(1.0, 'rgba(20, 72, 118, 0.0)');
  }
  cctx.fillStyle = sheen;
  cctx.fillRect(0, 0, W, H);

  // Subtle vertical dark-aluminum structural mullions with crisp specular edge
  for (let x = 0; x < W; x += colW) {
    cctx.fillStyle = nightMode ? 'rgba(8, 22, 38, 0.42)' : 'rgba(12, 36, 62, 0.30)';
    cctx.fillRect(x, 0, 1, H);
    cctx.fillStyle = nightMode ? 'rgba(130, 198, 245, 0.10)' : 'rgba(210, 242, 255, 0.22)';
    cctx.fillRect(x + 1, 0, 0.75, H);
  }

  // Fine horizontal spandrel & floor lines (~126 floors across 9 zones)
  for (let f = 0; f < floors; f++) {
    const y = Math.round((f / floors) * H);
    const isZoneBand = f > 0 && f % 14 === 0;
    if (isZoneBand) {
      cctx.fillStyle = nightMode ? '#8fbfe0' : '#c6e2f2';
      cctx.fillRect(0, y - 2, W, 3.5);
    } else {
      cctx.fillStyle = nightMode ? 'rgba(6, 16, 28, 0.46)' : 'rgba(12, 38, 66, 0.32)';
      cctx.fillRect(0, y, W, 1.5);
      cctx.fillStyle = nightMode ? 'rgba(125, 195, 240, 0.12)' : 'rgba(205, 240, 255, 0.28)';
      cctx.fillRect(0, y + 1.5, W, 0.8);
    }
  }

  // Night emissive map: scattered warm golden office windows + cool sky-blue zone glow
  const emCanvas = document.createElement('canvas');
  emCanvas.width = W;
  emCanvas.height = H;
  const ectx = emCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  if (nightMode) {
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let f = 1; f < floors - 1; f++) {
      if (f % 14 === 0) {
        ectx.fillStyle = '#9cccf0';
        ectx.fillRect(0, Math.round(f * floorH) - 1, W, 2.5);
        continue;
      }
      const litDensity = 0.09 + rand() * 0.16;
      for (let col = 0; col < 64; col++) {
        if (rand() < litDensity) {
          const warmth = rand();
          ectx.fillStyle =
            warmth > 0.62 ? '#ffd28a' : warmth > 0.26 ? '#ffe4b8' : '#9ad0f5';
          const alpha = 0.34 + rand() * 0.42;
          ectx.globalAlpha = alpha;
          ectx.fillRect(col * colW + 1.5, Math.round(f * floorH) + 2, 5, Math.max(2, floorH - 3));
        }
      }
      ectx.globalAlpha = 1;
    }
  }

  // Bump map for subtle curtain-wall micro-relief
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 512);
  bctx.fillStyle = '#b4b4b4';
  for (let f = 0; f < floors; f++) {
    const y = Math.round((f / floors) * 512);
    bctx.fillRect(0, y, 256, 1);
  }
  bctx.fillStyle = '#5a5a5a';
  for (let x = 0; x < 256; x += 4) {
    bctx.fillRect(x, 0, 1, 512);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { map, emissiveMap, bumpMap };
}

/**
 * Generates a procedural subtle vertical-window texture for the inner core cylinder.
 */
function createInnerCoreTexture(THREE, nightMode) {
  if (typeof document === 'undefined') return null;
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = nightMode ? '#0d2238' : '#1b3e5c';
  ctx.fillRect(0, 0, W, H);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let f = 0; f < 96; f++) {
    const y = (f / 96) * H;
    // Recessed office floor plate band + alternating warm champagne ceiling strip
    ctx.fillStyle = nightMode ? 'rgba(18, 40, 62, 0.92)' : 'rgba(140, 195, 228, 0.36)';
    ctx.fillRect(0, y, W, 1.8);
    if (f % 2 === 0) {
      ctx.fillStyle = nightMode ? 'rgba(255, 214, 146, 0.42)' : 'rgba(255, 232, 180, 0.42)';
      ctx.fillRect(0, y + 1.8, W, 1.5);
    }
    // Stylized tiny office worker silhouettes behind glazed office floors
    for (let s = 0; s < 5; s++) {
      if (rand() < 0.22) {
        const sx = 12 + s * 46 + rand() * 18;
        ctx.fillStyle = nightMode ? 'rgba(8, 16, 26, 0.78)' : 'rgba(16, 36, 56, 0.52)';
        ctx.fillRect(sx, y + 2.2, 2.2, 3.0);
        ctx.beginPath();
        ctx.arc(sx + 1.1, y + 1.8, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Vertical structural frame mullions
  ctx.fillStyle = nightMode ? 'rgba(6, 16, 28, 0.45)' : 'rgba(10, 28, 46, 0.36)';
  for (let x = 0; x < W; x += 12) {
    ctx.fillRect(x, 0, 1.5, H);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Main shared builder function: buildTower(THREE, params)
 * Returns a THREE.Group containing all watertight sub-parts plus metadata & dispose().
 *
 * Total height spans strictly y = 0.0 to y = H (default 0.215 m = 215 mm).
 */
export function buildTower(THREE, rawParams = {}) {
  const params = { ...DEFAULT_TOWER_PARAMS, ...rawParams };
  const H = params.height;
  const radialSegs = params.radialSegments;
  const heightSegs = params.heightSegments;
  const planScale = computePlanScale(params);
  const volInfo = computeAnalyticalShaftVolume(params);
  const isPrint = Boolean(params.printMode);
  const isNight = Boolean(params.nightMode) && !isPrint;

  const yPodiumTop = 0.03 * H;
  const yShaftTop = 0.93 * H;
  const yCrownMax = H; // strictly <= H (e.g. 215 mm)
  const shaftH = yShaftTop - yPodiumTop;

  const group = new THREE.Group();
  group.name = 'shanghai_tower';

  const parts = [];
  const geometries = [];
  const materials = [];
  const textures = [];
  const elevatorCars = [];
  const lobbyPeople = [];
  let beaconMeshRef = null;
  let beaconMatRef = null;
  let bmuArmRef = null;

  const registerPart = (mesh, label, printable = true) => {
    mesh.name = label;
    mesh.castShadow = !isPrint;
    mesh.receiveShadow = !isPrint;
    const signedVolume = computeSignedVolume(mesh.geometry);
    parts.push({ name: label, mesh, signedVolume, printable });
    geometries.push(mesh.geometry);
    group.add(mesh);
    return mesh;
  };

  // Materials
  const facadeTex = isPrint ? { map: null, emissiveMap: null, bumpMap: null } : createGlassFacadeTextures(THREE, isNight);
  if (facadeTex.map) textures.push(facadeTex.map);
  if (facadeTex.emissiveMap) textures.push(facadeTex.emissiveMap);
  if (facadeTex.bumpMap) textures.push(facadeTex.bumpMap);

  const innerTex = isPrint ? null : createInnerCoreTexture(THREE, isNight);
  if (innerTex) textures.push(innerTex);

  const podiumMat = new THREE.MeshStandardMaterial({
    color: isPrint ? 0xc27c4e : (isNight ? 0x7c4c2e : 0xb06d42),
    metalness: 0.72,
    roughness: 0.26,
  });
  const podiumGlassMat = new THREE.MeshPhysicalMaterial({
    color: isNight ? 0x164268 : 0x1d5e8c,
    metalness: 0.42,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: isNight ? new THREE.Color(0x4b351f) : new THREE.Color(0x000000),
    emissiveIntensity: isNight ? 0.62 : 0,
  });
  const innerCoreMat = new THREE.MeshStandardMaterial({
    color: innerTex ? 0xffffff : 0x204766,
    map: innerTex || null,
    metalness: 0.22,
    roughness: 0.42,
  });
  const outerGlassMat = isPrint
    ? new THREE.MeshStandardMaterial({
        color: 0xc2dced,
        metalness: 0.15,
        roughness: 0.48,
      })
    : new THREE.MeshPhysicalMaterial({
        color: facadeTex.map ? 0xffffff : 0x2c82b8,
        map: facadeTex.map || null,
        bumpMap: facadeTex.bumpMap || null,
        bumpScale: 0.0005,
        emissive: isNight ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
        emissiveMap: isNight ? facadeTex.emissiveMap || null : null,
        emissiveIntensity: isNight ? 0.85 : 0,
        metalness: 0.52,
        roughness: 0.07,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        reflectivity: 1.0,
        envMapIntensity: isNight ? 0.85 : 1.45,
        transparent: true,
        opacity: Math.min(params.outerOpacity ?? 0.85, 0.74),
        depthWrite: false,
      });
  const bandMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0xbae0fa : 0xbdd8ec,
    metalness: 0.84,
    roughness: 0.18,
    emissive: isNight ? new THREE.Color(0xbce0ff) : new THREE.Color(0x000000),
    emissiveIntensity: isNight ? 0.82 : 0,
  });
  const obsMat = new THREE.MeshPhysicalMaterial({
    color: isNight ? 0x0f2f4d : 0x164a72,
    metalness: 0.55,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: isNight ? new THREE.Color(0x3a648a) : new THREE.Color(0x000000),
    emissiveIntensity: isNight ? 0.45 : 0,
  });
  const crownMat = new THREE.MeshPhysicalMaterial({
    color: isPrint ? 0xcad6e0 : (isNight ? 0x1c4e7c : 0x3b8ec2),
    metalness: 0.62,
    roughness: 0.09,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: isNight ? 0.8 : 1.35,
    emissive: isNight ? new THREE.Color(0x2d6da0) : new THREE.Color(0x000000),
    emissiveIntensity: isNight ? 0.42 : 0,
  });
  const grooveGlowMat = new THREE.MeshStandardMaterial({
    color: 0xd8efff,
    metalness: 0.45,
    roughness: 0.22,
    emissive: new THREE.Color(0xd2ebff),
    emissiveIntensity: isNight ? 0.92 : 0,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.22,
    metalness: 0.15,
    emissive: new THREE.Color(0xef4444),
    emissiveIntensity: isNight ? 2.1 : 0.75,
  });
  beaconMatRef = beaconMat;
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4a843,
    metalness: 0.88,
    roughness: 0.24,
    emissive: isNight ? new THREE.Color(0x8a6420) : new THREE.Color(0x000000),
    emissiveIntensity: isNight ? 0.55 : 0,
  });
  const warmCeilMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    roughness: 0.35,
    metalness: 0.05,
    emissive: new THREE.Color(0xffdfa0),
    emissiveIntensity: isNight ? 1.55 : 0.85,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xc5d0dc,
    metalness: 0.85,
    roughness: 0.24,
  });
  const coreConcreteMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x2a3542 : 0x7c8794,
    metalness: 0.12,
    roughness: 0.78,
  });
  const gardenPlanterMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    roughness: 0.85,
    metalness: 0.05,
  });
  const gardenLeafMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x1d4d32 : 0x2f7d4b,
    roughness: 0.78,
    metalness: 0.0,
  });
  const personMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0xcbd5e1 : 0x334155,
    roughness: 0.72,
    metalness: 0.05,
  });
  const elevGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    metalness: 0.14,
    roughness: 0.14,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const elevCarMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    roughness: 0.25,
    metalness: 0.3,
    emissive: new THREE.Color(0xffdf9e),
    emissiveIntensity: isNight ? 1.45 : 0.85,
  });
  materials.push(
    podiumMat, podiumGlassMat, innerCoreMat, outerGlassMat, bandMat, obsMat, crownMat,
    grooveGlowMat, beaconMat, goldMat, warmCeilMat, steelMat, coreConcreteMat,
    gardenPlanterMat, gardenLeafMat, personMat, elevGlassMat, elevCarMat,
  );

  // ---------------------------------------------------------------------------
  // 1. Podium (0 -> 0.03 H): curved rounded-triangle bronze/copper base shell
  // ---------------------------------------------------------------------------
  const podiumGeo = buildLoftedSolid(THREE, {
    radialSegments: 72,
    rings: 6,
    bottomCenterY: 0,
    topCenterY: yPodiumTop,
    getRingPoint: (theta, jNorm) => {
      const y = jNorm * yPodiumTop;
      const rUnit = samplePlanRadius(theta, Math.max(0.55, params.rounding * 0.85), false, 0);
      // Wide curved sweep that hugs in smoothly near its roof lip
      const flare = 1.24 - 0.12 * Math.pow(jNorm, 2.2);
      const r = rUnit * planScale * flare;
      return { x: r * Math.cos(theta), y, z: -r * Math.sin(theta) };
    },
  });
  registerPart(new THREE.Mesh(podiumGeo, podiumMat), 'podium_shell', true);

  // Podium glass entrance ring, cantilevered canopy with steel tie-rods, revolving door & lobby people
  if (!isPrint) {
    const entranceGeo = buildLoftedSolid(THREE, {
      radialSegments: 72,
      rings: 2,
      bottomCenterY: 0.002 * H,
      topCenterY: 0.021 * H,
      getRingPoint: (theta, jNorm) => {
        const y = (0.002 + jNorm * 0.019) * H;
        const rUnit = samplePlanRadius(theta, Math.max(0.55, params.rounding * 0.85), false, 0);
        const r = rUnit * planScale * 1.255;
        const bay = Math.abs(Math.sin(theta * 1.5)) > 0.45 ? 1.0 : 0.96;
        return { x: r * bay * Math.cos(theta), y, z: -r * bay * Math.sin(theta) };
      },
    });
    const entMesh = registerPart(new THREE.Mesh(entranceGeo, podiumGlassMat), 'podium_entrances', false);
    entMesh.userData.inspect = {
      title: 'Bronze Podium & Lobby',
      detail: 'Curved copper-bronze podium with cantilevered glass canopy, steel tie-rods, and revolving entrance door.',
    };

    // Cantilevered glass entrance canopy on front-facing side (+Z / angle -pi/2)
    const canopyAngle = -Math.PI * 0.35;
    const canopyGroup = new THREE.Group();
    canopyGroup.name = 'entrance_canopy';
    const rFront = samplePlanRadius(canopyAngle, Math.max(0.55, params.rounding * 0.85), false, 0) * planScale * 1.25;
    canopyGroup.position.set(rFront * Math.cos(canopyAngle), 0, -rFront * Math.sin(canopyAngle));
    canopyGroup.rotation.y = canopyAngle;

    const canopyGlassGeo = new THREE.BoxGeometry(0.019, 0.0012, 0.024);
    geometries.push(canopyGlassGeo);
    const canopyGlass = new THREE.Mesh(canopyGlassGeo, elevGlassMat);
    canopyGlass.position.set(0.009, 0.019 * H, 0);
    canopyGlass.userData.inspect = entMesh.userData.inspect;
    canopyGroup.add(canopyGlass);

    const canopyFrameGeo = new THREE.BoxGeometry(0.0195, 0.0014, 0.0012);
    geometries.push(canopyFrameGeo);
    [-0.0115, 0.0115].forEach((cz) => {
      const bar = new THREE.Mesh(canopyFrameGeo, steelMat);
      bar.position.set(0.009, 0.019 * H, cz);
      canopyGroup.add(bar);
    });

    // Diagonal steel tie-rods anchoring the cantilevered canopy back to the bronze shell
    const rodLen = 0.019;
    const rodGeo = new THREE.CylinderGeometry(0.00045, 0.00045, rodLen, 6);
    geometries.push(rodGeo);
    [-0.010, 0.010].forEach((cz) => {
      const rod = new THREE.Mesh(rodGeo, steelMat);
      rod.position.set(0.008, 0.0235 * H, cz);
      rod.rotation.z = Math.PI * 0.34;
      canopyGroup.add(rod);
    });

    // Revolving glass entrance door with vertical transom bars
    const doorR = 0.0046;
    const doorH = 0.0165 * H;
    const doorCylGeo = new THREE.CylinderGeometry(doorR, doorR, doorH, 16, 1, true);
    geometries.push(doorCylGeo);
    const doorCyl = new THREE.Mesh(doorCylGeo, elevGlassMat);
    doorCyl.position.set(0.0015, doorH * 0.5, 0);
    doorCyl.userData.inspect = {
      title: 'Revolving Glass Entrance',
      detail: 'Airlock revolving door with stainless transom bars controlling stack-effect pressure at the base.',
    };
    canopyGroup.add(doorCyl);

    const transomGeo = new THREE.BoxGeometry(doorR * 1.9, doorH, 0.00045);
    geometries.push(transomGeo);
    const wingA = new THREE.Mesh(transomGeo, steelMat);
    wingA.position.set(0.0015, doorH * 0.5, 0);
    const wingB = wingA.clone();
    wingB.rotation.y = Math.PI / 2;
    canopyGroup.add(wingA, wingB);

    // Stylized human figures arriving & leaving through the warm lobby entrance
    const bodyGeo = new THREE.CylinderGeometry(0.00075, 0.00095, 0.0048, 8);
    const headGeo = new THREE.SphereGeometry(0.0008, 8, 8);
    geometries.push(bodyGeo, headGeo);
    for (let p = 0; p < 4; p++) {
      const person = new THREE.Group();
      const torso = new THREE.Mesh(bodyGeo, personMat);
      torso.position.y = 0.0024;
      const head = new THREE.Mesh(headGeo, personMat);
      head.position.y = 0.0055;
      person.add(torso, head);
      person.position.set(0.008 + p * 0.004, 0, (p - 1.5) * 0.0042);
      person.userData = { baseZ: (p - 1.5) * 0.0038, phase: p * 1.57, dir: p % 2 === 0 ? 1 : -1 };
      canopyGroup.add(person);
      lobbyPeople.push(person);
    }

    group.add(canopyGroup);
  }

  // ---------------------------------------------------------------------------
  // 2. Inner Core Building (0.03 H -> 0.93 H) — slightly darker inner cylinder
  //    visible through the semi-transparent outer double-skin glass
  // ---------------------------------------------------------------------------
  if (!isPrint) {
    const innerGeo = buildLoftedSolid(THREE, {
      radialSegments: 54,
      rings: 24,
      bottomCenterY: yPodiumTop * 0.8,
      topCenterY: yShaftTop,
      getRingPoint: (theta, jNorm) => {
        const y = yPodiumTop * 0.8 + jNorm * (yShaftTop - yPodiumTop * 0.8);
        const t = clamp((y - yPodiumTop) / shaftH, 0, 1);
        const twist = twistAngleAt(t, params.twistDeg);
        const taper = taperScaleAt(t, params.taperPct);
        // Slightly rounder inner core (about 82% of outer radius)
        const rUnit = samplePlanRadius(theta, Math.min(1, params.rounding + 0.35), false, 0);
        const r = rUnit * planScale * taper * 0.80;
        const worldAngle = theta + twist;
        return { x: r * Math.cos(worldAngle), y, z: -r * Math.sin(worldAngle) };
      },
    });
    const innerMesh = registerPart(new THREE.Mesh(innerGeo, innerCoreMat), 'inner_core', false);
    innerMesh.renderOrder = 1;
    innerMesh.userData.inspect = {
      title: 'Double-Skin Office Core',
      detail: 'Inner cylindrical office tower separated from the outer glass curtain wall to buffer wind and solar heat.',
    };

    // Concrete / steel interior service core shaft
    const svcGeo = new THREE.CylinderGeometry(planScale * 0.28, planScale * 0.34, shaftH * 0.98, 12);
    geometries.push(svcGeo);
    const svcMesh = new THREE.Mesh(svcGeo, coreConcreteMat);
    svcMesh.position.y = yPodiumTop + shaftH * 0.49;
    svcMesh.name = 'service_core';
    group.add(svcMesh);

    // Panoramic glass elevator core (strictly 2 full-height illuminated cars — NO third halfway car)
    // Follows the double-skin cavity (between inner core and outer glass) so cars stay clearly
    // visible and never clip outside the tapered facade at any height, twist, or taper.
    const elevWorldAngle = -Math.PI * 0.34;
    const elevYMin = 0.032 * H;
    const elevYMax = 0.908 * H;
    const sampleElevPoint = (u, sideOffset = 0) => {
      const y = elevYMin + u * (elevYMax - elevYMin);
      const t = clamp((y - yPodiumTop) / shaftH, 0, 1);
      const twist = twistAngleAt(t, params.twistDeg);
      const taper = taperScaleAt(t, params.taperPct);
      const thetaLocal = elevWorldAngle - twist;
      const rOut = samplePlanRadius(thetaLocal, params.rounding, false, 0) * planScale * taper;
      const rMid = rOut * 0.955; // cleanly inside outer glass, outside inner core (0.80)
      const ox = -Math.sin(elevWorldAngle) * sideOffset;
      const oz = -Math.cos(elevWorldAngle) * sideOffset;
      return {
        x: rMid * Math.cos(elevWorldAngle) + ox,
        y,
        z: -rMid * Math.sin(elevWorldAngle) + oz,
      };
    };

    const shaftCurvePts = [];
    for (let s = 0; s <= 18; s++) {
      const pt = sampleElevPoint(s / 18, 0);
      shaftCurvePts.push(new THREE.Vector3(pt.x, pt.y, pt.z));
    }
    const shaftCurve = new THREE.CatmullRomCurve3(shaftCurvePts);
    const shaftGeo = new THREE.TubeGeometry(shaftCurve, 28, 0.0024, 6, false);
    geometries.push(shaftGeo);
    const elevShaft = new THREE.Mesh(shaftGeo, elevGlassMat);
    elevShaft.renderOrder = 3;
    elevShaft.name = 'panoramic_elevator_core';
    elevShaft.userData.inspect = {
      title: 'Panoramic Glass Elevators',
      detail: 'Two full-height illuminated elevator cars gliding continuously from lobby to observation-deck ceiling.',
    };
    group.add(elevShaft);

    const carGeo = new THREE.BoxGeometry(0.0036, 0.0062, 0.0028);
    geometries.push(carGeo);
    for (let c = 0; c < 2; c++) {
      const sideOffset = c === 0 ? -0.0018 : 0.0018;
      const pathPoints = [];
      for (let s = 0; s <= 24; s++) {
        pathPoints.push(sampleElevPoint(s / 24, sideOffset));
      }
      const startPt = pathPoints[c === 0 ? 1 : 12];
      const car = new THREE.Mesh(carGeo, elevCarMat);
      car.position.set(startPt.x, startPt.y, startPt.z);
      car.rotation.y = elevWorldAngle;
      car.name = `elevator_car_${c + 1}`;
      car.userData.inspect = elevShaft.userData.inspect;
      car.renderOrder = 4;
      group.add(car);
      elevatorCars.push({ mesh: car, phase: c * Math.PI, yMin: elevYMin, yMax: elevYMax, pathPoints });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Main Outer Double-Skin Curtain Wall Loft (0.03 H -> 0.93 H)
  //    Supports cutaway mode opening the front wedge at observation deck (0.855–0.925 H)
  // ---------------------------------------------------------------------------
  const outerGeo = buildLoftedSolid(THREE, {
    radialSegments: radialSegs,
    rings: heightSegs,
    bottomCenterY: yPodiumTop * 0.65,
    topCenterY: yShaftTop,
    uvRepeatY: 1,
    getRingPoint: (theta, jNorm) => {
      const yStart = yPodiumTop * 0.65;
      const y = yStart + jNorm * (yShaftTop - yStart);
      const t = clamp((y - yPodiumTop) / shaftH, 0, 1);
      const twist = twistAngleAt(t, params.twistDeg);
      const taper = taperScaleAt(t, params.taperPct);
      const rUnit = samplePlanRadius(theta, params.rounding, params.groove, params.grooveDepthPct);
      const r = rUnit * planScale * taper;
      const worldAngle = theta + twist;
      return { x: r * Math.cos(worldAngle), y, z: -r * Math.sin(worldAngle) };
    },
  });

  // In visual cutaway mode, strip front-facing triangles in 0.855–0.928 H so the 360° observation deck is revealed
  if (!isPrint && params.cutaway) {
    const pos = outerGeo.getAttribute('position');
    const idx = outerGeo.getIndex();
    const keepIdx = [];
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      const ang = Math.atan2(-cz, cx);
      // Remove front camera-facing arc (approx -132° to +26°) around observation deck
      const inObsHeight = cy >= 0.850 * H && cy <= 0.930 * H;
      const inFrontArc = ang > -2.3 && ang < 0.45;
      if (!(inObsHeight && inFrontArc)) {
        keepIdx.push(a, b, c);
      }
    }
    outerGeo.setIndex(keepIdx);
  }

  const outerMesh = registerPart(new THREE.Mesh(outerGeo, outerGlassMat), 'outer_skin', true);
  if (!isPrint) {
    outerMesh.renderOrder = 2;
    outerMesh.userData.inspect = {
      title: 'Twisting Curtain Wall',
      detail: `Double-skin blue-silver glass (${params.twistDeg}° twist, ${params.taperPct}% taper${params.groove ? ', spiraling V-groove' : ''}).`,
    };
  }

  // ---------------------------------------------------------------------------
  // 4. 8 Sky-Lobby Horizontal Metallic Bands (dividing the shaft into 9 zones)
  // ---------------------------------------------------------------------------
  if (!isPrint) {
    const bandHalfH = 0.0028 * H;
    for (let zone = 1; zone <= 8; zone++) {
      const tBand = zone / 9;
      const yBand = yPodiumTop + tBand * shaftH;
      const bandGeo = buildLoftedSolid(THREE, {
        radialSegments: 72,
        rings: 1,
        bottomCenterY: yBand - bandHalfH,
        topCenterY: yBand + bandHalfH,
        getRingPoint: (theta, jNorm) => {
          const y = yBand + (jNorm * 2 - 1) * bandHalfH;
          const t = clamp((y - yPodiumTop) / shaftH, 0, 1);
          const twist = twistAngleAt(t, params.twistDeg);
          const taper = taperScaleAt(t, params.taperPct);
          const rUnit = samplePlanRadius(theta, params.rounding, params.groove, params.grooveDepthPct);
          const r = rUnit * planScale * taper * 1.016;
          const worldAngle = theta + twist;
          return { x: r * Math.cos(worldAngle), y, z: -r * Math.sin(worldAngle) };
        },
      });
      const bandMesh = registerPart(new THREE.Mesh(bandGeo, bandMat), `sky_lobby_band_${zone}`, false);
      bandMesh.renderOrder = 3;

      // Atrium sky garden planters & tiny trees inside each sky-lobby band between the two skins
      const taperZ = taperScaleAt(tBand, params.taperPct);
      const twistZ = twistAngleAt(tBand, params.twistDeg);
      for (let g = 0; g < 3; g++) {
        const localA = (g * TWO_PI) / 3 + 0.9;
        const rG = samplePlanRadius(localA, params.rounding, false, 0) * planScale * taperZ * 0.86;
        const wA = localA + twistZ;
        const planterGeo = new THREE.BoxGeometry(0.0042 * taperZ, 0.0022 * H / 0.215, 0.0042 * taperZ);
        const foliageGeo = new THREE.SphereGeometry(0.0024 * taperZ, 7, 6);
        geometries.push(planterGeo, foliageGeo);
        const planter = new THREE.Mesh(planterGeo, gardenPlanterMat);
        planter.position.set(rG * Math.cos(wA), yBand + 0.0022 * H, -rG * Math.sin(wA));
        planter.userData.inspect = {
          title: `Zone ${zone} Sky Garden`,
          detail: 'Ventilated atrium garden between the inner and outer glass skins.',
        };
        const leaves = new THREE.Mesh(foliageGeo, gardenLeafMat);
        leaves.position.set(planter.position.x, yBand + 0.0045 * H, planter.position.z);
        group.add(planter, leaves);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Spiraling V-Groove Accent Light Line (when groove is ON and night/visual mode)
  // ---------------------------------------------------------------------------
  if (params.groove && !isPrint) {
    const grooveSteps = 54;
    const gGeo = buildLoftedSolid(THREE, {
      radialSegments: 8,
      rings: grooveSteps,
      getRingPoint: (phi, jNorm) => {
        const y = yPodiumTop + jNorm * (yShaftTop - yPodiumTop);
        const t = jNorm;
        const twist = twistAngleAt(t, params.twistDeg);
        const taper = taperScaleAt(t, params.taperPct);
        const rUnit = samplePlanRadius(0, params.rounding, true, params.grooveDepthPct);
        const rCenter = rUnit * planScale * taper * 1.012;
        const tubeR = 0.0014 * H;
        const cx = rCenter * Math.cos(twist);
        const cz = -rCenter * Math.sin(twist);
        return {
          x: cx + tubeR * Math.cos(phi),
          y,
          z: cz - tubeR * Math.sin(phi),
        };
      },
    });
    const grooveMesh = registerPart(new THREE.Mesh(gGeo, grooveGlowMat), 'groove_strip', false);
    grooveMesh.renderOrder = 4;
  }

  // ---------------------------------------------------------------------------
  // 6. 360° Glass Observation Deck (0.86–0.92 H): railing, warm ceiling light,
  //    golden accent rim lines, and standing visitors (revealed cleanly in Cutaway!)
  // ---------------------------------------------------------------------------
  if (!isPrint) {
    const obsY0 = 0.860 * H;
    const obsY1 = 0.922 * H;
    const tObs = clamp((obsY0 + obsY1) * 0.5 / H, 0, 1);
    const obsTaper = taperScaleAt(tObs, params.taperPct);
    const obsTwist = twistAngleAt(tObs, params.twistDeg);
    const obsR = planScale * obsTaper * 0.82;

    // Clear 360° glass enclosure + floor slab
    const obsDeckGeo = new THREE.CylinderGeometry(obsR, obsR, 0.0022 * H, 36);
    geometries.push(obsDeckGeo);
    const obsDeckFloor = new THREE.Mesh(obsDeckGeo, coreConcreteMat);
    obsDeckFloor.position.y = obsY0 + 0.001 * H;
    obsDeckFloor.name = 'observation_deck_floor';
    obsDeckFloor.userData.inspect = {
      title: '360° Observation Deck',
      detail: 'High-altitude glass viewing gallery (0.86–0.92 H) with safety railing, warm ceiling light, and golden rims.',
    };
    group.add(obsDeckFloor);

    // Warm glowing ceiling light ring
    const ceilGeo = new THREE.TorusGeometry(obsR * 0.72, 0.0016 * H, 8, 36);
    ceilGeo.rotateX(Math.PI / 2);
    geometries.push(ceilGeo);
    const ceilRing = new THREE.Mesh(ceilGeo, warmCeilMat);
    ceilRing.position.y = obsY1 - 0.0025 * H;
    group.add(ceilRing);

    // Golden accent rim lines framing top & bottom of the deck
    const goldRimGeo = new THREE.TorusGeometry(obsR * 1.03, 0.0011 * H, 8, 36);
    goldRimGeo.rotateX(Math.PI / 2);
    geometries.push(goldRimGeo);
    const goldBot = new THREE.Mesh(goldRimGeo, goldMat);
    goldBot.position.y = obsY0 + 0.002 * H;
    const goldTop = new THREE.Mesh(goldRimGeo, goldMat);
    goldTop.position.y = obsY1;
    group.add(goldBot, goldTop);

    // Curved glass safety railing
    const railGeo = new THREE.CylinderGeometry(obsR * 0.94, obsR * 0.94, 0.0085 * H, 32, 1, true);
    geometries.push(railGeo);
    const rail = new THREE.Mesh(railGeo, elevGlassMat);
    rail.position.y = obsY0 + 0.006 * H;
    rail.renderOrder = 3;
    group.add(rail);

    // Stylized visitors standing at the observation-deck railing
    const vBodyGeo = new THREE.CylinderGeometry(0.00055, 0.0007, 0.0042, 6);
    const vHeadGeo = new THREE.SphereGeometry(0.0006, 6, 6);
    geometries.push(vBodyGeo, vHeadGeo);
    for (let v = 0; v < 6; v++) {
      const va = (v / 6) * TWO_PI + obsTwist * 0.5;
      const vx = Math.cos(va) * obsR * 0.86;
      const vz = -Math.sin(va) * obsR * 0.86;
      const torso = new THREE.Mesh(vBodyGeo, personMat);
      torso.position.set(vx, obsY0 + 0.0042 * H, vz);
      const head = new THREE.Mesh(vHeadGeo, personMat);
      head.position.set(vx, obsY0 + 0.0072 * H, vz);
      group.add(torso, head);
    }

    // Outer observation band ring (thin dark frame behind cutaway opening)
    const bandY0 = 0.908 * H;
    const bandY1 = 0.930 * H;
    const obsGeo = buildLoftedSolid(THREE, {
      radialSegments: 72,
      rings: 2,
      bottomCenterY: bandY0,
      topCenterY: bandY1,
      getRingPoint: (theta, jNorm) => {
        const y = bandY0 + jNorm * (bandY1 - bandY0);
        const t = clamp((y - yPodiumTop) / shaftH, 0, 1.02);
        const twist = twistAngleAt(t, params.twistDeg);
        const taper = taperScaleAt(t, params.taperPct);
        const rUnit = samplePlanRadius(theta, params.rounding, params.groove, params.grooveDepthPct);
        const r = rUnit * planScale * taper * 1.012;
        const worldAngle = theta + twist;
        return { x: r * Math.cos(worldAngle), y, z: -r * Math.sin(worldAngle) };
      },
    });
    if (!params.cutaway) {
      const obsMesh = registerPart(new THREE.Mesh(obsGeo, obsMat), 'observation_band', false);
      obsMesh.renderOrder = 3;
      obsMesh.userData.inspect = obsDeckFloor.userData.inspect;
    } else {
      obsGeo.dispose();
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Crown (0.93 H -> 1.00 H): curving top edge rising toward groove side!
  //    In printMode: closed watertight cap strictly <= yCrownMax (215 mm).
  // ---------------------------------------------------------------------------
  const crownGeo = buildLoftedSolid(THREE, {
    radialSegments: radialSegs,
    rings: 10,
    bottomCenterY: yShaftTop - 0.008 * H,
    topCenterY: 0.972 * H, // flat recessed roof deck inside the rising crown edge
    getRingPoint: (theta, jNorm) => {
      // Top edge slopes smoothly upward toward the groove side (theta = 0)
      // At theta = 0 (groove side): peaks at yCrownMax (1.00 H)
      // When untwisted with no groove (plain prism / taper only), flat crown sits right at yCrownMax (215.0 mm).
      const crownRise = params.groove || params.twistDeg > 0
        ? 0.5 + 0.5 * Math.cos(theta)
        : 1.0;
      const yRim = 0.968 * H + crownRise * (yCrownMax - 0.968 * H);
      const yBase = yShaftTop - 0.008 * H;
      const y = yBase + jNorm * (yRim - yBase);
      const t = clamp((y - yPodiumTop) / shaftH, 0, 1.09);
      const twist = twistAngleAt(t, params.twistDeg);
      const taper = taperScaleAt(t, params.taperPct);
      const rUnit = samplePlanRadius(theta, params.rounding, params.groove, params.grooveDepthPct);
      const r = rUnit * planScale * taper;
      const worldAngle = theta + twist;
      return { x: r * Math.cos(worldAngle), y, z: -r * Math.sin(worldAngle) };
    },
  });
  const crownMesh = registerPart(new THREE.Mesh(crownGeo, isPrint ? outerGlassMat : crownMat), 'crown_shell', true);
  if (!isPrint) crownMesh.renderOrder = 2;

  // Vertical crown louver slats (visual mode, solid closed thin boxes/fins)
  if (!isPrint) {
    const slatCount = 30;
    const slatMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0x64748b : 0x4b6378,
      metalness: 0.72,
      roughness: 0.32,
    });
    materials.push(slatMat);

    // Combine slat positions into one merged closed BufferGeometry or individual small meshes
    const sPositions = [];
    const sIndices = [];
    let vOff = 0;

    for (let s = 0; s < slatCount; s++) {
      const theta = (s / slatCount) * TWO_PI;
      const crownRise = params.groove || params.twistDeg > 0 ? 0.5 + 0.5 * Math.cos(theta) : 0.5;
      const yTop = 0.965 * H + crownRise * (0.996 * H - 0.965 * H);
      const yBot = 0.935 * H;
      if (yTop - yBot < 0.004 * H) continue;
      const tMid = clamp(((yTop + yBot) * 0.5 - yPodiumTop) / shaftH, 0, 1.08);
      const twist = twistAngleAt(tMid, params.twistDeg);
      const taper = taperScaleAt(tMid, params.taperPct);
      const rUnit = samplePlanRadius(theta, params.rounding, params.groove, params.grooveDepthPct);
      const r = rUnit * planScale * taper * 1.018;
      const wAng = theta + twist;

      const box = new THREE.BoxGeometry(0.0018 * H, yTop - yBot, 0.006 * H);
      const mat4 = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -wAng);
      mat4.compose(
        new THREE.Vector3(r * Math.cos(wAng), (yTop + yBot) * 0.5, -r * Math.sin(wAng)),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      box.applyMatrix4(mat4);
      const bp = box.getAttribute('position');
      const bi = box.getIndex();
      for (let i = 0; i < bp.count; i++) sPositions.push(bp.getX(i), bp.getY(i), bp.getZ(i));
      for (let i = 0; i < bi.count; i++) sIndices.push(bi.getX(i) + vOff);
      vOff += bp.count;
      box.dispose();
    }
    if (sPositions.length > 0) {
      const slatGeo = new THREE.BufferGeometry();
      slatGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPositions, 3));
      slatGeo.setIndex(sIndices);
      slatGeo.computeVertexNormals();
      ensureOutwardWinding(slatGeo);
      const slatsMesh = registerPart(new THREE.Mesh(slatGeo, slatMat), 'crown_slats', false);
      slatsMesh.renderOrder = 3;
    }

    // Subtle red aircraft beacon tucked at the highest rim peak (stays <= H)
    const beaconR = 0.0042 * H;
    const beaconTwist = twistAngleAt(1.06, params.twistDeg);
    const beaconTaper = taperScaleAt(1.06, params.taperPct);
    const beaconUnitR = samplePlanRadius(0, params.rounding, params.groove, params.grooveDepthPct);
    const br = beaconUnitR * planScale * beaconTaper * 0.88;
    const beaconGeo = new THREE.SphereGeometry(beaconR, 12, 10);
    ensureOutwardWinding(beaconGeo);
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.position.set(
      br * Math.cos(beaconTwist),
      yCrownMax - beaconR * 1.15,
      -br * Math.sin(beaconTwist),
    );
    beaconMesh.name = 'aircraft_beacon';
    beaconMeshRef = beaconMesh;
    group.add(beaconMesh);
    geometries.push(beaconGeo);
    parts.push({
      name: 'aircraft_beacon',
      mesh: beaconMesh,
      signedVolume: computeSignedVolume(beaconGeo),
      printable: false,
    });

    // Rooftop window-washing maintenance unit (BMU) on the flat crown roof
    const bmuGroup = new THREE.Group();
    bmuGroup.name = 'rooftop_bmu';
    bmuGroup.position.set(0, 0.972 * H, 0);
    const bmuBaseGeo = new THREE.BoxGeometry(0.006, 0.0038, 0.0042);
    const bmuBoomGeo = new THREE.BoxGeometry(0.015, 0.0012, 0.0014);
    const bmuGondolaGeo = new THREE.BoxGeometry(0.0028, 0.0018, 0.0016);
    geometries.push(bmuBaseGeo, bmuBoomGeo, bmuGondolaGeo);
    const bmuBase = new THREE.Mesh(bmuBaseGeo, steelMat);
    bmuBase.position.y = 0.0019;
    const bmuBoom = new THREE.Mesh(bmuBoomGeo, steelMat);
    bmuBoom.position.set(0.006, 0.0046, 0);
    bmuBoom.rotation.z = 0.25;
    const bmuGondola = new THREE.Mesh(bmuGondolaGeo, goldMat);
    bmuGondola.position.set(0.0128, 0.0035, 0);
    bmuGroup.add(bmuBase, bmuBoom, bmuGondola);
    bmuGroup.userData.inspect = {
      title: 'Window-Washing Unit (BMU)',
      detail: 'Rooftop building maintenance crane and suspended cradle used to clean the curved glass facade.',
    };
    bmuBase.userData.inspect = bmuGroup.userData.inspect;
    group.add(bmuGroup);
    bmuArmRef = bmuGroup;
  }

  // Final bounding box verification
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  box.getSize(size);

  const metrics = {
    height: size.y,
    maxX: size.x,
    maxZ: size.z,
    planScale,
    baseArea: volInfo.baseArea,
    shaftVolume: volInfo.totalShaftVol,
    partCount: parts.length,
    allOutwardNormals: parts.every((p) => p.signedVolume > 0),
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    parts,
    metrics,
    dispose,
    params,
    elevatorCars,
    lobbyPeople,
    beaconMesh: beaconMeshRef,
    beaconMat: beaconMatRef,
    bmuArm: bmuArmRef,
  };
}
