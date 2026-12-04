// Collision helpers. Everything that moves is a circle; walls are rectangles.

import { clamp, type Vec } from './vec';

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Body extends Circle {
  vx: number;
  vy: number;
}

export function circlesOverlap(a: Circle, b: Circle): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const r = a.r + b.r;
  return dx * dx + dy * dy < r * r;
}

export function pointInCircle(p: Vec, c: Circle): boolean {
  return (p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= c.r * c.r;
}

export function closestPointOnRect(p: Vec, r: Rect): Vec {
  return { x: clamp(p.x, r.x, r.x + r.w), y: clamp(p.y, r.y, r.y + r.h) };
}

export function circleRectOverlap(c: Circle, r: Rect): boolean {
  const q = closestPointOnRect(c, r);
  return (c.x - q.x) ** 2 + (c.y - q.y) ** 2 < c.r * c.r;
}

export function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
}

/**
 * Pushes a body out of a rectangle and removes (or bounces) the velocity
 * that points into it. Returns true if there was a collision.
 */
export function resolveCircleRect(b: Body, r: Rect, bounce = 0.4): boolean {
  const q = closestPointOnRect(b, r);
  let nx = b.x - q.x;
  let ny = b.y - q.y;
  const d2 = nx * nx + ny * ny;
  if (d2 >= b.r * b.r) return false;
  if (d2 < 1e-12) {
    // Center is inside the rectangle: push out along the shortest axis.
    const left = b.x - r.x;
    const right = r.x + r.w - b.x;
    const top = b.y - r.y;
    const bottom = r.y + r.h - b.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) [nx, ny] = [-1, 0];
    else if (m === right) [nx, ny] = [1, 0];
    else if (m === top) [nx, ny] = [0, -1];
    else [nx, ny] = [0, 1];
    const edge = m === left ? r.x : m === right ? r.x + r.w : m === top ? r.y : r.y + r.h;
    if (nx !== 0) b.x = edge + nx * b.r;
    else b.y = edge + ny * b.r;
  } else {
    const d = Math.sqrt(d2);
    nx /= d;
    ny /= d;
    b.x = q.x + nx * b.r;
    b.y = q.y + ny * b.r;
  }
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= (1 + bounce) * vn * nx;
    b.vy -= (1 + bounce) * vn * ny;
  }
  return true;
}

/** Keeps a body inside the arena, bouncing off the edges. */
export function resolveBounds(b: Body, w: number, h: number, bounce = 0.5): boolean {
  let hit = false;
  if (b.x < b.r) {
    b.x = b.r;
    b.vx = Math.abs(b.vx) * bounce;
    hit = true;
  } else if (b.x > w - b.r) {
    b.x = w - b.r;
    b.vx = -Math.abs(b.vx) * bounce;
    hit = true;
  }
  if (b.y < b.r) {
    b.y = b.r;
    b.vy = Math.abs(b.vy) * bounce;
    hit = true;
  } else if (b.y > h - b.r) {
    b.y = h - b.r;
    b.vy = -Math.abs(b.vy) * bounce;
    hit = true;
  }
  return hit;
}

/** Separates two overlapping bodies equally. */
export function separate(a: Body, b: Body): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const r = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  const d = Math.sqrt(d2) || 1e-6;
  const push = (r - d) / 2;
  const nx = d2 === 0 ? 1 : dx / d;
  const ny = d2 === 0 ? 0 : dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  return true;
}
