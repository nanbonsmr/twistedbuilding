# Build Guide — 3D-Printed Shanghai Tower Wind Test Models

## 1. Included Printable Files
All four models share the exact same height (**215 mm**, fitting under a 220 mm build volume) and the same material volume (equal-volume normalization):

- `export/shanghai_tower_print_215mm.stl` — 120° twist, 55 % taper, rounded corners, spiraling V-groove
- `export/twist_only_print_215mm.stl` — 120° twist, untapered, sharp corners, no groove
- `export/taper_only_print_215mm.stl` — 0° twist, 55 % taper, sharp corners, no groove
- `export/plain_prism_print_215mm.stl` — 0° twist, untapered, sharp corners, no groove

All STLs are exported in **millimetres, Z-up**, ready to drop onto the build plate without rotating.

## 2. Recommended Printer Settings (FDM)
- **Material:** PLA (matte light grey or blue-silver gives clear shadows for filming smoke/tufts)
- **Layer height:** `0.20 mm`
- **Wall loops / perimeters:** `2–3`
- **Top / bottom layers:** `4`
- **Infill:** `10–15 %` gyroid or grid (low infill keeps the model light enough to respond to a desk fan)
- **Supports:** **None required** — the 120° helical twist and taper overhang stays well below 25° from vertical.
- **Bed adhesion:** 5 mm outer brim if the printer bed has low adhesion (especially for the tapered models).
- **Orientation:** Flat podium base directly on the build plate (`Z = 0`).

## 3. Weighing & Matching Masses with Ballast
Because small slicer differences change filament mass by a few grams, equalize the mass of all four test models before running Experiments 1, 2, 3, and 5:

1. Weigh each printed model empty on a digital kitchen/lab scale (`±0.1 g`).
2. Record the heaviest model mass (`m_target`).
3. Add **ballast** (steel washers, hex nuts, or modelling clay) centered inside/under the podium cavity of the lighter models so every model reads the same total mass `m_total` (for example, `115 g` total).
4. Note whether you tape the ballast inside the base (recommended so the center of mass stays consistent and low).

## 4. Fan Setup & Measuring Wind Speed
- Place a desk fan on a flat, level table at least **35–50 cm** upwind from the tower center so the swirling jet starts to smooth out slightly.
- Optionally put a simple **flow straightener** (a grid of drinking straws or cardboard honeycomb ~6 cm deep) immediately in front of the fan guard to cut swirl.
- Measure the local wind speed `v` using a handheld anemometer at **three heights**: base (`5 cm`), mid-height (`11 cm`), and crown (`19 cm`), and report the average plus the min–max spread.
- Keep the anemometer **removed** during force/video trials so it doesn't disturb the airflow.
- Mark a cardboard turntable sheet underneath the model with `0°` to `360°` ticks in `15°` steps to repeat Experiment 2 cleanly.
