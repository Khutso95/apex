import { mkdirSync, writeFileSync } from 'node:fs';
import { buildBoard } from '../data/board';

const now = Date.now();
const events = buildBoard().map((event) => ({
  ...event,
  startOffsetMs: Date.parse(event.startAt) - now,
}));
mkdirSync('csharp/ApexBet.Book', { recursive: true });
writeFileSync('csharp/ApexBet.Book/board.json', JSON.stringify(events));
console.log(`exported ${events.length} events`);
