export interface TowerParams {
  height: number;
  baseWidth: number;
  twistDeg: number;
  taperPct: number;
  rounding: number;
  groove: boolean;
  grooveDepthPct?: number;
  keepVolume?: boolean;
  referenceParams?: Partial<TowerParams> | null;
  nightMode?: boolean;
  printMode?: boolean;
  radialSegments?: number;
  heightSegments?: number;
  outerOpacity?: number;
  cutaway?: boolean;
}

export interface TowerPreset {
  id: string;
  label: string;
  twistDeg: number;
  taperPct: number;
  rounding: number;
  groove: boolean;
}

export type PresetKey = 'shanghai' | 'twist_only' | 'taper_only' | 'plain_prism';

export interface TowerPart {
  name: string;
  mesh: import('three').Mesh;
  signedVolume: number;
  printable: boolean;
}

export interface TowerMetrics {
  height: number;
  maxX: number;
  maxZ: number;
  planScale: number;
  baseArea: number;
  shaftVolume: number;
  partCount: number;
  allOutwardNormals: boolean;
}

export interface ElevatorCarRef {
  mesh: import('three').Mesh;
  phase: number;
  yMin: number;
  yMax: number;
  pathPoints?: Array<{ x: number; y: number; z: number }>;
}

export interface BuildTowerResult {
  group: import('three').Group;
  parts: TowerPart[];
  metrics: TowerMetrics;
  dispose: () => void;
  params: TowerParams;
  elevatorCars: ElevatorCarRef[];
  lobbyPeople: import('three').Group[];
  beaconMesh: import('three').Mesh | null;
  beaconMat: import('three').MeshStandardMaterial | null;
  bmuArm: import('three').Group | null;
}

export const DEFAULT_TOWER_PARAMS: Readonly<Required<TowerParams>>;
export const TOWER_PRESETS: Record<PresetKey, TowerPreset>;

export function samplePlanRadius(theta: number, rounding?: number, hasGroove?: boolean, grooveDepthPct?: number): number;
export function getUnitPlanMaxWidth(rounding?: number, hasGroove?: boolean, grooveDepthPct?: number): number;
export function getUnitPlanArea(rounding?: number, hasGroove?: boolean, grooveDepthPct?: number, samples?: number): number;
export function taperScaleAt(t: number, taperPct?: number): number;
export function twistAngleAt(t: number, twistDeg?: number): number;
export function computeSignedVolume(geometry: import('three').BufferGeometry): number;
export function ensureOutwardWinding(geometry: import('three').BufferGeometry): number;
export function computePlanScale(params?: Partial<TowerParams>): number;
export function computeAnalyticalShaftVolume(params?: Partial<TowerParams>): {
  baseArea: number;
  shaftVol: number;
  crownVol: number;
  totalShaftVol: number;
  planScale: number;
};
export function buildTower(THREE: typeof import('three'), params?: Partial<TowerParams>): BuildTowerResult;
