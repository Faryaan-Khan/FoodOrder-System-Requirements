import { describe, expect, it } from 'vitest';
import type { StallRecord } from './records';
import { addSampleArt } from './sampleCentreSeed';
import type { Tx } from './storage';

function fakeTx(sampleLoaded: boolean, stalls: Partial<StallRecord>[]) {
  const saved: Partial<StallRecord>[] = [];
  const tx = {
    get: async (store: string, key: string) =>
      store === 'meta' && key === 'sample_loaded' && sampleLoaded ? {} : undefined,
    getAll: async () => stalls,
    put: async (_store: string, value: Partial<StallRecord>) => void saved.push(value),
  } as unknown as Tx;
  return { tx, saved };
}

const NOW = Date.UTC(2026, 11, 24, 0, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

describe('sample stalls in centres loaded by earlier builds', () => {
  it('adds the dish photo and join date, takes the typed ratings off, and leaves the rest alone', async () => {
    const { tx, saved } = fakeTx(true, [
      { id: 'a', name: 'Pak Mat Satay', image_url: null, rating_count: 0, rating_total: 0 },
      { id: 'b', name: 'Cendol Kak Yah', image_url: 'https://example.com/own.jpg', joined_at: 'x', rating_count: 0 },
      { id: 'c', name: 'A stall of my own', image_url: null, rating_count: 0 },
      {
        id: 'd',
        name: 'Mamak Ali',
        image_url: 'sample:roti-canai',
        joined_at: 'x',
        rating_avg_x100: 420,
        rating_count: 93,
        rating_total: 391,
      },
      {
        id: 'e',
        name: 'Ah Seng Char Kway Teow',
        image_url: 'sample:char-kway-teow',
        joined_at: 'x',
        rating_count: 2,
        rating_total: 9,
      },
    ]);
    await addSampleArt(tx, NOW);
    expect(saved).toEqual([
      {
        id: 'a',
        name: 'Pak Mat Satay',
        image_url: 'sample:satay',
        joined_at: new Date(NOW - 400 * DAY).toISOString(),
        rating_count: 0,
        rating_total: 0,
      },
      {
        id: 'd',
        name: 'Mamak Ali',
        image_url: 'sample:roti-canai',
        joined_at: 'x',
        rating_avg_x100: null,
        rating_count: 0,
        rating_total: 0,
      },
    ]);
  });

  it('changes nothing when the sample centre was never loaded', async () => {
    const { tx, saved } = fakeTx(false, [{ id: 'a', name: 'Pak Mat Satay', image_url: null }]);
    await addSampleArt(tx, NOW);
    expect(saved).toEqual([]);
  });
});
