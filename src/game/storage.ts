// Local best scores and settings in localStorage. Every read tolerates
// missing or corrupt data, because players clear storage and browsers block it.

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ScoreEntry {
  score: number;
  level: number;
  date: string;
}

export interface Records {
  top: ScoreEntry[];
  bestLevel: number;
}

export interface Settings {
  muted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
}

const RECORDS_KEY = 'ember-drover:records:v1';
const SETTINGS_KEY = 'ember-drover:settings:v1';
export const TOP_N = 5;

function read(store: StorageLike, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(store: StorageLike, key: string, value: unknown): void {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): the game still works, it just forgets.
  }
}

const isEntry = (e: unknown): e is ScoreEntry =>
  typeof e === 'object' &&
  e !== null &&
  Number.isFinite((e as ScoreEntry).score) &&
  Number.isInteger((e as ScoreEntry).level) &&
  typeof (e as ScoreEntry).date === 'string';

export function loadRecords(store: StorageLike): Records {
  const raw = read(store, RECORDS_KEY) as Partial<Records> | null;
  const top = Array.isArray(raw?.top) ? raw.top.filter(isEntry).sort((a, b) => b.score - a.score).slice(0, TOP_N) : [];
  const bestLevel = Number.isInteger(raw?.bestLevel) && (raw?.bestLevel ?? 0) > 0 ? (raw!.bestLevel as number) : 0;
  return { top, bestLevel };
}

/** Records a finished run. Returns the new records and the rank (1-based) or 0 if it did not place. */
export function recordRun(store: StorageLike, score: number, level: number, now = new Date()): { records: Records; rank: number } {
  const records = loadRecords(store);
  const entry: ScoreEntry = { score: Math.max(0, Math.floor(score)), level, date: now.toISOString().slice(0, 10) };
  const top = [...records.top, entry].sort((a, b) => b.score - a.score).slice(0, TOP_N);
  const rank = entry.score > 0 ? top.indexOf(entry) + 1 : 0;
  const next = { top: rank > 0 ? top : records.top, bestLevel: Math.max(records.bestLevel, level) };
  write(store, RECORDS_KEY, next);
  return { records: next, rank };
}

export function bestScore(records: Records): number {
  return records.top[0]?.score ?? 0;
}

export function loadSettings(store: StorageLike, prefersReducedMotion = false): Settings {
  const raw = read(store, SETTINGS_KEY) as Partial<Settings> | null;
  return {
    muted: typeof raw?.muted === 'boolean' ? raw.muted : false,
    reducedMotion: typeof raw?.reducedMotion === 'boolean' ? raw.reducedMotion : prefersReducedMotion,
    highContrast: typeof raw?.highContrast === 'boolean' ? raw.highContrast : false,
  };
}

export function saveSettings(store: StorageLike, s: Settings): void {
  write(store, SETTINGS_KEY, s);
}

/** In-memory fallback when localStorage is not available. */
export function memoryStorage(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
