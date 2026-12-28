# Bookfactory.ch Print & PDF Specifications (Ready for Final Press Export)

Source: `https://pdf-to-book.bookfactory.ch/en/successful-project-start#pdf-specifications`

## Target Print Products
1. **Main Study Book (`mahjong-book-{lang}.pdf`)**
   - **Format:** A4 portrait (`210 × 297 mm` trimmed)
   - **Paper:** Magno Satin `170 g/m²`, double-sided (duplex)
   - **Binding:** **Wire-O (ring binding with wire)**
   - **Bleed:** **3 mm all around** → press PDF page size `216 × 303 mm` (cover background extends full-bleed across `216 × 303 mm`)
   - **Wire-O inner punch margin:** Inner gutter ≥ `23 mm` (`20 mm` binding margin + `3 mm` extra punch clearance on left of recto / right of verso so wire loops never touch running headers or text)
   - **Color:** 4-color CMYK (Bookfactory also supports RGB→CMYK press optimization; pure black areas use rich 4-color black when needed; zero Pantone/HKS spot colors)

2. **Visual Cheat Sheet & Glossary (`cheat-sheet-yaku-{lang}.pdf`)**
   - **Format:** A4 portrait (`210 × 297 mm` trimmed), duplex
   - **Paper:** Magno Satin `170 g/m²`
   - **Binding:** **Wire-O** (3 mm bleed → `216 × 303 mm`, ≥ `23 mm` inner punch gutter!)

3. **Separate Answer Key (`answer-key-{lang}.pdf`)**
   - **Format:** A4 portrait (`210 × 297 mm` trimmed), duplex
   - **Paper:** Magno Satin `170 g/m²`
   - **Binding:** **Backstitch / Saddle-Stitch binding** (total page count MUST be a **multiple of 4**, e.g. 12 or 16 pages; 3 mm bleed if edge elements exist)

4. **Tabletop Wind Compasses (`table-compass-{lang}.pdf`)**
   - **Format:** 2 single-sided/duplex A4 pages (`210 × 297 mm`, printed at 100% scale so the Square/Triangle paper cutouts match the 3D-printed bases!)

## Universal Bookfactory.ch PDF Rules
- Single-page PDF (no 2-page spreads)
- **No crop marks, print marks, or registration marks**
- **All fonts embedded** (Chrome embeds our bundled TTF fonts automatically)
- PDF/X-4 compatible vector output, 300 dpi minimum for any raster imagery (all our tiles & diagrams are 100% crisp vectors!)
- When ready to generate final press PDFs after HTML approval, we will add a `--press` build mode emitting `216 × 303 mm` Wire-O PDFs (with 3 mm bleed + 23 mm Wire-O punch gutter) and multiple-of-4 Saddle-Stitch Answer Keys!
