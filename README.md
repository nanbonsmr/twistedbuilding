# Shanghai Tower Wind Simulator & Printable Model Lab

An interactive 3D wind tunnel simulator and 3D-printable model suite built for **SIT Physics 1: "Design a Model Building to Withstand Wind"**. It recreates the Shanghai Tower's twisting, tapering, rounded-triangle double-skin architecture (no logos or signage) to study how aerodynamic shaping cuts wind drag and disrupts coherent vortex shedding.

## Features
- **Interactive 3D Wind Tunnel**: Live orbit viewport with modern city skyline, day/night toggle, soft shadows, studio environment reflections, desk fan, streamline particles, red drag arrow at `h_cp`, green weight arrow, and slice-colored alternating vortex markers.
- **Equal-Volume Shape Controls**: Adjust twist (`0–180°`), taper (`40–100%`), corner rounding (`0–1`), and V-groove while automatically normalizing plan scale so all shapes use the **same volume of material**.
- **Side-by-Side Compare Mode**: View your current tower next to a sharp untwisted Plain Prism with independent force arrows, vortex wakes, and live comparison table.
- **Rigid-Body Physics & Vortex Shedding**:
  - `F_D = ½ ρ C_D A v²`, `h_cp`, lever arm `L`, `v_tip`, `v_slide`, safety factor, and failure animations.
  - Direction sweep (`0–360°`), Drag vs Wind Speed chart (with slide/tip thresholds & table view), 10-slice frontal width bar chart.
  - 20-slice vortex shedding frequency spread (`f_s = St·v/D`), live lateral force coherence graph, and SDOF cross-wind sway oscillator (drawn at 4× magnification).
- **Trial Log & Exports**: Record trials locally (`localStorage`), export CSV, download watertight Z-up millimetre STLs (`Fit printer: 215 mm`), or export a Blender-ready GLB.

## Running Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Unit Tests & Verification
```bash
npx --yes tsx --test src/physics/windPhysics.test.ts
```

## Regenerating Printable Models (STL & GLB)
All four equal-volume test models (`215 mm` tall, Z-up, mm) and the architectural Blender model share `shared/buildTower.mjs`:
```bash
node scripts/export-models.mjs
```
The script verifies **every part has positive signed volume (outward normals)** and **total height ≤ 220 mm**, writing:
- `export/shanghai_tower_print_215mm.stl`
- `export/twist_only_print_215mm.stl`
- `export/taper_only_print_215mm.stl`
- `export/plain_prism_print_215mm.stl`
- `export/shanghai_tower.glb`

## 3D Printing & Blender
- **Printing:** See `docs/build_guide.md` (PLA, 0.2 mm layers, 10–15% infill, no supports needed, ballast equalization).
- **Blender:** `File → Import → glTF 2.0 (.glb/.gltf)` → select `export/shanghai_tower.glb`. Contains the podium shell, inner core, semi-transparent outer curtain wall, 8 sky-lobby bands, groove strip, observation band, crown slats, and beacon.

## Project Documentation
- `docs/build_guide.md` — print settings, ballast matching, fan setup
- `docs/experiment_plan.md` — 6 lab experiments with data sheets
- `docs/report_template.md` — report outline including scaling limits (square-cube law, Reynolds number, atmospheric wind shear, fan non-uniformity)

## Standalone Single-File Simulator (GitHub Pages)
A zero-build single-file HTML simulator using Three.js r0.170 from a CDN is available at `simulator/index.html` and runs directly on GitHub Pages or phones. To publish on GitHub Pages, set your repo's Pages root to `/`, where a redirect page can point straight to `simulator/index.html` (or deploy `dist/` via GitHub Actions).
