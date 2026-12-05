// DOM overlays for menus. Real buttons and checkboxes, so keyboard and screen
// reader users get focus, labels and Enter/Space for free.

import type { Screen } from './game/state';
import type { LevelBonus } from './game/scoring';
import type { Records, Settings } from './game/storage';

export interface OverlayView {
  screen: Screen;
  level: number;
  levelName: string;
  lives: number;
  score: number;
  records: Records;
  settings: Settings;
  result?: { delivered: number; lost: number; bonus?: LevelBonus; reason?: 'time' | 'embers'; rank?: number; bestCombo: number };
}

const icon = (d: string) => `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="${d}" /></svg>`;

const ICONS = {
  play: 'M6.5 4.5v11l9-5.5z',
  pause: 'M7 4.5v11M13 4.5v11',
  check: 'm4.5 10.5 3.5 3.5 7.5-8',
  cross: 'm5.5 5.5 9 9m0-9-9 9',
  star: 'm10 3.5 2 4.2 4.5.6-3.3 3.2.8 4.5-4-2.2-4 2.2.8-4.5L3.500 8.300l4.500-.6z',
  moon: 'M15.500 11.500A6 6 0 0 1 8.500 4.500a6 6 0 1 0 7 7z',
};

type Tone = 'accent' | 'pos' | 'neg' | 'warn';

const badge = (tone: Tone, path: string) => `<span class="badge ${tone}">${icon(path)}</span>`;

const switchRow = (key: string, label: string, on: boolean) =>
  `<label class="switch"><input type="checkbox" data-setting="${key}" ${on ? 'checked' : ''}><span class="track" aria-hidden="true"></span>${label}</label>`;

const settingsBlock = (s: Settings) => `
  <fieldset class="settings">
    <legend>Settings</legend>
    ${switchRow('sound', 'Sound', !s.muted)}
    ${switchRow('reducedMotion', 'Reduced motion', s.reducedMotion)}
    ${switchRow('highContrast', 'High contrast', s.highContrast)}
  </fieldset>`;

const scores = (r: Records) =>
  r.top.length === 0
    ? `<p class="empty">${icon(ICONS.star)}No scores yet. Your best runs are kept on this device.</p>`
    : `<ol class="scores">${r.top
        .map((e) => `<li><span>${e.score.toLocaleString()}</span><span class="dim">level ${e.level} · ${e.date}</span></li>`)
        .join('')}</ol>`;

const btn = (action: string, label: string, primary = false) =>
  `<button type="button" data-action="${action}" class="btn ${primary ? 'primary' : 'btn-secondary'}">${label}</button>`;

const keys = (...labels: string[]) => labels.map((l) => `<kbd class="key">${l}</kbd>`).join('');

export const HOW_TO = `
  <p>Embers drift through the night. You are the drover, a small lantern they shy away from.
  Push them into the <strong>hearth</strong> (the dashed circle with the house) before time runs out.</p>
  <ul class="rules">
    <li>Get the number of embers shown at the top home to clear a level.</li>
    <li><strong>Frost</strong> (spiky pools) puts embers out and slows you down.</li>
    <li><strong>Wisps</strong> (ghosts with eyes) hunt embers. They are scared of your light.</li>
    <li>Pale streaks are <strong>wind</strong>. It carries embers along.</li>
    <li>A <strong>flare</strong> pushes everything nearby hard. It needs a few seconds to recharge.</li>
    <li>Quick deliveries build a combo. Time left and losing nothing give bonus points.</li>
    <li>Failing a level costs one of three lanterns.</li>
  </ul>
  <table class="controls">
    <caption>Controls</caption>
    <tr><th scope="row">Move</th><td>${keys('W', 'A', 'S', 'D')} WASD or arrow keys, or hold the mouse / your finger where the drover should go</td></tr>
    <tr><th scope="row">Flare</th><td>${keys('Space', 'Shift')} Space or Shift, right click, a second finger, or the flare button</td></tr>
    <tr><th scope="row">Pause</th><td>${keys('P', 'Esc')} P or Esc, or the pause button</td></tr>
    <tr><th scope="row">Mute</th><td>${keys('M')} M</td></tr>
  </table>`;

export function overlayHtml(v: OverlayView): string {
  const r = v.result;
  switch (v.screen) {
    case 'title':
      return `
        <h1 id="overlay-title">Ember Drover</h1>
        <p class="tagline">Herd the drifting embers home before the night runs out.</p>
        <div class="buttons">${btn('start', 'Play', true)}${btn('howto', 'How to play')}</div>
        ${settingsBlock(v.settings)}
        <h2>Best scores</h2>
        ${scores(v.records)}
        ${v.records.bestLevel > 0 ? `<p class="dim">Furthest level: ${v.records.bestLevel}</p>` : ''}`;
    case 'howto':
      return `<h1 id="overlay-title">How to play</h1>${HOW_TO}<div class="buttons">${btn('start', 'Play', true)}${btn('back', 'Back')}</div>`;
    case 'paused':
      return `
        ${badge('warn', ICONS.pause)}
        <h1 id="overlay-title">Paused</h1>
        <p class="dim">Level ${v.level}, ${v.levelName}</p>
        <div class="buttons">${btn('resume', 'Resume', true)}${btn('restart', 'Restart level')}${btn('quit', 'Quit to title')}</div>
        ${settingsBlock(v.settings)}`;
    case 'levelComplete':
      return `
        ${badge('pos', ICONS.check)}
        <h1 id="overlay-title">Level ${v.level} cleared</h1>
        <dl class="stats">
          <dt>Embers home</dt><dd>${r?.delivered ?? 0}</dd>
          <dt>Embers lost</dt><dd>${r?.lost ?? 0}</dd>
          <dt>Best combo</dt><dd>x${r?.bestCombo ?? 0}</dd>
          <dt>Time bonus</dt><dd>${r?.bonus?.time ?? 0}</dd>
          <dt>Nothing lost bonus</dt><dd>${r?.bonus?.perfect ?? 0}</dd>
          <dt class="total">Score</dt><dd class="total"><strong>${v.score.toLocaleString()}</strong></dd>
        </dl>
        <div class="buttons">${btn('next', 'Next level', true)}${btn('quit', 'Quit to title')}</div>`;
    case 'levelFailed':
      return `
        ${badge('neg', ICONS.cross)}
        <h1 id="overlay-title">${r?.reason === 'time' ? 'The night ran out' : 'Too many embers went out'}</h1>
        <p>${v.lives} lantern${v.lives === 1 ? '' : 's'} left. Score so far ${v.score.toLocaleString()}.</p>
        <div class="buttons">${btn('retry', 'Try again', true)}${btn('quit', 'Quit to title')}</div>`;
    case 'gameOver':
      return `
        ${badge('neg', ICONS.moon)}
        <h1 id="overlay-title">Game over</h1>
        <p>You reached level ${v.level} with <strong>${v.score.toLocaleString()}</strong> points.</p>
        ${r?.rank ? `<p class="highlight">${r.rank === 1 ? 'New best score!' : `Number ${r.rank} on your list.`}</p>` : ''}
        <div class="buttons">${btn('start', 'Play again', true)}${btn('quit', 'Title')}</div>
        <h2>Best scores</h2>${scores(v.records)}`;
    case 'victory':
      return `
        ${badge('pos', ICONS.star)}
        <h1 id="overlay-title">Every hearth is lit</h1>
        <p>You cleared all twelve levels with <strong>${v.score.toLocaleString()}</strong> points.
        The night goes on, and it gets harder. Keep going for a higher score.</p>
        <div class="buttons">${btn('next', 'Keep going', true)}${btn('quit', 'End the run')}</div>`;
    case 'playing':
      return '';
  }
}
