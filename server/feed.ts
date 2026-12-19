import { buildBoard } from '../data/board';
import { tickEvents } from '../lib/odds';
import type { SportsEvent } from '../lib/types';

type H2H = { home: string; away: string; homePrice: number; awayPrice: number; drawPrice: number | null };

let board: SportsEvent[] = buildBoard();
let source: 'house' | 'licensed' = 'house';
const listeners = new Set<(events: SportsEvent[], source: 'house' | 'licensed') => void>();
let afterTick: (events: SportsEvent[]) => void = () => undefined;

const SPORTS = ['soccer_epl', 'soccer_usa_mls', 'basketball_nba', 'americanfootball_nfl', 'rugbyleague_nrl', 'cricket_international_t20', 'mma_mixed_martial_arts', 'golf_masters_tournament_winner'];

function norm(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function patch(events: SportsEvent[], prices: H2H[]) {
  return events.map((event) => {
    if (event.kind !== 'match') return event;
    const hit = prices.find((price) => {
      const home = norm(event.home);
      const away = norm(event.away);
      return (norm(price.home).includes(home) || home.includes(norm(price.home))) && (norm(price.away).includes(away) || away.includes(norm(price.away)));
    });
    if (!hit) return event;
    const markets = event.markets.map((market) => {
      if (market.type !== '1x2' && market.type !== 'moneyline') return market;
      return {
        ...market,
        outcomes: market.outcomes.map((outcome, index) => {
          const next = index === 0 ? hit.homePrice : outcome.short === 'X' ? hit.drawPrice : hit.awayPrice;
          if (next == null || next === outcome.odds) return { ...outcome, prev: null, suspended: false };
          return { ...outcome, prev: outcome.odds, odds: next, suspended: false };
        }),
      };
    });
    return { ...event, licensed: true, markets };
  });
}

async function pullLicensed() {
  const key = process.env.ODDS_API_KEY;
  if (!key) return;
  const prices: H2H[] = [];
  for (const sport of SPORTS) {
    try {
      const url = `https://api.the-odds-api.com/v4/sports/${sport}/odds?regions=uk&markets=h2h&oddsFormat=decimal&apiKey=${encodeURIComponent(key)}`;
      const response = await fetch(url);
      if (!response.ok) continue;
      const rows = (await response.json()) as {
        home_team?: string;
        away_team?: string;
        bookmakers?: { markets?: { key: string; outcomes?: { name: string; price: number }[] }[] }[];
      }[];
      for (const row of rows) {
        const outcomes = row.bookmakers?.[0]?.markets?.find((market) => market.key === 'h2h')?.outcomes ?? [];
        const home = outcomes.find((outcome) => outcome.name === row.home_team);
        const away = outcomes.find((outcome) => outcome.name === row.away_team);
        const draw = outcomes.find((outcome) => outcome.name === 'Draw');
        if (!row.home_team || !row.away_team || !home || !away) continue;
        prices.push({ home: row.home_team, away: row.away_team, homePrice: home.price, awayPrice: away.price, drawPrice: draw?.price ?? null });
      }
    } catch {
      // Keep the house prices for this sport if the provider is unreachable.
    }
  }
  if (prices.length === 0) return;
  board = patch(board, prices);
  source = 'licensed';
  publish();
}

function publish() {
  for (const listener of listeners) listener(board, source);
}

export function currentBoard() {
  return board;
}

export function feedSource() {
  return source;
}

export function subscribe(listener: (events: SportsEvent[], source: 'house' | 'licensed') => void) {
  listeners.add(listener);
  listener(board, source);
  return () => listeners.delete(listener);
}

export function onTick(listener: (events: SportsEvent[]) => void) {
  afterTick = listener;
}

export function startFeed() {
  setInterval(() => {
    board = tickEvents(board);
    publish();
    afterTick(board);
  }, 1000);
  void pullLicensed();
  setInterval(() => void pullLicensed(), 60_000);
}
