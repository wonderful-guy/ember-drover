import { describe, expect, it } from 'vitest';
import { initialState, isRunning, reduce, START_LIVES, type GameState } from '../src/game/state';

const playing = (over: Partial<GameState> = {}): GameState => ({ screen: 'playing', level: 1, lives: START_LIVES, score: 0, ...over });

describe('screen state machine', () => {
  it('title -> playing starts a fresh run', () => {
    const s = reduce(initialState, { type: 'START' });
    expect(s).toEqual({ screen: 'playing', level: 1, lives: 3, score: 0 });
    expect(isRunning(s)).toBe(true);
  });

  it('title <-> how to play', () => {
    const h = reduce(initialState, { type: 'HOWTO' });
    expect(h.screen).toBe('howto');
    expect(reduce(h, { type: 'BACK' }).screen).toBe('title');
  });

  it('pause and resume, without losing progress', () => {
    const p = reduce(playing({ level: 4, score: 900 }), { type: 'PAUSE' });
    expect(p.screen).toBe('paused');
    expect(isRunning(p)).toBe(false);
    const back = reduce(p, { type: 'TOGGLE_PAUSE' });
    expect(back).toEqual(playing({ level: 4, score: 900 }));
  });

  it('winning banks the score and offers the next level', () => {
    const s = reduce(playing({ level: 2 }), { type: 'LEVEL_WON', score: 1500 });
    expect(s).toMatchObject({ screen: 'levelComplete', score: 1500 });
    expect(reduce(s, { type: 'NEXT' })).toMatchObject({ screen: 'playing', level: 3 });
  });

  it('clearing level 12 shows the victory screen, then endless continues', () => {
    const v = reduce(playing({ level: 12 }), { type: 'LEVEL_WON', score: 9000 });
    expect(v.screen).toBe('victory');
    expect(reduce(v, { type: 'NEXT' })).toMatchObject({ screen: 'playing', level: 13 });
  });

  it('failing costs a life; the last life ends the game', () => {
    const f = reduce(playing({ lives: 2 }), { type: 'LEVEL_FAILED' });
    expect(f).toMatchObject({ screen: 'levelFailed', lives: 1 });
    expect(reduce(f, { type: 'RETRY' })).toMatchObject({ screen: 'playing', lives: 1 });
    const over = reduce(playing({ lives: 1 }), { type: 'LEVEL_FAILED' });
    expect(over).toMatchObject({ screen: 'gameOver', lives: 0 });
    expect(reduce(over, { type: 'START' })).toEqual(playing());
  });

  it('ignores events that do not apply to the current screen', () => {
    const p = playing();
    expect(reduce(p, { type: 'NEXT' })).toBe(p);
    expect(reduce(initialState, { type: 'PAUSE' })).toBe(initialState);
    expect(reduce(reduce(p, { type: 'PAUSE' }), { type: 'LEVEL_WON', score: 5 }).screen).toBe('paused');
  });

  it('quitting from pause returns to the title', () => {
    expect(reduce(reduce(playing({ level: 5 }), { type: 'PAUSE' }), { type: 'QUIT' })).toEqual(initialState);
  });
});
