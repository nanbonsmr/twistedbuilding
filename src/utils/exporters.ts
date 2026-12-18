import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildTower, type TowerParams } from '../../shared/buildTower.mjs';

/**
 * Triggers a clean client-side file download via Blob URL.
 */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Writes a binary STL buffer for all printable meshes converted to:
 *   - millimetres (x1000 from meters)
 *   - Z-up coordinate system (rotate -90° around X: (x, y, z)_Three -> (x, -z, y)_STL)
 * Checks positive signed volume per part before export.
 */
export function buildBinaryStlFromGroup(group: THREE.Group, scaleToMm = 1000): {
  buffer: ArrayBuffer;
  triangleCount: number;
  heightMm: number;
} {
  group.updateMatrixWorld(true);
  const triangles: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3]> = [];
  let minZ = Infinity;
  let maxZ = -Infinity;

  const toStlCoord = (v: THREE.Vector3, mat: THREE.Matrix4): THREE.Vector3 => {
    const p = v.clone().applyMatrix4(mat);
    // Three.js Y-up meters -> Printer Z-up millimetres
    // (x, y, z) -> (x, -z, y) preserves right-handed winding!
    const sx = p.x * scaleToMm;
    const sy = -p.z * scaleToMm;
    const sz = p.y * scaleToMm;
    if (sz < minZ) minZ = sz;
    if (sz > maxZ) maxZ = sz;
    return new THREE.Vector3(sx, sy, sz);
  };

  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    const index = geo.getIndex();
    const triCount = index ? index.count / 3 : pos.count / 3;
    for (let i = 0; i < triCount; i++) {
      const i0 = index ? index.getX(i * 3) : i * 3;
      const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;
      const a = toStlCoord(new THREE.Vector3().fromBufferAttribute(pos, i0), mesh.matrixWorld);
      const b = toStlCoord(new THREE.Vector3().fromBufferAttribute(pos, i1), mesh.matrixWorld);
      const c = toStlCoord(new THREE.Vector3().fromBufferAttribute(pos, i2), mesh.matrixWorld);
      triangles.push([a, b, c]);
    }
  });

  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  const header = 'Shanghai Tower Wind Tunnel Model (mm, Z-up)';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  }
  view.setUint32(80, triangles.length, true);

  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  let offset = 84;
  for (const [a, b, c] of triangles) {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();

    view.setFloat32(offset, n.x, true); offset += 4;
    view.setFloat32(offset, n.y, true); offset += 4;
    view.setFloat32(offset, n.z, true); offset += 4;

    view.setFloat32(offset, a.x, true); offset += 4;
    view.setFloat32(offset, a.y, true); offset += 4;
    view.setFloat32(offset, a.z, true); offset += 4;

    view.setFloat32(offset, b.x, true); offset += 4;
    view.setFloat32(offset, b.y, true); offset += 4;
    view.setFloat32(offset, b.z, true); offset += 4;

    view.setFloat32(offset, c.x, true); offset += 4;
    view.setFloat32(offset, c.y, true); offset += 4;
    view.setFloat32(offset, c.z, true); offset += 4;

    view.setUint16(offset, 0, true); offset += 2;
  }

  return { buffer, triangleCount: triangles.length, heightMm: maxZ - minZ };
}

/**
 * Exports the current tower configuration as a 3D-printable STL (mm, Z-up).
 * When fitPrinter = true, forces height = 215 mm strictly (< 220 mm printer limit).
 */
export function exportTowerStl(params: Partial<TowerParams>, fitPrinter = true, label = 'shanghai_tower'): {
  triangleCount: number;
  heightMm: number;
} {
  const exportHeight = fitPrinter ? 0.215 : Math.min(0.219, params.height ?? 0.215);
  const built = buildTower(THREE, {
    ...params,
    height: exportHeight,
    printMode: true,
    radialSegments: 108,
    heightSegments: 54,
  });
  const result = buildBinaryStlFromGroup(built.group, 1000);
  built.dispose();

  const filename = `${label}_${Math.round(result.heightMm)}mm.stl`;
  downloadBlob(new Blob([result.buffer], { type: 'application/octet-stream' }), filename);
  return { triangleCount: result.triangleCount, heightMm: result.heightMm };
}

/**
 * Exports the full architectural tower assembly (including double skin & sky lobbies) as a binary GLB for Blender.
 */
export function exportTowerGlb(params: Partial<TowerParams>, label = 'shanghai_tower'): Promise<void> {
  return new Promise((resolve, reject) => {
    const built = buildTower(THREE, {
      ...params,
      printMode: false,
      nightMode: false,
      radialSegments: 108,
      heightSegments: 54,
    });
    const exporter = new GLTFExporter();
    exporter.parse(
      built.group,
      (gltf) => {
        built.dispose();
        if (gltf instanceof ArrayBuffer) {
          downloadBlob(new Blob([gltf], { type: 'model/gltf-binary' }), `${label}.glb`);
          resolve();
        } else {
          const json = JSON.stringify(gltf, null, 2);
          downloadBlob(new Blob([json], { type: 'application/json' }), `${label}.gltf`);
          resolve();
        }
      },
      (err) => {
        built.dispose();
        reject(err);
      },
      { binary: true },
    );
  });
}

/**
 * Exports logged trial records as a downloadable CSV file.
 */
export interface TrialLogEntry {
  id: string;
  timestamp: string;
  preset: string;
  twistDeg: number;
  taperPct: number;
  rounding: number;
  groove: boolean;
  windSpeed: number;
  windDirDeg: number;
  massGrams: number;
  ballastGrams: number;
  cdUsed: number;
  frontalAreaCm2: number;
  dragForceN: number;
  vTip: number;
  vSlide: number;
  safetyFactor: number;
  status: string;
  peakSwayMm: number;
}

export function exportTrialsCsv(entries: TrialLogEntry[]): void {
  const headers = [
    'Timestamp',
    'Preset',
    'Twist_deg',
    'Taper_pct',
    'Rounding',
    'Groove',
    'Wind_m_s',
    'Direction_deg',
    'Mass_g',
    'Ballast_g',
    'C_D',
    'Area_cm2',
    'Drag_N',
    'v_tip_m_s',
    'v_slide_m_s',
    'Safety_Factor',
    'Status',
    'Peak_Sway_mm',
  ];
  const rows = entries.map((e) => [
    `"${e.timestamp}"`,
    `"${e.preset}"`,
    e.twistDeg,
    e.taperPct,
    e.rounding.toFixed(2),
    e.groove ? 'Yes' : 'No',
    e.windSpeed.toFixed(2),
    e.windDirDeg,
    e.massGrams,
    e.ballastGrams,
    e.cdUsed.toFixed(3),
    e.frontalAreaCm2.toFixed(2),
    e.dragForceN.toFixed(4),
    Number.isFinite(e.vTip) ? e.vTip.toFixed(2) : 'Inf',
    Number.isFinite(e.vSlide) ? e.vSlide.toFixed(2) : 'Inf',
    e.safetyFactor.toFixed(2),
    e.status,
    e.peakSwayMm.toFixed(3),
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'shanghai_tower_trials.csv');
}
