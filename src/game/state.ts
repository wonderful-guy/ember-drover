// Screen state machine. A pure reducer: (state, event) -> state. Events that
// make no sense on the current screen return the same state object.

import { CAMPAIGN_LENGTH } from './levels';

export type Screen = 'title' | 'howto' | 'playing' | 'paused' | 'levelComplete' | 'levelFailed' | 'gameOver' | 'victory';

export const START_LIVES = 3;

export interface GameState {
  screen: Screen;
  level: number;
  lives: number;
  /** score banked at the start of the current level */
  score: number;
}

export type GameEvent =
  | { type: 'START' }
  | { type: 'HOWTO' }
  | { type: 'BACK' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'LEVEL_WON'; score: number }
  | { type: 'LEVEL_FAILED' }
  | { type: 'NEXT' }
  | { type: 'RETRY' }
  | { type: 'RESTART_LEVEL' }
  | { type: 'QUIT' };

export const initialState: GameState = { screen: 'title', level: 1, lives: START_LIVES, score: 0 };

export function reduce(s: GameState, e: GameEvent): GameState {
  switch (s.screen) {
    case 'title':
      if (e.type === 'START') return { screen: 'playing', level: 1, lives: START_LIVES, score: 0 };
      if (e.type === 'HOWTO') return { ...s, screen: 'howto' };
      return s;
    case 'howto':
      if (e.type === 'BACK' || e.type === 'QUIT') return { ...s, screen: 'title' };
      if (e.type === 'START') return { screen: 'playing', level: 1, lives: START_LIVES, score: 0 };
      return s;
    case 'playing':
      if (e.type === 'PAUSE' || e.type === 'TOGGLE_PAUSE') return { ...s, screen: 'paused' };
      if (e.type === 'LEVEL_WON') {
        return { ...s, score: e.score, screen: s.level === CAMPAIGN_LENGTH ? 'victory' : 'levelComplete' };
      }
      if (e.type === 'LEVEL_FAILED') {
        const lives = s.lives - 1;
        return { ...s, lives, screen: lives > 0 ? 'levelFailed' : 'gameOver' };
      }
      return s;
    case 'paused':
      if (e.type === 'RESUME' || e.type === 'TOGGLE_PAUSE') return { ...s, screen: 'playing' };
      if (e.type === 'RESTART_LEVEL') return { ...s, screen: 'playing' };
      if (e.type === 'QUIT') return { ...initialState };
      return s;
    case 'levelComplete':
    case 'victory':
      if (e.type === 'NEXT') return { ...s, level: s.level + 1, screen: 'playing' };
      if (e.type === 'QUIT') return { ...initialState };
      return s;
    case 'levelFailed':
      if (e.type === 'RETRY') return { ...s, screen: 'playing' };
      if (e.type === 'QUIT') return { ...initialState };
      return s;
    case 'gameOver':
      if (e.type === 'START' || e.type === 'RETRY') return { screen: 'playing', level: 1, lives: START_LIVES, score: 0 };
      if (e.type === 'QUIT') return { ...initialState };
      return s;
  }
}

/** True when the simulation should advance. */
export const isRunning = (s: GameState): boolean => s.screen === 'playing';
