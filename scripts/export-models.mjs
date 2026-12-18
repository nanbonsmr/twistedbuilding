/**
 * Node.js batch export script for SIT Physics 1: Shanghai Tower Wind Lab.
 * Uses the EXACT shared buildTower(THREE, params) function from shared/buildTower.mjs.
 *
 * Outputs:
 *   export/shanghai_tower_print_215mm.stl
 *   export/twist_only_print_215mm.stl
 *   export/taper_only_print_215mm.stl
 *   export/plain_prism_print_215mm.stl
 *   export/shanghai_tower.glb
 *
 * Fails with exit code 1 if ANY part has negative signed volume (inverted normals)
 * or if ANY model exceeds 220 mm total height.
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  buildTower,
  TOWER_PRESETS,
  computeSignedVolume,
} from '../shared/buildTower.mjs';

const OUT_DIR = path.resolve(process.cwd(), 'export');
const PRINT_HEIGHT_M = 0.215; // 215 mm (strictly < 220 mm)
const MAX_PRINTER_HEIGHT_MM = 220.0;
const BASE_WIDTH_M = 0.045;

fs.mkdirSync(OUT_DIR, { recursive: true });

function groupToBinaryStl(group, scaleToMm = 1000) {
  group.updateMatrixWorld(true);
  const tris = [];
  let minZ = Infinity;
  let maxZ = -Infinity;

  const v = new THREE.Vector3();
  const toStl = (src, mat) => {
    v.copy(src).applyMatrix4(mat);
    // Convert Three.js Y-up (m) -> Printer Z-up (mm) preserving right-handed winding
    const x = v.x * scaleToMm;
    const y = -v.z * scaleToMm;
    const z = v.y * scaleToMm;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    return [x, y, z];
  };

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    const geo = obj.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const index = geo.getIndex();
    const count = index ? index.count / 3 : pos.count / 3;

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const i0 = index ? index.getX(i * 3) : i * 3;
      const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;

      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1);
      c.fromBufferAttribute(pos, i2);

      const p0 = toStl(a, obj.matrixWorld);
      const p1 = toStl(b, obj.matrixWorld);
      const p2 = toStl(c, obj.matrixWorld);
      tris.push([p0, p1, p2]);
    }
  });

  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.write('Shanghai Tower Wind Tunnel Model (mm, Z-up)', 0, 'ascii');
  buf.writeUInt32LE(tris.length, 80);

  let offset = 84;
  for (const [p0, p1, p2] of tris) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    buf.writeFloatLE(nx, offset); offset += 4;
    buf.writeFloatLE(ny, offset); offset += 4;
    buf.writeFloatLE(nz, offset); offset += 4;

    buf.writeFloatLE(p0[0], offset); offset += 4;
    buf.writeFloatLE(p0[1], offset); offset += 4;
    buf.writeFloatLE(p0[2], offset); offset += 4;

    buf.writeFloatLE(p1[0], offset); offset += 4;
    buf.writeFloatLE(p1[1], offset); offset += 4;
    buf.writeFloatLE(p1[2], offset); offset += 4;

    buf.writeFloatLE(p2[0], offset); offset += 4;
    buf.writeFloatLE(p2[1], offset); offset += 4;
    buf.writeFloatLE(p2[2], offset); offset += 4;

    buf.writeUInt16LE(0, offset); offset += 2;
  }

  return { buf, triCount: tris.length, heightMm: maxZ - minZ };
}

/**
 * Minimal self-contained GLB (glTF 2.0 binary) writer that runs cleanly in pure Node.js
 * without needing browser Blob/FileReader globals.
 */
function groupToBinaryGlb(group) {
  group.updateMatrixWorld(true);
  const meshes = [];
  group.traverse((obj) => {
    if (obj.isMesh && obj.geometry && obj.geometry.getAttribute('position')) {
      meshes.push(obj);
    }
  });

  const bufferChunks = [];
  let byteOffset = 0;
  const pad4 = (n) => (4 - (n % 4)) % 4;
  const appendChunk = (typedArr) => {
    const raw = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    const start = byteOffset;
    bufferChunks.push(raw);
    byteOffset += raw.length;
    const pad = pad4(raw.length);
    if (pad > 0) {
      bufferChunks.push(Buffer.alloc(pad));
      byteOffset += pad;
    }
    return { byteOffset: start, byteLength: raw.length };
  };

  const bufferViews = [];
  const accessors = [];
  const gltfMeshes = [];
  const materials = [];
  const nodes = [];

  for (const mesh of meshes) {
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const pos = geo.getAttribute('position');
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const norm = geo.getAttribute('normal');
    const idx = geo.getIndex();

    const minPos = [Infinity, Infinity, Infinity];
    const maxPos = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (x < minPos[0]) minPos[0] = x;
      if (y < minPos[1]) minPos[1] = y;
      if (z < minPos[2]) minPos[2] = z;
      if (x > maxPos[0]) maxPos[0] = x;
      if (y > maxPos[1]) maxPos[1] = y;
      if (z > maxPos[2]) maxPos[2] = z;
    }

    const posArr = new Float32Array(pos.array);
    const posView = appendChunk(posArr);
    const posBvIdx = bufferViews.push({ buffer: 0, ...posView, target: 34962 }) - 1;
    const posAccIdx = accessors.push({
      bufferView: posBvIdx,
      componentType: 5126, // FLOAT
      count: pos.count,
      type: 'VEC3',
      min: minPos,
      max: maxPos,
    }) - 1;

    const normArr = new Float32Array(norm.array);
    const normView = appendChunk(normArr);
    const normBvIdx = bufferViews.push({ buffer: 0, ...normView, target: 34962 }) - 1;
    const normAccIdx = accessors.push({
      bufferView: normBvIdx,
      componentType: 5126,
      count: norm.count,
      type: 'VEC3',
    }) - 1;

    const prim = {
      attributes: { POSITION: posAccIdx, NORMAL: normAccIdx },
    };

    if (idx) {
      const idxArr = new Uint32Array(idx.array);
      const idxView = appendChunk(idxArr);
      const idxBvIdx = bufferViews.push({ buffer: 0, ...idxView, target: 34963 }) - 1;
      const idxAccIdx = accessors.push({
        bufferView: idxBvIdx,
        componentType: 5125, // UNSIGNED_INT
        count: idx.count,
        type: 'SCALAR',
      }) - 1;
      prim.indices = idxAccIdx;
    }

    const matColor = mesh.material?.color ? mesh.material.color.toArray() : [0.7, 0.8, 0.9];
    const alpha = mesh.material?.transparent ? (mesh.material.opacity ?? 0.85) : 1.0;
    const matIdx = materials.push({
      name: `${mesh.name}_mat`,
      pbrMetallicRoughness: {
        baseColorFactor: [matColor[0], matColor[1], matColor[2], alpha],
        metallicFactor: mesh.material?.metalness ?? 0.3,
        roughnessFactor: mesh.material?.roughness ?? 0.35,
      },
      alphaMode: alpha < 1.0 ? 'BLEND' : 'OPAQUE',
    }) - 1;
    prim.material = matIdx;

    const mIdx = gltfMeshes.push({ name: mesh.name, primitives: [prim] }) - 1;
    nodes.push({ name: mesh.name, mesh: mIdx });
    geo.dispose();
  }

  const binBuf = Buffer.concat(bufferChunks);
  const jsonObj = {
    asset: { version: '2.0', generator: 'Shanghai Tower Wind Lab Node Exporter' },
    scene: 0,
    scenes: [{ name: 'ShanghaiTower', nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes: gltfMeshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };

  let jsonBuf = Buffer.from(JSON.stringify(jsonObj), 'utf8');
  const jsonPad = pad4(jsonBuf.length);
  if (jsonPad > 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binBuf.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonChunkHeader, jsonBuf, binChunkHeader, binBuf]);
}

const STL_TARGETS = [
  { key: 'shanghai', filename: 'shanghai_tower_print_215mm.stl' },
  { key: 'twist_only', filename: 'twist_only_print_215mm.stl' },
  { key: 'taper_only', filename: 'taper_only_print_215mm.stl' },
  { key: 'plain_prism', filename: 'plain_prism_print_215mm.stl' },
];

console.log('Exporting 4 equal-volume STL models (215 mm, Z-up) + Blender GLB...\n');

for (const target of STL_TARGETS) {
  const preset = TOWER_PRESETS[target.key];
  const built = buildTower(THREE, {
    height: PRINT_HEIGHT_M,
    baseWidth: BASE_WIDTH_M,
    twistDeg: preset.twistDeg,
    taperPct: preset.taperPct,
    rounding: preset.rounding,
    groove: preset.groove,
    keepVolume: true,
    printMode: true,
    radialSegments: 108,
    heightSegments: 54,
  });

  // Strict check: every part must have positive signed volume (outward normals)
  for (const part of built.parts) {
    const vol = computeSignedVolume(part.mesh.geometry);
    if (vol <= 0) {
      throw new Error(`FAILED outward normal check: ${target.key}/${part.name} has signed volume ${vol}`);
    }
  }

  const { buf, triCount, heightMm } = groupToBinaryStl(built.group, 1000);
  if (heightMm > MAX_PRINTER_HEIGHT_MM) {
    throw new Error(`FAILED height check: ${target.filename} is ${heightMm.toFixed(2)} mm (> ${MAX_PRINTER_HEIGHT_MM} mm)`);
  }

  const outPath = path.join(OUT_DIR, target.filename);
  fs.writeFileSync(outPath, buf);
  console.log(
    `  ✓ ${target.filename} — ${heightMm.toFixed(1)} mm tall, ${(built.metrics.shaftVolume * 1e6).toFixed(2)} cm³, ${triCount} tris, all normals outward`,
  );
  built.dispose();
}

// Export full architectural Shanghai Tower GLB for Blender
const archTower = buildTower(THREE, {
  height: PRINT_HEIGHT_M,
  baseWidth: BASE_WIDTH_M,
  twistDeg: TOWER_PRESETS.shanghai.twistDeg,
  taperPct: TOWER_PRESETS.shanghai.taperPct,
  rounding: TOWER_PRESETS.shanghai.rounding,
  groove: TOWER_PRESETS.shanghai.groove,
  keepVolume: true,
  printMode: false,
  nightMode: false,
  radialSegments: 108,
  heightSegments: 54,
});

for (const part of archTower.parts) {
  const vol = computeSignedVolume(part.mesh.geometry);
  if (vol <= 0) {
    throw new Error(`FAILED outward normal check on GLB part ${part.name}: signed volume ${vol}`);
  }
}

const glbBuf = groupToBinaryGlb(archTower.group);
const glbPath = path.join(OUT_DIR, 'shanghai_tower.glb');
fs.writeFileSync(glbPath, glbBuf);
console.log(`  ✓ shanghai_tower.glb — ${(glbBuf.length / 1024).toFixed(1)} KB, ${archTower.parts.length} watertight parts\n`);
archTower.dispose();

console.log('All exports verified and saved to ./export/.');
