const NS = 'tt-quick'

/** The best of every try at one strip: the star for winning at each difficulty, the furthest in the knockout (1 won it), the quickest run and the quickest reaction (s). */
export interface Best { stars: boolean[]; place: number; time: number; reaction: number }

/** Rod was called Crumpet at first, so his old paint and number still count. */
function read<T>(key: string, fallback: T, valid: (v: T) => boolean): T {
  try {
    const saved = (k: string) => localStorage.getItem(`${NS}:${k}`), v = saved(key) ?? saved(key.replace(/:rod$/, ':crumpet')), value = v === null ? fallback : JSON.parse(v) as T
    return valid(value) ? value : fallback
  } catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(`${NS}:${key}`, JSON.stringify(value)) } catch { /* private mode or full: nothing to save to */ }
}
/** No time or reaction yet is saved as this (s). */
export const NEVER = 999
export const loadBest = (id: string) => read<Best | null>(`strip:${id}`, null, v => v === null || Array.isArray(v?.stars) && v.stars.length === 3 && [v.place, v.time, v.reaction].every(Number.isFinite))
/** Saves what's better, and says whether the time was. */
export function saveRun(id: string, { stars = [false, false, false], place = 9, time = NEVER, reaction = NEVER }: Partial<Best>) {
  const old = loadBest(id)
  const best: Best = { stars: stars.map((s, i) => s || !!old?.stars[i]), place: Math.min(place, old?.place ?? 9), time: Math.min(time, old?.time ?? NEVER), reaction: Math.min(reaction, old?.reaction ?? NEVER) }
  write(`strip:${id}`, best)
  return { best, record: !!old && old.time < NEVER && time < old.time }
}
/** Getting to the final opens the next strip. */
export const FINALIST = 2
export const unlocked = (ids: readonly string[], i: number) => i === 0 || (loadBest(ids[i - 1])?.place ?? 9) <= FINALIST

export const loadMuted = () => read('muted', false, v => typeof v === 'boolean')
export const saveMuted = (on: boolean) => write('muted', on)
export const loadChoice = (key: string, size: number, fallback = 0) => read(key, fallback, v => Number.isInteger(v) && v >= 0 && v < size)
export const saveChoice = (key: string, i: number) => write(key, i)
