import type { DietaryTag, OpenState } from '../engine/contract';
import type { Translate } from '../i18n';

/** Words shown for engine values, in the chosen language. */
export const tagLabel = (t: Translate, tag: DietaryTag): string => t(`tag.${tag}`);

/** The diet filters offered on the stall list (FR07), in the order shown. */
export const dietFilters: DietaryTag[] = ['halal', 'vegetarian', 'vegan', 'spicy'];

// Times are always Malaysian time; only the words follow the language (NFR14).
const TIME_ZONE = 'Asia/Kuala_Lumpur';
type Locale = 'en-MY' | 'ms-MY';
const clocks = new Map<Locale, Intl.DateTimeFormat>();
const weekdays = new Map<Locale, Intl.DateTimeFormat>();
const clockFor = (locale: Locale) =>
  clocks.get(locale) ??
  clocks
    .set(locale, new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' }))
    .get(locale)!;
const weekdayFor = (locale: Locale) =>
  weekdays.get(locale) ??
  weekdays.set(locale, new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, weekday: 'long' })).get(locale)!;
const dayKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "7:00 am" (or "7:00 PG"), in Malaysian time whatever the device's zone. */
export function timeOfDay(iso: string, locale: Locale = 'en-MY'): string {
  return clockFor(locale)
    .format(new Date(iso))
    .replace(/\u202f|\u00a0/g, ' ')
    .toLowerCase();
}

/** "24 Dec, 7:05 pm", in Malaysian time. */
export function dayAndTime(iso: string, locale: Locale = 'en-MY'): string {
  const day = new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, day: 'numeric', month: 'short' });
  return `${day.format(new Date(iso))}, ${timeOfDay(iso, locale)}`;
}

/** How a stall row and header describe the stall's state (FR02, FR17). */
export type StallStatus = {
  /** Closed or paused: the row is dimmed and grouped under "Closed now". */
  closed: boolean;
  /** Plain words after the "Tutup" tag, or "Closes 10:00 pm" while open. */
  text: string | null;
  /** Open, and closing within the hour. */
  closingSoon: boolean;
};

const HOUR_MS = 60 * 60 * 1000;

export type StatusWords = { t: Translate; locale: Locale };

export function stallStatus(state: OpenState, words: StatusWords, now: Date = new Date()): StallStatus {
  const { t, locale } = words;
  if (state.kind === 'open') {
    const left = new Date(state.closes_at).getTime() - now.getTime();
    return {
      closed: false,
      text: t('status.closes', { time: timeOfDay(state.closes_at, locale) }),
      closingSoon: left <= HOUR_MS,
    };
  }
  if (state.kind === 'paused') return { closed: true, text: t('status.paused'), closingSoon: false };
  if (!state.opens_at) return { closed: true, text: t('status.closedToday'), closingSoon: false };
  const opens = new Date(state.opens_at);
  const sameDay = dayKey.format(opens) === dayKey.format(now);
  const time = timeOfDay(state.opens_at, locale);
  return {
    closed: true,
    closingSoon: false,
    text: sameDay ? t('status.opens', { time }) : t('status.opensDay', { day: weekdayFor(locale).format(opens), time }),
  };
}

/** How long a stall counts as new to the centre and carries the Baru tag (FR02). */
export const NEW_STALL_DAYS = 30;

/** True for a stall that joined the centre in the last 30 days. */
export function isNewStall(joinedAt: string | null | undefined, nowMs: number = Date.now()): boolean {
  if (!joinedAt) return false;
  const age = nowMs - Date.parse(joinedAt);
  return age >= 0 && age < NEW_STALL_DAYS * 24 * 60 * 60 * 1000;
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
