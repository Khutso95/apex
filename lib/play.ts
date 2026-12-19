import type { PlayControls, Transaction } from './types';
import { MIN_DEPOSIT } from './money';

export const EMPTY_PLAY: PlayControls = {
  dailyDepositCents: null,
  pendingDepositCents: null,
  pendingUnlimited: false,
  pendingDepositAt: null,
  excludedUntil: null,
};

const COOL_OFF_MS = 24 * 60 * 60 * 1000;

const SPANS = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30,
  '6m': 24 * 183,
} as const;

export function zaDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function effectivePlay(play: PlayControls, now = Date.now()): PlayControls {
  if (play.pendingDepositAt == null) return play;
  if (now < Date.parse(play.pendingDepositAt) + COOL_OFF_MS) return play;
  return {
    ...play,
    dailyDepositCents: play.pendingUnlimited ? null : play.pendingDepositCents,
    pendingDepositCents: null,
    pendingUnlimited: false,
    pendingDepositAt: null,
  };
}

export function exclusionActive(play: PlayControls, now = Date.now()) {
  return play.excludedUntil != null && Date.parse(play.excludedUntil) > now;
}

export function depositedToday(transactions: Transaction[], now = new Date()) {
  const day = zaDate(now);
  return transactions
    .filter((tx) => tx.type === 'deposit' && zaDate(new Date(tx.createdAt)) === day)
    .reduce((sum, tx) => {
      const credit = tx.entries.find((entry) => entry.account === 'user_cash' && entry.direction === 'credit');
      return sum + (credit?.amount ?? 0);
    }, 0);
}

export function requestDepositLimit(play: PlayControls, next: number | null, now = Date.now()) {
  const current = effectivePlay(play, now);
  if (next != null && (!Number.isInteger(next) || next < MIN_DEPOSIT)) {
    return { error: 'Set a daily limit of at least the minimum deposit, or clear it' };
  }
  const cap = current.dailyDepositCents;
  const tighter = next != null && (cap == null || next <= cap);
  if (tighter || (next == null && cap == null)) {
    return {
      play: { ...current, dailyDepositCents: next, pendingDepositCents: null, pendingUnlimited: false, pendingDepositAt: null },
      message: next == null ? 'Daily deposit limit cleared' : 'Daily deposit limit updated',
    };
  }
  return {
    play: {
      ...current,
      pendingDepositCents: next,
      pendingUnlimited: next == null,
      pendingDepositAt: new Date(now).toISOString(),
    },
    message: 'That increase starts in 24 hours. A lower limit applies immediately.',
  };
}

export function requestExclusion(play: PlayControls, span: keyof typeof SPANS, now = Date.now()) {
  const until = now + SPANS[span] * 60 * 60 * 1000;
  if (play.excludedUntil != null && Date.parse(play.excludedUntil) >= until) {
    return { error: 'Self-exclusion can only be extended' };
  }
  return {
    play: { ...play, excludedUntil: new Date(until).toISOString() },
    message: `Self-excluded until ${new Date(until).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })}`,
  };
}
