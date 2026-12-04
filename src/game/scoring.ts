// Scoring rules, kept apart from the simulation so they are easy to test.

export const EMBER_POINTS = 100;
export const COMBO_WINDOW = 1.6; // seconds between deliveries to keep a combo
export const MAX_COMBO = 5;
export const TIME_BONUS_PER_SECOND = 10;
export const PERFECT_BONUS = 500;

export interface ScoreState {
  total: number;
  level: number;
  combo: number;
  bestCombo: number;
  lastDeliverAt: number;
}

export function createScore(total = 0): ScoreState {
  return { total, level: 0, combo: 0, bestCombo: 0, lastDeliverAt: -Infinity };
}

/** Registers a delivered ember at sim time `t`. Returns the points it earned. */
export function deliver(s: ScoreState, t: number): { points: number; combo: number } {
  s.combo = t - s.lastDeliverAt <= COMBO_WINDOW ? Math.min(s.combo + 1, MAX_COMBO) : 1;
  s.lastDeliverAt = t;
  s.bestCombo = Math.max(s.bestCombo, s.combo);
  const points = EMBER_POINTS * s.combo;
  s.level += points;
  s.total += points;
  return { points, combo: s.combo };
}

/** Losing an ember breaks the combo. */
export function breakCombo(s: ScoreState): void {
  s.combo = 0;
  s.lastDeliverAt = -Infinity;
}

export interface LevelBonus {
  time: number;
  perfect: number;
  total: number;
}

export function levelBonus(timeLeft: number, lost: number): LevelBonus {
  const time = Math.max(0, Math.floor(timeLeft)) * TIME_BONUS_PER_SECOND;
  const perfect = lost === 0 ? PERFECT_BONUS : 0;
  return { time, perfect, total: time + perfect };
}

export function applyBonus(s: ScoreState, bonus: LevelBonus): void {
  s.level += bonus.total;
  s.total += bonus.total;
}
