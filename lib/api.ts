import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { Acceptance, Bet, BetMode, ExclusionSpan, PlayControls, SportsEvent, Transaction } from './types';

function devHost() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const page = window.location.hostname;
    if (page && page !== 'localhost' && page !== '127.0.0.1') return page;
  }
  const packager = Constants.expoConfig?.hostUri?.split(':')[0];
  if (packager && packager !== 'localhost' && packager !== '127.0.0.1' && !packager.includes('exp.direct')) return packager;
  return null;
}

function bookBase() {
  const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
  if (configured) return configured;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const { hostname, port, origin } = window.location;
    if (port === '8787') return origin;
    const local = !hostname || hostname === 'localhost' || hostname === '127.0.0.1';
    if (!local && (port === '' || port === '80' || port === '443')) return origin;
  }
  const host = devHost();
  return host ? `http://${host}:8787` : 'http://localhost:8787';
}

const BASE = bookBase();

export { bookBase };

export type BookView = {
  token?: string;
  transactions?: Transaction[];
  bets?: Bet[];
  play?: PlayControls;
  message?: string;
  error?: string;
  txId?: string;
  notice?: string;
};

let token: string | null = null;

export function bookToken() {
  return token;
}

export function setBookToken(value: string | null) {
  token = value;
}

async function post(path: string, body: unknown, authed = true): Promise<BookView> {
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authed && token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return (await response.json()) as BookView;
}

export function openBook(userId: string, transactions: Transaction[], bets: Bet[]) {
  return post('/v1/session', { userId, transactions, bets }, false);
}

export function placeBook(stakeCents: number, mode: BetMode | 'each_way', acceptance: Acceptance, legs: { outcomeId: string; odds: number }[]) {
  return post('/v1/bets', { stakeCents, mode, acceptance, legs });
}

export function depositBook(cents: number, method: string) {
  return post('/v1/deposits', { cents, method });
}

export function withdrawBook(cents: number, method: string) {
  return post('/v1/withdrawals', { cents, method });
}

export function cashOutBook(betId: string) {
  return post('/v1/cashouts', { betId });
}

export function settleBook(betId: string, result: 'won' | 'lost' | 'void') {
  return post('/v1/results', { betId, result });
}

export function reserveBook(amount: number, memo: string) {
  return post('/v1/casino/reserve', { amount, memo });
}

export function settleCasinoBook(stake: number, payout: number, memo: string) {
  return post('/v1/casino/settle', { stake, payout, memo });
}

export function limitBook(dailyDepositCents: number | null) {
  return post('/v1/limits', { dailyDepositCents });
}

export function excludeBook(span: ExclusionSpan) {
  return post('/v1/exclusion', { span });
}

export function resetBook() {
  return post('/v1/reset', {});
}

export function subscribeBook(token: string, onUpdate: (view: BookView) => void) {
  if (typeof EventSource === 'undefined') {
    const id = setInterval(() => {
      fetch(`${BASE}/v1/account`, { headers: { Authorization: `Bearer ${token}` } })
        .then((response) => response.json())
        .then((data: BookView) => {
          if (data.transactions) onUpdate(data);
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(id);
  }
  const stream = new EventSource(`${BASE}/v1/live?token=${encodeURIComponent(token)}`);
  stream.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data) as BookView;
      if (data.transactions) onUpdate(data);
    } catch {
      // Skip a broken frame. The next message replaces it.
    }
  };
  return () => stream.close();
}

export function subscribeBoard(onUpdate: (events: SportsEvent[], source: string) => void) {
  if (typeof EventSource === 'undefined') {
    const id = setInterval(() => {
      fetch(`${BASE}/v1/board`)
        .then((response) => response.json())
        .then((data: { events?: SportsEvent[]; source?: string }) => {
          if (data.events) onUpdate(data.events, data.source ?? 'house');
        })
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(id);
  }
  const stream = new EventSource(`${BASE}/v1/odds`);
  stream.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data) as { events: SportsEvent[]; source?: string };
      if (data.events) onUpdate(data.events, data.source ?? 'house');
    } catch {
      // Skip a broken frame. The next message replaces the board.
    }
  };
  return () => stream.close();
}
