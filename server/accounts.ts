import { randomBytes } from 'node:crypto';
import {
  balances,
  ensureFloat,
  identityGap,
  journalTotals,
  postDeposit,
  postLoss,
  postPayout,
  postReserve,
  postSettle,
  postStake,
  postWithdraw,
} from '../lib/ledger';
import { MAX_DEPOSIT, MAX_RETURN, MAX_STAKE, MIN_DEPOSIT, MIN_STAKE, MIN_WITHDRAW, money } from '../lib/money';
import { gradeBet } from '../lib/grade';
import { cashoutQuote, eachWayPlace, findOutcome } from '../lib/odds';
import { depositedToday, effectivePlay, exclusionActive, requestDepositLimit, requestExclusion, EMPTY_PLAY } from '../lib/play';
import { uid } from '../lib/id';
import { oddsCents } from '../lib/format';
import type { Acceptance, Bet, ExclusionSpan, PlayControls, SportsEvent, Transaction } from '../lib/types';
import { deleteAccount, loadAccounts, persistAccount } from './db';
import { currentBoard } from './feed';

type Account = {
  token: string;
  userId: string;
  transactions: Transaction[];
  bets: Bet[];
  play: PlayControls;
};

type PlaceLeg = { outcomeId: string; odds: number };

const accounts = new Map<string, Account>();
const listeners = new Map<string, Set<(snapshot: ReturnType<typeof view>, notice?: string) => void>>();
let chain: Promise<unknown> = Promise.resolve();

function load() {
  for (const account of loadAccounts()) accounts.set(account.userId, account);
}

function save(account: Account, notice?: string) {
  persistAccount(account);
  const hooks = listeners.get(account.token);
  if (!hooks) return;
  const snapshot = view(account);
  for (const hook of hooks) hook(snapshot, notice);
}

export function subscribeAccount(token: string, listener: (snapshot: ReturnType<typeof view>, notice?: string) => void) {
  const account = byToken(token);
  if (!account) return null;
  const hooks = listeners.get(token) ?? new Set();
  hooks.add(listener);
  listeners.set(token, hooks);
  listener(view(account));
  return () => {
    hooks.delete(listener);
    if (hooks.size === 0) listeners.delete(token);
  };
}

export function readAccount(token: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' as const };
    return view(account);
  });
}

export function settleFinished(events: SportsEvent[]) {
  return queue(() => {
    for (const account of accounts.values()) {
      const notes: string[] = [];
      let txs = account.transactions;
      let changed = false;
      for (const bet of account.bets) {
        if (bet.status !== 'open') continue;
        const graded = gradeBet(bet, events);
        if (!graded) continue;
        changed = true;
        txs = graded.payout > 0 ? postPayout(txs, graded.status === 'void' ? 'bet_void' : 'bet_win', bet.stake, graded.payout, graded.memo).transactions : postLoss(txs, bet.stake, graded.memo).transactions;
        bet.status = graded.status;
        bet.payout = graded.payout;
        bet.settledAt = new Date().toISOString();
        notes.push(graded.notice);
      }
      if (!changed) continue;
      account.transactions = txs;
      save(account, notes.join('\n'));
    }
  });
}

function queue<T>(work: () => T): Promise<T> {
  const run = chain.then(work, work);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function view(account: Account) {
  account.play = effectivePlay(account.play);
  return {
    token: account.token,
    transactions: account.transactions,
    bets: account.bets,
    play: account.play,
  };
}

function journalOk(transactions: Transaction[]) {
  const next = ensureFloat(transactions);
  return identityGap(balances(next)) === 0 && journalTotals(next).balanced ? next : null;
}

export function openSession(userId: string, transactions: Transaction[], bets: Bet[]) {
  return queue(() => {
    const existing = accounts.get(userId);
    if (existing) return view(existing);
    const adopted = journalOk(transactions);
    const account: Account = {
      token: randomBytes(24).toString('hex'),
      userId,
      transactions: adopted ?? ensureFloat([]),
      bets: adopted ? bets : [],
      play: { ...EMPTY_PLAY },
    };
    accounts.set(userId, account);
    save(account);
    return view(account);
  });
}

function byToken(token: string) {
  return [...accounts.values()].find((account) => account.token === token) ?? null;
}

function blocked(account: Account) {
  account.play = effectivePlay(account.play);
  if (exclusionActive(account.play)) return 'Self-excluded. New bets and deposits are closed until the exclusion ends.';
  return null;
}

function price(legs: PlaceLeg[], acceptance: Acceptance) {
  const events = currentBoard();
  const priced: { outcomeId: string; eventId: string; label: string; eventLabel: string; market: string; odds: number }[] = [];
  for (const leg of legs) {
    const found = findOutcome(events, leg.outcomeId);
    if (!found) return { error: 'A selection is no longer on the board' as const };
    if (found.outcome.suspended) return { error: `${found.outcome.label} is suspended` as const };
    const current = found.outcome.odds;
    if (acceptance === 'reject' && oddsCents(current) !== oddsCents(leg.odds)) return { error: 'Odds changed' as const };
    if (acceptance === 'higher' && oddsCents(current) < oddsCents(leg.odds)) return { error: 'Odds shortened' as const };
    priced.push({
      outcomeId: leg.outcomeId,
      eventId: found.event.id,
      label: found.outcome.label,
      eventLabel: found.event.kind === 'match' ? `${found.event.home} vs ${found.event.away}` : found.event.home,
      market: found.market.name,
      odds: current,
    });
  }
  return { priced };
}

export function placeBet(token: string, stakeCents: number, mode: 'single' | 'parlay' | 'each_way', acceptance: Acceptance, legs: PlaceLeg[]) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const closed = blocked(account);
    if (closed) return { error: closed };
    if (!Number.isInteger(stakeCents) || stakeCents < MIN_STAKE) return { error: `Minimum stake is ${money(MIN_STAKE)}` };
    if (stakeCents > MAX_STAKE) return { error: `Maximum stake is ${money(MAX_STAKE)}` };
    if (!legs.length) return { error: 'Add a selection' };
    const priced = price(legs, acceptance);
    if ('error' in priced && priced.error) return { error: priced.error };
    const rows = priced.priced ?? [];

    const created: Bet[] = [];
    let txs = account.transactions;
    if (mode === 'each_way') {
      if (rows.length !== 1) return { error: 'Each-way is one runner' };
      const place = eachWayPlace(currentBoard(), rows[0].outcomeId);
      if (!place || place.outcome.suspended) return { error: 'Place price is unavailable' };
      const total = stakeCents * 2;
      if (balances(txs).user_cash < total) return { error: 'Insufficient cash' };
      const winPotential = Math.floor(stakeCents * rows[0].odds);
      const placePotential = Math.floor(stakeCents * place.outcome.odds);
      const potential = winPotential + placePotential;
      if (potential > MAX_RETURN) return { error: `Maximum return is ${money(MAX_RETURN)}` };
      const posted = postStake(txs, total, `Stake · each-way ${rows[0].eventLabel} · ${rows[0].label}`);
      txs = posted.transactions;
      created.push({
        id: uid('bet'),
        type: 'each_way',
        legs: [
          rows[0],
          {
            outcomeId: place.outcome.id,
            eventId: rows[0].eventId,
            label: `${rows[0].label} place`,
            eventLabel: rows[0].eventLabel,
            market: place.market.name,
            odds: place.outcome.odds,
          },
        ],
        stake: total,
        placedOdds: rows[0].odds,
        potential,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    } else {
      if (mode === 'parlay' && rows.length < 2) return { error: 'Add another selection to parlay' };
      if (mode === 'parlay' && new Set(rows.map((row) => row.eventId)).size !== rows.length) return { error: 'A parlay needs one pick per event' };
      const groups = mode === 'parlay' ? [rows] : rows.map((row) => [row]);
      if (balances(txs).user_cash < stakeCents * groups.length) return { error: 'Insufficient cash' };
      for (const group of groups) {
        const combined = group.reduce((product, row) => product * row.odds, 1);
        const potential = Math.floor(stakeCents * combined);
        if (potential > MAX_RETURN) return { error: `Maximum return is ${money(MAX_RETURN)}` };
        const label = group.length === 1 ? `${group[0].eventLabel} · ${group[0].label} @ ${group[0].odds.toFixed(2)}` : `${group.length}-leg parlay @ ${combined.toFixed(2)}`;
        txs = postStake(txs, stakeCents, `Stake · ${label}`).transactions;
        created.push({
          id: uid('bet'),
          type: group.length > 1 ? 'parlay' : 'single',
          legs: group,
          stake: stakeCents,
          placedOdds: combined,
          potential,
          status: 'open',
          createdAt: new Date().toISOString(),
        });
      }
    }
    account.transactions = txs;
    account.bets = [...created, ...account.bets];
    save(account);
    return view(account);
  });
}

export function deposit(token: string, cents: number, method: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const closed = blocked(account);
    if (closed) return { error: closed };
    if (!Number.isInteger(cents) || cents < MIN_DEPOSIT) return { error: `Minimum deposit is ${money(MIN_DEPOSIT)}` };
    if (cents > MAX_DEPOSIT) return { error: `Maximum deposit is ${money(MAX_DEPOSIT)}` };
    const cap = account.play.dailyDepositCents;
    if (cap != null && depositedToday(account.transactions) + cents > cap) {
      return { error: `Daily deposit limit is ${money(cap)}` };
    }
    try {
      account.transactions = postDeposit(account.transactions, cents, method).transactions;
      save(account);
      return view(account);
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Deposit failed' };
    }
  });
}

export function withdraw(token: string, cents: number, method: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    if (!Number.isInteger(cents) || cents < MIN_WITHDRAW) return { error: `Minimum withdrawal is ${money(MIN_WITHDRAW)}` };
    const books = balances(account.transactions);
    if (cents > books.user_cash) return { error: 'Insufficient cash' };
    if (cents > books.payment_gateway) return { error: 'The payment rail cannot cover that withdrawal yet' };
    try {
      account.transactions = postWithdraw(account.transactions, cents, method).transactions;
      save(account);
      return view(account);
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Withdrawal failed' };
    }
  });
}

export function cashOut(token: string, betId: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const bet = account.bets.find((item) => item.id === betId);
    if (!bet || bet.status !== 'open') return { error: 'That bet is already settled' };
    const quote = cashoutQuote(bet, currentBoard());
    if (quote == null) return { error: 'Cash out is unavailable while a price is suspended' };
    try {
      account.transactions = postPayout(account.transactions, 'cashout', bet.stake, quote, `Cash out · ${bet.legs[0]?.eventLabel ?? 'Slip'}`).transactions;
      bet.status = 'cashed';
      bet.payout = quote;
      bet.settledAt = new Date().toISOString();
      save(account);
      return view(account);
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Cash out failed' };
    }
  });
}

export function settle(token: string, betId: string, result: 'won' | 'lost' | 'void') {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const bet = account.bets.find((item) => item.id === betId);
    if (!bet || bet.status !== 'open') return { error: 'That bet is already settled' };
    const label = bet.legs.map((leg) => leg.label).join(' + ');
    try {
      let payout = 0;
      if (result === 'won') {
        payout = bet.potential;
        account.transactions = postPayout(account.transactions, 'bet_win', bet.stake, payout, `Settled win · ${label}`).transactions;
      } else if (result === 'lost') {
        account.transactions = postLoss(account.transactions, bet.stake, `Settled loss · ${label}`).transactions;
      } else {
        payout = bet.stake;
        account.transactions = postPayout(account.transactions, 'bet_void', bet.stake, payout, `Void · ${label}`).transactions;
      }
      bet.status = result === 'won' ? 'won' : result === 'lost' ? 'lost' : 'void';
      bet.payout = payout;
      bet.settledAt = new Date().toISOString();
      save(account);
      return view(account);
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Settlement failed' };
    }
  });
}

export function reserve(token: string, amount: number, memo: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const closed = blocked(account);
    if (closed) return { error: closed };
    if (!Number.isInteger(amount) || amount < MIN_STAKE) return { error: `Minimum stake is ${money(MIN_STAKE)}` };
    if (amount > MAX_STAKE) return { error: `Maximum stake is ${money(MAX_STAKE)}` };
    try {
      const posted = postReserve(account.transactions, amount, memo);
      account.transactions = posted.transactions;
      save(account);
      return { ...view(account), txId: posted.tx.id };
    } catch {
      return { error: 'Insufficient cash' };
    }
  });
}

export function settleCasino(token: string, stake: number, payout: number, memo: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const capped = Math.min(MAX_RETURN, Math.max(0, Math.floor(payout)));
    try {
      account.transactions = postSettle(account.transactions, stake, capped, memo).transactions;
      save(account);
      return view(account);
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Settlement failed' };
    }
  });
}

export function setLimit(token: string, dailyDepositCents: number | null) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const next = requestDepositLimit(account.play, dailyDepositCents);
    if ('error' in next && next.error) return { error: next.error };
    account.play = next.play ?? account.play;
    save(account);
    return { ...view(account), message: next.message ?? 'Limit updated' };
  });
}

export function exclude(token: string, span: ExclusionSpan) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { error: 'Sign in again' };
    const next = requestExclusion(account.play, span);
    if ('error' in next && next.error) return { error: next.error };
    account.play = next.play ?? account.play;
    save(account);
    return { ...view(account), message: next.message ?? 'Self-excluded' };
  });
}

export function resetAccount(token: string) {
  return queue(() => {
    const account = byToken(token);
    if (!account) return { ok: true };
    accounts.delete(account.userId);
    deleteAccount(account.userId);
    return { ok: true };
  });
}

load();
