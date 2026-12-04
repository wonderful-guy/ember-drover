// A simple herding strategy, used for the title screen demo and as a
// playability check in the tests. Sheepdog rules of thumb:
// - if one ember strays from the flock, fetch it back;
// - otherwise drive the flock from behind, toward the hearth, or toward a
//   point beside a frost pool or wall that blocks the straight line;
// - flare when an awake wisp gets close to the flock.

import { WORLD_H, WORLD_W } from './levels';
import { circleRectOverlap, type Circle } from './physics';
import { clamp, normalize, type Vec } from './vec';
import { NO_INPUT, type StepInput, type World } from './world';

const inside = (x: number, y: number) => ({ x: clamp(x, 16, WORLD_W - 16), y: clamp(y, 16, WORLD_H - 16) });

/** Distance from point p to the segment a-b. */
function segDist(p: Vec, a: Vec, b: Vec): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / (abx * abx + aby * aby || 1), 0, 1);
  return Math.hypot(a.x + abx * t - p.x, a.y + aby * t - p.y);
}

/** Where the flock should head next: the hearth, or a detour around the first obstacle in the way. */
export function waypoint(w: World, from: Vec): Vec {
  const goal = { x: w.hearth.x, y: w.hearth.y };
  const obstacles: Circle[] = [
    ...w.level.frost.map((f) => ({ ...f, r: f.r + 35 })),
    ...w.level.walls.map((r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2, r: Math.hypot(r.w, r.h) / 2 + 30 })),
  ];
  let best: Circle | null = null;
  let bestD = Infinity;
  for (const o of obstacles) {
    const d = Math.hypot(o.x - from.x, o.y - from.y);
    const blocking = segDist(o, from, goal) < o.r && d > o.r * 0.5;
    if (blocking && d < bestD) {
      best = o;
      bestD = d;
    }
  }
  if (!best) return goal;
  // Go around on the side the flock is already leaning toward.
  const dir = normalize({ x: goal.x - from.x, y: goal.y - from.y });
  const perp = { x: -dir.y, y: dir.x };
  const side = (from.x - best.x) * perp.x + (from.y - best.y) * perp.y >= 0 ? 1 : -1;
  const p = inside(best.x + perp.x * side * (best.r + 30), best.y + perp.y * side * (best.r + 30));
  const blockedByWall = w.level.walls.some((r) => circleRectOverlap({ ...p, r: 20 }, r));
  return blockedByWall ? inside(best.x - perp.x * side * (best.r + 30), best.y - perp.y * side * (best.r + 30)) : p;
}

export function autopilot(w: World): StepInput {
  const free = w.embers.filter((e) => e.state === 'free');
  if (!free.length) return NO_INPUT;
  const cx = free.reduce((s, e) => s + e.x, 0) / free.length;
  const cy = free.reduce((s, e) => s + e.y, 0) / free.length;
  let far = free[0]!;
  let farD = -1;
  for (const e of free) {
    const d = Math.hypot(e.x - cx, e.y - cy);
    if (d > farD) {
      farD = d;
      far = e;
    }
  }
  const d = w.drover;
  const threat = w.wisps.some((x) => x.rest === 0 && free.some((e) => Math.hypot(e.x - x.x, e.y - x.y) < 70) && Math.hypot(x.x - d.x, x.y - d.y) < 200);
  if (farD > 110 && free.length > 1) {
    const out = normalize({ x: far.x - cx, y: far.y - cy });
    return { move: { x: 0, y: 0 }, target: inside(far.x + out.x * 40, far.y + out.y * 40), flare: threat };
  }
  const next = waypoint(w, { x: cx, y: cy });
  const away = normalize({ x: cx - next.x, y: cy - next.y });
  const back = Math.max(farD, 10) + 45;
  return { move: { x: 0, y: 0 }, target: inside(cx + away.x * back, cy + away.y * back), flare: threat };
}
