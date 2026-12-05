// Wires the pure game modules to the browser: canvas, input, audio, storage.

import { Sfx } from './audio';
import { autopilot } from './game/autopilot';
import { computeViewport, InputState, screenToWorld, type Viewport } from './game/input';
import { generateLevel, WORLD_H, WORLD_W } from './game/levels';
import { startLoop } from './game/loop';
import { ParticleSystem } from './game/particles';
import { createRng } from './game/rng';
import { initialState, reduce, type GameEvent, type GameState } from './game/state';
import { loadRecords, loadSettings, memoryStorage, recordRun, saveSettings, type Settings, type StorageLike } from './game/storage';
import { createWorld, FLARE, step, type SimEvent, type World } from './game/world';
import { DEFAULT_PALETTE, HIGH_CONTRAST_PALETTE } from './render/palette';
import { Renderer, type FloatText } from './render/renderer';
import { initPage } from './page';
import { overlayHtml, type OverlayView } from './ui';
import '@fontsource-variable/inter';
import './style.css';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>('#game');
const overlay = $<HTMLDivElement>('#overlay');
const live = $<HTMLDivElement>('#live');
const hudControls = $<HTMLDivElement>('#hud-controls');
const pauseBtn = $<HTMLButtonElement>('#btn-pause');
const muteBtn = $<HTMLButtonElement>('#btn-mute');
const flareBtn = $<HTMLButtonElement>('#btn-flare');
const ctx = canvas.getContext('2d', { alpha: false })!;

function pickStorage(): StorageLike {
  try {
    const k = '__ember_drover_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return memoryStorage();
  }
}

const storage = pickStorage();
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = window.matchMedia('(pointer: coarse)');
let settings: Settings = loadSettings(storage, reducedMotionQuery.matches);
let records = loadRecords(storage);
let state: GameState = initialState;
let result: OverlayView['result'];

const sfx = new Sfx();
const input = new InputState();
const renderer = new Renderer(ctx);
const particles = new ParticleSystem(createRng(7));
let floats: FloatText[] = [];
let world: World = createWorld(generateLevel(1));
let attract = true;
let attractRound = 0;
let clock = 0;
let shake = 0;
let lastTick = -1;
let vp: Viewport = computeViewport(1, 1, WORLD_W, WORLD_H);
let dpr = 1;
const syncPage = initPage();
let shownScreen: GameState['screen'] | null = null;

// ---- settings ----------------------------------------------------------

function applySettings(): void {
  sfx.muted = settings.muted;
  particles.max = settings.reducedMotion ? 150 : 600;
  document.body.classList.toggle('high-contrast', settings.highContrast);
  muteBtn.setAttribute('aria-pressed', String(!settings.muted));
  muteBtn.setAttribute('aria-label', settings.muted ? 'Sound is off' : 'Sound is on');
}

function updateSetting(key: keyof Settings | 'sound', value: boolean): void {
  if (key === 'sound') settings = { ...settings, muted: !value };
  else settings = { ...settings, [key]: value };
  saveSettings(storage, settings);
  applySettings();
}

// ---- state transitions -------------------------------------------------

function announce(text: string): void {
  live.textContent = text;
}

function startLevel(): void {
  world = createWorld(generateLevel(state.level), state.score);
  attract = false;
  particles.clear();
  floats = [];
  lastTick = -1;
  input.reset();
  const r = world.level.recipe;
  announce(`Level ${state.level}, ${r.name}. Bring ${r.quota} of ${r.embers} embers home in ${r.time} seconds.`);
}

function startAttract(): void {
  world = createWorld(generateLevel(1 + (attractRound++ % 3)));
  attract = true;
  particles.clear();
  floats = [];
}

function dispatch(e: GameEvent): void {
  const prev = state;
  const next = reduce(state, e);
  if (next === prev) return;
  state = next;

  if (state.screen === 'playing' && (prev.screen !== 'paused' || e.type === 'RESTART_LEVEL')) startLevel();
  if (state.screen === 'title' && prev.screen !== 'howto' && prev.screen !== 'title') {
    // Quitting a run: keep its banked score.
    if (prev.score > 0) records = recordRun(storage, prev.score, prev.level).records;
    startAttract();
    result = undefined;
  }
  if (state.screen === 'gameOver') {
    const r = recordRun(storage, state.score, state.level);
    records = r.records;
    result = { ...(result ?? { delivered: 0, lost: 0, bestCombo: 0 }), rank: r.rank };
    announce(`Game over. Final score ${state.score}.`);
  }
  if (state.screen === 'paused') announce('Paused.');
  if (state.screen === 'playing' && prev.screen === 'paused' && e.type !== 'RESTART_LEVEL') announce('Resumed.');
  if (state.screen === 'levelComplete' || state.screen === 'victory') announce(`Level ${state.level} cleared. Score ${state.score}.`);
  if (state.screen === 'levelFailed') announce(`Level failed. ${state.lives} lanterns left.`);
  renderOverlay();
}

function renderOverlay(): void {
  const playing = state.screen === 'playing';
  hudControls.hidden = !playing;
  flareBtn.hidden = !(playing && coarsePointer.matches);
  document.body.dataset.screen = state.screen;
  syncPage({ screen: state.screen, level: state.level, bestLevel: records.bestLevel });
  if (playing) {
    // The last menu stays in place while the overlay fades out. CSS hides it from focus and clicks.
    overlay.classList.remove('is-open');
    shownScreen = null;
    canvas.focus({ preventScroll: true });
    return;
  }
  const view: OverlayView = {
    screen: state.screen,
    level: state.level,
    levelName: world.level.recipe.name,
    lives: state.lives,
    score: state.score,
    records,
    settings,
    result,
  };
  // Only a change of screen plays the entrance. A settings change redraws in place.
  const enter = shownScreen !== state.screen ? ' enter' : '';
  shownScreen = state.screen;
  overlay.innerHTML = `<div class="panel${enter}" role="dialog" aria-modal="true" aria-labelledby="overlay-title">${overlayHtml(view)}</div>`;
  overlay.classList.add('is-open');
  overlay.querySelector<HTMLButtonElement>('button.primary')?.focus({ preventScroll: true });
}

// ---- simulation --------------------------------------------------------

function handle(events: SimEvent[]): void {
  const few = settings.reducedMotion;
  for (const ev of events) {
    switch (ev.type) {
      case 'delivered':
        particles.burst('spark', ev.x, ev.y, few ? 5 : 16, 140, 0.7);
        floats.push({ x: ev.x, y: ev.y - 10, text: ev.combo > 1 ? `+${ev.points} x${ev.combo}` : `+${ev.points}`, life: 0.9, maxLife: 0.9 });
        if (!attract) sfx.play('deliver', ev.combo);
        break;
      case 'lost':
        particles.burst(ev.cause === 'frost' ? 'frost' : 'smoke', ev.x, ev.y, few ? 4 : 14, 80, 0.9);
        if (!attract) {
          sfx.play('lost');
          shake = 6;
        }
        break;
      case 'flare':
        particles.ring(ev.x, ev.y, FLARE.radius);
        if (!attract) sfx.play('flare');
        break;
      case 'won':
      case 'failed':
        break;
    }
  }
}

function update(dt: number): void {
  clock += dt;
  shake = Math.max(0, shake - dt * 30);
  const playing = state.screen === 'playing';
  if (playing) {
    handle(step(world, input.take(), dt));
    const secs = Math.ceil(world.timeLeft);
    if (world.outcome === 'running' && secs <= 10 && secs !== lastTick) {
      lastTick = secs;
      sfx.play('tick');
    }
    if (world.outcome !== 'running') {
      result = {
        delivered: world.delivered,
        lost: world.lost,
        bonus: world.bonus,
        reason: world.failReason,
        bestCombo: world.score.bestCombo,
      };
      if (world.outcome === 'won') {
        sfx.play('win');
        dispatch({ type: 'LEVEL_WON', score: world.score.total });
      } else {
        sfx.play('fail');
        dispatch({ type: 'LEVEL_FAILED' });
      }
    }
  } else if (attract) {
    handle(step(world, autopilot(world), dt));
    if (world.outcome !== 'running') startAttract();
  }
  if (playing || attract) {
    particles.update(dt);
    for (const f of floats) f.life -= dt;
    floats = floats.filter((f) => f.life > 0);
  }
}

function render(alpha: number): void {
  const moving = state.screen === 'playing' || attract;
  renderer.draw(world, moving ? alpha : 1, particles, floats, vp, dpr, {
    palette: settings.highContrast ? HIGH_CONTRAST_PALETTE : DEFAULT_PALETTE,
    reducedMotion: settings.reducedMotion,
    clock,
    shake,
    hud: !attract,
    lives: state.lives,
    levelNumber: state.level,
  });
}

// ---- canvas sizing -----------------------------------------------------

function resize(): void {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  vp = computeViewport(rect.width, rect.height, WORLD_W, WORLD_H);
  // Keep the pause and mute buttons inside the play field, under the HUD strip.
  const app = document.getElementById('app')!;
  app.style.setProperty('--field-top', `${Math.round(vp.offsetY + 42 * vp.scale)}px`);
  app.style.setProperty('--field-right', `${Math.round(vp.offsetX + 8)}px`);
  app.style.setProperty('--field-bottom', `${Math.round(vp.offsetY + 12)}px`);
}

new ResizeObserver(resize).observe(canvas);
let dprQuery: MediaQueryList | null = null;
function watchDpr(): void {
  dprQuery?.removeEventListener('change', onDprChange);
  dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  dprQuery.addEventListener('change', onDprChange);
}
function onDprChange(): void {
  resize();
  watchDpr();
}
watchDpr();

// ---- input -------------------------------------------------------------

const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

window.addEventListener('keydown', (e) => {
  sfx.unlock();
  const inForm = e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement;
  if (state.screen !== 'playing' && inForm && (e.code === 'Space' || e.code === 'Enter')) return;
  const action = input.keyDown(e.code);
  if (state.screen === 'playing' && GAME_KEYS.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (action === 'pause') {
    if (state.screen === 'playing') dispatch({ type: 'PAUSE' });
    else if (state.screen === 'paused') dispatch({ type: 'RESUME' });
    else if (state.screen === 'howto') dispatch({ type: 'BACK' });
  } else if (action === 'mute') {
    updateSetting('sound', settings.muted);
    renderOverlayIfMenu();
  } else if (action === 'confirm' && state.screen !== 'playing') {
    overlay.querySelector<HTMLButtonElement>('button.primary')?.click();
  }
});
window.addEventListener('keyup', (e) => input.keyUp(e.code));

function pauseIfPlaying(): void {
  input.reset();
  if (state.screen === 'playing') dispatch({ type: 'PAUSE' });
}
window.addEventListener('blur', pauseIfPlaying);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying();
});

const pointers = new Set<number>();
let steering: number | null = null;
const toWorld = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return screenToWorld(e.clientX - r.left, e.clientY - r.top, vp);
};

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (state.screen !== 'playing') return;
  e.preventDefault();
  if (e.pointerType === 'mouse' && e.button === 2) {
    input.flare();
    return;
  }
  pointers.add(e.pointerId);
  canvas.setPointerCapture(e.pointerId);
  if (steering === null) {
    steering = e.pointerId;
    input.pointerDown(toWorld(e));
  } else {
    // A second finger while steering fires a flare.
    input.flare();
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === steering) input.pointerMove(toWorld(e));
});
const release = (e: PointerEvent) => {
  pointers.delete(e.pointerId);
  if (e.pointerId === steering) {
    steering = null;
    input.pointerUp();
  }
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const ACTIONS: Record<string, GameEvent> = {
  start: { type: 'START' },
  howto: { type: 'HOWTO' },
  back: { type: 'BACK' },
  resume: { type: 'RESUME' },
  restart: { type: 'RESTART_LEVEL' },
  quit: { type: 'QUIT' },
  next: { type: 'NEXT' },
  retry: { type: 'RETRY' },
};

overlay.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!target) return;
  sfx.unlock();
  sfx.play('click');
  const ev = ACTIONS[target.dataset.action ?? ''];
  if (ev) dispatch(ev);
});
overlay.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  const key = el.dataset.setting as keyof Settings | 'sound' | undefined;
  if (key) updateSetting(key, el.checked);
});

function renderOverlayIfMenu(): void {
  if (state.screen !== 'playing') {
    const focused = document.activeElement as HTMLElement | null;
    const key = focused?.dataset.setting;
    renderOverlay();
    if (key) overlay.querySelector<HTMLInputElement>(`[data-setting="${key}"]`)?.focus();
  }
}

pauseBtn.addEventListener('click', () => dispatch({ type: 'TOGGLE_PAUSE' }));
muteBtn.addEventListener('click', () => {
  sfx.unlock();
  updateSetting('sound', settings.muted);
});
flareBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  input.flare();
});

// ---- go ----------------------------------------------------------------

canvas.tabIndex = -1;
applySettings();
resize();
renderOverlay();
startLoop(update, render);
