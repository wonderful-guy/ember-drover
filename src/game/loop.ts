// Fixed-timestep loop with interpolation. The sim always steps by exactly
// `dt`; rendering gets `alpha`, how far we are between the last two steps.

export const STEP = 1 / 60;

export interface Advance {
  steps: number;
  acc: number;
  alpha: number;
}

/**
 * Adds a frame's elapsed time to the accumulator and says how many fixed
 * steps to run. Long frames (tab in background) are clamped so the game does
 * not try to catch up for seconds.
 */
export function advance(acc: number, frameSeconds: number, dt = STEP, maxSteps = 5): Advance {
  let a = acc + Math.min(Math.max(frameSeconds, 0), 0.25);
  let steps = 0;
  while (a >= dt && steps < maxSteps) {
    a -= dt;
    steps++;
  }
  if (steps === maxSteps && a >= dt) a = a % dt;
  return { steps, acc: a, alpha: a / dt };
}

export function startLoop(update: (dt: number) => void, render: (alpha: number) => void): () => void {
  let acc = 0;
  let last = performance.now();
  let raf = 0;
  const frame = (now: number) => {
    const r = advance(acc, (now - last) / 1000);
    last = now;
    acc = r.acc;
    for (let i = 0; i < r.steps; i++) update(STEP);
    render(r.alpha);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
