import { describe, expect, it } from 'vitest';
import { circleRectOverlap } from '../src/game/physics';
import { CAMPAIGN_LENGTH, generateLevel, hearthSweep, pathExists, recipeFor, RECIPES, WORLD_H, WORLD_W } from '../src/game/levels';

describe('level generation', () => {
  it('has 12 handcrafted recipes with rising difficulty', () => {
    expect(RECIPES).toHaveLength(CAMPAIGN_LENGTH);
    const pressure = RECIPES.map((r) => r.quota + r.walls + r.frost * 1.5 + r.wisps * 3 + r.winds * 2);
    expect(pressure[11]!).toBeGreaterThan(pressure[0]!);
    for (const r of RECIPES) expect(r.quota).toBeLessThan(r.embers);
  });

  it('is deterministic for the same seed', () => {
    for (let i = 1; i <= 15; i++) expect(generateLevel(i, 'abc')).toEqual(generateLevel(i, 'abc'));
  });

  it('different seeds give different layouts', () => {
    const a = generateLevel(6, 'one');
    const b = generateLevel(6, 'two');
    expect(a.hearth).not.toEqual(b.hearth);
  });

  it('every campaign and early endless level is valid and solvable', () => {
    for (let i = 1; i <= 24; i++) {
      const lvl = generateLevel(i);
      const r = lvl.recipe;
      expect(lvl.embers).toHaveLength(r.embers);
      expect(lvl.walls).toHaveLength(r.walls);
      expect(lvl.frost).toHaveLength(r.frost);
      for (const p of [...lvl.embers, lvl.drover, ...lvl.wisps]) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(WORLD_W);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(WORLD_H);
        expect(lvl.walls.some((w) => circleRectOverlap({ ...p, r: 6 }, w))).toBe(false);
      }
      for (const e of lvl.embers) expect(lvl.frost.some((f) => Math.hypot(f.x - e.x, f.y - e.y) < f.r)).toBe(false);
      expect(lvl.spawns).toHaveLength(r.clusters);
      for (const sp of lvl.spawns) {
        for (const h of hearthSweep(lvl.hearth)) expect(pathExists(sp, { ...h, r: h.r * 0.6 }, lvl.walls, lvl.frost, 12)).toBe(true);
      }
    }
  });

  it('moving hearths stay inside the arena', () => {
    for (let i = 1; i <= 20; i++) {
      const lvl = generateLevel(i);
      for (const h of hearthSweep(lvl.hearth)) {
        expect(h.x - h.r).toBeGreaterThanOrEqual(0);
        expect(h.x + h.r).toBeLessThanOrEqual(WORLD_W);
        expect(h.y - h.r).toBeGreaterThanOrEqual(0);
        expect(h.y + h.r).toBeLessThanOrEqual(WORLD_H);
      }
    }
  });

  it('endless levels keep getting harder and stay winnable on paper', () => {
    expect(recipeFor(20).wisps).toBeGreaterThanOrEqual(recipeFor(13).wisps);
    for (let i = 13; i < 60; i++) expect(recipeFor(i).quota).toBeLessThan(recipeFor(i).embers);
    expect(() => recipeFor(0)).toThrow();
  });

  it('path search notices a sealed hearth', () => {
    const walls = [
      { x: 400, y: 0, w: 20, h: 600 },
    ];
    expect(pathExists({ x: 100, y: 300, r: 10 }, { x: 800, y: 300, r: 20 }, walls, [])).toBe(false);
    expect(pathExists({ x: 100, y: 300, r: 10 }, { x: 800, y: 300, r: 20 }, [], [])).toBe(true);
  });
});
