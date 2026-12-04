// A small particle system. Pure data plus a seeded RNG so it can be tested;
// the renderer decides what each kind looks like.

import type { Rng } from './rng';

export type ParticleKind = 'spark' | 'smoke' | 'frost' | 'ring';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

export class ParticleSystem {
  readonly particles: Particle[] = [];

  constructor(
    private readonly rng: Rng,
    public max = 600,
  ) {}

  burst(kind: ParticleKind, x: number, y: number, count: number, speed = 120, life = 0.8): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.max) this.particles.shift();
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.3 + this.rng() * 0.7);
      const l = life * (0.6 + this.rng() * 0.4);
      this.particles.push({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, maxLife: l, size: 1.5 + this.rng() * 2.5 });
    }
  }

  ring(x: number, y: number, radius: number, life = 0.45): void {
    this.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, life, maxLife: life, size: radius });
  }

  update(dt: number): void {
    const drag = Math.exp(-3 * dt);
    let w = 0;
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vx *= drag;
      p.vy *= drag;
      if (p.kind === 'smoke') p.vy -= 30 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this.particles[w++] = p;
    }
    this.particles.length = w;
  }

  clear(): void {
    this.particles.length = 0;
  }
}
