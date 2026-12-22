import type { DietaryTag, OpenState } from '../engine/contract';

/** Words shown for engine values, kept in one place. */
export const tagLabel: Record<DietaryTag, string> = {
  halal: 'Halal',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  spicy: 'Spicy',
  contains_nuts: 'Contains nuts',
  contains_seafood: 'Contains seafood',
};

/** The diet filters offered on the stall list (FR07), in the order shown. */
export const dietFilters: DietaryTag[] = ['halal', 'vegetarian', 'vegan', 'spicy'];

const TIME_ZONE = 'Asia/Kuala_Lumpur';
const clock = new Intl.DateTimeFormat('en-MY', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat('en-MY', { timeZone: TIME_ZONE, weekday: 'long' });
const dayKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "7:00 am", in Malaysian time whatever the device's zone. */
export function timeOfDay(iso: string): string {
  return clock
    .format(new Date(iso))
    .replace(/\u202f|\u00a0/g, ' ')
    .toLowerCase();
}

/** How a stall row and header describe the stall's state (FR02, FR17). */
export type StallStatus = {
  /** Closed or paused: the row is dimmed and grouped under "Closed now". */
  closed: boolean;
  /** Plain words after the "Tutup" tag, or "Closes 3:00 pm" in the last hour; null when open with time to spare. */
  text: string | null;
};

const HOUR_MS = 60 * 60 * 1000;

export function stallStatus(state: OpenState, now: Date = new Date()): StallStatus {
  if (state.kind === 'open') {
    const left = new Date(state.closes_at).getTime() - now.getTime();
    return { closed: false, text: left <= HOUR_MS ? `Closes ${timeOfDay(state.closes_at)}` : null };
  }
  if (state.kind === 'paused') return { closed: true, text: 'Not taking orders right now' };
  if (!state.opens_at) return { closed: true, text: 'Closed today' };
  const opens = new Date(state.opens_at);
  const sameDay = dayKey.format(opens) === dayKey.format(now);
  return {
    closed: true,
    text: sameDay
      ? `Opens ${timeOfDay(state.opens_at)}`
      : `Opens ${weekday.format(opens)} ${timeOfDay(state.opens_at)}`,
  };
}

/** "4.4" from the engine's exact average x 100, or null when unrated. */
export function ratingText(avgX100: number | null): string | null {
  return avgX100 === null ? null : (Math.round(avgX100 / 10) / 10).toFixed(1);
}

/** Folds case and accents the way the core's search does (FR07), one output string per input character. */
function foldChars(text: string): string[] {
  return [...text].map((ch) =>
    ch
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  );
}

export type Highlighted = { text: string; hit: boolean }[];

/**
 * Splits a dish name into parts, marking the parts that match the search
 * words. Only for showing why a stall matched; the engine decides which
 * stalls match.
 */
export function highlightWords(name: string, query: string): Highlighted | null {
  const words = foldChars(query.trim()).join('').split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const chars = [...name];
  const folded = foldChars(name);
  const joined = folded.join('');
  // Map positions in the folded string back to characters of the name.
  const owner: number[] = [];
  folded.forEach((f, i) => {
    for (let k = 0; k < f.length; k++) owner.push(i);
  });
  if (!words.every((w) => joined.includes(w))) return null;
  const hit = new Array<boolean>(chars.length).fill(false);
  for (const word of words) {
    for (let at = joined.indexOf(word); at !== -1; at = joined.indexOf(word, at + word.length)) {
      for (let k = at; k < at + word.length; k++) hit[owner[k]!] = true;
    }
  }
  const parts: Highlighted = [];
  chars.forEach((ch, i) => {
    const last = parts[parts.length - 1];
    if (last && last.hit === hit[i]) last.text += ch;
    else parts.push({ text: ch, hit: hit[i]! });
  });
  return parts;
}
