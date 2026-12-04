import { describe, expect, it } from 'vitest';
import { createRng, hashSeed, int, pick, range } from '../src/game/rng';

describe('seeded rng', () => {
  it('same seed gives the same sequence', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(Array.from({ length: 20 }, a)).toEqual(Array.from({ length: 20 }, b));
  });

  it('different seeds diverge', () => {
    expect(createRng(1)()).not.toBe(createRng(2)());
  });

  it('stays in [0, 1) and is roughly uniform', () => {
    const r = createRng(9);
    let sum = 0;
    for (let i = 0; i < 10_000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / 10_000).toBeGreaterThan(0.47);
    expect(sum / 10_000).toBeLessThan(0.53);
  });

  it('helpers respect their bounds', () => {
    const r = createRng(3);
    for (let i = 0; i < 500; i++) {
      const n = int(r, 2, 5);
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(5);
      const f = range(r, -1, 1);
      expect(f).toBeGreaterThanOrEqual(-1);
      expect(f).toBeLessThan(1);
    }
    expect(['a']).toContain(pick(r, ['a']));
    expect(() => pick(r, [])).toThrow();
  });

  it('hashSeed is stable for strings', () => {
    expect(hashSeed('ember')).toBe(hashSeed('ember'));
    expect(hashSeed('ember')).not.toBe(hashSeed('embers'));
  });
});
