const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];

export type PlayingCard = {
  id: number;
  rank: string;
  suit: string;
  red: boolean;
};

export function toCard(id: number): PlayingCard {
  const rankIndex = id % 13;
  const suitIndex = Math.floor(id / 13) % 4;
  return {
    id,
    rank: RANKS[rankIndex],
    suit: SUITS[suitIndex],
    red: suitIndex === 1 || suitIndex === 2,
  };
}

export function handValue(ids: number[]) {
  let total = 0;
  let aces = 0;
  for (const id of ids) {
    const rank = id % 13;
    if (rank === 0) {
      aces += 1;
      total += 11;
    } else if (rank >= 10) total += 10;
    else total += rank + 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return {
    total,
    soft: aces > 0,
    blackjack: ids.length === 2 && total === 21,
    bust: total > 21,
  };
}
