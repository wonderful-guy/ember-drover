// Canvas 2D renderer. Reads the world, never changes it. Everything is drawn
// with shapes and gradients: no images, no fonts beyond the system UI font.

import type { Viewport } from '../game/input';
import { WORLD_H, WORLD_W } from '../game/levels';
import type { ParticleSystem } from '../game/particles';
import { createRng } from '../game/rng';
import { lerp } from '../game/vec';
import { FLARE, PUSH, type World } from '../game/world';
import type { Palette } from './palette';

export interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
}

export interface RenderOptions {
  palette: Palette;
  reducedMotion: boolean;
  /** wall clock seconds, for ambient animation */
  clock: number;
  shake: number;
  hud: boolean;
  lives: number;
  levelNumber: number;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export class Renderer {
  private stars: { x: number; y: number; r: number; tw: number }[];

  constructor(private readonly ctx: CanvasRenderingContext2D) {
    const rng = createRng(1234);
    this.stars = Array.from({ length: 90 }, () => ({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 0.4 + rng() * 1.2, tw: rng() * Math.PI * 2 }));
  }

  draw(world: World, alpha: number, particles: ParticleSystem, floats: FloatText[], vp: Viewport, dpr: number, o: RenderOptions): void {
    const { ctx } = this;
    const p = o.palette;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    let sx = 0;
    let sy = 0;
    if (o.shake > 0 && !o.reducedMotion) {
      sx = (Math.random() - 0.5) * o.shake;
      sy = (Math.random() - 0.5) * o.shake;
    }
    ctx.setTransform(vp.scale * dpr, 0, 0, vp.scale * dpr, (vp.offsetX + sx) * dpr, (vp.offsetY + sy) * dpr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();

    this.background(p, o);
    this.winds(world, p, o);
    this.frost(world, p, o);
    this.walls(world, p);
    this.hearth(world, alpha, p, o);
    this.embers(world, alpha, p, o);
    this.wisps(world, alpha, p, o);
    this.drover(world, alpha, p);
    this.particles(particles, p);
    this.floats(floats, p);
    ctx.restore();
    if (o.hud) this.hud(world, p, o);
  }

  private background(p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    g.addColorStop(0, p.skyTop);
    g.addColorStop(1, p.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = p.star;
    for (const s of this.stars) {
      const a = o.reducedMotion ? 0.6 : 0.4 + 0.4 * Math.sin(o.clock * 1.3 + s.tw);
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private winds(world: World, p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    for (const w of world.level.winds) {
      const r = w.rect;
      ctx.fillStyle = p.wind;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      // Moving streaks show direction.
      ctx.strokeStyle = p.wind;
      ctx.lineWidth = 2;
      const horizontal = w.fx !== 0;
      const dir = Math.sign(horizontal ? w.fx : w.fy);
      const t = o.reducedMotion ? 0 : o.clock * 60 * dir;
      const span = horizontal ? r.w : r.h;
      for (let i = 0; i < 14; i++) {
        const lane = ((i * 37) % 100) / 100;
        const along = (((i * 131 + t) % span) + span) % span;
        ctx.beginPath();
        if (horizontal) {
          const y = r.y + 10 + lane * (r.h - 20);
          ctx.moveTo(r.x + along, y);
          ctx.lineTo(r.x + along - 22 * dir, y);
        } else {
          const x = r.x + 10 + lane * (r.w - 20);
          ctx.moveTo(x, r.y + along);
          ctx.lineTo(x, r.y + along - 22 * dir);
        }
        ctx.stroke();
      }
    }
  }

  private frost(world: World, p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    for (const f of world.level.frost) {
      const g = ctx.createRadialGradient(f.x, f.y, f.r * 0.2, f.x, f.y, f.r);
      g.addColorStop(0, p.frost);
      g.addColorStop(1, 'rgba(170,215,245,0.08)');
      ctx.fillStyle = g;
      ctx.beginPath();
      // A spiky star outline: frost reads as "sharp" without relying on color.
      const spikes = 10;
      const rot = o.reducedMotion ? 0 : o.clock * 0.15;
      for (let i = 0; i <= spikes * 2; i++) {
        const a = rot + (i / (spikes * 2)) * Math.PI * 2;
        const rr = i % 2 === 0 ? f.r * 1.08 : f.r * 0.82;
        const x = f.x + Math.cos(a) * rr;
        const y = f.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.frostEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Snowflake strokes in the middle.
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        ctx.moveTo(f.x - Math.cos(a) * f.r * 0.45, f.y - Math.sin(a) * f.r * 0.45);
        ctx.lineTo(f.x + Math.cos(a) * f.r * 0.45, f.y + Math.sin(a) * f.r * 0.45);
      }
      ctx.stroke();
    }
  }

  private walls(world: World, p: Palette): void {
    const { ctx } = this;
    for (const w of world.level.walls) {
      const g = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
      g.addColorStop(0, p.wallTop);
      g.addColorStop(1, p.wall);
      ctx.fillStyle = g;
      roundRect(ctx, w.x, w.y, w.w, w.h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private hearth(world: World, alpha: number, p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    const h = world.hearth;
    const x = lerp(h.px, h.x, alpha);
    const y = lerp(h.py, h.y, alpha);
    const pulse = o.reducedMotion ? 0 : Math.sin(o.clock * 2.4) * 4;
    const g = ctx.createRadialGradient(x, y, 4, x, y, h.r * 1.9 + pulse);
    g.addColorStop(0, p.hearthGlow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, h.r * 1.9 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.hearth;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = o.reducedMotion ? 0 : -o.clock * 12;
    ctx.beginPath();
    ctx.arc(x, y, h.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // A small house shape in the middle: home.
    ctx.fillStyle = p.hearth;
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 13, y - 2);
    ctx.lineTo(x + 9, y - 2);
    ctx.lineTo(x + 9, y + 11);
    ctx.lineTo(x - 9, y + 11);
    ctx.lineTo(x - 9, y - 2);
    ctx.lineTo(x - 13, y - 2);
    ctx.closePath();
    ctx.fill();
    // Count of embers already home, shown as a ring of dots.
    const n = world.delivered;
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(n, 1)) * Math.PI * 2 + (o.reducedMotion ? 0 : o.clock * 0.6);
      ctx.fillStyle = p.ember;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * (h.r - 10), y + Math.sin(a) * (h.r - 10), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private embers(world: World, alpha: number, p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    for (const e of world.embers) {
      if (e.state !== 'free') continue;
      const x = lerp(e.px, e.x, alpha);
      const y = lerp(e.py, e.y, alpha);
      const flicker = o.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(o.clock * 9 + e.id * 1.7);
      const g = ctx.createRadialGradient(x, y, 0, x, y, e.r * 3.2);
      g.addColorStop(0, p.ember);
      g.addColorStop(1, 'rgba(230,159,0,0)');
      ctx.globalAlpha = 0.55 * flicker;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, e.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Short trail along the velocity.
      ctx.strokeStyle = p.ember;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - e.vx * 0.06, y - e.vy * 0.06);
      ctx.stroke();
      ctx.fillStyle = p.emberCore;
      ctx.beginPath();
      ctx.arc(x, y, e.r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private wisps(world: World, alpha: number, p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    for (const w of world.wisps) {
      const x = lerp(w.px, w.x, alpha);
      const y = lerp(w.py, w.y, alpha);
      const wob = o.reducedMotion ? 0 : Math.sin(o.clock * 5 + x * 0.05) * 2;
      ctx.fillStyle = p.wisp;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      // A ghostly blob with a wavy hem.
      ctx.arc(x, y - 2, w.r, Math.PI, 0);
      for (let i = 0; i <= 4; i++) {
        const hx = x + w.r - (i * w.r * 2) / 4;
        ctx.lineTo(hx, y + w.r * 0.8 + (i % 2 === 0 ? wob : -wob));
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.wispEye;
      const lx = Math.sign(w.vx) * 2;
      ctx.beginPath();
      ctx.arc(x - 4 + lx, y - 3, 2.6, 0, Math.PI * 2);
      ctx.arc(x + 4 + lx, y - 3, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drover(world: World, alpha: number, p: Palette): void {
    const { ctx } = this;
    const d = world.drover;
    const x = lerp(d.px, d.x, alpha);
    const y = lerp(d.py, d.y, alpha);
    const flaring = d.flareTime > 0;
    const radius = flaring ? FLARE.radius : PUSH.radius;
    ctx.fillStyle = p.droverRing;
    ctx.globalAlpha = flaring ? 0.9 : 0.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = p.drover;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Lantern body.
    const g = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, d.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, p.drover);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, d.r, 0, Math.PI * 2);
    ctx.fill();
    // Flare cooldown arc.
    if (d.flareCooldown > 0) {
      ctx.strokeStyle = p.text;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, d.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - d.flareCooldown / FLARE.cooldown));
      ctx.stroke();
    }
  }

  private particles(ps: ParticleSystem, p: Palette): void {
    const { ctx } = this;
    for (const q of ps.particles) {
      const t = q.life / q.maxLife;
      ctx.globalAlpha = Math.max(0, t);
      if (q.kind === 'ring') {
        ctx.strokeStyle = p.drover;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (1 - t * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = q.kind === 'spark' ? p.hearth : q.kind === 'frost' ? p.frostEdge : 'rgba(140,140,160,1)';
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.size * (q.kind === 'smoke' ? 2 - t : t + 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private floats(list: FloatText[], p: Palette): void {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.font = `700 16px ${FONT}`;
    for (const f of list) {
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.fillStyle = p.text;
      ctx.fillText(f.text, f.x, f.y - (1 - f.life / f.maxLife) * 24);
    }
    ctx.globalAlpha = 1;
  }

  private hud(world: World, p: Palette, o: RenderOptions): void {
    const { ctx } = this;
    const r = world.level.recipe;
    ctx.font = `600 15px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, WORLD_W, 34);
    ctx.fillStyle = p.text;
    ctx.textAlign = 'left';
    ctx.fillText(`Level ${o.levelNumber}  ${r.name}`, 12, 17);
    // Embers home vs quota.
    ctx.textAlign = 'center';
    const remaining = world.embers.filter((e) => e.state === 'free').length;
    ctx.fillText(`Home ${world.delivered} / ${r.quota}    Left ${remaining}`, WORLD_W / 2, 17);
    // Lives as small lanterns.
    ctx.textAlign = 'right';
    ctx.fillText(`${world.score.total.toLocaleString()}`, WORLD_W - 12, 17);
    for (let i = 0; i < o.lives; i++) {
      ctx.fillStyle = p.drover;
      ctx.beginPath();
      ctx.arc(WORLD_W - 120 - i * 18, 17, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Time bar along the bottom of the HUD strip.
    const t = world.timeLeft / r.time;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 34, WORLD_W, 4);
    ctx.fillStyle = world.timeLeft < 10 ? p.danger : p.hearth;
    ctx.fillRect(0, 34, WORLD_W * t, 4);
    if (world.timeLeft < 10) {
      ctx.textAlign = 'center';
      ctx.font = `700 22px ${FONT}`;
      ctx.fillStyle = p.danger;
      ctx.fillText(`${Math.ceil(world.timeLeft)}`, WORLD_W / 2, 60);
    }
    if (world.score.combo > 1 && world.time - world.score.lastDeliverAt < 1.6) {
      ctx.textAlign = 'left';
      ctx.font = `700 18px ${FONT}`;
      ctx.fillStyle = p.hearth;
      ctx.fillText(`combo x${world.score.combo}`, 12, 58);
    }
    ctx.textBaseline = 'alphabetic';
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
