import { describe, expect, it } from 'vitest';
import { applyBonus, breakCombo, COMBO_WINDOW, createScore, deliver, levelBonus, MAX_COMBO, PERFECT_BONUS } from '../src/game/scoring';

describe('scoring', () => {
  it('single deliveries are worth 100', () => {
    const s = createScore();
    expect(deliver(s, 1)).toEqual({ points: 100, combo: 1 });
    expect(deliver(s, 10)).toEqual({ points: 100, combo: 1 });
    expect(s.total).toBe(200);
  });

  it('quick deliveries build a combo up to the cap', () => {
    const s = createScore();
    const pts = [0, 0.5, 1, 1.5, 2, 2.5, 3].map((t) => deliver(s, t).points);
    expect(pts).toEqual([100, 200, 300, 400, 500, 500, 500]);
    expect(s.bestCombo).toBe(MAX_COMBO);
  });

  it('the combo resets after the window', () => {
    const s = createScore();
    deliver(s, 0);
    expect(deliver(s, COMBO_WINDOW + 0.01).combo).toBe(1);
  });

  it('losing an ember breaks the combo', () => {
    const s = createScore();
    deliver(s, 0);
    breakCombo(s);
    expect(deliver(s, 0.2).combo).toBe(1);
  });

  it('level bonus rewards time left and losing nothing', () => {
    expect(levelBonus(12.9, 0)).toEqual({ time: 120, perfect: PERFECT_BONUS, total: 120 + PERFECT_BONUS });
    expect(levelBonus(-3, 2)).toEqual({ time: 0, perfect: 0, total: 0 });
    const s = createScore(1000);
    applyBonus(s, levelBonus(5, 1));
    expect(s.total).toBe(1050);
  });
});
