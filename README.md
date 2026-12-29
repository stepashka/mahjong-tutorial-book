# Riichi Mahjong: A Family Guide

[![Build & Release](https://github.com/stepashka/mahjong-tutorial-book/actions/workflows/build.yml/badge.svg)](https://github.com/stepashka/mahjong-tutorial-book/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A step-by-step guide to learning authentic Japanese Riichi Mahjong, with progressive training games, exercises, printable tabletop companions, and 3D-printable accessories.

Available in **English (`en`)**, **Russian (`ru`)**, **German (`de`)**, and **French (`fr`)**.

## What's Included

| Output | File | Description |
|---|---|---|
| **Main Book** | `mahjong-book-{lang}.pdf` | 11 progressive chapters from opening the box to full authentic play |
| **Yaku Cheat Sheet & Glossary** | `cheat-sheet-yaku-{lang}.pdf` | Quick-reference yaku cards, tile/kanji decoder, scoring tables, Fu workshop, glossary & scorekeepers |
| **Answer Key** | `answer-key-{lang}.pdf` | Separate booklet with solutions and explanations for all exercises |
| **2D Tabletop Compass** | `table-compass-{lang}.pdf` | Printable A4 compass sheets (4P square & 3P triangle) |
| **1:1 3D-Base Cutouts** | `compass-3d-cutout[-laminated]-{lang}.pdf` | Exact-scale glue-on paper faces for the 3D-printed bases (standard & laminated sizes) |
| **3D Compass Bases** | `models/3d/compass-{4p-square,3p-triangle}.{stl,scad,3mf}` | Parametric bases sized for a Bambu Lab A1 Mini (180 × 180 mm bed) |

## Quick Start (Download Pre-Built PDFs)

Every push to `main` and every pull request runs GitHub Actions to build all PDFs with sample placeholder names (`Alice`, `Bob`, `Carol`, `Dave`, `Grandma`, `Grandpa` — localized per language).

- **Latest builds:** Open the **Actions** tab → latest green **Build & Release** run → download `mahjong-pdfs-{lang}` artifacts.
- **Versioned releases:** Pushing a tag like `v1.0.0` automatically publishes a GitHub Release with all 4 languages' PDFs and the 3D-printable models attached.
- **Custom build:** In the **Actions** tab, run **Build & Release → Run workflow** to pick a specific language or target.

## Personalization (Local Builds)

Copy the `.example` file in each locale directory to `names.yaml` and replace the sample names with your own. `locales/*/names.yaml` and `dist/` are git-ignored so personal names stay on your machine.

```bash
cp locales/en/names.yaml.example locales/en/names.yaml
cp locales/ru/names.yaml.example locales/ru/names.yaml
cp locales/de/names.yaml.example locales/de/names.yaml
cp locales/fr/names.yaml.example locales/fr/names.yaml
```

> **Pronoun note:** In example scenarios, `player1` and `player4` use masculine pronouns (`he/him`), while `player2` and `player3` use feminine pronouns (`she/her`). Russian also requires declension cases (`*_gen`, `*_dat`, `*_acc`, `*_ins`, `*_prep`), shown in `locales/ru/names.yaml.example`.

## Building Locally

Requires **Node.js 22.13+** (26 LTS recommended) and **Google Chrome** (or set `CHROME_PATH` to any Chromium-based browser).

```bash
npm ci
npm run build:all      # All targets, all languages
```

Build individual targets:

```bash
npm run build:book     # Study books only
npm run build:yaku     # Yaku cheat sheet & glossary booklets
npm run build:answers  # Separate answer key booklets
npm run build:compass  # 2D printable tabletop compasses
npm run build:cutout   # 1:1 glue-on cutouts (standard & laminated)
npm run build:review   # Combined review PDFs per language + all languages
npm run build:html     # Static HTML previews in dist/preview-html/
```

Target specific languages or outputs:

```bash
npx tsx src/build/cli.ts --target book,cutout --lang en,ru
```

## 3D Printing

Models live in `models/3d/compass-{4p-square,3p-triangle}.{stl,scad,3mf}`. See [models/3d/README.md](models/3d/README.md) for full dimensions and Bambu Studio slicer tips.

**Recommended settings (Bambu Lab A1 Mini, PLA):**
- Brim: 5–8 mm (outer brim only)
- Bed temp: 65 °C (Textured PEI)
- Cooling: fan off for first 3 layers
- Infill: 15% gyroid, no supports, monotonic top surface

Measure the **50 mm scale bar** on `compass-3d-cutout-{lang}.pdf` before cutting and gluing into the paper pocket.

## Development & Quality Checks

```bash
npm run typecheck      # TypeScript check
npm run validate       # Schema, asset, tile DSL, and 4-language parity checks
npm test               # Unit tests + 3D STL manifold, clearance & volume checks
npm run build:3d       # Regenerate STL/SCAD files from src/models3d/generate.ts
```

## Project Structure

```text
content/              # Language-neutral book structure, yaku catalog & compass spec
locales/{lang}/       # Translatable YAML content + names.yaml.example
assets/               # Bundled OFL fonts and CC0 public-domain tile SVGs
src/
  rules/              # Mahjong hand decomposition, yaku, waits & scoring engine
  tiles/              # Tile codes and DSL parser
  svg/                # Vector diagram and compass face renderers
  render/             # HTML/CSS print layout engines
  build/              # CLI, Chrome PDF builder & visual QA tooling
  models3d/           # Parametric STL/OpenSCAD generators
  validate/           # Content & locale parity validator
models/3d/            # Generated STL, OpenSCAD, and 3MF files
dist/                 # Generated PDFs (git-ignored)
```

## License

[MIT License](LICENSE)

---

Made with Claude and Gemini
