/**
 * Exact, watertight binary STL & OpenSCAD generator for the 4P Square & 3P Triangle
 * Mahjong tabletop Wind Compass bases — sized for the Bambu Lab A1 Mini (180 × 180 mm)
 * with ZERO stair-step pixelation (100% exact polygonal ear-clipping triangulation!).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Vec2 = [number, number];
type Vec3 = [number, number, number];
type Tri3 = [Vec3, Vec3, Vec3];

// ---------------------------------------------------------------------------
// Exact 2D geometry & polygon-with-holes ear-clipping triangulation
// ---------------------------------------------------------------------------

const EPS = 1e-9;
const VERT_EPS = 1e-7;

function cross2(a: Vec2, b: Vec2, c: Vec2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function signedArea2D(poly: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function ensureCCW(poly: Vec2[]): Vec2[] {
  return signedArea2D(poly) >= 0 ? [...poly] : [...poly].reverse();
}

function ensureCW(poly: Vec2[]): Vec2[] {
  return signedArea2D(poly) <= 0 ? [...poly] : [...poly].reverse();
}

function pointInTri2D(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const c1 = cross2(a, b, p);
  const c2 = cross2(b, c, p);
  const c3 = cross2(c, a, p);
  return c1 >= -EPS && c2 >= -EPS && c3 >= -EPS;
}

function eq2(a: Vec2, b: Vec2): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < VERT_EPS;
}

function pointOnSegment(p: Vec2, a: Vec2, b: Vec2): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < VERT_EPS) return eq2(p, a);
  if (Math.abs(cross2(a, b, p)) > 1e-7 * len) return false;
  const dot = (a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1]);
  return dot <= 1e-7;
}

/**
 * True if open segment (a, b) crosses or touches closed segment [c, d] at any interior point,
 * or if an endpoint of one lies strictly inside the other.
 */
function openSegBlocksEdge(a: Vec2, b: Vec2, c: Vec2, d: Vec2, allowTwinDir: boolean): boolean {
  if (eq2(a, c) && eq2(b, d)) return true;
  if (eq2(a, d) && eq2(b, c)) return !allowTwinDir;

  if (!eq2(c, a) && !eq2(c, b) && pointOnSegment(c, a, b)) return true;
  if (!eq2(d, a) && !eq2(d, b) && pointOnSegment(d, a, b)) return true;
  if (!eq2(a, c) && !eq2(a, d) && pointOnSegment(a, c, d)) return true;
  if (!eq2(b, c) && !eq2(b, d) && pointOnSegment(b, c, d)) return true;

  if (eq2(a, c) || eq2(a, d) || eq2(b, c) || eq2(b, d)) return false;

  const o1 = cross2(a, b, c);
  const o2 = cross2(a, b, d);
  const o3 = cross2(c, d, a);
  const o4 = cross2(c, d, b);
  return (
    ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
    ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))
  );
}

/**
 * True if ray `cur -> target` lies strictly inside the local interior cone of the directed
 * boundary `prev -> cur -> next` (interior is always to the LEFT of directed edges, for both
 * CCW outer rings and CW holes).
 */
function inLocalInteriorCone(prev: Vec2, cur: Vec2, next: Vec2, target: Vec2): boolean {
  const turn = cross2(prev, cur, next);
  if (turn > EPS) {
    return cross2(prev, cur, target) > EPS && cross2(cur, next, target) > EPS;
  }
  if (turn < -EPS) {
    return !(cross2(cur, next, target) <= EPS && cross2(prev, cur, target) <= EPS);
  }
  // Collinear vertex: distinguish 180-deg straight edge vs 360-deg zero-width bridge spike.
  const dot = (prev[0] - cur[0]) * (next[0] - cur[0]) + (prev[1] - cur[1]) * (next[1] - cur[1]);
  if (dot < 0) {
    // Straight edge (180 deg): interior is strictly left of prev -> cur
    return cross2(prev, cur, target) > EPS;
  }
  // 360-deg bridge spike (prev and next in same direction): interior is everything except that ray
  const onRay = Math.abs(cross2(cur, prev, target)) <= EPS &&
    (prev[0] - cur[0]) * (target[0] - cur[0]) + (prev[1] - cur[1]) * (target[1] - cur[1]) >= 0;
  return !onRay;
}

/**
 * Connects disjoint CW holes into a CCW outer boundary using globally shortest exact
 * visibility bridges (free of horizontal-ray grazing bugs and T-junctions).
 */
function bridgeHoles(outerCCW: Vec2[], holesCW: Vec2[][]): Vec2[] {
  let ring: Vec2[] = outerCCW.map((p) => [p[0], p[1]]);
  const remaining: Vec2[][] = holesCW.map((h) => h.map((p) => [p[0], p[1]]));

  while (remaining.length > 0) {
    let bestDist2 = Infinity;
    let bestH = -1;
    let bestM = -1;
    let bestP = -1;

    // Collect all current boundary edges (ring + all unbridged holes)
    const allEdges: [Vec2, Vec2][] = [];
    for (let i = 0; i < ring.length; i++) {
      allEdges.push([ring[i]!, ring[(i + 1) % ring.length]!]);
    }
    for (const h of remaining) {
      for (let i = 0; i < h.length; i++) {
        allEdges.push([h[i]!, h[(i + 1) % h.length]!]);
      }
    }

    for (let hIdx = 0; hIdx < remaining.length; hIdx++) {
      const hole = remaining[hIdx]!;
      const hn = hole.length;
      for (let mIdx = 0; mIdx < hn; mIdx++) {
        const mPrev = hole[(mIdx - 1 + hn) % hn]!;
        const M = hole[mIdx]!;
        const mNext = hole[(mIdx + 1) % hn]!;

        for (let pIdx = 0; pIdx < ring.length; pIdx++) {
          const pPrev = ring[(pIdx - 1 + ring.length) % ring.length]!;
          const P = ring[pIdx]!;
          const pNext = ring[(pIdx + 1) % ring.length]!;

          const dx = P[0] - M[0];
          const dy = P[1] - M[1];
          const d2 = dx * dx + dy * dy;
          if (d2 >= bestDist2 || d2 < VERT_EPS * VERT_EPS) continue;

          if (!inLocalInteriorCone(mPrev, M, mNext, P)) continue;
          if (!inLocalInteriorCone(pPrev, P, pNext, M)) continue;

          let blocked = false;
          for (const [e1, e2] of allEdges) {
            if (openSegBlocksEdge(M, P, e1, e2, false)) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            bestDist2 = d2;
            bestH = hIdx;
            bestM = mIdx;
            bestP = pIdx;
          }
        }
      }
    }

    if (bestH === -1) {
      throw new Error(`Failed to find valid visibility bridge for ${remaining.length} remaining hole(s)`);
    }

    const hole = remaining[bestH]!;
    const M = hole[bestM]!;
    const P = ring[bestP]!;
    const rotatedHole: Vec2[] = [];
    for (let k = 0; k < hole.length; k++) {
      rotatedHole.push(hole[(bestM + k) % hole.length]!);
    }
    ring = [
      ...ring.slice(0, bestP + 1),
      ...rotatedHole,
      M,
      P,
      ...ring.slice(bestP + 1),
    ];
    remaining.splice(bestH, 1);
  }

  return ring;
}

/**
 * Conformal ear-clipping triangulation for a CCW weakly-simple polygon (supports zero-width
 * bridges from hole splicing with zero T-junctions and zero overlapping triangles).
 */
function earClipCCW(poly: Vec2[]): [Vec2, Vec2, Vec2][] {
  const pts: Vec2[] = poly.map((p) => [p[0], p[1]]);
  const out: [Vec2, Vec2, Vec2][] = [];

  // Collapse only exact consecutive duplicates and back-and-forth zero-width bridge spikes.
  // Never removes a collinear vertex along a real boundary edge (which would create a T-junction).
  const collapseSpikes = (): boolean => {
    let changed = false;
    let loop = true;
    while (loop && pts.length >= 3) {
      loop = false;
      for (let i = 0; i < pts.length; i++) {
        const n = pts.length;
        const prev = pts[(i - 1 + n) % n]!;
        const cur = pts[i]!;
        const next = pts[(i + 1) % n]!;
        if (eq2(cur, next)) {
          pts.splice(i, 1);
          changed = true;
          loop = true;
          break;
        }
        if (eq2(prev, next)) {
          // ... prev -> cur -> prev ... : both bridge edges cancel out
          pts.splice(i, 1);
          changed = true;
          loop = true;
          break;
        }
      }
    }
    return changed;
  };

  let guard = pts.length * pts.length + 200;
  collapseSpikes();

  while (pts.length > 3 && guard-- > 0) {
    const n = pts.length;
    let bestIdx = -1;
    let bestScore = -1;

    for (let i = 0; i < n; i++) {
      const iPrev = (i - 1 + n) % n;
      const iNext = (i + 1) % n;
      const a = pts[iPrev]!;
      const b = pts[i]!;
      const c = pts[iNext]!;
      const area2 = cross2(a, b, c);
      if (area2 <= EPS) continue;

      const prevA = pts[(iPrev - 1 + n) % n]!;
      const nextC = pts[(iNext + 1) % n]!;
      if (!eq2(prevA, c) && !inLocalInteriorCone(prevA, a, b, c)) continue;
      if (!eq2(nextC, a) && !inLocalInteriorCone(b, c, nextC, a)) continue;

      let invalid = false;
      for (let j = 0; j < n; j++) {
        if (j === iPrev || j === i || j === iNext) continue;
        const p = pts[j]!;
        if (eq2(p, b)) {
          // Another bridge occurrence of `b`: verify neither incident edge enters interior of (a, b, c)
          const q1 = pts[(j - 1 + n) % n]!;
          const q2 = pts[(j + 1) % n]!;
          if (
            (cross2(b, c, q1) > EPS && cross2(b, q1, a) > EPS) ||
            (cross2(b, c, q2) > EPS && cross2(b, q2, a) > EPS)
          ) {
            invalid = true;
            break;
          }
          continue;
        }
        if (eq2(p, a) || eq2(p, c)) continue;
        if (pointInTri2D(p, a, b, c)) {
          invalid = true;
          break;
        }
      }
      if (invalid) continue;

      // Ensure diagonal (a, c) does not cross any boundary edge
      for (let j = 0; j < n; j++) {
        const e1 = pts[j]!;
        const e2 = pts[(j + 1) % n]!;
        if (openSegBlocksEdge(a, c, e1, e2, true)) {
          invalid = true;
          break;
        }
      }
      if (invalid) continue;

      // Prefer well-shaped (non-sliver) triangles
      const perim =
        Math.hypot(b[0] - a[0], b[1] - a[1]) +
        Math.hypot(c[0] - b[0], c[1] - b[1]) +
        Math.hypot(a[0] - c[0], a[1] - c[1]);
      const score = area2 / (perim * perim);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) {
      if (!collapseSpikes()) {
        throw new Error(`Ear-clipping stuck with ${pts.length} vertices remaining`);
      }
      continue;
    }

    const iPrev = (bestIdx - 1 + n) % n;
    const iNext = (bestIdx + 1) % n;
    out.push([pts[iPrev]!, pts[bestIdx]!, pts[iNext]!]);
    pts.splice(bestIdx, 1);
    collapseSpikes();
  }

  if (pts.length === 3) {
    const area2 = cross2(pts[0]!, pts[1]!, pts[2]!);
    if (area2 > EPS) {
      out.push([pts[0]!, pts[1]!, pts[2]!]);
    }
  }
  return out;
}

/**
 * Builds a 100% exact, watertight, razor-sharp closed 3D mesh from a CCW outer polygon
 * (`zBot .. zTop`) with disjoint recessed CCW pocket polygons (`pocket.z .. zTop`).
 */
function buildExactPocketedSlab(
  outerCCW: Vec2[],
  zBot: number,
  zTop: number,
  pockets: Array<{ polyCCW: Vec2[]; floorZ: number }>,
): Tri3[] {
  const tris: Tri3[] = [];
  const outer = ensureCCW(outerCCW);

  // 1. Bottom face (z = zBot, normal -Z -> reverse winding)
  for (const [a, b, c] of earClipCCW(outer)) {
    tris.push([[c[0], c[1], zBot], [b[0], b[1], zBot], [a[0], a[1], zBot]]);
  }

  // 2. Outer perimeter vertical walls (outward normal)
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i]!;
    const b = outer[(i + 1) % outer.length]!;
    const ab: Vec3 = [a[0], a[1], zBot];
    const bb: Vec3 = [b[0], b[1], zBot];
    const bt: Vec3 = [b[0], b[1], zTop];
    const at: Vec3 = [a[0], a[1], zTop];
    tris.push([ab, bb, bt], [ab, bt, at]);
  }

  // 3. Top deck (z = zTop, outer minus all pocket holes, normal +Z)
  const holesCW = pockets.map((p) => ensureCW(p.polyCCW));
  const bridged = bridgeHoles(outer, holesCW);
  const topTris = earClipCCW(bridged);
  const expectedTopArea =
    signedArea2D(outer) - pockets.reduce((acc, p) => acc + signedArea2D(ensureCCW(p.polyCCW)), 0);
  const actualTopArea = topTris.reduce((acc, [a, b, c]) => acc + cross2(a, b, c) / 2, 0);
  if (Math.abs(actualTopArea - expectedTopArea) > 1e-4) {
    throw new Error(
      `Top deck triangulation area mismatch: expected ${expectedTopArea.toFixed(4)}, got ${actualTopArea.toFixed(4)}`,
    );
  }
  for (const [a, b, c] of topTris) {
    tris.push([[a[0], a[1], zTop], [b[0], b[1], zTop], [c[0], c[1], zTop]]);
  }

  // 4. Each pocket: recessed floor (normal +Z) + inward-facing vertical walls
  for (const p of pockets) {
    const poly = ensureCCW(p.polyCCW);
    const fz = p.floorZ;
    for (const [a, b, c] of earClipCCW(poly)) {
      tris.push([[a[0], a[1], fz], [b[0], b[1], fz], [c[0], c[1], fz]]);
    }
    // Pocket walls face INWARD into the pocket (CW traversal around pocket perimeter)
    const cw = ensureCW(poly);
    for (let i = 0; i < cw.length; i++) {
      const a = cw[i]!;
      const b = cw[(i + 1) % cw.length]!;
      const ab: Vec3 = [a[0], a[1], fz];
      const bb: Vec3 = [b[0], b[1], fz];
      const bt: Vec3 = [b[0], b[1], zTop];
      const at: Vec3 = [a[0], a[1], zTop];
      tris.push([ab, bb, bt], [ab, bt, at]);
    }
  }

  return tris;
}

// ---------------------------------------------------------------------------
// Shape helpers
// ---------------------------------------------------------------------------

function rectPoly(cx: number, cy: number, w: number, h: number): Vec2[] {
  const hw = w / 2;
  const hh = h / 2;
  return [
    [cx - hw, cy - hh],
    [cx + hw, cy - hh],
    [cx + hw, cy + hh],
    [cx - hw, cy + hh],
  ];
}

function chamferedSquare(half: number, ch: number): Vec2[] {
  return [
    [-half + ch, -half],
    [half - ch, -half],
    [half, -half + ch],
    [half, half - ch],
    [half - ch, half],
    [-half + ch, half],
    [-half, half - ch],
    [-half, -half + ch],
  ];
}

function equilateralTriangle(side: number): [Vec2, Vec2, Vec2] {
  const h = (side * Math.sqrt(3)) / 2;
  const y0 = -h / 3;
  return [
    [-side / 2, y0],
    [side / 2, y0],
    [0, y0 + h],
  ];
}

function truncateTriangle(verts: [Vec2, Vec2, Vec2], cut: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < 3; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % 3]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t0 = cut / len;
    const t1 = 1 - cut / len;
    out.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
    out.push([a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]);
  }
  return out;
}

function insetEquilateral(verts: [Vec2, Vec2, Vec2], d: number): [Vec2, Vec2, Vec2] {
  const centroid: Vec2 = [
    (verts[0][0] + verts[1][0] + verts[2][0]) / 3,
    (verts[0][1] + verts[1][1] + verts[2][1]) / 3,
  ];
  const side = Math.hypot(verts[1][0] - verts[0][0], verts[1][1] - verts[0][1]);
  const inradius = (side * Math.sqrt(3)) / 6;
  const scale = (inradius - d) / inradius;
  const res: Vec2[] = verts.map(
    (v) => [centroid[0] + (v[0] - centroid[0]) * scale, centroid[1] + (v[1] - centroid[1]) * scale] as Vec2,
  );
  return [res[0]!, res[1]!, res[2]!];
}

/** Rectangle aligned to edge a->b: centered `along` mm from the edge midpoint, `inset` mm inward. */
function slotOnEdge(a: Vec2, b: Vec2, len: number, wid: number, inset: number, along = 0): Vec2[] {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const el = Math.hypot(ex, ey);
  const ux = ex / el;
  const uy = ey / el;
  const nx = -uy;
  const ny = ux;
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const cx = mx + nx * inset + ux * along;
  const cy = my + ny * inset + uy * along;
  const hl = len / 2;
  const hw = wid / 2;
  return ensureCCW([
    [cx - ux * hl - nx * hw, cy - uy * hl - ny * hw],
    [cx + ux * hl - nx * hw, cy + uy * hl - ny * hw],
    [cx + ux * hl + nx * hw, cy + uy * hl + ny * hw],
    [cx - ux * hl + nx * hw, cy - uy * hl + ny * hw],
  ]);
}

// ---------------------------------------------------------------------------
// Shared dimensions (mm) — the STL, the OpenSCAD files and the README all read these
// ---------------------------------------------------------------------------

const H = 8.0;
const PAPER_DEPTH = 0.8;
const WALL_OUT = 3.5; // min wall between a pocket and the outer edge
const WALL_IN = 3.0; // min wall between two pockets
const RIICHI = { len: 70, wid: 9.5, depth: 3.0 };
/** One pocket holds TWO dice side by side (dice up to ~10.5 mm, ≈0.75 mm play each way). */
const DICE = { len: 22, wid: 12, depth: 5.0 };
/** Every edge pocket row is centered at this depth from the outer edge (dice row = widest). */
const ROW = WALL_OUT + DICE.wid / 2; // 9.5
/** Along-edge offset of a dice pocket from the edge midpoint (sits right beside the Riichi slot). */
const DICE_ALONG = RIICHI.len / 2 + WALL_IN + DICE.len / 2; // 49
/** Paper pocket edge depth from the outer edge. */
const PAPER_INSET = WALL_OUT + DICE.wid + WALL_IN; // 18.5

const SQ = { size: 154, chamfer: 4 };
const SQ_ROW = SQ.size / 2 - ROW; // 67.5 (pocket row center from the origin)
const SQ_PAPER = SQ.size - 2 * PAPER_INSET; // 117
const SQ_CUTOUT = 116;

const TRI = { side: 182, tipCut: 13 };
const TRI_INRADIUS = (TRI.side * Math.sqrt(3)) / 6;
const TRI_PAPER = TRI.side * ((TRI_INRADIUS - PAPER_INSET) / TRI_INRADIUS); // ≈117.9
const TRI_CUTOUT = 114;

/** Throws if any two pockets are closer than WALL_IN, or a pocket is closer than WALL_OUT to the rim. */
function assertClearances(name: string, outer: Vec2[], pockets: Array<{ label: string; poly: Vec2[] }>): string[] {
  const distPtSeg = (p: Vec2, a: Vec2, b: Vec2): number => {
    const vx = b[0] - a[0], vy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
  };
  const polyDist = (A: Vec2[], B: Vec2[]): number => {
    let d = Infinity;
    for (let i = 0; i < A.length; i++) {
      for (let j = 0; j < B.length; j++) {
        d = Math.min(d, distPtSeg(A[i]!, B[j]!, B[(j + 1) % B.length]!), distPtSeg(B[j]!, A[i]!, A[(i + 1) % A.length]!));
      }
    }
    return d;
  };
  const inside = (p: Vec2, poly: Vec2[]): boolean => poly.every((a, i) => cross2(a, poly[(i + 1) % poly.length]!, p) > 0);
  const report: string[] = [];
  for (const p of pockets) {
    if (!p.poly.every((v) => inside(v, ensureCCW(outer)))) throw new Error(`${name}: ${p.label} leaves the outer outline`);
    const d = polyDist(outer, p.poly);
    report.push(`rim<->${p.label} ${d.toFixed(2)}`);
    if (d < WALL_OUT - 1e-6) throw new Error(`${name}: ${p.label} is ${d.toFixed(2)} mm from the rim (< ${WALL_OUT})`);
  }
  for (let i = 0; i < pockets.length; i++) {
    for (let j = i + 1; j < pockets.length; j++) {
      const a = pockets[i]!, b = pockets[j]!;
      const d = polyDist(a.poly, b.poly);
      if (d < WALL_IN - 1e-6) throw new Error(`${name}: ${a.label} and ${b.label} are only ${d.toFixed(2)} mm apart (< ${WALL_IN})`);
      if (d < 6) report.push(`${a.label}<->${b.label} ${d.toFixed(2)}`);
    }
  }
  return report;
}

// ---------------------------------------------------------------------------
// 4P Square & 3P Triangle Builders (Bambu Lab A1 Mini 180×180 mm ready!)
// ---------------------------------------------------------------------------

function build4PSquare(): Tri3[] {
  // 154 × 154 × 8 mm square (4 mm chamfers) | 117 × 117 × 0.8 mm paper recess
  // 4× 70×9.5×3 mm Riichi slots on the ±67.5 mm rows | 2× 22×12×5 mm two-dice pockets beside the bottom slot
  const outer = chamferedSquare(SQ.size / 2, SQ.chamfer);
  const pockets = [
    { label: 'paper', poly: rectPoly(0, 0, SQ_PAPER, SQ_PAPER), floorZ: H - PAPER_DEPTH },
    { label: 'riichi-N', poly: rectPoly(0, SQ_ROW, RIICHI.len, RIICHI.wid), floorZ: H - RIICHI.depth },
    { label: 'riichi-S', poly: rectPoly(0, -SQ_ROW, RIICHI.len, RIICHI.wid), floorZ: H - RIICHI.depth },
    { label: 'riichi-E', poly: rectPoly(SQ_ROW, 0, RIICHI.wid, RIICHI.len), floorZ: H - RIICHI.depth },
    { label: 'riichi-W', poly: rectPoly(-SQ_ROW, 0, RIICHI.wid, RIICHI.len), floorZ: H - RIICHI.depth },
    { label: 'dice-L', poly: rectPoly(-DICE_ALONG, -SQ_ROW, DICE.len, DICE.wid), floorZ: H - DICE.depth },
    { label: 'dice-R', poly: rectPoly(DICE_ALONG, -SQ_ROW, DICE.len, DICE.wid), floorZ: H - DICE.depth },
  ];
  console.log(`4P clearances (mm): ${assertClearances('4P', outer, pockets).join(', ')}`);
  return buildExactPocketedSlab(outer, 0.0, H, pockets.map((p) => ({ polyCCW: p.poly, floorZ: p.floorZ })));
}

function build3PTriangle(): Tri3[] {
  // 182 mm equilateral triangle, 13 mm tip truncation (169.0 × 146.4 × 8 mm)
  // 18.5 mm inset -> ≈117.9 mm paper triangle | 3× Riichi slots + 3× two-dice pockets in one 9.5 mm-deep row per edge
  const outerTri = equilateralTriangle(TRI.side);
  const outer = ensureCCW(truncateTriangle(outerTri, TRI.tipCut));
  const pockets: Array<{ label: string; poly: Vec2[]; floorZ: number }> = [
    { label: 'paper', poly: ensureCCW([...insetEquilateral(outerTri, PAPER_INSET)]), floorZ: H - PAPER_DEPTH },
  ];
  for (let i = 0; i < 3; i++) {
    const a = outerTri[i]!;
    const b = outerTri[(i + 1) % 3]!;
    pockets.push({ label: `riichi-${i}`, poly: slotOnEdge(a, b, RIICHI.len, RIICHI.wid, ROW), floorZ: H - RIICHI.depth });
    pockets.push({ label: `dice-${i}`, poly: slotOnEdge(a, b, DICE.len, DICE.wid, ROW, DICE_ALONG), floorZ: H - DICE.depth });
  }
  console.log(`3P clearances (mm): ${assertClearances('3P', outer, pockets).join(', ')}`);
  return buildExactPocketedSlab(outer, 0.0, H, pockets.map((p) => ({ polyCCW: p.poly, floorZ: p.floorZ })));
}

// ---------------------------------------------------------------------------
// Binary STL writer + OpenSCAD + README
// ---------------------------------------------------------------------------

function writeBinarySTL(tris: Tri3[], outPath: string, headerText: string): void {
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.write(headerText.slice(0, 80), 0, 'ascii');
  buf.writeUInt32LE(tris.length, 80);
  let off = 84;
  for (const [v0, v1, v2] of tris) {
    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    buf.writeFloatLE(nx, off); off += 4;
    buf.writeFloatLE(ny, off); off += 4;
    buf.writeFloatLE(nz, off); off += 4;
    for (const v of [v0, v1, v2]) {
      buf.writeFloatLE(v[0], off); off += 4;
      buf.writeFloatLE(v[1], off); off += 4;
      buf.writeFloatLE(v[2], off); off += 4;
    }
    buf.writeUInt16LE(0, off); off += 2;
  }
  writeFileSync(outPath, buf);
}

function generate4PScad(): string {
  return `// compass-4p-square.scad
// 4-player square compass base (mm) — sized for Bambu Lab A1 Mini (180x180mm bed)

outer_size    = ${SQ.size};
chamfer       = ${SQ.chamfer};
total_height  = ${H};

paper_size    = ${SQ_PAPER};
paper_depth   = ${PAPER_DEPTH};

riichi_len    = ${RIICHI.len};
riichi_wid    = ${RIICHI.wid};
riichi_depth  = ${RIICHI.depth};
riichi_offset = ${SQ_ROW};

dice_len      = ${DICE.len};  // holds TWO dice side by side
dice_wid      = ${DICE.wid};
dice_depth    = ${DICE.depth};
dice_along    = ${DICE_ALONG};  // offset from edge midpoint
dice_offset   = ${SQ_ROW};

difference() {
  linear_extrude(height = total_height)
    polygon([
      [-outer_size/2+chamfer, -outer_size/2],
      [ outer_size/2-chamfer, -outer_size/2],
      [ outer_size/2, -outer_size/2+chamfer],
      [ outer_size/2,  outer_size/2-chamfer],
      [ outer_size/2-chamfer,  outer_size/2],
      [-outer_size/2+chamfer,  outer_size/2],
      [-outer_size/2,  outer_size/2-chamfer],
      [-outer_size/2, -outer_size/2+chamfer]
    ]);

  translate([0, 0, total_height - paper_depth])
    linear_extrude(height = paper_depth + 1)
      square([paper_size, paper_size], center = true);

  translate([0, riichi_offset, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_len, riichi_wid], center = true);
  translate([0, -riichi_offset, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_len, riichi_wid], center = true);
  translate([riichi_offset, 0, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_wid, riichi_len], center = true);
  translate([-riichi_offset, 0, total_height - riichi_depth])
    linear_extrude(height = riichi_depth + 1)
      square([riichi_wid, riichi_len], center = true);

  translate([dice_along, -dice_offset, total_height - dice_depth])
    linear_extrude(height = dice_depth + 1)
      square([dice_len, dice_wid], center = true);
  translate([-dice_along, -dice_offset, total_height - dice_depth])
    linear_extrude(height = dice_depth + 1)
      square([dice_len, dice_wid], center = true);
}
`;
}

function generate3PScad(): string {
  const h = (TRI.side * Math.sqrt(3)) / 2;
  const centroidY = -h / 3;
  return `// compass-3p-triangle.scad
// 3-player truncated equilateral triangle compass base (mm) — sized for Bambu Lab A1 Mini (180x180mm bed)
// Outer footprint: ~169.0 x 146.4 mm | Inner paper triangle side = ${TRI_PAPER.toFixed(2)} mm (fits ${TRI_CUTOUT} mm cutout cleanly)

outer_side    = ${TRI.side};
tip_cut       = ${TRI.tipCut};
total_height  = ${H};
tri_height    = ${h.toFixed(4)};
centroid_y    = ${centroidY.toFixed(4)};

paper_inset   = ${PAPER_INSET};
paper_depth   = ${PAPER_DEPTH};

riichi_len    = ${RIICHI.len};
riichi_wid    = ${RIICHI.wid};
riichi_depth  = ${RIICHI.depth};
row_depth     = ${ROW};  // depth from outer edge

dice_len      = ${DICE.len};  // holds TWO dice side by side
dice_wid      = ${DICE.wid};
dice_depth    = ${DICE.depth};
dice_along    = ${DICE_ALONG};  // offset from edge midpoint

module eq_triangle(side) {
  h = side * sqrt(3) / 2;
  polygon([[-side/2,-h/3],[side/2,-h/3],[0,2*h/3]]);
}

module trunc_triangle(side, cut) {
  h = side * sqrt(3) / 2;
  polygon([
    [-side/2+cut, -h/3],
    [ side/2-cut, -h/3],
    [ side/2-cut*0.5, -h/3 + cut*sqrt(3)/2],
    [ cut*0.5, 2*h/3 - cut*sqrt(3)/2],
    [-cut*0.5, 2*h/3 - cut*sqrt(3)/2],
    [-side/2+cut*0.5, -h/3 + cut*sqrt(3)/2]
  ]);
}

module rect_on_edge(along, row_d, len, wid, ang) {
  rotate([0, 0, ang])
    translate([along, -row_d, 0])
      square([len, wid], center = true);
}

difference() {
  linear_extrude(height = total_height)
    trunc_triangle(outer_side, tip_cut);

  // Center paper triangle pocket
  translate([0, 0, total_height - paper_depth])
    linear_extrude(height = paper_depth + 1)
      offset(delta = -paper_inset)
        eq_triangle(outer_side);

  // 3 Riichi stick slots aligned parallel to all 3 outer edges
  for (ang = [0, 120, 240]) {
    rotate([0, 0, ang])
      translate([0, -row_depth, total_height - riichi_depth])
        linear_extrude(height = riichi_depth + 1)
          square([riichi_len, riichi_wid], center = true);
  }

  // 3 two-dice pockets beside each Riichi slot
  for (ang = [0, 120, 240]) {
    rotate([0, 0, ang])
      translate([dice_along, -row_depth, total_height - dice_depth])
        linear_extrude(height = dice_depth + 1)
          square([dice_len, dice_wid], center = true);
  }
}
`;
}

function generateReadme(): string {
  return `# Mahjong Compass 3D Models (Bambu Lab A1 Mini Ready)

Both bases are exact straight-edged polygonal STL meshes (zero stair-stepping!) sized to fit comfortably on a **Bambu Lab A1 Mini (180 × 180 mm)** build plate — keeping full-size Japanese Riichi stick slots and generous **two-dice pockets** outside the glued paper compass.

Generated files:
- \`compass-4p-square.stl\` & \`compass-4p-square.scad\`
- \`compass-3p-triangle.stl\` & \`compass-3p-triangle.scad\`

## 4P Square Base
- Outer size: **${SQ.size} × ${SQ.size} mm**, ${SQ.chamfer} mm corner chamfers (fits 180 × 180 mm bed with 26 mm spare)
- Total height: ${H} mm (flat bottom, zero supports)
- Paper pocket: **${SQ_PAPER} × ${SQ_PAPER} mm**, ${PAPER_DEPTH} mm deep (floor z = ${(H - PAPER_DEPTH).toFixed(1)} mm)
- Riichi slots: 4×, each **${RIICHI.len} × ${RIICHI.wid} × ${RIICHI.depth} mm** deep (floor z = ${(H - RIICHI.depth).toFixed(1)} mm), centered ${SQ_ROW.toFixed(1)} mm from origin
- Dice pockets: 2×, each **${DICE.len} × ${DICE.wid} × ${DICE.depth} mm** deep (floor z = ${(H - DICE.depth).toFixed(1)} mm) — **holds TWO standard dice side by side** (up to ~10.5 mm per die)
- Matching paper cutout (\`dist/compass-3d-cutout-{lang}.pdf\`): **${SQ_CUTOUT} × ${SQ_CUTOUT} mm** square

## 3P Triangle Base
- Outer shape: truncated equilateral triangle, side ${TRI.side} mm (height ${((TRI.side * Math.sqrt(3)) / 2).toFixed(1)} mm), ${TRI.tipCut} mm tip truncation (**169.0 × 146.4 mm** footprint — fits 180 × 180 mm bed cleanly!)
- Total height: ${H} mm (flat bottom, zero supports)
- Paper pocket: concentric equilateral triangle inset ${PAPER_INSET} mm from each edge (**${TRI_PAPER.toFixed(1)} mm** side), ${PAPER_DEPTH} mm deep (floor z = ${(H - PAPER_DEPTH).toFixed(1)} mm)
- Riichi slots: 3×, each **${RIICHI.len} × ${RIICHI.wid} × ${RIICHI.depth} mm** deep, aligned parallel to all 3 outer edges (${ROW.toFixed(1)} mm from edge midpoint)
- Dice pockets: 3×, each **${DICE.len} × ${DICE.wid} × ${DICE.depth} mm** deep beside each Riichi slot — **holds TWO standard dice side by side** (up to ~10.5 mm per die)
- Matching paper cutout (\`dist/compass-3d-cutout-{lang}.pdf\`): **${TRI_CUTOUT} mm** side equilateral triangle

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
- Measure the **50 mm scale bar** on \`dist/compass-3d-cutout-{lang}.pdf\` before cutting and gluing!
`;
}

function main(): void {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = dirname(__filename);
  const outDir = join(__dirname, '..', '..', 'models', '3d');
  mkdirSync(outDir, { recursive: true });

  const tris4 = build4PSquare();
  const tris3 = build3PTriangle();

  writeBinarySTL(tris4, join(outDir, 'compass-4p-square.stl'), 'Riichi Mahjong 4P Square Compass Base (154x154x8mm A1 Mini)');
  writeBinarySTL(tris3, join(outDir, 'compass-3p-triangle.stl'), 'Riichi Mahjong 3P Triangle Compass Base (169x146x8mm A1 Mini)');
  writeFileSync(join(outDir, 'compass-4p-square.scad'), generate4PScad());
  writeFileSync(join(outDir, 'compass-3p-triangle.scad'), generate3PScad());
  writeFileSync(join(outDir, 'README.md'), generateReadme());

  console.log(`Wrote 4P STL (exact mesh): ${tris4.length} triangles`);
  console.log(`Wrote 3P STL (exact mesh): ${tris3.length} triangles`);
}

main();
