import { describe, expect, it } from 'vitest';
import { generateLevel, type Level } from '../src/game/levels';
import { autopilot } from '../src/game/autopilot';
import { createWorld, NO_INPUT, step, type SimEvent, type StepInput, type World } from '../src/game/world';

const DT = 1 / 60;

function emptyLevel(over: Partial<Level> = {}): Level {
  const base = generateLevel(1, 'test');
  const lvl = { ...base, walls: [], frost: [], wisps: [], winds: [], ...over };
  const embers = lvl.embers.length;
  // Keep the quota reachable so a test level does not fail on frame one.
  return { ...lvl, recipe: { ...base.recipe, embers, quota: Math.min(base.recipe.quota, embers), ...(over.recipe ?? {}) } };
}

function run(world: World, seconds: number, input: (w: World) => StepInput = () => NO_INPUT): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) events.push(...step(world, input(world), DT));
  return events;
}


describe('simulation', () => {
  it('is deterministic for the same level and inputs', () => {
    const a = createWorld(generateLevel(5));
    const b = createWorld(generateLevel(5));
    run(a, 5, autopilot);
    run(b, 5, autopilot);
    expect(a.embers.map((e) => [e.x, e.y])).toEqual(b.embers.map((e) => [e.x, e.y]));
  });

  it('keyboard input moves the drover and diagonals are not faster', () => {
    const w = createWorld(emptyLevel());
    const x0 = w.drover.x;
    run(w, 0.5, () => ({ move: { x: 1, y: 0 }, target: null, flare: false }));
    expect(w.drover.x).toBeGreaterThan(x0 + 50);
    const w2 = createWorld(emptyLevel());
    run(w2, 1, () => ({ move: { x: Math.SQRT1_2, y: Math.SQRT1_2 }, target: null, flare: false }));
    expect(Math.hypot(w2.drover.vx, w2.drover.vy)).toBeLessThanOrEqual(270 + 1e-6);
  });

  it('pointer target pulls the drover toward it and it settles', () => {
    const w = createWorld(emptyLevel());
    const target = { x: w.drover.x + 200, y: w.drover.y };
    run(w, 3, () => ({ move: { x: 0, y: 0 }, target, flare: false }));
    expect(Math.hypot(w.drover.x - target.x, w.drover.y - target.y)).toBeLessThan(10);
  });

  it('embers flee the drover', () => {
    const lvl = emptyLevel({ embers: [{ x: 500, y: 300 }], drover: { x: 470, y: 300 } });
    const w = createWorld(lvl);
    run(w, 0.5);
    expect(w.embers[0]!.x).toBeGreaterThan(515);
  });

  it('an ember inside the hearth is delivered and scored', () => {
    const base = emptyLevel();
    const w = createWorld({ ...base, embers: [{ x: base.hearth.x, y: base.hearth.y }, { x: 100, y: 100 }], recipe: { ...base.recipe, quota: 2, embers: 2 } });
    const events = run(w, DT);
    expect(events.find((e) => e.type === 'delivered')).toMatchObject({ points: 100, combo: 1 });
    expect(w.delivered).toBe(1);
    expect(w.score.total).toBe(100);
  });

  it('frost puts embers out', () => {
    const base = emptyLevel();
    const w = createWorld({ ...base, embers: [{ x: 300, y: 300 }], frost: [{ x: 300, y: 300, r: 30 }] });
    const events = run(w, DT);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lost', cause: 'frost' }));
    expect(w.lost).toBe(1);
  });

  it('wisps hunt embers', () => {
    const w = createWorld(emptyLevel({ drover: { x: 900, y: 550 }, embers: [{ x: 300, y: 300 }, { x: 600, y: 300 }], wisps: [{ x: 240, y: 300 }] }));
    const events = run(w, 7);
    expect(events).toContainEqual(expect.objectContaining({ type: 'lost', cause: 'wisp' }));
  });

  it('walls stop embers', () => {
    const w = createWorld(emptyLevel({ drover: { x: 900, y: 50 }, embers: [{ x: 300, y: 300 }], walls: [{ x: 310, y: 200, w: 30, h: 200 }] }));
    expect(w.outcome).toBe('running');
    for (let i = 0; i < 120; i++) {
      w.embers[0]!.vx = 150;
      step(w, NO_INPUT, DT);
      expect(w.outcome).toBe('running');
      expect(w.embers[0]!.x).toBeLessThanOrEqual(310 - 6 + 0.001);
    }
  });

  it('runs out of time and fails', () => {
    const base = emptyLevel();
    const w = createWorld({ ...base, recipe: { ...base.recipe, time: 1 } });
    const events = run(w, 1.2);
    expect(events).toContainEqual({ type: 'failed', reason: 'time' });
    expect(w.outcome).toBe('lost');
  });

  it('fails early when the quota can no longer be reached', () => {
    const base = emptyLevel();
    const w = createWorld({ ...base, embers: [{ x: 300, y: 300 }], frost: [{ x: 300, y: 300, r: 30 }], recipe: { ...base.recipe, quota: 1, embers: 1 } });
    expect(run(w, DT)).toContainEqual({ type: 'failed', reason: 'embers' });
  });

  it('flare has a cooldown', () => {
    const w = createWorld(emptyLevel());
    const flare = (): StepInput => ({ move: { x: 0, y: 0 }, target: null, flare: true });
    const events = run(w, 1, flare);
    expect(events.filter((e) => e.type === 'flare')).toHaveLength(1);
    const more = run(w, 3, flare);
    expect(more.filter((e) => e.type === 'flare')).toHaveLength(1);
  });

  it('the simple herding autopilot clears the opening levels (they are playable)', () => {
    for (const n of [1, 2, 3]) {
      const w = createWorld(generateLevel(n));
      run(w, w.level.recipe.time, autopilot);
      expect(w.outcome).toBe('won');
      expect(w.bonus!.total).toBeGreaterThan(0);
    }
  });

  it('standing still loses: the embers do not walk home by themselves', () => {
    const w = createWorld(generateLevel(1));
    run(w, w.level.recipe.time + 1);
    expect(w.outcome).toBe('lost');
  });

  it('wisps sleep at the start and rest after a catch', () => {
    const w = createWorld(emptyLevel({ drover: { x: 900, y: 550 }, embers: [{ x: 20, y: 20 }, { x: 30, y: 25 }, { x: 700, y: 500 }], wisps: [{ x: 70, y: 70 }] }));
    expect(run(w, 1).filter((e) => e.type === 'lost')).toHaveLength(0);
    let caughtAt = -1;
    for (let i = 0; i < 8 * 60 && caughtAt < 0; i++) {
      if (step(w, NO_INPUT, DT).some((e) => e.type === 'lost')) caughtAt = w.time;
    }
    expect(caughtAt).toBeGreaterThanOrEqual(4);
    expect(w.wisps[0]!.rest).toBeCloseTo(5, 1);
  });
});
