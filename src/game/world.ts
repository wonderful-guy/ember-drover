// The simulation. Pure: no DOM, no canvas, no clock. Time only moves through
// step(world, input, dt), which the game calls at a fixed 60 Hz.

import type { Level } from './levels';
import { WORLD_H, WORLD_W } from './levels';
import { resolveBounds, resolveCircleRect, separate, type Body } from './physics';
import { createRng, type Rng } from './rng';
import { applyBonus, breakCombo, createScore, deliver, levelBonus, type LevelBonus, type ScoreState } from './scoring';
import { clamp, type Vec } from './vec';

export const DROVER = { r: 14, accel: 1500, maxSpeed: 270, damping: 6 };
export const PUSH = { radius: 110, strength: 560 };
export const FLARE = { radius: 200, strength: 1400, duration: 0.35, cooldown: 3.5 };
export const EMBER = { r: 6, maxSpeed: 150, wander: 26, damping: 1.6, separation: 180, cohesion: 38, alignment: 0.9, flockRadius: 90 };
/** height of the HUD strip plus some air */
export const HUD_EDGE = 90;
export const WISP = { r: 13, speed: 56, fear: 125, wake: 4, rest: 5 };

interface Prev {
  px: number;
  py: number;
}

export interface Ember extends Body, Prev {
  id: number;
  state: 'free' | 'home' | 'lost';
  heading: number;
}

export interface Drover extends Body, Prev {
  flareCooldown: number;
  flareTime: number;
}

export interface Wisp extends Body, Prev {
  /** seconds until the wisp hunts again (asleep at the start, resting after a catch) */
  rest: number;
}

export interface Hearth extends Prev {
  x: number;
  y: number;
  r: number;
}

export type Outcome = 'running' | 'won' | 'lost';

export interface World {
  level: Level;
  rng: Rng;
  time: number;
  timeLeft: number;
  drover: Drover;
  embers: Ember[];
  wisps: Wisp[];
  hearth: Hearth;
  delivered: number;
  lost: number;
  score: ScoreState;
  outcome: Outcome;
  failReason?: 'time' | 'embers';
  bonus?: LevelBonus;
}

export interface StepInput {
  /** keyboard direction, each axis in -1..1 */
  move: Vec;
  /** pointer or touch target in world space, if held */
  target: Vec | null;
  /** flare requested this step */
  flare: boolean;
}

export type SimEvent =
  | { type: 'delivered'; x: number; y: number; combo: number; points: number }
  | { type: 'lost'; x: number; y: number; cause: 'frost' | 'wisp' }
  | { type: 'flare'; x: number; y: number }
  | { type: 'won'; bonus: LevelBonus }
  | { type: 'failed'; reason: 'time' | 'embers' };

export const NO_INPUT: StepInput = { move: { x: 0, y: 0 }, target: null, flare: false };

export function createWorld(level: Level, scoreTotal = 0): World {
  const rng = createRng(level.seed ^ 0x9e3779b9);
  const body = (x: number, y: number, r: number) => ({ x, y, px: x, py: y, vx: 0, vy: 0, r });
  return {
    level,
    rng,
    time: 0,
    timeLeft: level.recipe.time,
    drover: { ...body(level.drover.x, level.drover.y, DROVER.r), flareCooldown: 0, flareTime: 0 },
    embers: level.embers.map((e, id) => ({ ...body(e.x, e.y, EMBER.r), id, state: 'free', heading: rng() * Math.PI * 2 })),
    wisps: level.wisps.map((w) => ({ ...body(w.x, w.y, WISP.r), rest: WISP.wake })),
    hearth: { x: level.hearth.x, y: level.hearth.y, px: level.hearth.x, py: level.hearth.y, r: level.hearth.r },
    delivered: 0,
    lost: 0,
    score: createScore(scoreTotal),
    outcome: 'running',
  };
}

function savePrev(b: Prev & { x: number; y: number }): void {
  b.px = b.x;
  b.py = b.y;
}

function collide(world: World, b: Body, bounce: number): void {
  for (const w of world.level.walls) resolveCircleRect(b, w, bounce);
  resolveBounds(b, WORLD_W, WORLD_H, bounce);
}

function windAt(world: World, x: number, y: number): Vec {
  let fx = 0;
  let fy = 0;
  for (const w of world.level.winds) {
    const r = w.rect;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      fx += w.fx;
      fy += w.fy;
    }
  }
  return { x: fx, y: fy };
}

export function activeEmbers(world: World): Ember[] {
  return world.embers.filter((e) => e.state === 'free');
}

export function step(world: World, input: StepInput, dt: number): SimEvent[] {
  const events: SimEvent[] = [];
  if (world.outcome !== 'running') return events;
  world.time += dt;
  world.timeLeft = Math.max(0, world.timeLeft - dt);

  const d = world.drover;
  savePrev(d);
  savePrev(world.hearth);
  for (const e of world.embers) savePrev(e);
  for (const w of world.wisps) savePrev(w);

  // Hearth orbit.
  const orbit = world.level.hearth.orbit;
  if (orbit) {
    const a = orbit.phase + world.time * orbit.speed;
    world.hearth.x = orbit.cx + Math.cos(a) * orbit.radius;
    world.hearth.y = orbit.cy + Math.sin(a) * orbit.radius;
  }

  // Drover: keyboard direction, or steer toward the pointer.
  let ax = input.move.x;
  let ay = input.move.y;
  if (input.target) {
    const tx = input.target.x - d.x;
    const ty = input.target.y - d.y;
    const dist = Math.hypot(tx, ty);
    // Ease off near the target so the drover settles instead of orbiting it.
    const want = clamp(dist / 60, 0, 1);
    if (dist > 2) {
      ax = (tx / dist) * want;
      ay = (ty / dist) * want;
    } else {
      ax = 0;
      ay = 0;
    }
  }
  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }
  d.vx += ax * DROVER.accel * dt;
  d.vy += ay * DROVER.accel * dt;
  const damp = Math.exp(-DROVER.damping * dt);
  d.vx *= damp;
  d.vy *= damp;
  const speed = Math.hypot(d.vx, d.vy);
  const inFrost = world.level.frost.some((f) => Math.hypot(f.x - d.x, f.y - d.y) < f.r);
  const max = DROVER.maxSpeed * (inFrost ? 0.55 : 1);
  if (speed > max) {
    d.vx *= max / speed;
    d.vy *= max / speed;
  }
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  collide(world, d, 0.2);

  // Flare: a short, strong push with a cooldown.
  d.flareCooldown = Math.max(0, d.flareCooldown - dt);
  d.flareTime = Math.max(0, d.flareTime - dt);
  if (input.flare && d.flareCooldown === 0) {
    d.flareCooldown = FLARE.cooldown;
    d.flareTime = FLARE.duration;
    events.push({ type: 'flare', x: d.x, y: d.y });
  }
  const pushRadius = d.flareTime > 0 ? FLARE.radius : PUSH.radius;
  const pushStrength = d.flareTime > 0 ? FLARE.strength : PUSH.strength;

  const free = activeEmbers(world);
  for (const e of free) {
    // Wander.
    e.heading += (world.rng() - 0.5) * 6 * dt;
    let fx = Math.cos(e.heading) * EMBER.wander;
    let fy = Math.sin(e.heading) * EMBER.wander;
    // Flee the drover, like a flock from a dog.
    const dx = e.x - d.x;
    const dy = e.y - d.y;
    const dd = Math.hypot(dx, dy);
    if (dd < pushRadius && dd > 0.01) {
      const k = pushStrength * Math.sqrt(1 - dd / pushRadius);
      fx += (dx / dd) * k;
      fy += (dy / dd) * k;
    }
    // Flock: stay together, move together, but not on top of each other.
    let cx = 0;
    let cy = 0;
    let avx = 0;
    let avy = 0;
    let n = 0;
    for (const o of free) {
      if (o === e) continue;
      const ox = e.x - o.x;
      const oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      if (od < 18 && od > 0.01) {
        fx += (ox / od) * EMBER.separation * (1 - od / 18);
        fy += (oy / od) * EMBER.separation * (1 - od / 18);
      }
      if (od < EMBER.flockRadius) {
        cx += o.x;
        cy += o.y;
        avx += o.vx;
        avy += o.vy;
        n++;
      }
    }
    if (n > 0) {
      const tx = cx / n - e.x;
      const ty = cy / n - e.y;
      const tl = Math.hypot(tx, ty);
      if (tl > 20) {
        fx += (tx / tl) * EMBER.cohesion;
        fy += (ty / tl) * EMBER.cohesion;
      }
      fx += (avx / n - e.vx) * EMBER.alignment;
      fy += (avy / n - e.vy) * EMBER.alignment;
    }
    // Shy away from hunting wisps.
    for (const w of world.wisps) {
      if (w.rest > 0) continue;
      const wx = e.x - w.x;
      const wy = e.y - w.y;
      const wd = Math.hypot(wx, wy);
      if (wd < 90 && wd > 0.01) {
        fx += (wx / wd) * 150 * (1 - wd / 90);
        fy += (wy / wd) * 150 * (1 - wd / 90);
      }
    }
    // The hearth pulls a little once an ember is close.
    const hx = world.hearth.x - e.x;
    const hy = world.hearth.y - e.y;
    const hd = Math.hypot(hx, hy);
    if (hd < world.hearth.r * 1.7 && hd > 0.01) {
      fx += (hx / hd) * 140;
      fy += (hy / hd) * 140;
    }
    // Embers shy away from the arena edge, so they do not get pinned there.
    const edge = 50;
    if (e.x < edge) fx += (1 - e.x / edge) * 160;
    if (e.x > WORLD_W - edge) fx -= (1 - (WORLD_W - e.x) / edge) * 160;
    // The top edge sits under the HUD strip, so keep embers further from it.
    if (e.y < HUD_EDGE) fy += (1 - e.y / HUD_EDGE) * 200;
    if (e.y > WORLD_H - edge) fy -= (1 - (WORLD_H - e.y) / edge) * 160;
    const wind = windAt(world, e.x, e.y);
    fx += wind.x;
    fy += wind.y;

    e.vx += fx * dt;
    e.vy += fy * dt;
    const ed = Math.exp(-EMBER.damping * dt);
    e.vx *= ed;
    e.vy *= ed;
    const es = Math.hypot(e.vx, e.vy);
    if (es > EMBER.maxSpeed) {
      e.vx *= EMBER.maxSpeed / es;
      e.vy *= EMBER.maxSpeed / es;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    collide(world, e, 0.6);
  }
  for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) separate(free[i]!, free[j]!);

  // Wisps chase the nearest free ember and keep away from the drover.
  for (const w of world.wisps) {
    w.rest = Math.max(0, w.rest - dt);
    let tx = 0;
    let ty = 0;
    let best = Infinity;
    for (const e of w.rest > 0 ? [] : free) {
      const dd = (e.x - w.x) ** 2 + (e.y - w.y) ** 2;
      if (dd < best) {
        best = dd;
        tx = e.x - w.x;
        ty = e.y - w.y;
      }
    }
    let vx = 0;
    let vy = 0;
    const bl = Math.hypot(tx, ty);
    if (bl > 0.01) {
      vx = (tx / bl) * WISP.speed;
      vy = (ty / bl) * WISP.speed;
    }
    const fx = w.x - d.x;
    const fy = w.y - d.y;
    const fd = Math.hypot(fx, fy);
    const fear = d.flareTime > 0 ? WISP.fear * 1.8 : WISP.fear;
    if (fd < fear && fd > 0.01) {
      const k = (1 - fd / fear) * 260;
      vx += (fx / fd) * k;
      vy += (fy / fd) * k;
    }
    // Ease velocity toward the wanted one so wisps glide.
    const blend = 1 - Math.exp(-4 * dt);
    w.vx += (vx - w.vx) * blend;
    w.vy += (vy - w.vy) * blend;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    collide(world, w, 0.3);
  }

  // Outcomes for embers.
  for (const e of free) {
    if (Math.hypot(world.hearth.x - e.x, world.hearth.y - e.y) < world.hearth.r - e.r * 0.5) {
      e.state = 'home';
      world.delivered++;
      const r = deliver(world.score, world.time);
      events.push({ type: 'delivered', x: e.x, y: e.y, combo: r.combo, points: r.points });
      continue;
    }
    if (world.level.frost.some((f) => Math.hypot(f.x - e.x, f.y - e.y) < f.r + e.r * 0.3)) {
      e.state = 'lost';
      world.lost++;
      breakCombo(world.score);
      events.push({ type: 'lost', x: e.x, y: e.y, cause: 'frost' });
      continue;
    }
    const hunter = world.wisps.find((w) => w.rest === 0 && Math.hypot(w.x - e.x, w.y - e.y) < w.r + e.r);
    if (hunter) {
      hunter.rest = WISP.rest;
      e.state = 'lost';
      world.lost++;
      breakCombo(world.score);
      events.push({ type: 'lost', x: e.x, y: e.y, cause: 'wisp' });
    }
  }

  const quota = world.level.recipe.quota;
  if (world.delivered >= quota) {
    world.outcome = 'won';
    world.bonus = levelBonus(world.timeLeft, world.lost);
    applyBonus(world.score, world.bonus);
    events.push({ type: 'won', bonus: world.bonus });
  } else if (world.delivered + activeEmbers(world).length < quota) {
    world.outcome = 'lost';
    world.failReason = 'embers';
    events.push({ type: 'failed', reason: 'embers' });
  } else if (world.timeLeft <= 0) {
    world.outcome = 'lost';
    world.failReason = 'time';
    events.push({ type: 'failed', reason: 'time' });
  }
  return events;
}
