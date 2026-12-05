// The page around the game: the level cards and the keycaps that light up.
// It only reads game data. Nothing here changes a run.

import { RECIPES, type Recipe } from './game/levels';
import type { Screen } from './game/state';

export interface PageView {
  screen: Screen;
  level: number;
  bestLevel: number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

function hazards(r: Recipe): string[] {
  const out: string[] = [];
  if (r.walls > 0) out.push('Walls');
  if (r.frost > 0) out.push('Frost');
  if (r.winds > 0) out.push('Wind');
  if (r.wisps > 0) out.push(r.wisps > 1 ? `${r.wisps} wisps` : 'Wisp');
  if (r.movingHearth) out.push('Moving hearth');
  return out;
}

function levelCard(r: Recipe, index: number): HTMLLIElement {
  const li = el('li', 'level');
  li.style.setProperty('--i', String(Math.min(index, 10)));
  const head = el('div', 'level-head');
  head.append(el('span', 'level-num', String(index + 1)), el('span', 'level-name', r.name), el('span', 'level-state'));
  const chips = el('div', 'chips');
  const list = hazards(r);
  if (list.length === 0) chips.append(el('span', 'chip plain', 'Open field'));
  for (const h of list) chips.append(el('span', 'chip', h));
  li.append(head, el('p', 'level-goal', `Bring ${r.quota} of ${r.embers} embers home in ${r.time} s`), chips);
  return li;
}

/** Lights the on-page keycaps while the real keys are held. */
function bindKeycaps(): void {
  const caps = new Map<string, HTMLElement[]>();
  for (const cap of document.querySelectorAll<HTMLElement>('[data-code]')) {
    for (const code of [cap.dataset.code, cap.dataset.alt]) {
      if (!code) continue;
      const list = caps.get(code) ?? [];
      list.push(cap);
      caps.set(code, list);
    }
  }
  const set = (code: string, down: boolean): void => {
    for (const cap of caps.get(code) ?? []) cap.classList.toggle('is-down', down);
  };
  window.addEventListener('keydown', (e) => set(e.code, true));
  window.addEventListener('keyup', (e) => set(e.code, false));
  window.addEventListener('blur', () => {
    for (const list of caps.values()) for (const cap of list) cap.classList.remove('is-down');
  });
}

export function initPage(): (view: PageView) => void {
  const list = document.getElementById('levels')!;
  const cards = RECIPES.map((r, i) => levelCard(r, i));
  list.append(...cards);
  bindKeycaps();

  return (view: PageView): void => {
    const inRun = view.screen !== 'title' && view.screen !== 'howto';
    cards.forEach((card, i) => {
      const n = i + 1;
      const current = inRun && view.level === n;
      const reached = n <= view.bestLevel;
      card.classList.toggle('is-current', current);
      card.classList.toggle('is-reached', reached && !current);
      if (current) card.setAttribute('aria-current', 'step');
      else card.removeAttribute('aria-current');
      card.querySelector('.level-state')!.textContent = current ? 'Now' : reached ? 'Reached' : '';
    });
  };
}
