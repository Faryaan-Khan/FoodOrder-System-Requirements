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

/** One line for a stall's opening state, e.g. "Open till 3:00 pm" or "Closed, opens Monday 7:00 am". */
export function openText(state: OpenState, now: Date = new Date()): string {
  if (state.kind === 'open') return `Open till ${timeOfDay(state.closes_at)}`;
  if (state.kind === 'paused') return 'Not taking orders right now';
  if (!state.opens_at) return 'Closed';
  const opens = new Date(state.opens_at);
  const sameDay = dayKey.format(opens) === dayKey.format(now);
  return sameDay
    ? `Closed, opens ${timeOfDay(state.opens_at)}`
    : `Closed, opens ${weekday.format(opens)} ${timeOfDay(state.opens_at)}`;
}

/** "4.4" from the engine's exact average x 100, or null when unrated. */
export function ratingText(avgX100: number | null): string | null {
  return avgX100 === null ? null : (Math.round(avgX100 / 10) / 10).toFixed(1);
}

/** "12.90" for the dotted price lines; the RM sits in a visually hidden prefix. */
export function bareAmount(sen: number): string {
  return (sen / 100).toFixed(2);
}
