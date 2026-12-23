import cendol from '../assets/dishes/cendol.jpg';
import charKwayTeow from '../assets/dishes/char-kway-teow.jpg';
import laksa from '../assets/dishes/laksa.jpg';
import nasiLemak from '../assets/dishes/nasi-lemak.jpg';
import rotiCanai from '../assets/dishes/roti-canai.jpg';
import satay from '../assets/dishes/satay.jpg';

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

export interface ArtCredit {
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
    dish: 'Nasi lemak',
    author: 'Meandkancil2020',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Nasi_Lemak_dengan_Chili_Nasi_Lemak_dan_Sotong_Pedas,_di_Penang_Summer_Restaurant.jpg',
  },
  {
    dish: 'Char kway teow',
    author: 'Unilokman25',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Char_Kuey_Teow_Basah.jpg',
  },
  {
    dish: 'Roti canai',
    author: 'Orderinchaos',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Roti_chanai_at_Lepak_Victoria_Park_(cropped).jpg',
  },
  {
    dish: 'Satay',
    author: 'Alpha from Melbourne, Australia',
    licence: 'CC BY-SA 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Chicken_satay_86.jpg',
  },
  {
    dish: 'Asam laksa',
    author: 'Ardzun',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA_4,
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Asam_Laksa_at_KLCC_(2).jpg',
  },
  {
    dish: 'Cendol',
    author: 'Popo le Chien',
    licence: 'CC0 1.0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Cendol_Penang.JPG',
  },
];

export const SAMPLE_ART_PREFIX = 'sample:';

/** The address to show for a stored stall picture, or null when there is none to show. */
export function pictureUrl(imageUrl: string | null): string | null {
  if (!imageUrl) return null;
  if (!imageUrl.startsWith(SAMPLE_ART_PREFIX)) return imageUrl;
  return art[imageUrl.slice(SAMPLE_ART_PREFIX.length)] ?? null;
}
