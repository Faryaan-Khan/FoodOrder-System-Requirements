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

describe('sample stall drawings for centres loaded earlier', () => {
  it('gives sample stalls with no picture their drawing, and leaves the rest alone', async () => {
    const { tx, saved } = fakeTx(true, [
      { id: 'a', name: 'Pak Mat Satay', image_url: null },
      { id: 'b', name: 'Cendol Kak Yah', image_url: 'https://example.com/own.jpg' },
      { id: 'c', name: 'A stall of my own', image_url: null },
    ]);
    await addSampleArt(tx);
    expect(saved).toEqual([{ id: 'a', name: 'Pak Mat Satay', image_url: 'sample:satay' }]);
  });

  it('changes nothing when the sample centre was never loaded', async () => {
    const { tx, saved } = fakeTx(false, [{ id: 'a', name: 'Pak Mat Satay', image_url: null }]);
    await addSampleArt(tx);
    expect(saved).toEqual([]);
  });
});
