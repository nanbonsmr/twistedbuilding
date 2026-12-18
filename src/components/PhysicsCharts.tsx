import { useState } from 'react';
import type {
  DirectionSweepSummary,
  DragCurvePoint,
  StaticWindResults,
  VortexAndSwayResults,
} from '../physics/windPhysics';

interface PhysicsChartsProps {
  staticResults: StaticWindResults;
  prismResults: StaticWindResults;
  dragCurve: DragCurvePoint[];
  sweep: DirectionSweepSummary;
  vortex: VortexAndSwayResults;
  prismVortex: VortexAndSwayResults;
  windSpeed: number;
  windDirDeg: number;
  slidingStop: boolean;
  nightMode: boolean;
}

export function PhysicsCharts({
  staticResults,
  prismResults,
  dragCurve,
  sweep,
  vortex,
  prismVortex,
  windSpeed,
  windDirDeg,
  slidingStop,
  nightMode,
}: PhysicsChartsProps) {
  const [showTable, setShowTable] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const axisColor = nightMode ? '#64748b' : '#94a3b8';
  const gridColor = nightMode ? 'rgba(148,163,184,0.14)' : 'rgba(100,116,139,0.18)';
  const textClass = nightMode ? 'text-slate-300' : 'text-slate-700';
  const mutedClass = nightMode ? 'text-slate-400' : 'text-slate-500';
  const cardBg = nightMode
    ? 'bg-slate-900/90 border-slate-700/60'
    : 'bg-white/95 border-slate-200';

  // --- 1. Drag vs Wind Speed chart math ---
  const tipForceLimit = staticResults.centerOfPressure > 1e-6
    ? staticResults.restoringTorqueNm / staticResults.centerOfPressure
    : 0;
  const slideForceLimit = slidingStop ? Infinity : staticResults.frictionForceN;
  const maxCurveY = Math.max(
    0.2,
    ...dragCurve.map((p) => Math.max(p.dragN, p.prismDragN)),
    Number.isFinite(tipForceLimit) ? Math.min(tipForceLimit * 1.1, 4.0) : 0,
    Number.isFinite(slideForceLimit) ? Math.min(slideForceLimit * 1.1, 4.0) : 0,
  );
  const cw = 300, ch = 122, padL = 36, padR = 12, padT = 12, padB = 24;
  const xSpeed = (v: number) => padL + (v / 15) * (cw - padL - padR);
  const yForce = (f: number) => ch - padB - (Math.min(f, maxCurveY) / maxCurveY) * (ch - padT - padB);

  const dragPath = dragCurve
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xSpeed(p.speed).toFixed(1)},${yForce(p.dragN).toFixed(1)}`)
    .join(' ');
  const prismDragPath = dragCurve
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xSpeed(p.speed).toFixed(1)},${yForce(p.prismDragN).toFixed(1)}`)
    .join(' ');

  // --- 2. Direction Sweep chart math ---
  const maxSweep = Math.max(0.05, sweep.currentMax, sweep.prismMax) * 1.15;
  const xDeg = (deg: number) => padL + (deg / 360) * (cw - padL - padR);
  const ySweep = (f: number) => ch - padB - (f / maxSweep) * (ch - padT - padB);
  const sweepCurPath = sweep.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xDeg(p.angleDeg).toFixed(1)},${ySweep(p.currentDragN).toFixed(1)}`)
    .join(' ');
  const sweepPriPath = sweep.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xDeg(p.angleDeg).toFixed(1)},${ySweep(p.prismDragN).toFixed(1)}`)
    .join(' ');

  // --- 3. Shedding Frequency vs Height (20 slices) ---
  const maxFreq = Math.max(
    1,
    vortex.maxFreqHz,
    prismVortex.maxFreqHz,
  ) * 1.15;
  const xFreq = (f: number) => padL + (f / maxFreq) * (cw - padL - padR);
  const yFrac = (yf: number) => ch - padB - yf * (ch - padT - padB);
  const freqCurPath = vortex.slices20
    .slice(1)
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${xFreq(s.sheddingFreqHz).toFixed(1)},${yFrac(s.yFrac).toFixed(1)}`)
    .join(' ');
  const freqPriPath = prismVortex.slices20
    .slice(1)
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${xFreq(s.sheddingFreqHz).toFixed(1)},${yFrac(s.yFrac).toFixed(1)}`)
    .join(' ');

  // --- 4. Coherence time series (lateral side force) ---
  const maxLat = Math.max(
    0.005,
    ...vortex.timeSeries.map((p) => Math.abs(p.totalForceN)),
    ...prismVortex.timeSeries.map((p) => Math.abs(p.totalForceN)),
  ) * 1.15;
  const cohMidY = padT + (ch - padT - padB) * 0.5;
  const yLat = (f: number) => cohMidY - (f / maxLat) * ((ch - padT - padB) * 0.46);
  const xTime = (idx: number, len: number) => padL + (idx / Math.max(1, len - 1)) * (cw - padL - padR);
  const cohCurPath = vortex.timeSeries
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xTime(i, vortex.timeSeries.length).toFixed(1)},${yLat(p.totalForceN).toFixed(1)}`)
    .join(' ');
  const cohPriPath = prismVortex.timeSeries
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xTime(i, prismVortex.timeSeries.length).toFixed(1)},${yLat(p.totalForceN).toFixed(1)}`)
    .join(' ');

  const hovered = hoverIdx !== null ? dragCurve[hoverIdx] : null;
  const maxSliceW = Math.max(...staticResults.slices10.map((s) => s.widthMeters), 0.01);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
      {/* Chart 1: Drag Force vs Wind Speed */}
      <div className={`rounded-lg border p-2.5 ${cardBg}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`font-semibold ${textClass}`}>Drag vs Wind Speed</span>
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="text-[11px] font-medium text-sky-500 hover:underline whitespace-nowrap"
          >
            {showTable ? 'Chart view' : 'Table view'}
          </button>
        </div>

        {showTable ? (
          <div className="max-h-[155px] overflow-y-auto dock-scroll">
            <table className="w-full text-[11px] font-mono tabular-nums">
              <thead>
                <tr className={`border-b border-slate-500/20 ${mutedClass}`}>
                  <th className="text-left py-0.5">v (m/s)</th>
                  <th className="text-right py-0.5">Current (N)</th>
                  <th className="text-right py-0.5">Prism (N)</th>
                </tr>
              </thead>
              <tbody>
                {dragCurve.filter((_, i) => i % 2 === 0).map((row) => (
                  <tr key={row.speed} className="border-b border-slate-500/10">
                    <td className="py-0.5">{row.speed.toFixed(1)}</td>
                    <td className="text-right text-sky-500">{row.dragN.toFixed(3)}</td>
                    <td className={`text-right ${mutedClass}`}>{row.prismDragN.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="relative">
            <svg
              viewBox={`0 0 ${cw} ${ch}`}
              className="w-full h-auto block"
              onMouseLeave={() => setHoverIdx(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * cw;
                const v = Math.max(0, Math.min(15, ((relX - padL) / (cw - padL - padR)) * 15));
                const idx = Math.round(v * 2);
                setHoverIdx(Math.max(0, Math.min(dragCurve.length - 1, idx)));
              }}
            >
              {/* Grid */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const gy = padT + t * (ch - padT - padB);
                return (
                  <line key={t} x1={padL} x2={cw - padR} y1={gy} y2={gy} stroke={gridColor} strokeWidth="1" />
                );
              })}
              {/* Slide threshold */}
              {!slidingStop && slideForceLimit <= maxCurveY && (
                <>
                  <line
                    x1={padL}
                    x2={cw - padR}
                    y1={yForce(slideForceLimit)}
                    y2={yForce(slideForceLimit)}
                    stroke="#f59e0b"
                    strokeDasharray="4 3"
                    strokeWidth="1.2"
                  />
                  <text
                    x={padL + 4}
                    y={slideForceLimit >= tipForceLimit ? yForce(slideForceLimit) - 4 : yForce(slideForceLimit) + 10}
                    textAnchor="start"
                    fill="#f59e0b"
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    slide {slideForceLimit.toFixed(2)} N
                  </text>
                </>
              )}
              {/* Tip threshold */}
              {tipForceLimit <= maxCurveY && (
                <>
                  <line
                    x1={padL}
                    x2={cw - padR}
                    y1={yForce(tipForceLimit)}
                    y2={yForce(tipForceLimit)}
                    stroke="#ef4444"
                    strokeDasharray="4 3"
                    strokeWidth="1.2"
                  />
                  <text
                    x={cw - padR - 4}
                    y={tipForceLimit >= slideForceLimit ? yForce(tipForceLimit) - 4 : yForce(tipForceLimit) + 10}
                    textAnchor="end"
                    fill="#ef4444"
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    tip {tipForceLimit.toFixed(2)} N
                  </text>
                </>
              )}
              {/* Prism curve */}
              <path d={prismDragPath} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 2" />
              {/* Current curve */}
              <path d={dragPath} fill="none" stroke="#0284c7" strokeWidth="2" />
              {/* Operating point */}
              <circle
                cx={xSpeed(windSpeed)}
                cy={yForce(staticResults.dragForceN)}
                r="3.8"
                fill="#0284c7"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              {/* Hover guide */}
              {hovered && (
                <line
                  x1={xSpeed(hovered.speed)}
                  x2={xSpeed(hovered.speed)}
                  y1={padT}
                  y2={ch - padB}
                  stroke="#0284c7"
                  strokeWidth="1"
                  strokeOpacity="0.4"
                />
              )}
              {/* Axes labels */}
              <text x={padL - 4} y={padT + 6} textAnchor="end" fill={axisColor} fontSize="8">{maxCurveY.toFixed(2)}</text>
              <text x={padL - 4} y={ch - padB} textAnchor="end" fill={axisColor} fontSize="8">0</text>
              <text x={padL} y={ch - 9} fill={axisColor} fontSize="8">0</text>
              <text x={(padL + cw - padR) / 2} y={ch - 9} textAnchor="middle" fill={axisColor} fontSize="8">Wind speed (m/s)</text>
              <text x={cw - padR} y={ch - 9} textAnchor="end" fill={axisColor} fontSize="8">15</text>
            </svg>
            {hovered && (
              <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-sky-500">
                <span>v = {hovered.speed.toFixed(1)} m/s</span>
                <span>Cur {hovered.dragN.toFixed(3)} N · Prism {hovered.prismDragN.toFixed(3)} N</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chart 2: Direction Sweep (0 - 360°) */}
      <div className={`rounded-lg border p-2.5 ${cardBg}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`font-semibold ${textClass}`}>Direction Sweep (0–360°)</span>
          <span className={`text-[10px] font-mono tabular-nums ${mutedClass}`}>
            Var {sweep.currentVariationPct.toFixed(1)}% vs {sweep.prismVariationPct.toFixed(1)}%
          </span>
        </div>
        <svg viewBox={`0 0 ${cw} ${ch}`} className="w-full h-auto block">
          {[0, 0.5, 1].map((t) => (
            <line key={t} x1={padL} x2={cw - padR} y1={padT + t * (ch - padT - padB)} y2={padT + t * (ch - padT - padB)} stroke={gridColor} />
          ))}
          <path d={sweepPriPath} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d={sweepCurPath} fill="none" stroke="#0284c7" strokeWidth="2" />
          <line
            x1={xDeg(windDirDeg)}
            x2={xDeg(windDirDeg)}
            y1={padT}
            y2={ch - padB}
            stroke="#f59e0b"
            strokeWidth="1.2"
          />
          <text x={padL - 4} y={padT + 6} textAnchor="end" fill={axisColor} fontSize="8">{maxSweep.toFixed(2)}</text>
          <text x={padL - 4} y={ch - padB} textAnchor="end" fill={axisColor} fontSize="8">0</text>
          <text x={padL} y={ch - 9} fill={axisColor} fontSize="8">0°</text>
          <text x={xDeg(180)} y={ch - 9} textAnchor="middle" fill={axisColor} fontSize="8">180° (Wind angle)</text>
          <text x={cw - padR} y={ch - 9} textAnchor="end" fill={axisColor} fontSize="8">360°</text>
        </svg>
        <div className={`mt-1 flex justify-between text-[10px] font-mono tabular-nums ${mutedClass}`}>
          <span className="text-sky-500">Current: {sweep.currentMin.toFixed(3)}–{sweep.currentMax.toFixed(3)} N</span>
          <span>Prism: {sweep.prismMin.toFixed(3)}–{sweep.prismMax.toFixed(3)} N</span>
        </div>
      </div>

      {/* Chart 3: 10-Slice Frontal Width Profile */}
      <div className={`rounded-lg border p-2.5 ${cardBg}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`font-semibold ${textClass}`}>Frontal Width (10 slices)</span>
          <span className={`text-[10px] font-mono tabular-nums ${mutedClass}`}>
            A = {(staticResults.frontalArea * 1e4).toFixed(1)} cm²
          </span>
        </div>
        <div className="flex flex-col-reverse gap-1 pt-1.5 pb-0.5">
          {staticResults.slices10.map((s) => {
            const pct = Math.max(4, (s.widthMeters / maxSliceW) * 100);
            return (
              <div key={s.index} className="flex items-center gap-1.5 text-[9.5px] leading-none font-mono tabular-nums">
                <span className={`w-6 text-right ${mutedClass}`}>{Math.round(s.yFrac * 100)}%</span>
                <div className="flex-1 h-2 rounded-sm bg-slate-500/15 overflow-hidden">
                  <div
                    className="h-full bg-sky-500/85 rounded-sm transition-all duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className={`w-9 text-right ${textClass}`}>{(s.widthMeters * 100).toFixed(1)}cm</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chart 4: Vortex Shedding Frequency vs Height */}
      <div className={`rounded-lg border p-2.5 ${cardBg}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`font-semibold ${textClass}`}>Shedding Freq vs Height</span>
          <span className={`text-[10px] font-mono tabular-nums ${mutedClass}`}>
            Spread {vortex.freqSpreadHz.toFixed(1)} Hz
          </span>
        </div>
        <svg viewBox={`0 0 ${cw} ${ch}`} className="w-full h-auto block">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <line key={t} x1={padL} x2={cw - padR} y1={padT + t * (ch - padT - padB)} y2={padT + t * (ch - padT - padB)} stroke={gridColor} />
          ))}
          <path d={freqPriPath} fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeDasharray="3 2" />
          <path d={freqCurPath} fill="none" stroke="#0d9488" strokeWidth="2.2" />
          {vortex.slices20.slice(1).map((s) => (
            <circle key={s.index} cx={xFreq(s.sheddingFreqHz)} cy={yFrac(s.yFrac)} r="2.2" fill="#0d9488" />
          ))}
          <text x={padL - 4} y={padT + 6} textAnchor="end" fill={axisColor} fontSize="8">100%</text>
          <text x={padL - 4} y={ch - padB} textAnchor="end" fill={axisColor} fontSize="8">0%</text>
          <text x={padL} y={ch - 9} fill={axisColor} fontSize="8">0</text>
          <text x={(padL + cw - padR) / 2} y={ch - 9} textAnchor="middle" fill={axisColor} fontSize="8">f_s = St·v/D (Hz)</text>
          <text x={cw - padR} y={ch - 9} textAnchor="end" fill={axisColor} fontSize="8">{maxFreq.toFixed(0)}</text>
        </svg>
        <div className={`mt-1 flex justify-between text-[10px] font-mono tabular-nums ${mutedClass}`}>
          <span className="text-teal-500">Current: {vortex.minFreqHz.toFixed(1)}–{vortex.maxFreqHz.toFixed(1)} Hz</span>
          <span>Prism: {prismVortex.minFreqHz.toFixed(1)}–{prismVortex.maxFreqHz.toFixed(1)} Hz</span>
        </div>
      </div>

      {/* Chart 5: Coherence (Total Side Force over Time) */}
      <div className={`rounded-lg border p-2.5 md:col-span-2 lg:col-span-2 ${cardBg}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`font-semibold ${textClass}`}>Vortex Coherence — Summed Side Force (20 slices)</span>
          <span className={`text-[10px] font-mono tabular-nums ${mutedClass}`}>
            Coherence {(vortex.coherenceRatio * 100).toFixed(0)}% vs Prism {(prismVortex.coherenceRatio * 100).toFixed(0)}%
          </span>
        </div>
        <svg viewBox={`0 0 ${cw * 1.9} ${ch}`} className="w-full h-auto block">
          <line x1={padL} x2={cw * 1.9 - padR} y1={cohMidY} y2={cohMidY} stroke={axisColor} strokeWidth="0.8" />
          <path
            d={prismVortex.timeSeries
              .map((p, i) => {
                const x = padL + (i / Math.max(1, prismVortex.timeSeries.length - 1)) * (cw * 1.9 - padL - padR);
                return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yLat(p.totalForceN).toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.4"
            strokeDasharray="4 2"
          />
          <path
            d={vortex.timeSeries
              .map((p, i) => {
                const x = padL + (i / Math.max(1, vortex.timeSeries.length - 1)) * (cw * 1.9 - padL - padR);
                return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yLat(p.totalForceN).toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="#0d9488"
            strokeWidth="2"
          />
          <text x={padL - 4} y={padT + 8} textAnchor="end" fill={axisColor} fontSize="8">+{maxLat.toFixed(3)}</text>
          <text x={padL - 4} y={cohMidY + 3} textAnchor="end" fill={axisColor} fontSize="8">0</text>
          <text x={padL - 4} y={ch - padB} textAnchor="end" fill={axisColor} fontSize="8">-{maxLat.toFixed(3)}</text>
          <text x={cw * 0.95} y={ch - 9} textAnchor="middle" fill={axisColor} fontSize="8">Time (0–2.0 s) · Blue/Teal = Current · Dashed = Plain Prism</text>
        </svg>
        <div className={`mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] font-mono tabular-nums ${mutedClass}`}>
          <span>Peak lateral: <strong className="text-teal-500">{vortex.peakLateralForceN.toFixed(4)} N</strong> (Prism {prismVortex.peakLateralForceN.toFixed(4)} N)</span>
          <span>Tip sway (4× shown): <strong className={textClass}>{vortex.peakSwayMm.toFixed(2)} mm</strong></span>
          <span>
            Resonance band: <strong className={vortex.isResonating ? 'text-amber-500' : textClass}>
              {vortex.resonanceSpeedMin.toFixed(2)}–{vortex.resonanceSpeedMax.toFixed(2)} m/s
            </strong>
            {vortex.isResonating ? ' (ACTIVE)' : ''}
          </span>
          <span>Prism peak sway: {prismResults.dragForceN >= 0 ? prismVortex.peakSwayMm.toFixed(2) : '0.00'} mm</span>
        </div>
        {/* keep cohCurPath / cohPriPath used cleanly */}
        <span className="sr-only">{cohCurPath.length + cohPriPath.length}</span>
      </div>
    </div>
  );
}
