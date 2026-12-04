import { describe, expect, it } from 'vitest';
import { advance, STEP } from '../src/game/loop';
import { ParticleSystem } from '../src/game/particles';
import { createRng } from '../src/game/rng';
import { bestScore, loadRecords, loadSettings, memoryStorage, recordRun, saveSettings, TOP_N } from '../src/game/storage';

describe('fixed timestep', () => {
  it('runs whole steps and carries the remainder as alpha', () => {
    const r = advance(0, STEP * 2.5);
    expect(r.steps).toBe(2);
    expect(r.alpha).toBeCloseTo(0.5);
  });

  it('clamps huge frames so it never spirals', () => {
    const r = advance(0, 10);
    expect(r.steps).toBe(5);
    expect(r.acc).toBeLessThan(STEP);
  });

  it('runs 60 steps for a second of 144 Hz frames', () => {
    let acc = 0;
    let steps = 0;
    for (let i = 0; i < 144; i++) {
      const r = advance(acc, 1 / 144);
      acc = r.acc;
      steps += r.steps;
    }
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
  });
});

describe('particles', () => {
  it('bursts, ages and disappears', () => {
    const ps = new ParticleSystem(createRng(1));
    ps.burst('spark', 0, 0, 10, 100, 0.5);
    expect(ps.particles).toHaveLength(10);
    ps.update(0.2);
    expect(ps.particles.length).toBeGreaterThan(0);
    ps.update(1);
    expect(ps.particles).toHaveLength(0);
  });

  it('respects the cap (reduced motion uses a lower one)', () => {
    const ps = new ParticleSystem(createRng(1), 20);
    ps.burst('smoke', 0, 0, 50);
    expect(ps.particles).toHaveLength(20);
  });
});

describe('local storage', () => {
  it('keeps the top scores in order', () => {
    const s = memoryStorage();
    for (const score of [300, 100, 900, 500, 200, 700, 50]) recordRun(s, score, 3);
    const r = loadRecords(s);
    expect(r.top.map((e) => e.score)).toEqual([900, 700, 500, 300, 200]);
    expect(r.top).toHaveLength(TOP_N);
    expect(bestScore(r)).toBe(900);
  });

  it('reports the rank of a new run', () => {
    const s = memoryStorage();
    expect(recordRun(s, 100, 1).rank).toBe(1);
    expect(recordRun(s, 50, 1).rank).toBe(2);
    expect(recordRun(s, 500, 4).rank).toBe(1);
    expect(loadRecords(s).bestLevel).toBe(4);
  });

  it('survives corrupt data', () => {
    const s = memoryStorage();
    s.setItem('ember-drover:records:v1', '{not json');
    s.setItem('ember-drover:settings:v1', '"nope"');
    expect(loadRecords(s)).toEqual({ top: [], bestLevel: 0 });
    expect(loadSettings(s)).toEqual({ muted: false, reducedMotion: false, highContrast: false });
  });

  it('defaults reduced motion from the OS preference, then remembers the choice', () => {
    const s = memoryStorage();
    expect(loadSettings(s, true).reducedMotion).toBe(true);
    saveSettings(s, { muted: true, reducedMotion: false, highContrast: true });
    expect(loadSettings(s, true)).toEqual({ muted: true, reducedMotion: false, highContrast: true });
  });
});
