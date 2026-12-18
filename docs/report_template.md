# Report Template — Design a Model Building to Withstand Wind
**Course:** SIT Physics 1  
**Team:** [Names]  
**Date:** [Date]

---

## 1. Abstract
Summarize the goal (minimizing wind load and cross-wind vibration using equal material volume at 21.5 cm height), the four designs tested, your key quantitative findings, and the main conclusion.

## 2. Real-Building Reference & Model Proportions
> *Verify these figures against official engineering publications before citing.*
- Real Shanghai Tower: ~632 m tall, 128 floors, ~120° helical twist, tapers to roughly half its base width, double-skin rounded triangular glass facade with vertical notch.
- Reported wind-load reduction: roughly ~24 % compared with an equivalent rectangular/prism tower in wind-tunnel studies.
- Our 3D-printed model: `215 mm` tall (`scale ≈ 1 : 2940`), equalized volume across all 4 presets.

## 3. Physics Framework
1. **Drag Force:** `F_D = ½ ρ C_D A v²`
2. **Rigid-Body Equilibrium & Stability:**
   - Overturning torque `τ_wind = F_D · h_cp` vs restoring torque `τ_weight = m g L`
   - Sliding limit `F_D ≤ μ m g`
   - `v_tip = √(2 m g L / (ρ C_D A h_cp))`, `v_slide = √(2 μ m g / (ρ C_D A))`
3. **Vortex Shedding & Coherence:**
   - `f_s(z) = St · v / D(z)`
   - Tapering spreads `f_s(z)` with height; twisting shifts shedding phase `φ(z)`, partially cancelling summed lateral lift forces.
4. **Cross-Wind Resonance (SDOF):**
   - Structure modeled with natural frequency `f_b` (measured on the printed model) and damping ratio `ζ ≈ 0.02`.

## 4. Method & Apparatus
- Printer settings, filament mass, ballast matching (reference `docs/build_guide.md`).
- Fan setup, flow straightener, anemometer calibration, spring/sensor calibration.
- Note any assumed `C_D` / `St` values used in the simulator and compare against measured fan data.

## 5. Results & Analysis
Insert your completed tables and charts exported from the simulator (`Export CSV`) alongside your physical measurements for Experiments 1–6:
- Drag force comparison across all 4 shapes
- Direction sensitivity (`0°–120°`)
- Twist angle effect
- Tipping/sliding speed vs `√m`
- Cross-wind peak sway and `f_b` resonance
- Flow visualization (tuft/smoke observations)

## 6. Limits of Scaling to a Real Building *(Required)*
Discuss all four major limitations when scaling a 21.5 cm desk-fan test to a 632 m skyscraper:

1. **Square-Cube Law:** Area scales as `s²` while volume and mass scale as `s³`. A real tower's structural mass and self-weight behave very differently relative to wind force than a lightweight hollow PLA shell, and the real building resists wind primarily through anchored deep-foundation bending stiffness and tuned mass dampers rather than tipping on a flat tabletop.
2. **Reynolds Number (`Re = ρ v D / μ`):** At model scale (`D ≈ 0.04 m, v ≈ 5 m/s`), `Re ~ 1.3 × 10⁴`. On the real tower (`D ≈ 65 m, v ≈ 40 m/s`), `Re ~ 1.7 × 10⁸` — over **10,000× higher**! Because boundary-layer separation shifts between laminar and turbulent regimes, rounded corners and surface grooves behave differently at low `Re`, and the measured reduction in `C_D` may be smaller (or different) than on the full-scale building.
3. **Atmospheric Wind Profile & Gusts:** Real wind slows near ground level due to terrain friction (logarithmic/power-law wind shear) and arrives as large, turbulent gusts spanning many seconds. Our steady desk fan approximates a constant uniform breeze rather than sheared, gusty urban airflow.
4. **Desk Fan Non-Uniformity & Swirl:** A household desk fan produces a narrow, swirling jet that spreads and weakens with distance from the center axis. Flow speed varies radially across the tower height, so the measured center of pressure `h_cp` and shedding frequencies include fan-induced turbulence.

## 7. Design Recommendations & Conclusion
State which design performed best per gram of material, quantify the drag and sway reductions supported by your measurements, and suggest concrete improvements for a second prototype (e.g., adding a simple internal pendulum damper or slightly stiffer base flange).
