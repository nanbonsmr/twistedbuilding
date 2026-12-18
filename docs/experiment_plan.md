# Experiment Plan — SIT Physics 1: Wind-Resistant Tower Design

Six structured experiments to compare the four equal-volume 215 mm models and validate predictions from the simulator.

---

## Experiment 1 — Four Shapes at Equal Wind Speed (Drag Force)
- **Variables kept constant:** Total mass (matched with ballast), height (`215 mm`), volume, wind speed (e.g. `6.5 m/s`), fan distance (`45 cm`), direction (`0°`).
- **Measurements:** Drag force `F_D` (using a force sensor behind a low-friction rail, or deflection of a calibrated spring-mounted base). Take 3 repeats per model.
- **Predictions:** Plain prism produces the highest drag force; rounding corners, groove, tapering, and twisting progressively reduce `F_D` (Shanghai shape lowest, ~20–30% below prism if Reynolds effects allow).
- **Data sheet:**

| Model | Trial 1 (N) | Trial 2 (N) | Trial 3 (N) | Mean `F_D` (N) | Simulator `F_D` (N) | % Diff |
|---|---|---|---|---|---|---|
| Plain prism | | | | | | |
| Taper only | | | | | | |
| Twist only | | | | | | |
| Shanghai Tower | | | | | | |

---

## Experiment 2 — Wind Direction Sensitivity (0°–120° in 15° Steps)
- **Variables kept constant:** Wind speed, fan distance, mass, height, models (`Plain prism` vs `Shanghai Tower`).
- **Measurements:** Rotate turntable in `15°` increments from `0°` to `120°` (one full 3-fold symmetry cycle). Measure `F_D` at each angle.
- **Predictions:** The Plain prism shows sharp peaks and valleys depending on whether a flat face or corner meets the wind; the twisted Shanghai Tower produces a noticeably flatter curve (`max/min` closer to `1.0`).
- **Data sheet:**

| Angle (°) | Prism `F_D` (N) | Shanghai `F_D` (N) |
|---|---|---|
| 0 | | |
| 15 | | |
| 30 | | |
| 45 | | |
| 60 | | |
| 75 | | |
| 90 | | |
| 105 | | |
| 120 | | |

---

## Experiment 3 — Twist Angle Sweep (0°, 60°, 120°, 180°)
- **Variables kept constant:** Same taper (`55 %`), rounding (`0.6`), groove (`ON`), mass, wind speed, fan distance.
- **Measurements:** Drag force and direction variation (max vs min across 0°–120°). (Export 60° and 180° STLs from the simulator if time/filament allows.)
- **Predictions:** Direction sensitivity drops steeply between `0°` and `120°`; increasing from `120°` to `180°` yields diminishing returns.
- **Data sheet:**

| Twist (°) | `F_D` at 0° (N) | `F_D` at 60° (N) | Max/Min Ratio | Notes |
|---|---|---|---|---|
| 0 | | | | |
| 60 | | | | |
| 120 | | | | |
| 180 | | | | |

---

## Experiment 4 — Critical Tipping / Sliding Speed vs Mass
- **Variables kept constant:** Model (`Plain prism` and `Shanghai Tower`), surface friction `μ` (e.g. bare desk vs sandpaper, measured first by tilting board: `μ = tan θ`), wind direction `0°`.
- **Measurements:** Gradually raise fan speed (or move fan closer by measured calibrated steps) until the model **slides** or **tips**. Test at 3 total masses (empty, `+50 g`, `+100 g`). Use a sliding stop strip to isolate tipping.
- **Predictions:** Both `v_slide = √(2μmg / ρ C_D A)` and `v_tip = √(2mgL / ρ C_D A h_cp)` scale with `√m`.
- **Data sheet:**

| Model | Mass `m` (g) | Sliding stop? | Mode (Slide/Tip) | Measured `v_crit` (m/s) | Predicted `v_crit` (m/s) |
|---|---|---|---|---|---|
| Plain prism | | No | | | |
| Plain prism | | Yes | | | |
| Shanghai | | No | | | |
| Shanghai | | Yes | | | |

---

## Experiment 5 — Cross-Wind Shaking (Vortex-Induced Sway)
- **Variables kept constant:** Flexible mount (two identical thin steel strips or a soft foam block), matched model mass, same camera frame & slow-motion rate (`120 fps` or `240 fps`).
- **Measurements:**
  1. Gently flick the top of each model to measure its natural frequency `f_b` (enter this into the simulator's `f_b` slider!).
  2. Run the fan at low speeds (`1–6 m/s`) and film the top edge from directly downwind/upwind against a millimeter ruler.
  3. Measure peak-to-peak side-to-side (cross-wind) deflection.
- **Predictions:** Because all heights on the Plain prism shed vortices at the same frequency and phase, it shakes visibly more side-to-side than the twisted, tapered Shanghai Tower.
- **Data sheet:**

| Model | Measured `f_b` (Hz) | Wind `v` (m/s) | Peak Sway (mm) | Simulator Sway (mm) |
|---|---|---|---|---|
| Plain prism | | | | |
| Twist only | | | | |
| Taper only | | | | |
| Shanghai | | | | |

---

## Experiment 6 — Flow Visualization (Smoke or Thread Tufts)
- **Variables kept constant:** Low steady fan speed (`2–4 m/s`), dark backdrop, side lighting, slow-motion video.
- **Measurements:** Attach light sewing-thread tufts on a thin vertical skewer positioned ~5 cm downwind at heights `5 cm`, `11 cm`, and `18 cm` (or use safe incense/theater fog). Observe whether tufts whip side-to-side **in step** or **out of step**.
- **Predictions:** Behind the Plain prism, tufts at all three heights oscillate almost synchronously; behind the twisted, tapered Shanghai Tower, their phase and frequency visibly diverge.
- **Data sheet:**

| Model | Bottom Tuft (5 cm) | Mid Tuft (11 cm) | Top Tuft (18 cm) | In-step or Out-of-step? |
|---|---|---|---|---|
| Plain prism | | | | |
| Twist only | | | | |
| Taper only | | | | |
| Shanghai | | | | |
