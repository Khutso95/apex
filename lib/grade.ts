import { MAX_RETURN, money } from './money';
import { findOutcome } from './odds';
import type { Bet, BetLeg, BetStatus, SportsEvent } from './types';

type Grade = 'won' | 'lost' | 'void' | 'open';

function lineOf(label: string) {
  const match = label.match(/([+-]?\d+(?:\.\d+)?)\s*$/);
  return match ? Number(match[1]) : null;
}

export function gradeLeg(leg: BetLeg, events: SportsEvent[]): Grade {
  const found = findOutcome(events, leg.outcomeId);
  if (!found) return 'void';
  const { event, market, outcome } = found;
  if (!event.finished) return 'open';
  if (market.type === '1x2' || market.type === 'moneyline') {
    if (event.homeScore === event.awayScore) {
      if (outcome.short === 'X') return 'won';
      return market.type === 'moneyline' ? 'void' : 'lost';
    }
    const homeWins = event.homeScore > event.awayScore;
    const picksHome = outcome.short === '1' || outcome.label === event.home;
    const picksAway = outcome.short === '2' || outcome.label === event.away;
    if (picksHome) return homeWins ? 'won' : 'lost';
    if (picksAway) return homeWins ? 'lost' : 'won';
    return 'lost';
  }
  if (market.type === 'btts') {
    const both = event.homeScore > 0 && event.awayScore > 0;
    return (outcome.short === 'Yes') === both ? 'won' : 'lost';
  }
  if (market.type === 'total') {
    const line = Number(market.name.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(line)) return 'void';
    const total = event.homeScore + event.awayScore;
    if (total === line) return 'void';
    const over = outcome.label.startsWith('Over');
    return (over ? total > line : total < line) ? 'won' : 'lost';
  }
  if (market.type === 'spread') {
    const line = lineOf(outcome.label);
    if (line == null) return 'void';
    const homeSide = outcome.label.startsWith(event.home);
    const margin = (homeSide ? event.homeScore - event.awayScore : event.awayScore - event.homeScore) + line;
    if (margin === 0) return 'void';
    return margin > 0 ? 'won' : 'lost';
  }
  if (market.type === 'win' || market.type === 'place') {
    const places = event.places ?? [];
    if (places.length === 0) return 'void';
    const depth = market.name.includes('top 2') ? 2 : 3;
    const placed = market.type === 'win' ? places.slice(0, 1) : places.slice(0, depth);
    return placed.includes(outcome.label) ? 'won' : 'lost';
  }
  return 'void';
}

export function gradeBet(bet: Bet, events: SportsEvent[]) {
  const rows = bet.legs.map((leg) => ({ leg, grade: gradeLeg(leg, events) }));
  if (rows.some((row) => row.grade === 'open')) return null;
  const title = bet.legs.map((leg) => leg.eventLabel).join(' · ');
  if (bet.type === 'each_way') {
    const unit = Math.floor(bet.stake / 2);
    let payout = 0;
    for (const row of rows) {
      if (row.grade === 'won') payout += Math.floor(unit * row.leg.odds);
      if (row.grade === 'void') payout += unit;
    }
    const won = rows.some((row) => row.grade === 'won');
    const status: BetStatus = won ? 'won' : rows.every((row) => row.grade === 'void') ? 'void' : 'lost';
    return { status, payout, memo: `${status === 'lost' ? 'Settled loss' : 'Settled'} · ${title}`, notice: noticeFor(title, status, payout) };
  }
  if (rows.some((row) => row.grade === 'lost')) {
    return { status: 'lost' as const, payout: 0, memo: `Settled loss · ${title}`, notice: noticeFor(title, 'lost', 0) };
  }
  const winners = rows.filter((row) => row.grade === 'won');
  if (winners.length === 0) {
    return { status: 'void' as const, payout: bet.stake, memo: `Void · ${title}`, notice: noticeFor(title, 'void', bet.stake) };
  }
  const combined = winners.reduce((product, row) => product * row.leg.odds, 1);
  const payout = Math.min(MAX_RETURN, Math.floor(bet.stake * combined));
  return { status: 'won' as const, payout, memo: `Settled win · ${title}`, notice: noticeFor(title, 'won', payout) };
}

function noticeFor(title: string, status: BetStatus, payout: number) {
  if (status === 'won') return `${title} won · ${money(payout)} paid`;
  if (status === 'void') return `${title} voided · stake returned`;
  return `${title} lost`;
}
