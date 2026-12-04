// Level generation. Each level has a handcrafted recipe (how many embers,
// what hazards, how much time) and a layout built from a seeded PRNG, so
// the same level always looks the same. Past level 12 the recipe keeps
// scaling for endless play.

import { circleRectOverlap, rectsOverlap, type Circle, type Rect } from './physics';
import { createRng, hashSeed, int, pick, range, type Rng } from './rng';

export const WORLD_W = 960;
export const WORLD_H = 600;
export const CAMPAIGN_LENGTH = 12;
export const DEFAULT_SEED = 'ember-drover-v1';

export interface Recipe {
  name: string;
  embers: number;
  quota: number;
  time: number;
  walls: number;
  frost: number;
  wisps: number;
  winds: number;
  movingHearth: boolean;
  /** embers start split into this many groups */
  clusters: number;
}

export const RECIPES: readonly Recipe[] = [
  { name: 'First Light', embers: 6, quota: 4, time: 60, walls: 0, frost: 0, wisps: 0, winds: 0, movingHearth: false, clusters: 1 },
  { name: 'Drift', embers: 8, quota: 6, time: 60, walls: 2, frost: 0, wisps: 0, winds: 0, movingHearth: false, clusters: 1 },
  { name: 'Stone Fold', embers: 10, quota: 7, time: 65, walls: 4, frost: 0, wisps: 0, winds: 0, movingHearth: false, clusters: 2 },
  { name: 'Cold Hollow', embers: 10, quota: 7, time: 65, walls: 2, frost: 2, wisps: 0, winds: 0, movingHearth: false, clusters: 2 },
  { name: 'Crosswind', embers: 12, quota: 9, time: 70, walls: 3, frost: 2, wisps: 0, winds: 1, movingHearth: false, clusters: 2 },
  { name: 'Frost Garden', embers: 12, quota: 9, time: 70, walls: 3, frost: 4, wisps: 0, winds: 0, movingHearth: false, clusters: 2 },
  { name: 'Something Watching', embers: 12, quota: 7, time: 70, walls: 2, frost: 2, wisps: 1, winds: 0, movingHearth: false, clusters: 2 },
  { name: 'Wandering Hearth', embers: 14, quota: 10, time: 75, walls: 3, frost: 2, wisps: 0, winds: 1, movingHearth: true, clusters: 3 },
  { name: 'Two Shadows', embers: 14, quota: 9, time: 75, walls: 3, frost: 3, wisps: 2, winds: 0, movingHearth: false, clusters: 2 },
  { name: 'Gale Steps', embers: 16, quota: 10, time: 80, walls: 4, frost: 3, wisps: 1, winds: 2, movingHearth: false, clusters: 3 },
  { name: 'Night Market', embers: 16, quota: 10, time: 80, walls: 5, frost: 4, wisps: 2, winds: 1, movingHearth: true, clusters: 3 },
  { name: 'Last Lantern', embers: 18, quota: 12, time: 90, walls: 5, frost: 5, wisps: 3, winds: 2, movingHearth: true, clusters: 3 },
];

export function recipeFor(level: number): Recipe {
  if (!Number.isInteger(level) || level < 1) throw new Error(`level must be a positive integer, got ${level}`);
  if (level <= CAMPAIGN_LENGTH) return RECIPES[level - 1]!;
  // Endless: every level past the campaign adds a little pressure.
  const n = level - CAMPAIGN_LENGTH;
  const embers = Math.min(18 + n, 28);
  return {
    name: `Deep Night ${n}`,
    embers,
    quota: Math.min(embers - 3, 12 + Math.ceil(n * 0.8)),
    time: Math.max(70, 90 - n),
    walls: Math.min(5 + Math.floor(n / 2), 8),
    frost: Math.min(5 + Math.floor(n / 2), 8),
    wisps: Math.min(3 + Math.floor(n / 3), 6),
    winds: Math.min(2 + Math.floor(n / 4), 3),
    movingHearth: n % 2 === 1,
    clusters: 3,
  };
}

export interface Wind {
  rect: Rect;
  fx: number;
  fy: number;
}

export interface HearthSpec extends Circle {
  /** moving hearths orbit this point */
  orbit?: { cx: number; cy: number; radius: number; speed: number; phase: number };
}

export interface Level {
  index: number;
  seed: number;
  recipe: Recipe;
  hearth: HearthSpec;
  /** main group of embers; the drover starts behind it */
  spawn: Circle;
  /** every starting group, the main one first */
  spawns: Circle[];
  drover: { x: number; y: number };
  embers: { x: number; y: number }[];
  walls: Rect[];
  frost: Circle[];
  wisps: { x: number; y: number }[];
  winds: Wind[];
}

const MARGIN = 40;
const CELL = 20;

/** Every position the hearth can occupy (one point if it does not move). */
export function hearthSweep(h: HearthSpec): Circle[] {
  if (!h.orbit) return [h];
  const out: Circle[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    out.push({ x: h.orbit.cx + Math.cos(a) * h.orbit.radius, y: h.orbit.cy + Math.sin(a) * h.orbit.radius, r: h.r });
  }
  return out;
}

/**
 * Coarse grid search: can something of radius `clearance` travel from `from`
 * to `to` without touching a wall or a frost pool?
 */
export function pathExists(from: Circle, to: Circle, walls: Rect[], frost: Circle[], clearance = 10): boolean {
  const cols = Math.ceil(WORLD_W / CELL);
  const rows = Math.ceil(WORLD_H / CELL);
  const blocked = new Uint8Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const c = { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2, r: clearance };
      if (walls.some((w) => circleRectOverlap(c, w)) || frost.some((f) => Math.hypot(f.x - c.x, f.y - c.y) < f.r + clearance)) {
        blocked[cy * cols + cx] = 1;
      }
    }
  }
  const cell = (p: { x: number; y: number }) => [Math.min(cols - 1, Math.floor(p.x / CELL)), Math.min(rows - 1, Math.floor(p.y / CELL))] as const;
  const [sx, sy] = cell(from);
  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [sy * cols + sx];
  seen[sy * cols + sx] = 1;
  while (queue.length) {
    const i = queue.shift()!;
    const x = i % cols;
    const y = (i - x) / cols;
    const px = x * CELL + CELL / 2;
    const py = y * CELL + CELL / 2;
    if (Math.hypot(px - to.x, py - to.y) < to.r) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (seen[j] || blocked[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return false;
}

function tooClose(c: Circle, others: Circle[], pad: number): boolean {
  return others.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < o.r + c.r + pad);
}

function placeWalls(rng: Rng, n: number, keepClear: Circle[]): Rect[] {
  const walls: Rect[] = [];
  let tries = 0;
  while (walls.length < n && tries++ < 400) {
    const vertical = rng() < 0.5;
    const long = range(rng, 110, 220);
    const thick = range(rng, 22, 34);
    const w = vertical ? thick : long;
    const h = vertical ? long : thick;
    const r: Rect = { x: range(rng, MARGIN, WORLD_W - MARGIN - w), y: range(rng, MARGIN, WORLD_H - MARGIN - h), w, h };
    if (keepClear.some((c) => circleRectOverlap({ ...c, r: c.r + 50 }, r))) continue;
    if (walls.some((o) => rectsOverlap(o, r, 40))) continue;
    walls.push(r);
  }
  return walls;
}

function placeFrost(rng: Rng, n: number, keepClear: Circle[], walls: Rect[]): Circle[] {
  const frost: Circle[] = [];
  let tries = 0;
  while (frost.length < n && tries++ < 400) {
    const c: Circle = { x: range(rng, MARGIN + 30, WORLD_W - MARGIN - 30), y: range(rng, MARGIN + 30, WORLD_H - MARGIN - 30), r: range(rng, 22, 38) };
    if (tooClose(c, keepClear, 45)) continue;
    if (tooClose(c, frost, 30)) continue;
    if (walls.some((w) => circleRectOverlap({ ...c, r: c.r + 20 }, w))) continue;
    frost.push(c);
  }
  return frost;
}

function layout(index: number, seed: number, recipe: Recipe, rng: Rng): Level {
  // Hearth on one side, embers start on the opposite side.
  const side = pick(rng, ['left', 'right', 'top', 'bottom'] as const);
  const across = (lo: number, hi: number) => range(rng, lo, hi);
  let hearth: HearthSpec;
  let spawn: Circle;
  const hr = 46;
  switch (side) {
    case 'left':
      hearth = { x: across(90, 160), y: across(140, WORLD_H - 140), r: hr };
      spawn = { x: across(WORLD_W - 220, WORLD_W - 160), y: across(160, WORLD_H - 160), r: 70 };
      break;
    case 'right':
      hearth = { x: across(WORLD_W - 160, WORLD_W - 90), y: across(140, WORLD_H - 140), r: hr };
      spawn = { x: across(160, 220), y: across(160, WORLD_H - 160), r: 70 };
      break;
    case 'top':
      hearth = { x: across(200, WORLD_W - 200), y: across(90, 130), r: hr };
      spawn = { x: across(220, WORLD_W - 220), y: across(WORLD_H - 170, WORLD_H - 140), r: 70 };
      break;
    default:
      hearth = { x: across(200, WORLD_W - 200), y: across(WORLD_H - 130, WORLD_H - 90), r: hr };
      spawn = { x: across(220, WORLD_W - 220), y: across(200, 230), r: 70 };
  }
  if (recipe.movingHearth) {
    const radius = 50;
    const cx = Math.min(Math.max(hearth.x, MARGIN + hr + radius), WORLD_W - MARGIN - hr - radius);
    const cy = Math.min(Math.max(hearth.y, MARGIN + hr + radius), WORLD_H - MARGIN - hr - radius);
    hearth = { x: cx + radius, y: cy, r: hr, orbit: { cx, cy, radius, speed: range(rng, 0.25, 0.4) * (rng() < 0.5 ? -1 : 1), phase: 0 } };
  }
  // The drover starts behind the flock, on the far side from the hearth, so
  // the first push goes the right way.
  const bx = spawn.x - hearth.x;
  const by = spawn.y - hearth.y;
  const bl = Math.hypot(bx, by) || 1;
  const drover = {
    x: Math.min(Math.max(spawn.x + (bx / bl) * (spawn.r + 35), MARGIN), WORLD_W - MARGIN),
    // 75 keeps the drover clear of the HUD strip at the top.
    y: Math.min(Math.max(spawn.y + (by / bl) * (spawn.r + 35), 75), WORLD_H - MARGIN),
  };
  // Extra groups start elsewhere, well away from the hearth, so the player
  // has to gather the flock before driving it home.
  const spawns: Circle[] = [spawn];
  let ctries = 0;
  while (spawns.length < recipe.clusters && ctries++ < 300) {
    const c: Circle = { x: range(rng, 110, WORLD_W - 110), y: range(rng, 110, WORLD_H - 110), r: 45 };
    if (hearthSweep(hearth).some((h) => Math.hypot(h.x - c.x, h.y - c.y) < 300)) continue;
    if (tooClose(c, spawns, 90)) continue;
    spawns.push(c);
  }
  const keep: Circle[] = [...hearthSweep(hearth), ...spawns, { ...drover, r: 20 }];
  const walls = placeWalls(rng, recipe.walls, keep);
  const frost = placeFrost(rng, recipe.frost, keep, walls);

  const embers: { x: number; y: number }[] = [];
  for (let i = 0; i < recipe.embers; i++) {
    const g = spawns[i % spawns.length]!;
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * (g.r - 10);
    embers.push({ x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d });
  }

  const wisps: { x: number; y: number }[] = [];
  let tries = 0;
  while (wisps.length < recipe.wisps && tries++ < 400) {
    const w = { x: range(rng, MARGIN, WORLD_W - MARGIN), y: range(rng, MARGIN, WORLD_H - MARGIN), r: 14 };
    if (tooClose(w, [...spawns, { ...drover, r: 60 }], 150)) continue;
    if (walls.some((r) => circleRectOverlap(w, r)) || tooClose(w, frost, 10)) continue;
    wisps.push({ x: w.x, y: w.y });
  }

  const winds: Wind[] = [];
  for (let i = 0; i < recipe.winds; i++) {
    const vertical = rng() < 0.5;
    const strength = range(rng, 55, 85) * (rng() < 0.5 ? -1 : 1);
    const rect: Rect = vertical
      ? { x: range(rng, 250, WORLD_W - 370), y: 0, w: 120, h: WORLD_H }
      : { x: 0, y: range(rng, 150, WORLD_H - 270), w: WORLD_W, h: 120 };
    winds.push({ rect, fx: vertical ? 0 : strength, fy: vertical ? strength : 0 });
  }

  return { index, seed, recipe, hearth, spawn, spawns, drover, embers, walls, frost, wisps, winds };
}

/** Builds level `index` (1-based). Deterministic for a given seed. */
export function generateLevel(index: number, seed: string | number = DEFAULT_SEED): Level {
  const recipe = recipeFor(index);
  const levelSeed = hashSeed(`${seed}:${index}`);
  const rng = createRng(levelSeed);
  // Retry until every ember can reach the hearth around walls and frost.
  for (let attempt = 0; attempt < 50; attempt++) {
    const lvl = layout(index, levelSeed, recipe, rng);
    if (lvl.walls.length < recipe.walls || lvl.frost.length < recipe.frost || lvl.spawns.length < recipe.clusters) continue;
    const ok = lvl.spawns.every((sp) =>
      hearthSweep(lvl.hearth).every((h) => pathExists(sp, { ...h, r: h.r * 0.6 }, lvl.walls, lvl.frost, 12)),
    );
    if (ok) return lvl;
  }
  // Extremely unlikely: fall back to an open field so the game never stalls.
  const lvl = layout(index, levelSeed, { ...recipe, walls: 0, frost: 0, clusters: 1 }, rng);
  return lvl;
}

export function isCampaignLevel(index: number): boolean {
  return index >= 1 && index <= CAMPAIGN_LENGTH;
}

export const randomSeed = (rng: Rng = Math.random): number => int(rng, 1, 2 ** 31 - 1);
