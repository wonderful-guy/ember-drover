import { describe, expect, it } from 'vitest';
import { computeViewport, InputState, mapKey, moveVector, screenToWorld } from '../src/game/input';

describe('input mapping', () => {
  it('maps WASD and arrows to the same actions', () => {
    expect(mapKey('KeyW')).toBe('up');
    expect(mapKey('ArrowUp')).toBe('up');
    expect(mapKey('KeyD')).toBe('right');
    expect(mapKey('Space')).toBe('flare');
    expect(mapKey('Escape')).toBe('pause');
    expect(mapKey('KeyP')).toBe('pause');
    expect(mapKey('KeyM')).toBe('mute');
    expect(mapKey('KeyQ')).toBeNull();
  });

  it('normalizes diagonal movement and cancels opposites', () => {
    const v = moveVector(new Set(['up', 'right']));
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
    expect(v.x).toBeGreaterThan(0);
    expect(v.y).toBeLessThan(0);
    expect(moveVector(new Set(['left', 'right']))).toEqual({ x: 0, y: 0 });
  });

  it('a flare fires once per key press, not every frame it is held', () => {
    const i = new InputState();
    i.keyDown('Space');
    expect(i.take().flare).toBe(true);
    i.keyDown('Space'); // key repeat
    expect(i.take().flare).toBe(false);
    i.keyUp('Space');
    i.keyDown('Space');
    expect(i.take().flare).toBe(true);
  });

  it('pointer steering only while pressed', () => {
    const i = new InputState();
    i.pointerMove({ x: 1, y: 1 });
    expect(i.take().target).toBeNull();
    i.pointerDown({ x: 10, y: 20 });
    i.pointerMove({ x: 30, y: 40 });
    expect(i.take().target).toEqual({ x: 30, y: 40 });
    i.pointerUp();
    expect(i.take().target).toBeNull();
  });

  it('reset clears held keys (window blur)', () => {
    const i = new InputState();
    i.keyDown('KeyA');
    i.reset();
    expect(i.take().move).toEqual({ x: 0, y: 0 });
  });

  it('screen to world conversion respects letterboxing', () => {
    // A tall phone screen: the world is scaled to the width and centered vertically.
    const vp = computeViewport(480, 800, 960, 600);
    expect(vp.scale).toBe(0.5);
    expect(vp.offsetX).toBe(0);
    expect(vp.offsetY).toBe(250);
    expect(screenToWorld(240, 400, vp)).toEqual({ x: 480, y: 300 });
    expect(screenToWorld(0, 250, vp)).toEqual({ x: 0, y: 0 });
  });
});
