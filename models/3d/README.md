# Mahjong Compass 3D Models (Bambu Lab A1 Mini Ready)

Both bases are exact straight-edged polygonal STL meshes (zero stair-stepping!) sized to fit comfortably on a **Bambu Lab A1 Mini (180 × 180 mm)** build plate — keeping full-size Japanese Riichi stick slots and generous **two-dice pockets** outside the glued paper compass.

Generated files:
- `compass-4p-square.stl` & `compass-4p-square.scad`
- `compass-3p-triangle.stl` & `compass-3p-triangle.scad`

## 4P Square Base
- Outer size: **154 × 154 mm**, 4 mm corner chamfers (fits 180 × 180 mm bed with 26 mm spare)
- Total height: 8 mm (flat bottom, zero supports)
- Paper pocket: **117 × 117 mm**, 0.8 mm deep (floor z = 7.2 mm)
- Riichi slots: 4×, each **70 × 9.5 × 3 mm** deep (floor z = 5.0 mm), centered 67.5 mm from origin
- Dice pockets: 2×, each **22 × 12 × 5 mm** deep (floor z = 3.0 mm) — **holds TWO standard dice side by side** (up to ~10.5 mm per die)
- Matching paper cutout (`dist/compass-3d-cutout-{lang}.pdf`): **116 × 116 mm** square

## 3P Triangle Base
- Outer shape: truncated equilateral triangle, side 182 mm (height 157.6 mm), 13 mm tip truncation (**169.0 × 146.4 mm** footprint — fits 180 × 180 mm bed cleanly!)
- Total height: 8 mm (flat bottom, zero supports)
- Paper pocket: concentric equilateral triangle inset 18.5 mm from each edge (**117.9 mm** side), 0.8 mm deep (floor z = 7.2 mm)
- Riichi slots: 3×, each **70 × 9.5 × 3 mm** deep, aligned parallel to all 3 outer edges (9.5 mm from edge midpoint)
- Dice pockets: 3×, each **22 × 12 × 5 mm** deep beside each Riichi slot — **holds TWO standard dice side by side** (up to ~10.5 mm per die)
- Matching paper cutout (`dist/compass-3d-cutout-{lang}.pdf`): **114 mm** side equilateral triangle

## Bambu Studio Print Settings (PLA, Bambu Lab A1 Mini)
These are large, flat, solid-ish plates: the corners are where PLA shrinkage pulls hardest, so bed adhesion matters more than anything else.

- **Plate prep:** wash the plate with warm water + dish soap (no fingerprints!), dry fully. On the Smooth/Cool plate add a thin glue-stick layer; Textured PEI usually needs none.
- **Plate type in the slicer:** select the plate you actually use so the bed temperature is right (PLA: Textured PEI 65 °C, Cool/Smooth plate 55–60 °C).
- **Brim:** Others → Brim type **Outer brim only**, width **5–8 mm** (or add "brim ears" on the corners). This is the single biggest fix for a lifting corner.
- **First layer:** 0.20–0.25 mm first-layer height, first-layer speed ≤ 50 mm/s, run bed leveling before the print.
- **Cooling:** keep the part fan off for the first 3 layers (Filament → Cooling → "No cooling for the first 3 layers"), and print away from drafts/open windows/AC (the A1 Mini is an open-frame printer).
- **Strength/shrink:** 0.20 mm layers, 3 walls, 5 top / 4 bottom layers, **15 % gyroid** infill (less internal stress than grid), **no supports** — the flat bottom sits on the bed.
- **Top surface:** Top surface pattern "Monotonic line"; optionally enable **Ironing** (top surfaces only) for a smoother deck.
- **After printing:** let the plate cool to room temperature before removing the part — prying it off warm can bend the corners.
- Measure the **50 mm scale bar** on `dist/compass-3d-cutout-{lang}.pdf` before cutting and gluing!
