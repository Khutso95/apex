import { MAX_RETURN } from './money';
import type { Bet, Market, SportsEvent, SportId } from './types';

export function clampOdds(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(25, Math.max(1.01, rounded));
}

export function findOutcome(events: SportsEvent[], outcomeId: string) {
  for (const event of events) {
    for (const market of event.markets) {
      const outcome = market.outcomes.find((item) => item.id === outcomeId);
      if (outcome) return { event, market, outcome };
    }
  }
  return null;
}

function clearMarket(market: Market): Market {
  if (market.outcomes.every((outcome) => outcome.prev == null && !outcome.suspended)) return market;
  return {
    ...market,
    outcomes: market.outcomes.map((outcome) => ({ ...outcome, prev: null, suspended: false })),
  };
}

function driftMarket(market: Market, live: boolean): Market {
  if (live && Math.random() < 0.08) {
    return {
      ...market,
      outcomes: market.outcomes.map((outcome) => ({ ...outcome, prev: outcome.odds, suspended: true })),
    };
  }
  return {
    ...market,
    outcomes: market.outcomes.map((outcome) => {
      const next = clampOdds(outcome.odds + (Math.random() - 0.48) * (live ? 0.1 : 0.04));
      if (next === outcome.odds) return { ...outcome, prev: null, suspended: false };
      return { ...outcome, prev: outcome.odds, odds: next, suspended: false };
    }),
  };
}

function countsUp(sport: SportId) {
  return sport === 'soccer' || sport === 'rugby';
}

function formatClock(sport: SportId, period: string, seconds: number) {
  if (countsUp(sport)) return `${Math.max(1, Math.floor(seconds / 60))}'`;
  const mins = Math.max(0, Math.floor(seconds / 60));
  const secs = Math.max(0, seconds % 60);
  return `${period} · ${mins}:${secs.toString().padStart(2, '0')}`;
}

function advanceClock(event: SportsEvent): SportsEvent {
  if (!event.live || event.kind !== 'match' || event.clockSec == null || !event.period || event.period === 'FT') return event;
  if (countsUp(event.sport)) {
    const elapsed = event.clockSec + 1;
    const minute = Math.floor(elapsed / 60);
    const half = event.sport === 'rugby' ? 40 : 45;
    const full = event.sport === 'rugby' ? 82 : 95;
    if (event.period === '1H' && minute >= half) {
      return { ...event, period: '2H', clockSec: elapsed, clock: `${minute}'` };
    }
    if (minute >= full) return { ...event, period: 'FT', clock: 'FT', clockSec: undefined };
    return { ...event, clockSec: elapsed, clock: `${minute}'` };
  }
  const remaining = event.clockSec - 1;
  if (remaining > 0) {
    return { ...event, clockSec: remaining, clock: formatClock(event.sport, event.period, remaining) };
  }
  const nextPeriod: Record<string, string> = { Q1: 'Q2', Q2: 'Q3', Q3: 'Q4', Q4: 'OT', '1H': '2H' };
  const period = nextPeriod[event.period];
  if (!period || event.period === 'OT') return { ...event, period: 'FT', clock: 'FT', clockSec: undefined };
  const reset = event.sport === 'basketball' ? 12 * 60 : 15 * 60;
  return { ...event, period, clockSec: reset, clock: formatClock(event.sport, period, reset) };
}

function applyScore(event: SportsEvent): SportsEvent {
  const homeScores = Math.random() < 0.5;
  let points = 1;
  if (event.sport === 'basketball') points = Math.random() < 0.75 ? 2 : 3;
  if (event.sport === 'football') points = Math.random() < 0.55 ? 3 : 7;
  if (event.sport === 'rugby') points = Math.random() < 0.45 ? 3 : Math.random() < 0.5 ? 5 : 7;
  const homeScore = event.homeScore + (homeScores ? points : 0);
  const awayScore = event.awayScore + (homeScores ? 0 : points);
  const markets = event.markets.map((market, index) => {
    if (index !== 0) return clearMarket(market);
    return {
      ...market,
      outcomes: market.outcomes.map((outcome, outcomeIndex) => {
        const isHome = outcomeIndex === 0;
        const isAway = outcomeIndex === market.outcomes.length - 1;
        const favor = (homeScores && isHome) || (!homeScores && isAway);
        const against = (homeScores && isAway) || (!homeScores && isHome);
        if (!favor && !against) return { ...outcome, prev: outcome.odds, suspended: false };
        return {
          ...outcome,
          prev: outcome.odds,
          odds: clampOdds(outcome.odds + (favor ? -0.14 : 0.16)),
          suspended: false,
        };
      }),
    };
  });
  return { ...event, homeScore, awayScore, markets };
}

export function eachWayPlace(events: SportsEvent[], outcomeId: string) {
  const found = findOutcome(events, outcomeId);
  if (!found || found.market.type !== 'win') return null;
  if (found.event.sport !== 'horses' && found.event.sport !== 'greyhounds') return null;
  const market = found.event.markets.find((item) => item.type === 'place');
  const outcome = market?.outcomes.find((item) => item.label === found.outcome.label);
  if (!market || !outcome) return null;
  return { event: found.event, market, outcome, win: found.outcome };
}

function suspendMarket(market: Market): Market {
  return { ...market, outcomes: market.outcomes.map((outcome) => ({ ...outcome, prev: null, suspended: true })) };
}

function finishMatch(event: SportsEvent): SportsEvent {
  return { ...event, live: false, finished: true, period: 'FT', clock: 'FT', clockSec: undefined, markets: event.markets.map(suspendMarket) };
}

function orderRunners(outcomes: { label: string; odds: number }[]) {
  const pool = [...outcomes];
  const places: string[] = [];
  while (pool.length > 0) {
    const weights = pool.map((outcome) => 1 / Math.max(outcome.odds, 1.01));
    let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
    let index = pool.length - 1;
    for (let i = 0; i < pool.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) {
        index = i;
        break;
      }
    }
    places.push(pool.splice(index, 1)[0].label);
  }
  return places;
}

function finishRace(event: SportsEvent): SportsEvent {
  const win = event.markets.find((market) => market.type === 'win');
  const places = win ? orderRunners(win.outcomes) : [];
  const winner = places[0];
  return {
    ...event,
    live: false,
    finished: true,
    clock: winner ? `Won · ${winner}` : 'Result',
    clockSec: undefined,
    places,
    markets: event.markets.map(suspendMarket),
  };
}

function beginEvent(event: SportsEvent): SportsEvent {
  if (event.kind === 'race') return { ...event, live: true, clock: 'Running', clockSec: 45 };
  const period = event.sport === 'basketball' || event.sport === 'football' ? 'Q1' : '1H';
  const clockSec = countsUp(event.sport) ? 60 : event.sport === 'basketball' ? 12 * 60 : 15 * 60;
  return { ...event, live: true, period, clockSec, clock: formatClock(event.sport, period, clockSec), homeScore: event.homeScore, awayScore: event.awayScore };
}

export function tickEvents(events: SportsEvent[]) {
  const now = Date.now();
  return events.map((event) => {
    if (event.finished) return event;
    let next = event;
    if (!next.live && Date.parse(next.startAt) <= now) next = beginEvent(next);
    if (next.kind === 'race') {
      if (!next.live) return next;
      const left = (next.clockSec ?? 45) - 1;
      if (left > 0) {
        const drifted = Math.random() < 0.45;
        return {
          ...next,
          clockSec: left,
          clock: `Running ${left}s`,
          markets: next.markets.map((market, index) => (drifted && index === 0 ? driftMarket(market, true) : clearMarket(market))),
        };
      }
      return finishRace(next);
    }
    if (next.licensed) {
      const clocked = advanceClock(next);
      if (clocked.period === 'FT') return finishMatch(clocked);
      return { ...clocked, markets: clocked.markets.map(clearMarket) };
    }
    next = advanceClock(next);
    if (next.period === 'FT') return finishMatch(next);
    const scored = next.kind === 'match' && ['soccer', 'rugby', 'basketball', 'football'].includes(next.sport);
    if (scored && next.live && Math.random() < 0.018) return applyScore(next);
    if (Math.random() > (next.live ? 0.7 : 0.18)) {
      return { ...next, markets: next.markets.map(clearMarket) };
    }
    const index = Math.floor(Math.random() * next.markets.length);
    return {
      ...next,
      markets: next.markets.map((market, marketIndex) => (marketIndex === index ? driftMarket(market, next.live) : clearMarket(market))),
    };
  });
}

function singleQuote(stake: number, placed: number, current: number) {
  if (current <= 1) return null;
  const raw = Math.floor((stake * placed * 0.96) / current);
  if (raw < 1) return null;
  return raw;
}

export function cashoutQuote(bet: Bet, events: SportsEvent[]) {
  if (bet.status !== 'open') return null;
  if (bet.type === 'each_way' && bet.legs.length === 2) {
    const unit = Math.floor(bet.stake / 2);
    const quotes = bet.legs.map((leg) => {
      const found = findOutcome(events, leg.outcomeId);
      if (!found || found.outcome.suspended) return null;
      return singleQuote(unit, leg.odds, found.outcome.odds);
    });
    if (quotes.some((quote) => quote == null)) return null;
    const raw = (quotes[0] ?? 0) + (quotes[1] ?? 0);
    return Math.min(raw, Math.max(1, bet.potential - 1), MAX_RETURN);
  }
  let current = 1;
  for (const leg of bet.legs) {
    const found = findOutcome(events, leg.outcomeId);
    if (!found || found.outcome.suspended) return null;
    current *= found.outcome.odds;
  }
  if (current <= 1) return null;
  const raw = singleQuote(bet.stake, bet.placedOdds, current);
  if (raw == null) return null;
  return Math.min(raw, Math.max(1, bet.potential - 1), MAX_RETURN);
}

export function eventLabel(event: { home: string; away: string; kind?: string }) {
  if (event.kind === 'race' || event.kind === 'outright') return event.home;
  return `${event.home} vs ${event.away}`;
}
