import { describe, expect, it } from 'vitest';
import { circleRectOverlap, circlesOverlap, rectsOverlap, resolveBounds, resolveCircleRect, separate, type Body } from '../src/game/physics';
import { limit, normalize } from '../src/game/vec';

const body = (x: number, y: number, r = 10, vx = 0, vy = 0): Body => ({ x, y, r, vx, vy });

describe('collision detection', () => {
  it('circles overlap only when closer than the sum of radii', () => {
    expect(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 9, y: 0, r: 5 })).toBe(true);
    expect(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 10, y: 0, r: 5 })).toBe(false);
  });

  it('circle vs rectangle, including corners', () => {
    const r = { x: 0, y: 0, w: 100, h: 20 };
    expect(circleRectOverlap({ x: 50, y: 25, r: 6 }, r)).toBe(true);
    expect(circleRectOverlap({ x: 50, y: 31, r: 6 }, r)).toBe(false);
    // Near a corner the diagonal distance matters.
    expect(circleRectOverlap({ x: 104, y: 24, r: 5 }, r)).toBe(false);
    expect(circleRectOverlap({ x: 103, y: 23, r: 5 }, r)).toBe(true);
  });

  it('rectangles overlap with padding', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    expect(rectsOverlap(a, { x: 15, y: 0, w: 10, h: 10 })).toBe(false);
    expect(rectsOverlap(a, { x: 15, y: 0, w: 10, h: 10 }, 6)).toBe(true);
  });
});

describe('collision response', () => {
  it('pushes a circle out of a wall and kills inward velocity', () => {
    const b = body(50, 25, 10, 0, -100);
    expect(resolveCircleRect(b, { x: 0, y: 0, w: 100, h: 20 }, 0)).toBe(true);
    expect(b.y).toBeCloseTo(30);
    expect(b.vy).toBeCloseTo(0);
  });

  it('bounces with restitution', () => {
    const b = body(50, 25, 10, 0, -100);
    resolveCircleRect(b, { x: 0, y: 0, w: 100, h: 20 }, 0.5);
    expect(b.vy).toBeCloseTo(50);
  });

  it('handles a center fully inside a rectangle', () => {
    const b = body(5, 10, 4);
    resolveCircleRect(b, { x: 0, y: 0, w: 100, h: 20 });
    expect(b.x).toBeCloseTo(-4);
  });

  it('keeps bodies inside the arena', () => {
    const b = body(-5, 700, 10, -50, 50);
    resolveBounds(b, 960, 600, 0.5);
    expect(b.x).toBe(10);
    expect(b.y).toBe(590);
    expect(b.vx).toBe(25);
    expect(b.vy).toBe(-25);
  });

  it('separates overlapping bodies equally', () => {
    const a = body(0, 0, 5);
    const c = body(6, 0, 5);
    expect(separate(a, c)).toBe(true);
    expect(c.x - a.x).toBeCloseTo(10);
    expect(a.x).toBeCloseTo(-2);
  });

  it('vector helpers', () => {
    expect(normalize({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(Math.hypot(...Object.values(limit({ x: 30, y: 40 }, 10)))).toBeCloseTo(10);
  });
});
