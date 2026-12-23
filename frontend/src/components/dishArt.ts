import cendol from '../assets/dishes/cendol.jpg';
import charKwayTeow from '../assets/dishes/char-kway-teow.jpg';
import laksa from '../assets/dishes/laksa.jpg';
import nasiLemak from '../assets/dishes/nasi-lemak.jpg';
import rotiCanai from '../assets/dishes/roti-canai.jpg';
import satay from '../assets/dishes/satay.jpg';
import cendolLarge from '../assets/dishes/cendol-large.jpg';
import charKwayTeowLarge from '../assets/dishes/char-kway-teow-large.jpg';
import laksaLarge from '../assets/dishes/laksa-large.jpg';
import nasiLemakLarge from '../assets/dishes/nasi-lemak-large.jpg';
import rotiCanaiLarge from '../assets/dishes/roti-canai-large.jpg';
import satayLarge from '../assets/dishes/satay-large.jpg';

/**
 * Photos of each sample stall's best-known dish, shipped with the app. The
 * sample centre stores "sample:<name>" as a stall's picture, so the address
 * survives a new build; any other value is the owner's own picture address.
 * Each photo is a crop of a free-licence photo on Wikimedia Commons, credited
 * in sampleArtCredits and in assets/dishes/CREDITS.md.
 */
const art: Record<string, string> = {
  cendol,
  'char-kway-teow': charKwayTeow,
  laksa,
  'nasi-lemak': nasiLemak,
  'roti-canai': rotiCanai,
  satay,
};

/** The whole photo, up to 960px wide, for the full-size view. */
const largeArt: Record<string, string> = {
  cendol: cendolLarge,
  'char-kway-teow': charKwayTeowLarge,
  laksa: laksaLarge,
  'nasi-lemak': nasiLemakLarge,
  'roti-canai': rotiCanaiLarge,
  satay: satayLarge,
};

export interface ArtCredit {
  /** The name after "sample:" in a stall's stored picture. */
  key: string;
  dish: string;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
}

const CC_BY_SA_4 = 'https://creativecommons.org/licenses/by-sa/4.0/';

/** Who took each sample photo, under which licence, and where the original is. */
export const sampleArtCredits: ArtCredit[] = [
  {
    key: 'nasi-lemak',
    dish: 'Nasi lemak',
    author: 'Meandkancil2020',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Nasi_Lemak_dengan_Chili_Nasi_Lemak_dan_Sotong_Pedas,_di_Penang_Summer_Restaurant.jpg',
  },
  {
    key: 'char-kway-teow',
    dish: 'Char kway teow',
    author: 'Unilokman25',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Char_Kuey_Teow_Basah.jpg',
  },
  {
    key: 'roti-canai',
    dish: 'Roti canai',
    author: 'Orderinchaos',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Roti_chanai_at_Lepak_Victoria_Park_(cropped).jpg',
  },
  {
    key: 'satay',
    dish: 'Satay',
    author: 'Alpha from Melbourne, Australia',
    licence: 'CC BY-SA 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Chicken_satay_86.jpg',
  },
  {
    key: 'laksa',
    dish: 'Asam laksa',
    author: 'Ardzun',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Asam_Laksa_at_KLCC_(2).jpg',
  },
  {
    key: 'cendol',
    dish: 'Cendol',
    author: 'Terence Ong',
    licence: 'CC BY 2.5',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.5/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Chendol.JPG',
  },
];

export const SAMPLE_ART_PREFIX = 'sample:';

/** The address to show for a stored stall picture, or null when there is none to show. */
export function pictureUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (!imageUrl.startsWith(SAMPLE_ART_PREFIX)) return imageUrl;
  return art[imageUrl.slice(SAMPLE_ART_PREFIX.length)] ?? null;
}

/** The address of the picture's full-size version, or null when there is none to show. */
export function fullPictureUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (!imageUrl.startsWith(SAMPLE_ART_PREFIX)) return imageUrl;
  return largeArt[imageUrl.slice(SAMPLE_ART_PREFIX.length)] ?? null;
}

/** Who took a shipped sample photo, or null for an owner's own picture. */
export function pictureCredit(imageUrl: string | null): ArtCredit | null {
  if (!imageUrl?.startsWith(SAMPLE_ART_PREFIX)) return null;
  const key = imageUrl.slice(SAMPLE_ART_PREFIX.length);
  return sampleArtCredits.find((credit) => credit.key === key) ?? null;
}
