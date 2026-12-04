// Input mapping. Keyboard codes map to actions; pointer positions map from
// screen pixels to world units through the current viewport.

import type { StepInput } from './world';
import type { Vec } from './vec';

export type Action = 'up' | 'down' | 'left' | 'right' | 'flare' | 'pause' | 'confirm' | 'mute';

export const KEY_BINDINGS: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'flare',
  ShiftLeft: 'flare',
  ShiftRight: 'flare',
  KeyP: 'pause',
  Escape: 'pause',
  Enter: 'confirm',
  KeyM: 'mute',
};

export function mapKey(code: string): Action | null {
  return KEY_BINDINGS[code] ?? null;
}

/** Direction from held keys, normalized so diagonals are not faster. */
export function moveVector(held: ReadonlySet<Action>): Vec {
  const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  const y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
  const l = Math.hypot(x, y);
  return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
}

export interface Viewport {
  /** CSS pixel size of the canvas */
  width: number;
  height: number;
  /** world units -> CSS pixels */
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Fits the world into the canvas, centered, keeping its aspect ratio. */
export function computeViewport(cssW: number, cssH: number, worldW: number, worldH: number): Viewport {
  const scale = Math.max(0.01, Math.min(cssW / worldW, cssH / worldH));
  return { width: cssW, height: cssH, scale, offsetX: (cssW - worldW * scale) / 2, offsetY: (cssH - worldH * scale) / 2 };
}

export function screenToWorld(x: number, y: number, vp: Viewport): Vec {
  return { x: (x - vp.offsetX) / vp.scale, y: (y - vp.offsetY) / vp.scale };
}

/**
 * Collects input between simulation steps. The DOM layer feeds it raw events;
 * the game loop takes one StepInput per fixed step.
 */
export class InputState {
  readonly held = new Set<Action>();
  private target: Vec | null = null;
  private flareQueued = false;

  /** Returns the action for UI handling (pause, mute, confirm), if any. */
  keyDown(code: string): Action | null {
    const a = mapKey(code);
    if (!a) return null;
    if (a === 'flare' && !this.held.has('flare')) this.flareQueued = true;
    this.held.add(a);
    return a;
  }

  keyUp(code: string): void {
    const a = mapKey(code);
    if (a) this.held.delete(a);
  }

  pointerDown(world: Vec): void {
    this.target = world;
  }

  pointerMove(world: Vec): void {
    if (this.target) this.target = world;
  }

  pointerUp(): void {
    this.target = null;
  }

  flare(): void {
    this.flareQueued = true;
  }

  /** Clears everything, for example when the window loses focus. */
  reset(): void {
    this.held.clear();
    this.target = null;
    this.flareQueued = false;
  }

  take(): StepInput {
    const flare = this.flareQueued;
    this.flareQueued = false;
    return { move: moveVector(this.held), target: this.target ? { ...this.target } : null, flare };
  }
}
