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

const settingsBlock = (s: Settings) => `
  <fieldset class="settings">
    <legend>Settings</legend>
    <label><input type="checkbox" data-setting="sound" ${s.muted ? '' : 'checked'}> Sound</label>
    <label><input type="checkbox" data-setting="reducedMotion" ${s.reducedMotion ? 'checked' : ''}> Reduced motion</label>
    <label><input type="checkbox" data-setting="highContrast" ${s.highContrast ? 'checked' : ''}> High contrast</label>
  </fieldset>`;

const scores = (r: Records) =>
  r.top.length === 0
    ? '<p class="dim">No scores yet. Your best runs are kept on this device.</p>'
    : `<ol class="scores">${r.top
        .map((e) => `<li><span>${e.score.toLocaleString()}</span><span class="dim">level ${e.level} · ${e.date}</span></li>`)
        .join('')}</ol>`;

const btn = (action: string, label: string, primary = false) =>
  `<button type="button" data-action="${action}" class="${primary ? 'primary' : ''}">${label}</button>`;

export const HOW_TO = `
  <p>Embers drift through the night. You are the drover, a small lantern they shy away from.
  Push them into the <strong>hearth</strong> (the dashed circle with the house) before time runs out.</p>
  <ul>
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
    <tr><th scope="row">Move</th><td>WASD or arrow keys, or hold the mouse / your finger where the drover should go</td></tr>
    <tr><th scope="row">Flare</th><td>Space or Shift, right click, a second finger, or the flare button</td></tr>
    <tr><th scope="row">Pause</th><td>P or Esc, or the pause button</td></tr>
    <tr><th scope="row">Mute</th><td>M</td></tr>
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
        <h1 id="overlay-title">Paused</h1>
        <p class="dim">Level ${v.level}, ${v.levelName}</p>
        <div class="buttons">${btn('resume', 'Resume', true)}${btn('restart', 'Restart level')}${btn('quit', 'Quit to title')}</div>
        ${settingsBlock(v.settings)}`;
    case 'levelComplete':
      return `
        <h1 id="overlay-title">Level ${v.level} cleared</h1>
        <dl class="stats">
          <dt>Embers home</dt><dd>${r?.delivered ?? 0}</dd>
          <dt>Embers lost</dt><dd>${r?.lost ?? 0}</dd>
          <dt>Best combo</dt><dd>x${r?.bestCombo ?? 0}</dd>
          <dt>Time bonus</dt><dd>${r?.bonus?.time ?? 0}</dd>
          <dt>Nothing lost bonus</dt><dd>${r?.bonus?.perfect ?? 0}</dd>
          <dt>Score</dt><dd><strong>${v.score.toLocaleString()}</strong></dd>
        </dl>
        <div class="buttons">${btn('next', 'Next level', true)}${btn('quit', 'Quit to title')}</div>`;
    case 'levelFailed':
      return `
        <h1 id="overlay-title">${r?.reason === 'time' ? 'The night ran out' : 'Too many embers went out'}</h1>
        <p>${v.lives} lantern${v.lives === 1 ? '' : 's'} left. Score so far ${v.score.toLocaleString()}.</p>
        <div class="buttons">${btn('retry', 'Try again', true)}${btn('quit', 'Quit to title')}</div>`;
    case 'gameOver':
      return `
        <h1 id="overlay-title">Game over</h1>
        <p>You reached level ${v.level} with <strong>${v.score.toLocaleString()}</strong> points.</p>
        ${r?.rank ? `<p class="highlight">${r.rank === 1 ? 'New best score!' : `Number ${r.rank} on your list.`}</p>` : ''}
        <div class="buttons">${btn('start', 'Play again', true)}${btn('quit', 'Title')}</div>
        <h2>Best scores</h2>${scores(v.records)}`;
    case 'victory':
      return `
        <h1 id="overlay-title">Every hearth is lit</h1>
        <p>You cleared all twelve levels with <strong>${v.score.toLocaleString()}</strong> points.
        The night goes on, and it gets harder. Keep going for a higher score.</p>
        <div class="buttons">${btn('next', 'Keep going', true)}${btn('quit', 'End the run')}</div>`;
    case 'playing':
      return '';
  }
}
