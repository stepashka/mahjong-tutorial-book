# Riichi Mahjong: A Family Guide

A step-by-step guide to learning authentic Japanese Riichi Mahjong, with training games, exercises, and 3D-printable accessories.

## What's Included

- **Main Book** (56-60 pages): 11 progressive chapters from basics to full authentic play
- **Helper Brochure**: Quick-reference cheat sheets for tile values, scoring, and patterns
- **3D Compass Bases**: STL files for square (4P) and triangle (3P) wind compass bases
- **Paper Cutouts**: 1:1 scale compass face sheets (standard & laminated sizes)
- **Answer Key**: Full solutions for all practice exercises

Available in: English (en), Russian (ru), German (de), French (fr)

## Building the PDFs

```bash
npm install
npm run build        # All targets, all languages
npm run build:book   # Books only
npm run build:helper # Helper brochures only
npm run build:cutout # Compass cutouts only
```

Target specific languages:
```bash
npx tsx src/build/cli.ts --target book --lang en,ru
```

## Personalization

Create `locales/{lang}/names.yaml` from the `.example` files in each locale directory:

```bash
cp locales/en/names.yaml.example locales/en/names.yaml
# Edit names.yaml with your family's names
```

The book uses these names throughout examples and dialogues. Example files show the structure needed for each language (Russian requires declension cases).

## 3D Printing

**Models:** `models/3d/compass-{4p-square,3p-triangle}.{stl,scad}`

**Recommended settings (Bambu Lab A1 Mini, PLA):**
- Brim: 5-8mm
- Bed temp: 65°C
- Fan: off for first 3 layers
- Top surface: monotonic pattern

Paper pockets: 117mm square (4P) / ~118mm triangle (3P)  
Dice pockets: 22×12mm, holds 2 standard dice side-by-side  
Riichi slots: 70×9.5×3.0mm for point sticks

## Project Structure

```
locales/{lang}/       # Translatable content (YAML)
src/
  models3d/           # STL/OpenSCAD generators
  svg/                # Compass face renderer
  render/             # PDF layout engines
  build/              # CLI and build orchestration
models/3d/            # Generated STL/SCAD files
dist/                 # Generated PDFs (git-ignored)
```

## Development

```bash
npm test              # Run test suite
npm run models3d      # Regenerate STL files only
```

Tests verify 3D model manifoldness, clearances, and volume consistency.

## License

MIT License - see LICENSE file

---

Made with Claude and Gemini
