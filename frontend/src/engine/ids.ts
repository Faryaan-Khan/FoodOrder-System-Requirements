/** Id and number generation. The host makes every new id so the Rust core stays deterministic. */

/** RFC 9562 UUID version 7: 48-bit Unix milliseconds, then random bits. Sorts by creation time. */
export function uuidv7(nowMs: number = Date.now(), random: (n: number) => Uint8Array = randomBytes): string {
  const bytes = random(16);
  const ms = Math.max(0, Math.floor(nowMs));
  // 48-bit big-endian timestamp. Division keeps precision above 2^32.
  const high = Math.floor(ms / 2 ** 16);
  const low = ms % 2 ** 16;
  bytes[0] = (high >>> 24) & 0xff;
  bytes[1] = (high >>> 16) & 0xff;
  bytes[2] = (high >>> 8) & 0xff;
  bytes[3] = high & 0xff;
  bytes[4] = (low >>> 8) & 0xff;
  bytes[5] = low & 0xff;
  bytes[6] = 0x70 | (bytes[6]! & 0x0f); // version 7
  bytes[8] = 0x80 | (bytes[8]! & 0x3f); // RFC variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Opaque session token: 32 random bytes, hex. */
export function newToken(): string {
  return Array.from(randomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The calendar day in Malaysia (UTC+8, no daylight saving), as YYYY-MM-DD. */
export function malaysiaDay(nowMs: number): string {
  return new Date(nowMs + 8 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Daily order number per stall: A001 to A999, then B001 and so on. Matches the
 * contract's "A042" style and stays short enough to call out at the counter.
 */
export function orderNumber(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) throw new RangeError('sequence starts at 1');
  const letter = String.fromCharCode(65 + (Math.floor((sequence - 1) / 999) % 26));
  const digits = ((sequence - 1) % 999) + 1;
  return `${letter}${String(digits).padStart(3, '0')}`;
}

export function slugify(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'stall'
  );
}
