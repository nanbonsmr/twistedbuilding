import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  Eye,
  Lamp,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { TOWER_PRESETS } from '../shared/buildTower.mjs';
import {
  computeDirectionSweep,
  computeDragCurve,
  computeStaticWind,
  computeVortexAndSway,
  makePlainPrismShape,
  type PhysicsConfig,
  type ShapeConfig,
  type StabilityStatus,
} from './physics/windPhysics';
import { TowerScene } from './scene/TowerScene';
import type { InspectInfo, LampsMode } from './scene/cityEnvironment';
import { PhysicsCharts } from './components/PhysicsCharts';
import {
  exportTowerGlb,
  exportTowerStl,
  exportTrialsCsv,
  type TrialLogEntry,
} from './utils/exporters';

type DockTab = 'shape' | 'wind' | 'charts' | 'export';

const TRIAL_STORAGE_KEY = 'shanghai_tower_wind_trials_v1';

const STATUS_STYLE: Record<StabilityStatus, { bg: string; text: string; label: string }> = {
  STABLE: { bg: 'bg-emerald-600/90', text: 'text-white', label: 'STABLE' },
  WARNING: { bg: 'bg-amber-500/95', text: 'text-slate-950', label: 'WARNING' },
  TIPPING: { bg: 'bg-rose-600/95', text: 'text-white', label: 'TIPPING' },
  SLIDING: { bg: 'bg-orange-600/95', text: 'text-white', label: 'SLIDING' },
};

const INITIAL_SHAPE: ShapeConfig = {
  height: 0.215,
  baseWidth: 0.045,
  twistDeg: 120,
  taperPct: 55,
  rounding: 0.6,
  groove: true,
  grooveDepthPct: 12,
  keepVolume: true,
};

const INITIAL_PHYSICS: PhysicsConfig = {
  windSpeed: 6.5,
  windDirDeg: 0,
  massGrams: 65,
  ballastGrams: 50,
  frictionMu: 0.4,
  slidingStop: false,
  cdOverride: null,
  naturalFreqHz: 5,
};

function detectActivePreset(shape: ShapeConfig): string {
  for (const key of Object.keys(TOWER_PRESETS) as Array<keyof typeof TOWER_PRESETS>) {
    const p = TOWER_PRESETS[key];
    if (
      Math.abs(shape.twistDeg - p.twistDeg) < 0.5 &&
      Math.abs(shape.taperPct - p.taperPct) < 0.5 &&
      Math.abs(shape.rounding - p.rounding) < 0.02 &&
      shape.groove === p.groove
    ) {
      return p.label;
    }
  }
  return 'Custom';
}

export default function App() {
  const [shape, setShape] = useState<ShapeConfig>(INITIAL_SHAPE);
  const [physics, setPhysics] = useState<PhysicsConfig>(INITIAL_PHYSICS);
  const [nightMode, setNightMode] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [showVortices, setShowVortices] = useState(true);
  const [showForceArrows, setShowForceArrows] = useState(true);
  const [cutaway, setCutaway] = useState(false);
  const [lampsMode, setLampsMode] = useState<LampsMode>('low');
  const [inspected, setInspected] = useState<InspectInfo | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<DockTab>('shape');
  const [fitPrinter, setFitPrinter] = useState(true);
  const [cameraResetSignal, setCameraResetSignal] = useState(0);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const cycleLampsMode = () => {
    setLampsMode((prev) => (prev === 'off' ? 'low' : prev === 'low' ? 'bright' : 'off'));
  };

  const [trials, setTrials] = useState<TrialLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(TRIAL_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as TrialLogEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(TRIAL_STORAGE_KEY, JSON.stringify(trials));
    } catch {
      // Ignore storage quota errors
    }
  }, [trials]);

  // Physics computations (pure, instant, deterministic)
  const prismShape = useMemo(() => makePlainPrismShape(shape), [shape]);
  const staticResults = useMemo(() => computeStaticWind(shape, physics), [shape, physics]);
  const prismResults = useMemo(
    () => computeStaticWind(prismShape, { ...physics, cdOverride: null }),
    [prismShape, physics],
  );
  const vortexResults = useMemo(() => computeVortexAndSway(shape, physics), [shape, physics]);
  const prismVortexResults = useMemo(
    () => computeVortexAndSway(prismShape, { ...physics, cdOverride: null }),
    [prismShape, physics],
  );
  const dragCurve = useMemo(() => computeDragCurve(shape, physics), [shape, physics]);
  const directionSweep = useMemo(() => computeDirectionSweep(shape, physics), [shape, physics]);

  const activePresetLabel = detectActivePreset(shape);
  const statusInfo = STATUS_STYLE[staticResults.status];
  const prismStatusInfo = STATUS_STYLE[prismResults.status];

  const applyPreset = (key: keyof typeof TOWER_PRESETS) => {
    const p = TOWER_PRESETS[key];
    setShape((prev) => ({
      ...prev,
      twistDeg: p.twistDeg,
      taperPct: p.taperPct,
      rounding: p.rounding,
      groove: p.groove,
    }));
  };

  const recordTrial = () => {
    const entry: TrialLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      preset: activePresetLabel,
      twistDeg: shape.twistDeg,
      taperPct: shape.taperPct,
      rounding: shape.rounding,
      groove: shape.groove,
      windSpeed: physics.windSpeed,
      windDirDeg: physics.windDirDeg,
      massGrams: physics.massGrams,
      ballastGrams: physics.ballastGrams,
      cdUsed: staticResults.cdUsed,
      frontalAreaCm2: staticResults.frontalArea * 1e4,
      dragForceN: staticResults.dragForceN,
      vTip: staticResults.vTip,
      vSlide: staticResults.vSlide,
      safetyFactor: staticResults.safetyFactor,
      status: staticResults.status,
      peakSwayMm: vortexResults.peakSwayMm,
    };
    setTrials((prev) => [entry, ...prev]);
    setExportNote(`Logged ${activePresetLabel} trial at ${physics.windSpeed.toFixed(1)} m/s`);
  };

  const handleExportStl = () => {
    const slug = activePresetLabel.toLowerCase().replace(/\s+/g, '_');
    const info = exportTowerStl(shape, fitPrinter, slug);
    setExportNote(`Exported STL (${info.heightMm.toFixed(1)} mm Z-up, ${info.triangleCount} triangles)`);
  };

  const handleExportGlb = async () => {
    const slug = activePresetLabel.toLowerCase().replace(/\s+/g, '_');
    setExportNote('Preparing Blender GLB...');
    try {
      await exportTowerGlb(shape, slug);
      setExportNote(`Exported ${slug}.glb`);
    } catch {
      setExportNote('GLB export failed');
    }
  };

  // Solid / translucent surface tokens (no backdrop-filter over WebGL canvas)
  const panelBg = nightMode
    ? 'bg-slate-900/95 border-slate-700/80 text-slate-100'
    : 'bg-white/95 border-slate-300/90 text-slate-900';
  const subtleText = nightMode ? 'text-slate-400' : 'text-slate-600';
  const tabInactive = nightMode
    ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100';
  const tabActive = nightMode
    ? 'bg-sky-600 text-white'
    : 'bg-slate-900 text-white';

  const dragReductionPct =
    prismResults.dragForceN > 1e-6
      ? ((prismResults.dragForceN - staticResults.dragForceN) / prismResults.dragForceN) * 100
      : 0;

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden ${nightMode ? 'bg-slate-950' : 'bg-slate-200'}`}
      data-status={staticResults.status}
      data-preset={activePresetLabel}
    >
      {/* Full-bleed 3D WebGL Canvas */}
      <TowerScene
        shape={shape}
        physics={physics}
        staticResults={staticResults}
        prismResults={prismResults}
        vortexResults={vortexResults}
        prismVortexResults={prismVortexResults}
        nightMode={nightMode}
        compareMode={compareMode}
        showVortices={showVortices}
        showForceArrows={showForceArrows}
        cutaway={cutaway}
        lampsMode={lampsMode}
        onInspect={setInspected}
        cameraResetSignal={cameraResetSignal}
      />

      {/* Minimal Top Bar */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-20 flex flex-wrap items-start justify-between gap-2 px-3 pt-2.5 sm:px-5 sm:pt-4">
        {/* Top-left clean wordmark + live quick summary */}
        <div className="pointer-events-auto flex flex-col gap-1 min-w-0">
          <div className={`rounded-lg border px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-sm ${panelBg}`}>
            <div className="flex items-center gap-2 sm:gap-3">
              <h1 className="text-xs sm:text-base font-bold tracking-tight whitespace-nowrap">
                Shanghai Tower Wind Lab
              </h1>
              <span
                className={`px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold tracking-wide rounded ${statusInfo.bg} ${statusInfo.text} whitespace-nowrap`}
              >
                {statusInfo.label}
              </span>
            </div>
            <div className={`mt-0.5 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 text-[10px] sm:text-[11px] font-mono tabular-nums ${subtleText}`}>
              <span>{activePresetLabel}</span>
              <span aria-hidden="true">·</span>
              <span>v={physics.windSpeed.toFixed(1)} m/s</span>
              <span aria-hidden="true">·</span>
              <span>F_D={staticResults.dragForceN.toFixed(3)} N</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">SF {staticResults.safetyFactor > 50 ? '50+' : staticResults.safetyFactor.toFixed(2)}</span>
            </div>
          </div>

          {/* Compare Mode Side-by-Side Results Columns */}
          {compareMode && (
            <div className={`rounded-lg border p-2.5 shadow-sm max-w-[330px] text-[11px] font-mono tabular-nums ${panelBg}`}>
              <div className="grid grid-cols-3 gap-x-2 gap-y-1">
                <span className={subtleText}>Metric</span>
                <span className="font-semibold text-sky-500 text-right truncate">Current</span>
                <span className="font-semibold text-slate-500 text-right">Prism</span>

                <span className={subtleText}>Status</span>
                <span className="text-right font-semibold">{statusInfo.label}</span>
                <span className="text-right font-semibold">{prismStatusInfo.label}</span>

                <span className={subtleText}>C_D (assumed)</span>
                <span className="text-right">{staticResults.cdUsed.toFixed(2)}</span>
                <span className="text-right">{prismResults.cdUsed.toFixed(2)}</span>

                <span className={subtleText}>Area A</span>
                <span className="text-right">{(staticResults.frontalArea * 1e4).toFixed(1)} cm²</span>
                <span className="text-right">{(prismResults.frontalArea * 1e4).toFixed(1)} cm²</span>

                <span className={subtleText}>Drag F_D</span>
                <span className="text-right text-sky-500">{staticResults.dragForceN.toFixed(3)} N</span>
                <span className="text-right">{prismResults.dragForceN.toFixed(3)} N</span>

                <span className={subtleText}>v_tip</span>
                <span className="text-right">{staticResults.vTip.toFixed(1)} m/s</span>
                <span className="text-right">{prismResults.vTip.toFixed(1)} m/s</span>

                <span className={subtleText}>Coherence</span>
                <span className="text-right text-teal-500">{(vortexResults.coherenceRatio * 100).toFixed(0)}%</span>
                <span className="text-right">{(prismVortexResults.coherenceRatio * 100).toFixed(0)}%</span>

                <span className={subtleText}>Peak sway</span>
                <span className="text-right">{vortexResults.peakSwayMm.toFixed(2)} mm</span>
                <span className="text-right">{prismVortexResults.peakSwayMm.toFixed(2)} mm</span>
              </div>
              <div className={`mt-1.5 pt-1 border-t border-slate-500/20 text-[10px] ${subtleText}`}>
                Drag vs plain prism:{' '}
                <strong className={dragReductionPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                  {dragReductionPct >= 0 ? `-${dragReductionPct.toFixed(1)}%` : `+${Math.abs(dragReductionPct).toFixed(1)}%`}
                </strong>
                {' '}· Sway drawn at 4×
              </div>
            </div>
          )}
        </div>

        {/* Top-right compact viewport actions + non-overlapping inspect card */}
        <div className="pointer-events-none flex flex-col items-end gap-2 shrink-0 max-w-full">
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setCutaway((v) => !v)}
              aria-pressed={cutaway}
              aria-label="Toggle observation deck cutaway"
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 sm:px-2.5 text-xs font-medium shadow-sm transition-colors whitespace-nowrap ${
                cutaway ? 'bg-amber-600 border-amber-500 text-white' : panelBg
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Cutaway</span>
            </button>

            <button
              type="button"
              onClick={cycleLampsMode}
              aria-label={`Streetlamp brightness: ${lampsMode}`}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 sm:px-2.5 text-xs font-medium shadow-sm transition-colors whitespace-nowrap ${
                lampsMode === 'bright'
                  ? 'bg-amber-500/90 border-amber-400 text-slate-950'
                  : panelBg
              }`}
            >
              <Lamp className="w-3.5 h-3.5" />
              <span className="capitalize">Lamps: {lampsMode}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCompareMode((v) => !v);
                setCameraResetSignal((s) => s + 1);
              }}
              aria-pressed={compareMode}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 sm:px-2.5 text-xs font-medium shadow-sm transition-colors whitespace-nowrap ${
                compareMode ? 'bg-sky-600 border-sky-500 text-white' : panelBg
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Compare</span>
            </button>

            <button
              type="button"
              onClick={() => setNightMode((v) => !v)}
              aria-label={nightMode ? 'Switch to day lighting' : 'Switch to night lighting'}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 sm:px-2.5 text-xs font-medium shadow-sm transition-colors whitespace-nowrap ${panelBg}`}
            >
              {nightMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
              <span className="hidden sm:inline">{nightMode ? 'Day' : 'Night'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCameraResetSignal((s) => s + 1)}
              aria-label="Reset camera view"
              className={`rounded-lg border p-1.5 shadow-sm transition-colors ${panelBg}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {inspected && (
            <aside
              role="dialog"
              aria-label="Object inspection details"
              data-testid="inspect-card"
              className={`pointer-events-auto w-[260px] max-w-[calc(100vw-24px)] rounded-lg border p-3 shadow-md ${panelBg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-xs font-bold leading-snug">{inspected.title}</h2>
                <button
                  type="button"
                  onClick={() => setInspected(null)}
                  aria-label="Close inspection card"
                  className="rounded p-0.5 text-slate-400 hover:text-slate-200 hover:bg-slate-500/20"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className={`mt-1 text-[11px] leading-relaxed ${subtleText}`}>{inspected.detail}</p>
            </aside>
          )}
        </div>
      </header>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none fixed bottom-3 inset-x-0 z-20 flex flex-col items-center px-3 sm:px-4">
        {/* Collapse / Expand toggle tab */}
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          aria-expanded={dockOpen}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-1 text-[11px] font-medium shadow-sm transition-colors ${panelBg}`}
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        {dockOpen && (
          <div className={`pointer-events-auto w-full max-w-[1040px] rounded-xl border shadow-lg overflow-hidden ${panelBg}`}>
            {/* Dock Tab Row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-500/20">
              <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Simulator control sections">
                {(
                  [
                    ['shape', 'Shape'],
                    ['wind', 'Wind & Model'],
                    ['charts', 'Physics & Charts'],
                    ['export', `Log & Export (${trials.length})`],
                  ] as Array<[DockTab, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === id ? tabActive : tabInactive
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>

              <div className={`hidden sm:flex items-center gap-3 text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 ${subtleText}`}>
                <span>Red = Drag at h_cp ({(staticResults.centerOfPressure * 100).toFixed(1)} cm)</span>
                <span>Green = Weight ({staticResults.weightN.toFixed(2)} N)</span>
              </div>
            </div>

            {/* Dock Tab Content */}
            <div className="p-3 max-h-[46vh] sm:max-h-[48vh] overflow-y-auto dock-scroll">
              {activeTab === 'shape' && (
                <div className="flex flex-col gap-3">
                  {/* Presets Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Object.keys(TOWER_PRESETS) as Array<keyof typeof TOWER_PRESETS>).map((key) => {
                        const preset = TOWER_PRESETS[key];
                        const isActive = activePresetLabel === preset.label;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => applyPreset(key)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                              isActive
                                ? 'bg-sky-600 border-sky-500 text-white'
                                : nightMode
                                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                                  : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                      <label className="flex items-center gap-1.5 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={shape.groove}
                          onChange={(e) => setShape((s) => ({ ...s, groove: e.target.checked }))}
                        />
                        <span>V-Groove</span>
                      </label>
                      <label className="flex items-center gap-1.5 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={shape.keepVolume}
                          onChange={(e) => setShape((s) => ({ ...s, keepVolume: e.target.checked }))}
                        />
                        <span>Keep volume equal</span>
                      </label>
                      <span className={`font-mono tabular-nums text-[11px] ${subtleText}`}>
                        Vol {staticResults.volumeCm3.toFixed(1)} cm³
                      </span>
                    </div>
                  </div>

                  {/* Sliders Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                    <label className="flex flex-col gap-1 text-xs">
                      <div className="flex justify-between font-medium">
                        <span>Twist angle</span>
                        <span className="font-mono tabular-nums text-sky-500">{shape.twistDeg}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        step={5}
                        value={shape.twistDeg}
                        onChange={(e) => setShape((s) => ({ ...s, twistDeg: Number(e.target.value) }))}
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-xs">
                      <div className="flex justify-between font-medium">
                        <span>Taper (top width % of base)</span>
                        <span className="font-mono tabular-nums text-sky-500">{shape.taperPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        step={1}
                        value={shape.taperPct}
                        onChange={(e) => setShape((s) => ({ ...s, taperPct: Number(e.target.value) }))}
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-xs">
                      <div className="flex justify-between font-medium">
                        <span>Corner rounding</span>
                        <span className="font-mono tabular-nums text-sky-500">{shape.rounding.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={shape.rounding}
                        onChange={(e) => setShape((s) => ({ ...s, rounding: Number(e.target.value) }))}
                      />
                    </label>
                  </div>

                  {/* Quick shape metrics line */}
                  <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 border-t border-slate-500/15 text-[11px] font-mono tabular-nums ${subtleText}`}>
                    <span>Assumed C_D: {staticResults.cdAssumed.toFixed(2)} (check with fan test)</span>
                    <span>Strouhal St: {staticResults.strouhal.toFixed(2)}</span>
                    <span>Frontal A: {(staticResults.frontalArea * 1e4).toFixed(1)} cm²</span>
                    <span>Height: {(shape.height * 100).toFixed(1)} cm (max 22 cm)</span>
                    <span>Shedding spread: {vortexResults.freqSpreadHz.toFixed(1)} Hz</span>
                  </div>
                </div>
              )}

              {activeTab === 'wind' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3 text-xs">
                  {/* Wind Speed */}
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>Wind speed</span>
                      <span className="font-mono tabular-nums text-sky-500">{physics.windSpeed.toFixed(1)} m/s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={15}
                      step={0.1}
                      value={physics.windSpeed}
                      onChange={(e) => setPhysics((p) => ({ ...p, windSpeed: Number(e.target.value) }))}
                    />
                  </label>

                  {/* Wind Direction */}
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>Wind direction</span>
                      <span className="font-mono tabular-nums text-sky-500">{physics.windDirDeg}°</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        className="flex-1"
                        min={0}
                        max={359}
                        step={1}
                        aria-label="Wind direction degrees"
                        value={physics.windDirDeg}
                        onChange={(e) => setPhysics((p) => ({ ...p, windDirDeg: Number(e.target.value) }))}
                      />
                      <div className="flex gap-1">
                        {[0, 60, 90].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setPhysics((p) => ({ ...p, windDirDeg: d }))}
                            className={`px-1.5 py-0.5 text-[10px] rounded border font-mono ${
                              physics.windDirDeg === d
                                ? 'bg-sky-600 border-sky-500 text-white'
                                : 'border-slate-500/30 hover:bg-slate-500/15'
                            }`}
                          >
                            {d}°
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Model Mass */}
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>Model mass</span>
                      <span className="font-mono tabular-nums">{physics.massGrams} g</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={250}
                      step={1}
                      value={physics.massGrams}
                      onChange={(e) => setPhysics((p) => ({ ...p, massGrams: Number(e.target.value) }))}
                    />
                  </label>

                  {/* Ballast */}
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>Base ballast</span>
                      <span className="font-mono tabular-nums">{physics.ballastGrams} g</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={300}
                      step={5}
                      value={physics.ballastGrams}
                      onChange={(e) => setPhysics((p) => ({ ...p, ballastGrams: Number(e.target.value) }))}
                    />
                  </label>

                  {/* Friction mu */}
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>Friction μ</span>
                      <span className="font-mono tabular-nums">{physics.frictionMu.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={physics.frictionMu}
                      onChange={(e) => setPhysics((p) => ({ ...p, frictionMu: Number(e.target.value) }))}
                    />
                  </label>

                  {/* Natural Frequency f_b */}
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>f_b (measure on model)</span>
                      <span className="font-mono tabular-nums">{physics.naturalFreqHz.toFixed(1)} Hz</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={30}
                      step={0.5}
                      value={physics.naturalFreqHz}
                      onChange={(e) => setPhysics((p) => ({ ...p, naturalFreqHz: Number(e.target.value) }))}
                    />
                  </label>

                  {/* Height & Base Width */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">Height (cm)</span>
                      <input
                        type="number"
                        min={10}
                        max={21.9}
                        step={0.5}
                        value={Number((shape.height * 100).toFixed(1))}
                        onChange={(e) => {
                          const v = Math.max(10, Math.min(21.9, Number(e.target.value) || 21.5));
                          setShape((s) => ({ ...s, height: v / 100 }));
                        }}
                        className={`rounded border px-2 py-1 text-xs font-mono tabular-nums ${
                          nightMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                        }`}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-medium">Base (cm)</span>
                      <input
                        type="number"
                        min={2.5}
                        max={9}
                        step={0.1}
                        value={Number((shape.baseWidth * 100).toFixed(1))}
                        onChange={(e) => {
                          const v = Math.max(2.5, Math.min(9, Number(e.target.value) || 4.5));
                          setShape((s) => ({ ...s, baseWidth: v / 100 }));
                        }}
                        className={`rounded border px-2 py-1 text-xs font-mono tabular-nums ${
                          nightMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                        }`}
                      />
                    </label>
                  </div>

                  {/* C_D Override */}
                  <label className="flex flex-col gap-1">
                    <div className="flex justify-between font-medium">
                      <span>C_D override (assumed {staticResults.cdAssumed.toFixed(2)})</span>
                      {physics.cdOverride !== null && (
                        <button
                          type="button"
                          onClick={() => setPhysics((p) => ({ ...p, cdOverride: null }))}
                          className="text-[10px] text-sky-500 hover:underline"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min={0.3}
                      max={2.2}
                      step={0.05}
                      placeholder={staticResults.cdAssumed.toFixed(2)}
                      value={physics.cdOverride ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPhysics((p) => ({
                          ...p,
                          cdOverride: raw === '' ? null : Math.max(0.3, Math.min(2.2, Number(raw))),
                        }));
                      }}
                      className={`rounded border px-2 py-1 text-xs font-mono tabular-nums ${
                        nightMode ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-300'
                      }`}
                    />
                  </label>

                  {/* Checkboxes row */}
                  <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 border-t border-slate-500/15">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={physics.slidingStop}
                        onChange={(e) => setPhysics((p) => ({ ...p, slidingStop: e.target.checked }))}
                      />
                      <span>Sliding stop</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showVortices}
                        onChange={(e) => setShowVortices(e.target.checked)}
                      />
                      <span>Show vortex street</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={showForceArrows}
                        onChange={(e) => setShowForceArrows(e.target.checked)}
                      />
                      <span>Show drag & weight arrows</span>
                    </label>
                  </div>
                </div>
              )}

              {activeTab === 'charts' && (
                <div className="flex flex-col gap-3">
                  {/* Compact numeric summary strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-[11px] font-mono tabular-nums">
                    {[
                      ['Drag F_D', `${staticResults.dragForceN.toFixed(3)} N`],
                      ['Area A', `${(staticResults.frontalArea * 1e4).toFixed(1)} cm²`],
                      ['C_D used', `${staticResults.cdUsed.toFixed(2)}`],
                      ['h_cp', `${(staticResults.centerOfPressure * 100).toFixed(1)} cm`],
                      ['Lever L', `${(staticResults.leverArm * 100).toFixed(2)} cm`],
                      ['v_tip', `${Number.isFinite(staticResults.vTip) ? staticResults.vTip.toFixed(1) : '∞'} m/s`],
                      ['v_slide', `${Number.isFinite(staticResults.vSlide) ? staticResults.vSlide.toFixed(1) : '∞'} m/s`],
                      ['Safety F.', staticResults.safetyFactor > 50 ? '50+' : staticResults.safetyFactor.toFixed(2)],
                    ].map(([label, val]) => (
                      <div key={label} className={`rounded border px-2 py-1 ${nightMode ? 'border-slate-700 bg-slate-800/70' : 'border-slate-200 bg-slate-50'}`}>
                        <div className={`text-[10px] ${subtleText}`}>{label}</div>
                        <div className="font-semibold">{val}</div>
                      </div>
                    ))}
                  </div>

                  <PhysicsCharts
                    staticResults={staticResults}
                    prismResults={prismResults}
                    dragCurve={dragCurve}
                    sweep={directionSweep}
                    vortex={vortexResults}
                    prismVortex={prismVortexResults}
                    windSpeed={physics.windSpeed}
                    windDirDeg={physics.windDirDeg}
                    slidingStop={physics.slidingStop}
                    nightMode={nightMode}
                  />
                </div>
              )}

              {activeTab === 'export' && (
                <div className="flex flex-col gap-3 text-xs">
                  {/* Action row: Record trial + Downloads */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={recordTrial}
                        className="flex items-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 font-medium transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Record Trial</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => exportTrialsCsv(trials)}
                        disabled={trials.length === 0}
                        className="flex items-center gap-1.5 rounded-md border border-slate-500/30 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-500/10"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </button>

                      {trials.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTrials([])}
                          className="flex items-center gap-1 rounded-md border border-rose-500/30 text-rose-500 px-2.5 py-1.5 font-medium hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Clear Log</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={fitPrinter}
                          onChange={(e) => setFitPrinter(e.target.checked)}
                        />
                        <span>Fit printer (215 mm)</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleExportStl}
                        className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                          nightMode ? 'bg-slate-100 text-slate-900 hover:bg-white' : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>STL (Z-up mm)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportGlb}
                        className="flex items-center gap-1.5 rounded-md border border-slate-500/30 px-3 py-1.5 font-medium hover:bg-slate-500/10"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>GLB (Blender)</span>
                      </button>
                    </div>
                  </div>

                  {exportNote && (
                    <div className="text-[11px] font-mono text-sky-500">{exportNote}</div>
                  )}

                  {/* Trial Log Table */}
                  {trials.length === 0 ? (
                    <div className={`rounded-lg border border-dashed border-slate-500/30 py-6 text-center ${subtleText}`}>
                      No trials recorded yet. Click “Record Trial” to log the current shape, wind settings, and stability results.
                    </div>
                  ) : (
                    <div className="max-h-[160px] overflow-auto dock-scroll rounded-lg border border-slate-500/20">
                      <table className="w-full text-[11px] font-mono tabular-nums">
                        <thead className={nightMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}>
                          <tr>
                            <th className="px-2 py-1 text-left">Shape</th>
                            <th className="px-2 py-1 text-right">Twist</th>
                            <th className="px-2 py-1 text-right">Taper</th>
                            <th className="px-2 py-1 text-right">Wind</th>
                            <th className="px-2 py-1 text-right">Dir</th>
                            <th className="px-2 py-1 text-right">Mass</th>
                            <th className="px-2 py-1 text-right">Drag</th>
                            <th className="px-2 py-1 text-right">v_tip</th>
                            <th className="px-2 py-1 text-right">SF</th>
                            <th className="px-2 py-1 text-center">Status</th>
                            <th className="px-2 py-1" />
                          </tr>
                        </thead>
                        <tbody>
                          {trials.map((t) => (
                            <tr key={t.id} className="border-t border-slate-500/15">
                              <td className="px-2 py-1 font-sans whitespace-nowrap">{t.preset}</td>
                              <td className="px-2 py-1 text-right">{t.twistDeg}°</td>
                              <td className="px-2 py-1 text-right">{t.taperPct}%</td>
                              <td className="px-2 py-1 text-right">{t.windSpeed.toFixed(1)}</td>
                              <td className="px-2 py-1 text-right">{t.windDirDeg}°</td>
                              <td className="px-2 py-1 text-right">{t.massGrams + t.ballastGrams}g</td>
                              <td className="px-2 py-1 text-right">{t.dragForceN.toFixed(3)} N</td>
                              <td className="px-2 py-1 text-right">{Number.isFinite(t.vTip) ? t.vTip.toFixed(1) : '∞'}</td>
                              <td className="px-2 py-1 text-right">{t.safetyFactor > 50 ? '50+' : t.safetyFactor.toFixed(2)}</td>
                              <td className="px-2 py-1 text-center font-semibold">{t.status}</td>
                              <td className="px-2 py-1 text-right">
                                <button
                                  type="button"
                                  aria-label={`Delete trial ${t.timestamp}`}
                                  onClick={() => setTrials((prev) => prev.filter((item) => item.id !== t.id))}
                                  className="text-slate-400 hover:text-rose-500"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
