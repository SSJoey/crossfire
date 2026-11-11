/**
 * Seeded random generator (sfc32, 128 bits of state) so runs and tests are reproducible.
 * A real run seeds it with 128 random bits from crypto, so a client can't search for the seed
 * from what it sees (audit 2, F1, NOTES.md 2026-11-11). sfc32 is not a cryptographic generator;
 * the aim is that the state can't be recovered by a quick search.
 */
export type Seed128 = readonly [number, number, number, number];

/** One splitmix32 step: spreads a 32-bit value into a well-mixed one. */
function splitmix32(x: number): number {
  let z = (x + 0x9e3779b9) | 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

/** A small number (tests only) spread into four words; a Seed128 as it is. */
function toWords(seed: number | Seed128): Seed128 {
  if (typeof seed !== 'number') return seed;
  const n = seed >>> 0;
  return [splitmix32(n), splitmix32(n ^ 0x85ebca6b), splitmix32(n ^ 0xc2b2ae35), splitmix32(n ^ 0x27d4eb2f)];
}

/** 128 random bits for a run, from the platform's crypto generator. */
export function newRunSeed(): Seed128 {
  const w = crypto.getRandomValues(new Uint32Array(4));
  return [w[0]!, w[1]!, w[2]!, w[3]!];
}

/** The seed as 32 hex characters, for the match log. */
export function seedHex(seed: Seed128): string {
  return seed.map((w) => (w >>> 0).toString(16).padStart(8, '0')).join('');
}

/** The loot stream's seed (crates, mortar scatter), derived so it differs from the spawn stream. */
export function lootSeed(seed: number | Seed128): Seed128 {
  const [a, b, c, d] = toWords(seed);
  return [
    splitmix32(a ^ 0x9e3779b9),
    splitmix32(b ^ 0x7f4a7c15),
    splitmix32(c ^ 0x94d049bb),
    splitmix32(d ^ 0xbf58476d),
  ];
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: number | Seed128) {
    const [a, b, c, d] = toWords(seed);
    this.a = a | 0;
    this.b = b | 0;
    this.c = c | 0;
    this.d = d | 0;
    // Warm up so nearby seeds give unrelated first draws.
    for (let i = 0; i < 15; i++) this.next();
  }

  /** Uniform in [0, 1). */
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
}
