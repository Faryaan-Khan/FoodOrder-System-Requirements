import cendol from '../assets/dishes/cendol.svg';
import charKwayTeow from '../assets/dishes/char-kway-teow.svg';
import laksa from '../assets/dishes/laksa.svg';
import nasiLemak from '../assets/dishes/nasi-lemak.svg';
import rotiCanai from '../assets/dishes/roti-canai.svg';
import satay from '../assets/dishes/satay.svg';

/**
 * Drawings of each sample stall's best-known dish, shipped with the app. The
 * sample centre stores "sample:<name>" as a stall's picture, so the address
 * survives a new build; any other value is used as the picture's address.
 */
const art: Record<string, string> = {
  cendol,
  'char-kway-teow': charKwayTeow,
  laksa,
  'nasi-lemak': nasiLemak,
  'roti-canai': rotiCanai,
  satay,
};

export const SAMPLE_ART_PREFIX = 'sample:';

/** The address to show for a stored stall picture, or null when there is none to show. */
export function pictureUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (!imageUrl.startsWith(SAMPLE_ART_PREFIX)) return imageUrl;
  return art[imageUrl.slice(SAMPLE_ART_PREFIX.length)] ?? null;
}
