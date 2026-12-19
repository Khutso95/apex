import { hmacSha256, sha256Hex } from './sha256';

export function commitHash(serverSeed: string) {
  return sha256Hex(serverSeed);
}

export function verifyCommit(serverSeed: string, hash: string) {
  return commitHash(serverSeed) === hash;
}

export function uniform(serverSeed: string, clientSeed: string, nonce: number, cursor = 0) {
  const mac = hmacSha256(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
  return (mac[0] * 0x1000000 + (mac[1] << 16) + (mac[2] << 8) + mac[3]) >>> 0;
}

export function rangeInt(serverSeed: string, clientSeed: string, nonce: number, maxExclusive: number) {
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  for (let cursor = 0; cursor < 8; cursor += 1) {
    const value = uniform(serverSeed, clientSeed, nonce, cursor);
    if (value < limit) return value % maxExclusive;
  }
  return uniform(serverSeed, clientSeed, nonce, 8) % maxExclusive;
}

export function diceRoll(serverSeed: string, clientSeed: string, nonce: number) {
  return rangeInt(serverSeed, clientSeed, nonce, 10000) / 100;
}

export function crashPoint(serverSeed: string, clientSeed: string, nonce: number) {
  const value = uniform(serverSeed, clientSeed, nonce, 0);
  if (value % 25 === 0) return 1;
  const unit = (value + 1) / 2 ** 32;
  const point = Math.min(1000, 0.97 / unit);
  return Math.max(1, Math.floor(point * 100) / 100);
}

export type SlotRow = { reels: [string, string, string]; mult: number; weight: number; label: string };

export const SLOT_TABLE: SlotRow[] = [
  { reels: ['A', 'A', 'A'], mult: 15, weight: 1, label: 'Triple Apex' },
  { reels: ['M', 'M', 'M'], mult: 8, weight: 2, label: 'Three crowns' },
  { reels: ['K', 'K', 'K'], mult: 5, weight: 3, label: 'Three kings' },
  { reels: ['Q', 'Q', 'Q'], mult: 3, weight: 5, label: 'Three queens' },
  { reels: ['A', 'A', 'Q'], mult: 1.5, weight: 12, label: 'Apex pair' },
  { reels: ['J', 'J', '10'], mult: 1.2, weight: 14, label: 'Jack pair' },
  { reels: ['10', 'J', 'Q'], mult: 0, weight: 21, label: 'No line' },
  { reels: ['K', '10', 'A'], mult: 0, weight: 21, label: 'No line' },
  { reels: ['J', 'M', '10'], mult: 0, weight: 21, label: 'No line' },
];

export function slotResult(serverSeed: string, clientSeed: string, nonce: number) {
  const roll = rangeInt(serverSeed, clientSeed, nonce, 100);
  let cursor = 0;
  for (const row of SLOT_TABLE) {
    cursor += row.weight;
    if (roll < cursor) return row;
  }
  return SLOT_TABLE[SLOT_TABLE.length - 1];
}

export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function rouletteNumber(serverSeed: string, clientSeed: string, nonce: number) {
  return rangeInt(serverSeed, clientSeed, nonce, 37);
}

export function rouletteColor(number: number): 'red' | 'black' | 'green' {
  if (number === 0) return 'green';
  return REDS.has(number) ? 'red' : 'black';
}

export function shuffledDeck(serverSeed: string, clientSeed: string, nonce: number) {
  const deck = Array.from({ length: 52 }, (_, index) => index);
  let cursor = 0;
  for (let index = 51; index > 0; index -= 1) {
    const span = index + 1;
    const limit = Math.floor(0x100000000 / span) * span;
    let swap = 0;
    let guard = 0;
    while (guard < 6) {
      const value = uniform(serverSeed, clientSeed, nonce, cursor);
      cursor += 1;
      guard += 1;
      if (value < limit) {
        swap = value % span;
        break;
      }
    }
    const current = deck[index];
    deck[index] = deck[swap];
    deck[swap] = current;
  }
  return deck;
}
