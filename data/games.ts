export type GameInfo = {
  id: string;
  name: string;
  kind: string;
  blurb: string;
  tag: string;
  accent: string;
};

export const GAMES: GameInfo[] = [
  {
    id: 'dice',
    name: 'Apex Dice',
    kind: 'Original',
    blurb: 'Roll over or under a target you set. The seed is committed before the roll.',
    tag: 'Fair',
    accent: '#FF5C39',
  },
  {
    id: 'crash',
    name: 'Velocity',
    kind: 'Original',
    blurb: 'A multiplier climbs until it busts. Cash out on the way up.',
    tag: 'Crash',
    accent: '#FF3B5C',
  },
  {
    id: 'slots',
    name: 'Triple Apex',
    kind: 'Original',
    blurb: 'A three-reel line with a published weight table.',
    tag: 'Slots',
    accent: '#FFB020',
  },
  {
    id: 'blackjack',
    name: 'Apex Blackjack',
    kind: 'Original',
    blurb: 'One deck, dealer stands on 17, blackjack pays 3:2.',
    tag: 'Table',
    accent: '#8EBCFF',
  },
  {
    id: 'roulette',
    name: 'European Wheel',
    kind: 'Original',
    blurb: 'Single zero. Outside bets settle through the same wallet.',
    tag: 'Table',
    accent: '#3DDC97',
  },
  {
    id: 'studio-live',
    name: 'Live dealer bridge',
    kind: 'Studio',
    blurb: 'Reserves stake, opens a studio session, then settles the callback.',
    tag: 'Bridge',
    accent: '#C084FC',
  },
  {
    id: 'studio-slots',
    name: 'Slots studio bridge',
    kind: 'Studio',
    blurb: 'The same balance gateway, aimed at an external slots studio.',
    tag: 'Bridge',
    accent: '#67E8F9',
  },
];

export function getGame(id: string) {
  return GAMES.find((game) => game.id === id) ?? null;
}
