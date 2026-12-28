/**
 * Manifold verification tests for 3D Compass STL files.
 *
 * Checks:
 *  1. Valid binary STL format & correct file size
 *  2. All triangles have non-zero area & normals match RHR
 *  3. Watertight closed manifold (every directed edge has exactly one twin)
 *  4. Bounding-box sanity checks
 *  5. Positive signed volume
 */

import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const MODELS_DIR = path.resolve(__dirname, '../models/3d');

// ---------------------------------------------------------------------------
// STL parser
// ---------------------------------------------------------------------------

interface ParsedSTL {
  triangleCount: number;
  triangles: Array<{
    normal: [number,number,number];
    v0: [number,number,number];
    v1: [number,number,number];
    v2: [number,number,number];
  }>;
}

function parseBinarySTL(buf: Buffer): ParsedSTL {
  // Header: 80 bytes, count: 4 bytes LE
  const count = buf.readUInt32LE(80);
  const expectedSize = 84 + 50 * count;
  if (buf.length !== expectedSize) {
    throw new Error(`STL file size mismatch: expected ${expectedSize}, got ${buf.length}`);
  }
  const triangles: ParsedSTL['triangles'] = [];
  let off = 84;
  for (let i = 0; i < count; i++) {
    const nx = buf.readFloatLE(off);     off += 4;
    const ny = buf.readFloatLE(off);     off += 4;
    const nz = buf.readFloatLE(off);     off += 4;
    const v0x = buf.readFloatLE(off);    off += 4;
    const v0y = buf.readFloatLE(off);    off += 4;
    const v0z = buf.readFloatLE(off);    off += 4;
    const v1x = buf.readFloatLE(off);    off += 4;
    const v1y = buf.readFloatLE(off);    off += 4;
    const v1z = buf.readFloatLE(off);    off += 4;
    const v2x = buf.readFloatLE(off);    off += 4;
    const v2y = buf.readFloatLE(off);    off += 4;
    const v2z = buf.readFloatLE(off);    off += 4;
    off += 2; // attribute
    triangles.push({
      normal: [nx,ny,nz],
      v0: [v0x,v0y,v0z],
      v1: [v1x,v1y,v1z],
      v2: [v2x,v2y,v2z],
    });
  }
  return { triangleCount: count, triangles };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

type V3 = [number,number,number];

function sub(a: V3, b: V3): V3 { return [a[0]-b[0],a[1]-b[1],a[2]-b[2]]; }
function cross(a: V3, b: V3): V3 {
  return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
function dot(a: V3, b: V3): number { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function len(v: V3): number { return Math.sqrt(dot(v,v)); }
function norm(v: V3): V3 { const l=len(v); return l<1e-15?[0,0,0]:[v[0]/l,v[1]/l,v[2]/l]; }

/** Signed volume of the mesh (sum over all triangles of signed tetrahedron volume) */
function signedVolume(tris: ParsedSTL['triangles']): number {
  let vol = 0;
  for (const t of tris) {
    // V = (v0 · (v1 × v2)) / 6
    const c = cross(t.v1, t.v2);
    vol += dot(t.v0, c);
  }
  return vol / 6;
}

/** Vertex key with rounding to avoid float precision issues */
function vkey(v: V3, prec = 100): string {
  return `${Math.round(v[0]*prec)},${Math.round(v[1]*prec)},${Math.round(v[2]*prec)}`;
}

/** Edge key */
function ekey(a: V3, b: V3): string {
  return `${vkey(a)}->${vkey(b)}`;
}

// ---------------------------------------------------------------------------
// Manifold verifier
// ---------------------------------------------------------------------------

interface ManifoldResult {
  triangleCount: number;
  nonZeroArea: boolean;
  normalsCorrect: boolean;
  watertight: boolean;
  boundaryEdgeCount: number;
  nonManifoldEdgeCount: number;
  topDeckOverlapCount: number;
  bbox: { min: V3; max: V3 };
  volume: number;
  volumePositive: boolean;
}

type V2 = [number, number];

function cross2(a: V2, b: V2, c: V2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function pointStrictlyInTri2D(p: V2, t: [V2, V2, V2]): boolean {
  const c1 = cross2(t[0], t[1], p);
  const c2 = cross2(t[1], t[2], p);
  const c3 = cross2(t[2], t[0], p);
  return c1 > 1e-4 && c2 > 1e-4 && c3 > 1e-4;
}

function segsStrictlyCross(a: V2, b: V2, c: V2, d: V2): boolean {
  const o1 = cross2(a, b, c);
  const o2 = cross2(a, b, d);
  const o3 = cross2(c, d, a);
  const o4 = cross2(c, d, b);
  return ((o1 > 1e-4 && o2 < -1e-4) || (o1 < -1e-4 && o2 > 1e-4)) &&
         ((o3 > 1e-4 && o4 < -1e-4) || (o3 < -1e-4 && o4 > 1e-4));
}

function tris2DOverlap(t1: [V2, V2, V2], t2: [V2, V2, V2]): boolean {
  // Check centroids and vertices strictly inside the other triangle, or properly crossing edges
  const c1: V2 = [(t1[0][0] + t1[1][0] + t1[2][0]) / 3, (t1[0][1] + t1[1][1] + t1[2][1]) / 3];
  const c2: V2 = [(t2[0][0] + t2[1][0] + t2[2][0]) / 3, (t2[0][1] + t2[1][1] + t2[2][1]) / 3];
  if (pointStrictlyInTri2D(c1, t2) || pointStrictlyInTri2D(c2, t1)) return true;
  for (const p of t1) if (pointStrictlyInTri2D(p, t2)) return true;
  for (const p of t2) if (pointStrictlyInTri2D(p, t1)) return true;
  for (let i = 0; i < 3; i++) {
    const a = t1[i]!, b = t1[(i + 1) % 3]!;
    for (let j = 0; j < 3; j++) {
      const c = t2[j]!, d = t2[(j + 1) % 3]!;
      if (segsStrictlyCross(a, b, c, d)) return true;
    }
  }
  return false;
}

function countTopDeckOverlaps(triangles: ParsedSTL['triangles'], zTop: number): number {
  const topTris: [V2, V2, V2][] = [];
  for (const t of triangles) {
    if (
      Math.abs(t.v0[2] - zTop) < 1e-3 &&
      Math.abs(t.v1[2] - zTop) < 1e-3 &&
      Math.abs(t.v2[2] - zTop) < 1e-3
    ) {
      topTris.push([
        [t.v0[0], t.v0[1]],
        [t.v1[0], t.v1[1]],
        [t.v2[0], t.v2[1]],
      ]);
    }
  }
  let overlaps = 0;
  for (let i = 0; i < topTris.length; i++) {
    for (let j = i + 1; j < topTris.length; j++) {
      if (tris2DOverlap(topTris[i]!, topTris[j]!)) overlaps++;
    }
  }
  return overlaps;
}

function verifyManifold(stl: ParsedSTL): ManifoldResult {
  const { triangles } = stl;

  // Edge map: directed edge → count
  const edgeCount = new Map<string, number>();
  let nonZeroArea = true;
  let normalsCorrect = true;

  for (const t of triangles) {
    // Area check
    const e1 = sub(t.v1, t.v0);
    const e2 = sub(t.v2, t.v0);
    const c = cross(e1, e2);
    const area = len(c) / 2;
    if (area < 1e-6) { nonZeroArea = false; }

    // Normal check: computed normal vs stored normal
    const computedN = norm(c);
    const storedN = norm(t.normal);
    const d = dot(computedN, storedN);
    if (d < 0.9) { normalsCorrect = false; } // allow small float rounding

    // Directed edges
    for (const [a,b] of [[t.v0,t.v1],[t.v1,t.v2],[t.v2,t.v0]] as [V3,V3][]) {
      const k = ekey(a,b);
      edgeCount.set(k, (edgeCount.get(k) ?? 0) + 1);
    }
  }

  // Watertight check: every directed edge A→B must have exactly one B→A
  let boundaryEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  for (const [k, cnt] of edgeCount) {
    if (cnt !== 1) nonManifoldEdgeCount++;
    // Check twin exists
    const [a,b] = k.split('->') as [string,string];
    const twin = `${b}->${a}`;
    const twinCnt = edgeCount.get(twin) ?? 0;
    if (twinCnt !== 1) boundaryEdgeCount++;
  }

  // Bounding box
  let minX=Infinity,minY=Infinity,minZ=Infinity;
  let maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for (const t of triangles) {
    for (const v of [t.v0,t.v1,t.v2]) {
      if (v[0]<minX) minX=v[0]; if (v[0]>maxX) maxX=v[0];
      if (v[1]<minY) minY=v[1]; if (v[1]>maxY) maxY=v[1];
      if (v[2]<minZ) minZ=v[2]; if (v[2]>maxZ) maxZ=v[2];
    }
  }

  const volume = signedVolume(triangles);
  const topDeckOverlapCount = countTopDeckOverlaps(triangles, maxZ);

  return {
    triangleCount: triangles.length,
    nonZeroArea,
    normalsCorrect,
    watertight: boundaryEdgeCount === 0,
    boundaryEdgeCount,
    nonManifoldEdgeCount,
    topDeckOverlapCount,
    bbox: { min: [minX,minY,minZ], max: [maxX,maxY,maxZ] },
    volume,
    volumePositive: volume > 0,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('3D Compass STL manifold verification', () => {

  describe('compass-4p-square.stl', () => {
    let stl: ParsedSTL;
    let result: ManifoldResult;
    let fileBuf: Buffer;

    beforeAll(() => {
      const p = path.join(MODELS_DIR, 'compass-4p-square.stl');
      fileBuf = fs.readFileSync(p);
      stl = parseBinarySTL(fileBuf);
      result = verifyManifold(stl);
      console.log('4P Square:', JSON.stringify({
        triangles: result.triangleCount,
        bbox: {
          x: `${result.bbox.min[0].toFixed(1)}..${result.bbox.max[0].toFixed(1)}`,
          y: `${result.bbox.min[1].toFixed(1)}..${result.bbox.max[1].toFixed(1)}`,
          z: `${result.bbox.min[2].toFixed(1)}..${result.bbox.max[2].toFixed(1)}`,
        },
        volume_mm3: result.volume.toFixed(0),
        boundary_edges: result.boundaryEdgeCount,
        nonmanifold_edges: result.nonManifoldEdgeCount,
      }, null, 2));
    });

    it('valid binary STL file size (84 + 50 × triangleCount)', () => {
      const expected = 84 + 50 * stl.triangleCount;
      expect(fileBuf.length).toBe(expected);
    });

    it('all triangles have non-zero area', () => {
      expect(result.nonZeroArea).toBe(true);
    });

    it('all stored normals match right-hand rule', () => {
      expect(result.normalsCorrect).toBe(true);
    });

    it('watertight manifold: zero boundary edges', () => {
      expect(result.boundaryEdgeCount).toBe(0);
    });

    it('watertight manifold: zero non-manifold edges', () => {
      expect(result.nonManifoldEdgeCount).toBe(0);
    });

    it('z_min = 0 (flat bottom)', () => {
      expect(result.bbox.min[2]).toBeCloseTo(0, 1);
    });

    it('z_max = 8.0 mm', () => {
      expect(result.bbox.max[2]).toBeCloseTo(8.0, 1);
    });

    it('footprint = 154 × 154 mm (fits Bambu Lab A1 Mini 180×180 mm)', () => {
      const w = result.bbox.max[0] - result.bbox.min[0];
      const h = result.bbox.max[1] - result.bbox.min[1];
      expect(w).toBeCloseTo(154, 0);
      expect(h).toBeCloseTo(154, 0);
      expect(w).toBeLessThanOrEqual(176);
      expect(h).toBeLessThanOrEqual(176);
    });

    it('positive signed volume matching exact analytical solid volume', () => {
      expect(result.volumePositive).toBe(true);
      const outerArea = 154 * 154 - 4 * (0.5 * 4 * 4);
      const expectedVol = outerArea * 8.0 - 117 * 117 * 0.8 - 4 * (70 * 9.5 * 3.0) - 2 * (22 * 12 * 5.0);
      expect(result.volume).toBeCloseTo(expectedVol, 0);
    });

    it('zero self-intersections / overlapping triangles on top deck', () => {
      expect(result.topDeckOverlapCount).toBe(0);
    });

    it('synchronized OpenSCAD file cuts open pockets through top face', () => {
      const scad = fs.readFileSync(path.join(MODELS_DIR, 'compass-4p-square.scad'), 'utf8');
      expect(scad).toContain('outer_size    = 154;');
      expect(scad).toContain('paper_size    = 117;');
      expect(scad).toContain('riichi_len    = 70;');
      expect(scad).toContain('dice_len      = 22;');
      expect(scad).toContain('dice_wid      = 12;');
      expect(scad).toContain('linear_extrude(height = paper_depth + 1)');
      expect(scad).toContain('linear_extrude(height = riichi_depth + 1)');
      expect(scad).toContain('linear_extrude(height = dice_depth + 1)');
    });
  });

  describe('compass-3p-triangle.stl', () => {
    let stl: ParsedSTL;
    let result: ManifoldResult;
    let fileBuf: Buffer;

    beforeAll(() => {
      const p = path.join(MODELS_DIR, 'compass-3p-triangle.stl');
      fileBuf = fs.readFileSync(p);
      stl = parseBinarySTL(fileBuf);
      result = verifyManifold(stl);
      console.log('3P Triangle:', JSON.stringify({
        triangles: result.triangleCount,
        bbox: {
          x: `${result.bbox.min[0].toFixed(1)}..${result.bbox.max[0].toFixed(1)}`,
          y: `${result.bbox.min[1].toFixed(1)}..${result.bbox.max[1].toFixed(1)}`,
          z: `${result.bbox.min[2].toFixed(1)}..${result.bbox.max[2].toFixed(1)}`,
        },
        volume_mm3: result.volume.toFixed(0),
        boundary_edges: result.boundaryEdgeCount,
        nonmanifold_edges: result.nonManifoldEdgeCount,
      }, null, 2));
    });

    it('valid binary STL file size (84 + 50 × triangleCount)', () => {
      const expected = 84 + 50 * stl.triangleCount;
      expect(fileBuf.length).toBe(expected);
    });

    it('all triangles have non-zero area', () => {
      expect(result.nonZeroArea).toBe(true);
    });

    it('all stored normals match right-hand rule', () => {
      expect(result.normalsCorrect).toBe(true);
    });

    it('watertight manifold: zero boundary edges', () => {
      expect(result.boundaryEdgeCount).toBe(0);
    });

    it('watertight manifold: zero non-manifold edges', () => {
      expect(result.nonManifoldEdgeCount).toBe(0);
    });

    it('z_min = 0 (flat bottom)', () => {
      expect(result.bbox.min[2]).toBeCloseTo(0, 1);
    });

    it('z_max = 8.0 mm', () => {
      expect(result.bbox.max[2]).toBeCloseTo(8.0, 1);
    });

    it('footprint fits Bambu Lab A1 Mini 180×180 mm (≈ 168–174 × 145–152 mm)', () => {
      const w = result.bbox.max[0] - result.bbox.min[0];
      const h = result.bbox.max[1] - result.bbox.min[1];
      expect(w).toBeCloseTo(169.0, 0);
      expect(h).toBeCloseTo(146.4, 0);
      expect(w).toBeLessThanOrEqual(176);
      expect(h).toBeLessThanOrEqual(156);
    });

    it('positive signed volume matching exact analytical solid volume', () => {
      expect(result.volumePositive).toBe(true);
      const side = 182;
      const tipCut = 13;
      const inradius = (side * Math.sqrt(3)) / 6;
      const innerSide = side * ((inradius - 18.5) / inradius);
      const outerArea = (Math.sqrt(3) / 4) * (side * side - 3 * tipCut * tipCut);
      const innerArea = (Math.sqrt(3) / 4) * (innerSide * innerSide);
      const expectedVol = outerArea * 8.0 - innerArea * 0.8 - 3 * (70 * 9.5 * 3.0) - 3 * (22 * 12 * 5.0);
      expect(result.volume).toBeCloseTo(expectedVol, 0);
    });

    it('zero self-intersections / overlapping triangles on top deck', () => {
      expect(result.topDeckOverlapCount).toBe(0);
    });

    it('synchronized OpenSCAD file cuts open pockets through top face', () => {
      const scad = fs.readFileSync(path.join(MODELS_DIR, 'compass-3p-triangle.scad'), 'utf8');
      expect(scad).toContain('outer_side    = 182;');
      expect(scad).toContain('tip_cut       = 13;');
      expect(scad).toContain('paper_inset   = 18.5;');
      expect(scad).toContain('riichi_len    = 70;');
      expect(scad).toContain('dice_len      = 22;');
      expect(scad).toContain('dice_wid      = 12;');
      expect(scad).toContain('linear_extrude(height = paper_depth + 1)');
      expect(scad).toContain('linear_extrude(height = riichi_depth + 1)');
      expect(scad).toContain('linear_extrude(height = dice_depth + 1)');
    });
  });
});
