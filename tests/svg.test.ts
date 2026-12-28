import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadTileFaces } from '../src/assets/tile-faces.js';
import {
  SEAT_ANGLES,
  type TileFaceMap,
  diceNumbersForSeat,
  seatPanelRotation,
  escapeXml,
  extractTileFaceMarkup,
  renderDealerRotationSvg,
  renderDoraCycleSvg,
  renderHandSvg,
  renderSingleTileSvg,
  renderTableSetupSvg,
  renderTenbouSticksSvg,
  renderTileRowSvg,
  renderWallAndDoraSvg,
  renderWallBuildSequenceSvg,
  renderWindCompassSvg,
} from '../src/svg/index.js';
import { markerIconSvg } from '../src/render/icons.js';
import { ALL_TILE_CODES, TILE_ASSET_MAP } from '../src/tiles/index.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = join(ROOT, 'assets/tiles-raw');
const faces: TileFaceMap = loadTileFaces(RAW_DIR);

/** Minimal well-formedness check: balanced tags, single root <svg>, no stray text. */
function assertWellFormedSvg(svg: string): void {
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg.endsWith('</svg>')).toBe(true);
  expect(svg).toMatch(/role="img"/);
  expect(svg).toMatch(/viewBox="-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+"/);
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object Object\]/);
  expect(svg).not.toMatch(/\sid="/);
  const stack: string[] = [];
  const re = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[^\s=/>]+="[^"]*")*)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg)) !== null) {
    const between = svg.slice(last, m.index);
    expect(between).not.toMatch(/[<>]/);
    last = re.lastIndex;
    const [, closing, name, , self] = m;
    if (closing) expect(stack.pop()).toBe(name);
    else if (!self) stack.push(name ?? '');
    if (stack.length === 0) expect(re.lastIndex).toBe(svg.length);
  }
  expect(stack).toEqual([]);
  expect(last).toBe(svg.length);
  // Text content must not contain raw ampersands.
  expect(svg).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#)/);
}

describe('extractTileFaceMarkup', () => {
  it('extracts all 37 real tile files cleanly', () => {
    for (const code of ALL_TILE_CODES) {
      const raw = readFileSync(join(RAW_DIR, TILE_ASSET_MAP[code]), 'utf8');
      const face = extractTileFaceMarkup(raw);
      expect(face.startsWith('<g transform="translate(0,-652.36216)">'), code).toBe(true);
      expect(face.endsWith('</g>'), code).toBe(true);
      expect(face, code).not.toMatch(/\sid=/);
      expect(face, code).not.toMatch(/inkscape:|sodipodi:|xlink:|<use\b|<metadata|<defs/);
      expect(faces[code]).toBe(face);
      if (code !== '5z') expect(face.length, code).toBeGreaterThan(200);
    }
  });

  it('keeps Haku (White Dragon) pure blank ivory', () => {
    expect(faces['5z']).toBe('<g transform="translate(0,-652.36216)"></g>');
  });

  it('inlines <use> clones (Pin1, Pin2, Sou1)', () => {
    for (const code of ['1p', '2p', '1s'] as const) {
      const raw = readFileSync(join(RAW_DIR, TILE_ASSET_MAP[code]), 'utf8');
      const uses = (raw.match(/<use\b/g) ?? []).length;
      expect(uses).toBeGreaterThan(0);
      const pathsRaw = (raw.match(/<(path|circle|ellipse)\b/g) ?? []).length;
      const pathsOut = (faces[code].match(/<(path|circle|ellipse)\b/g) ?? []).length;
      expect(pathsOut).toBeGreaterThan(pathsRaw - 10); // defs removed, clones added
    }
  });

  it('strips ids and handles a synthetic document', () => {
    const svg = `<?xml version="1.0"?><!-- c --><svg xmlns:xlink="http://www.w3.org/1999/xlink"><defs id="d"><path id="p" d="M0 0"/></defs>
      <g id="layer1" inkscape:label="L" transform="translate(0,-652.36216)"><use xlink:href="#p" x="5" y="6" id="u"/><circle id="c" r="1"/></g></svg>`;
    expect(extractTileFaceMarkup(svg)).toBe(
      '<g transform="translate(0,-652.36216)"><g transform="translate(5,6)"><path d="M0 0"/></g><circle r="1"/></g>',
    );
  });

  it('throws without layer1', () => {
    expect(() => extractTileFaceMarkup('<svg><g id="x"/></svg>')).toThrow(/layer1/);
  });
});

describe('escapeXml', () => {
  it('escapes all XML specials', () => {
    expect(escapeXml(`<a & "b" 'c'>`)).toBe('&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;');
  });
});

describe('renderSingleTileSvg', () => {
  it('renders every tile including the back', () => {
    for (const code of [...ALL_TILE_CODES, 'b' as const]) {
      assertWellFormedSvg(renderSingleTileSvg(faces, code));
    }
  });
  it('supports rotation, highlight, dim, caption and badge', () => {
    const svg = renderSingleTileSvg(faces, '0p', {
      width: 60,
      rotated: true,
      highlighted: true,
      dimmed: true,
      caption: 'Red <five> & co',
      badge: '1',
      badgeColor: '#123456',
    });
    assertWellFormedSvg(svg);
    expect(svg).toContain('rotate(-90)');
    expect(svg).toContain('#FDECC8');
    expect(svg).toContain('#D98A1C');
    expect(svg).toContain('Red &lt;five&gt; &amp; co');
    expect(svg).toContain('#123456');
    expect(svg).toContain('font-family="PT Sans, sans-serif"');
  });
  it('uses the palette for faces and backs (yellow tile backs)', () => {
    expect(renderSingleTileSvg(faces, '5z')).toContain('#FDFBF5');
    const back = renderSingleTileSvg(faces, 'b');
    // Yellow-amber back: main fill #E2A829, inner frame #F2C95D, rim #B57C10
    expect(back).toContain('#E2A829');
    expect(back).toContain('#F2C95D');
    expect(back).not.toContain('<circle');  // marker icon no longer uses a circle body
  });
  it('rejects bad widths and missing faces', () => {
    expect(() => renderSingleTileSvg(faces, '1m', { width: 0 })).toThrow();
    expect(() => renderSingleTileSvg({} as TileFaceMap, '1m')).toThrow(/Missing tile face/);
  });
});

describe('renderTileRowSvg', () => {
  it('renders captions, subcaptions and wraps rows', () => {
    const items = ALL_TILE_CODES.slice(0, 9).map((tile, i) => ({ tile, caption: String(i + 1), subcaption: i === 0 ? 'один' : undefined }));
    const one = renderTileRowSvg(faces, items);
    const wrapped = renderTileRowSvg(faces, [...items, { tile: 'b' as const, gapBefore: 20, highlighted: true, badge: '!' }], { wrapAfter: 5, tileWidth: 30 });
    assertWellFormedSvg(one);
    assertWellFormedSvg(wrapped);
    expect(one).toContain('>один<');
    const vb = (s: string) => (/viewBox="([^"]+)"/.exec(s)?.[1] ?? '').split(' ').map(Number);
    const [, , w1, h1] = vb(one);
    const [, , w2, h2] = vb(wrapped);
    expect(w2).toBeLessThan(w1 ?? 0);
    expect(h2).toBeGreaterThan(h1 ?? 0);
  });
  it('handles an empty row', () => {
    assertWellFormedSvg(renderTileRowSvg(faces, []));
  });
});

describe('renderHandSvg', () => {
  it('renders a full hand with drawn tile, all meld types and kita', () => {
    const svg = renderHandSvg(
      faces,
      '123m 1z~ + tsumo(5p) | chi(406p) pon(055p,across) kan(0555m,closed) kan(7z,right) kakan(6z,across) kita',
      { drawnLabel: 'Tsumo', captions: { '1z': 'East', '0p': 'Red five' } },
    );
    assertWellFormedSvg(svg);
    expect(svg).toContain('>Tsumo<');
    expect(svg).toContain('>East<');
    expect(svg).toContain('>Red five<');
    expect((svg.match(/rotate\(-90\)/g) ?? []).length).toBe(1 + 1 + 1 + 1 + 2); // 1z~, chi, pon, kan, kakan x2
  });

  it('accepts a ParsedHand and draws labelled brackets', () => {
    const svg = renderHandSvg(faces, '123m 456p 789s 11z 555z', {
      brackets: [
        { startIndex: 0, endIndex: 2, label: 'Sequence' },
        { startIndex: 3, endIndex: 5, label: 'Последовательность' },
        { startIndex: 9, endIndex: 10, label: 'Paire', color: '#AA0000' },
        { startIndex: 11, endIndex: 13, label: 'Triplet' },
      ],
    });
    assertWellFormedSvg(svg);
    for (const l of ['Sequence', 'Последовательность', 'Paire', 'Triplet']) expect(svg).toContain(`>${l}<`);
    expect(svg).toContain('#AA0000');
  });

  it('can hide captions and rejects out-of-range brackets', () => {
    expect(renderHandSvg(faces, '11z', { captions: { '1z': 'East' }, showCaptions: false })).not.toContain('>East<');
    expect(() => renderHandSvg(faces, '123m', { brackets: [{ startIndex: 1, endIndex: 5, label: 'x' }] })).toThrow(/outside/);
    expect(() => renderHandSvg(faces, '12q')).toThrow();
  });
});

describe('renderWallAndDoraSvg', () => {
  it('renders the dead wall with indicator, kan-dora, rinshan and labels', () => {
    const svg = renderWallAndDoraSvg(faces, {
      doraIndicator: '3p',
      kanDoraIndicators: ['9s'],
      deadWallLabel: 'Мёртвая стена',
      doraIndicatorLabel: 'Indicateur de Dora',
      replacementLabel: 'Rinshan',
      liveWallArrowLabel: 'Live wall',
      kanDoraLabel: 'Kan-Dora',
      doraLabel: 'Dora',
    });
    assertWellFormedSvg(svg);
    for (const l of ['Мёртвая стена', 'Indicateur de Dora', 'Rinshan', 'Live wall', 'Kan-Dora', '>Dora<']) expect(svg).toContain(l);
    expect(svg).toContain('#1E4D3B');
    expect(svg).toContain('#EDF5F0');
    expect(svg).toContain(faces['3p']);
    expect(svg).toContain(faces['4p']); // resulting dora
    expect(svg).toContain(faces['9s']);
  });
  it('validates input', () => {
    expect(() => renderWallAndDoraSvg(faces, { doraIndicator: 'b' as never })).toThrow();
    expect(() => renderWallAndDoraSvg(faces, { doraIndicator: '1m', kanDoraIndicators: ['1m', '1m', '1m', '1m', '1m'] })).toThrow();
    assertWellFormedSvg(renderWallAndDoraSvg(faces, { doraIndicator: '7z', liveWallStacks: 0, showKanDoraSlots: false }));
  });
});

describe('renderDoraCycleSvg', () => {
  it('renders all three wrap-around rules', () => {
    const svg = renderDoraCycleSvg(faces, {
      title: 'Dora',
      numbersTitle: 'Числа',
      windsTitle: 'Vents',
      dragonsTitle: 'Dragons',
      indicatorLabel: 'Indicator',
      doraLabel: 'Dora',
      numbersWrapLabel: '9 → 1',
      windNames: ['East', 'South', 'West', 'North'],
      dragonNames: ['White', 'Green', 'Red'],
    });
    assertWellFormedSvg(svg);
    for (const l of ['Числа', 'Vents', 'Dragons', 'Indicator', '9 → 1', 'North', 'Red']) expect(svg).toContain(l);
    for (const t of ['9m', '1m', '5p', '6p', '9p', '1p', '1z', '4z', '5z', '7z'] as const) expect(svg).toContain(faces[t]);
  });
});

describe('renderTenbouSticksSvg', () => {
  it('renders the 4 sticks with labels', () => {
    const svg = renderTenbouSticksSvg(
      { title: 'Палочки', values: { 10000: '10 000' }, nicknames: { 1000: 'Riichi' } },
      { counts: { 100: 10 } },
    );
    assertWellFormedSvg(svg);
    for (const l of ['Палочки', '10 000', '5,000', '1,000', '>100<', 'Riichi', '× 10']) expect(svg).toContain(l);
    expect(svg).toContain('#FCF9F0');
    expect(svg).toContain('#B8AD98');
    assertWellFormedSvg(renderTenbouSticksSvg());
  });
});

describe('diceNumbersForSeat', () => {
  it('matches the 4P and 3P lookup tables', () => {
    expect([0, 1, 2, 3].map((i) => diceNumbersForSeat('4p', i))).toEqual([[1, 5, 9], [2, 6, 10], [3, 7, 11], [4, 8, 12]]);
    expect([0, 1, 2].map((i) => diceNumbersForSeat('3p', i))).toEqual([[1, 4, 7, 10], [2, 5, 8, 11], [3, 6, 9, 12]]);
    expect(() => diceNumbersForSeat('3p', 3)).toThrow();
  });
});

describe('renderWindCompassSvg', () => {
  const base = {
    centerTitle: '4-PLAYER\nWIND COMPASS',
    centerSubtitle: 'Counter-clockwise play',
    diceHint: '2-Dice Wall Break',
    startBadge: 'start',
    discardEdgeHint: '← Place discards along this edge →',
  };
  const pillNumbers = (svg: string) => [...svg.matchAll(/font-weight="bold" text-anchor="middle" fill="#FFFFFF">(\d+)</g)].map((m) => Number(m[1]));
  /** Vertices of the mat = the `Q` control points of its rounded-polygon path. */
  const matVertices = (svg: string, kind: 'square' | 'triangle') => {
    const d = new RegExp(`<path d="([^"]+)"[^>]*class="mat mat-${kind}"`).exec(svg)?.[1] ?? '';
    return [...d.matchAll(/Q(-?[\d.]+) (-?[\d.]+) /g)].map((m) => [Number(m[1]), Number(m[2])] as [number, number]);
  };
  const seatRotations = (svg: string) =>
    Object.fromEntries(
      [...svg.matchAll(/<g class="seat-panel" data-seat="(\w+)" transform="translate\([^)]*\)(?: rotate\((-?[\d.]+)\))?">/g)].map((m) => [m[1], Number(m[2] ?? 0)]),
    );
  /** Screen angle of the first and last point of each counter-clockwise arrow path. */
  const arrowSweeps = (svg: string) =>
    [...svg.matchAll(/<path class="ccw-arrow" d="M(-?[\d.]+) (-?[\d.]+)[^"]*L(-?[\d.]+) (-?[\d.]+)"/g)].map((m) => {
      const a1 = (Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI;
      const a2 = (Math.atan2(Number(m[4]), Number(m[3])) * 180) / Math.PI;
      let sweep = a2 - a1;
      while (sweep > 0) sweep -= 360;
      while (sweep <= -360) sweep += 360;
      return sweep;
    });
  const seats4 = {
    east: { name: 'Восток', role: 'Дилер', positionHint: 'Внизу — это вы' },
    south: { name: 'Sud', positionHint: "À droite de l'Est" },
    west: { name: 'West', positionHint: 'Across' },
    north: { name: 'North', positionHint: 'Left of East' },
  };

  it('rotates every seat panel so its text baseline faces outward toward the player', () => {
    expect(SEAT_ANGLES['4p'].map(seatPanelRotation)).toEqual([0, -90, 180, 90]);
    expect(SEAT_ANGLES['3p'].map(seatPanelRotation)).toEqual([0, -120, 120]);
    for (const mode of ['4p', '3p'] as const) {
      for (const a of SEAT_ANGLES[mode]) {
        const r = (seatPanelRotation(a) * Math.PI) / 180;
        // Local +y after SVG rotate(r) = (-sin r, cos r) must point along the seat direction.
        expect(-Math.sin(r)).toBeCloseTo(Math.cos((a * Math.PI) / 180), 9);
        expect(Math.cos(r)).toBeCloseTo(Math.sin((a * Math.PI) / 180), 9);
      }
    }
  });

  it('renders the 4P compass as a SQUARE mat with all seats, dice pills and arrows', () => {
    const svg = renderWindCompassSvg(faces, { ...base, mode: '4p', seats: seats4 });
    assertWellFormedSvg(svg);
    for (const l of ['4-PLAYER', 'WIND COMPASS', 'Counter-clockwise play', '2-Dice Wall Break', 'start', 'Восток', 'Дилер', 'À droite de l&apos;Est', 'Left of East'])
      expect(svg).toContain(l);
    expect(pillNumbers(svg).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(svg).toContain('stroke-dasharray="6 5"'); // dashed (1) start pill
    // Square, axis-aligned, centered.
    const v = matVertices(svg, 'square');
    expect(v).toHaveLength(4);
    const xs = [...new Set(v.map((p) => Math.abs(p[0])))];
    const ys = [...new Set(v.map((p) => Math.abs(p[1])))];
    expect(xs).toHaveLength(1);
    expect(ys).toEqual(xs);
    expect(svg).not.toMatch(/<circle[^>]* r="(?:[3-9]\d|\d{3,})(?:\.\d+)?"/); // no big circles anywhere
    expect(seatRotations(svg)).toEqual({ east: 0, south: -90, west: 180, north: 90 });
    // 4 counter-clockwise arrows: Bottom -> Right -> Top -> Left -> Bottom.
    const sweeps = arrowSweeps(svg);
    expect(sweeps).toHaveLength(4);
    for (const sw of sweeps) expect(sw).toBeLessThan(0);
    expect((svg.match(/class="discard-guide"/g) ?? []).length).toBe(4);
    expect((svg.match(/Place discards along this edge/g) ?? []).length).toBe(4);
    for (const t of ['1z', '2z', '3z', '4z'] as const) expect(svg).toContain(faces[t]);
  });

  it('renders the 3P compass as an EQUILATERAL TRIANGLE with a flat East base', () => {
    for (const faceSeats of [false, true]) {
      const svg = renderWindCompassSvg(faces, {
        ...base,
        centerTitle: '3-PLAYER\nWIND COMPASS',
        mode: '3p',
        faceSeats,
        seats: {
          east: { name: 'East', role: 'Dealer', positionHint: 'Bottom' },
          south: { name: 'South', positionHint: 'Upper right' },
          west: { name: 'West', positionHint: 'Upper left' },
        },
      });
      assertWellFormedSvg(svg);
      expect(pillNumbers(svg).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(svg).not.toContain(faces['4z']);
      const v = matVertices(svg, 'triangle');
      expect(v).toHaveLength(3);
      const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const [p0, p1, p2] = v as [[number, number], [number, number], [number, number]];
      const sides = [dist(p0, p1), dist(p1, p2), dist(p2, p0)];
      for (const sd of sides) expect(sd / sides[0]!).toBeCloseTo(1, 3);
      // Flat horizontal base at the bottom, apex straight up at 12 o'clock.
      const bottom = v.filter((p) => p[1] > 0);
      expect(bottom).toHaveLength(2);
      expect(bottom[0]![1]).toBeCloseTo(bottom[1]![1], 1);
      const apex = v.find((p) => p[1] < 0)!;
      expect(apex[0]).toBeCloseTo(0, 1);
      expect(seatRotations(svg)).toEqual({ east: 0, south: -120, west: 120 });
      const sweeps = arrowSweeps(svg);
      expect(sweeps).toHaveLength(3);
      for (const sw of sweeps) expect(sw).toBeLessThan(0); // East -> South -> West -> East
      expect((svg.match(/class="discard-guide"/g) ?? []).length).toBe(3);
    }
  });

  it('fits long Russian / French strings and draws tile slots without a discard hint', () => {
    const long = 'Самое длинное название места за столом для проверки';
    const svg = renderWindCompassSvg(faces, {
      ...base,
      discardEdgeHint: undefined,
      mode: '4p',
      seats: { ...seats4, west: { name: long, role: long, positionHint: `${long} ${long}` } },
    });
    assertWellFormedSvg(svg);
    expect(svg).toContain(long);
    expect(svg).not.toContain('Place discards');
  });

  it('requires all seats for 4P', () => {
    expect(() =>
      renderWindCompassSvg(faces, { ...base, mode: '4p', seats: { east: { name: 'E', positionHint: '' }, south: { name: 'S', positionHint: '' }, west: { name: 'W', positionHint: '' } } } as never),
    ).toThrow(/north/);
  });
});

describe('renderDealerRotationSvg', () => {
  it('renders 4P and 3P rotations with captions', () => {
    const four = renderDealerRotationSvg(faces, {
      mode: '4p',
      title: 'Rotation',
      caption: 'Le donneur passe à droite',
      windNames: { east: 'Est', south: 'Sud', west: 'Ouest', north: 'Nord' },
      dealerBadge: 'D',
    });
    assertWellFormedSvg(four);
    for (const l of ['Rotation', 'Le donneur', 'Nord', '>D<']) expect(four).toContain(l);
    expect(four).toContain(faces['4z']);
    const three = renderDealerRotationSvg(faces, { mode: '3p', caption: 'E → S → W → E' });
    assertWellFormedSvg(three);
    expect(three).not.toContain(faces['4z']);
  });
});

describe('markerIconSvg (rectangular)', () => {
  it('renders a rectangular plaque with 東 and no circle body', () => {
    const svg = markerIconSvg('Round marker');
    expect(svg).toContain('>東<');
    // Should use rect elements, not a circle as the main body
    // (circles are allowed for shadows/pips but no large r circle)
    const bigCircles = [...svg.matchAll(/<circle[^>]* r="([^"]+)"/g)]
      .map(m => Number(m[1]))
      .filter(r => r > 15);
    expect(bigCircles).toHaveLength(0);
    // Must be valid SVG
    expect(svg.startsWith('<svg')).toBe(true);
  });
});

describe('renderTableSetupSvg', () => {
  const baseLabels = { title: 'Table Setup', pileLabel: 'Mix', seat0: 'Bottom', seat1: 'Right', seat2: 'Top', seat3: 'Left' };

  it('pile mode: valid SVG with no NaN/undefined', () => {
    const svg = renderTableSetupSvg(faces, { mode: 'pile', labels: baseLabels, handCount: 4, seatLabels: ['Bottom', 'Right', 'Top', 'Left'] });
    assertWellFormedSvg(svg);
  });

  it('pile mode with open hands', () => {
    const svg = renderTableSetupSvg(faces, {
      mode: 'pile', labels: baseLabels, handCount: 4,
      openHands: [['1m', '2m', '3m', '4m'], ['5p', '6p', '7p', '8p'], [], []],
      bottomHand: ['1z', '2z', '3z', '4z'],
    });
    assertWellFormedSvg(svg);
  });

  it('first_turn mode: valid SVG', () => {
    const svg = renderTableSetupSvg(faces, {
      mode: 'first_turn',
      labels: { ...baseLabels, step1Title: 'Before', step2Title: 'After', drawLabel: 'Draw!', discardLabel: 'Discard' },
    });
    assertWellFormedSvg(svg);
  });

  it('called_meld mode: valid SVG', () => {
    const svg = renderTableSetupSvg(faces, {
      mode: 'called_meld',
      labels: { ...baseLabels, cornerLabel: 'Pon!', arrowLabel: 'called', calloutText: 'Pon from right!' },
      callKind: 'pon',
      callerFrom: 'right',
      meldTiles: ['7z', '7z', '7z'],
      seatLabels: ['You', 'Right', 'Across', 'Left'],
    });
    assertWellFormedSvg(svg);
  });

  it('full_wall mode: valid SVG with dora indicator', () => {
    const svg = renderTableSetupSvg(faces, {
      mode: 'full_wall',
      labels: {
        ...baseLabels,
        wallLabel: 'Wall', deadWallLabel: 'Dead Wall', compassLabel: 'Compass',
        discardsLabel: 'Discards', handsLabel: 'Hands',
      },
      doraIndicator: '3p',
      seatLabels: ['East', 'South', 'West', 'North'],
    });
    assertWellFormedSvg(svg);
  });
});

describe('renderWallBuildSequenceSvg', () => {
  it('renders a 2×2 panel strip with no NaN/undefined', () => {
    const svg = renderWallBuildSequenceSvg(faces, {
      labels: {
        title: 'Build the Wall',
        step1Title: 'Wash', step1Caption: 'Mix all tiles face-up.',
        step2Title: 'Stack', step2Caption: 'Build four walls of 17 stacks.',
        step3Title: 'Dice', step3Caption: 'Roll both dice and count seats.',
        step4Title: 'Break', step4Caption: 'Open the wall at the counted stack.',
        deadWallLabel: 'Dead Wall',
        drawArrowLabel: 'Draw →',
      },
      doraIndicator: '5m',
    });
    assertWellFormedSvg(svg);
  });
});

describe('browser portability', () => {
  const NODE_MODULES = ['fs', 'path', 'os', 'url', 'crypto', 'child_process', 'buffer', 'process', 'stream', 'util', 'module', 'worker_threads', 'http', 'https', 'net', 'zlib', 'events'];

  function tsFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') ? [p] : [];
    });
  }

  const files = [...tsFiles(join(ROOT, 'src/tiles')), ...tsFiles(join(ROOT, 'src/svg'))];

  it('finds the portable modules', () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  for (const file of files) {
    it(`${file.slice(ROOT.length + 1)} has zero Node-only imports`, () => {
      const src = readFileSync(file, 'utf8');
      const specifiers = [
        ...src.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]/g),
        ...src.matchAll(/import\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
        ...src.matchAll(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/g),
        ...src.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm),
      ].map((m) => m[1] ?? '');
      for (const spec of specifiers) {
        expect(spec.startsWith('node:'), spec).toBe(false);
        expect(NODE_MODULES.includes(spec.split('/')[0] ?? ''), spec).toBe(false);
        expect(spec.includes('playwright'), spec).toBe(false);
        // Only relative imports are allowed inside the portable core.
        expect(spec.startsWith('.'), spec).toBe(true);
      }
      expect(src).not.toMatch(/\bprocess\.|\bBuffer\b|__dirname|__filename|\brequire\(/);
    });
  }
});
