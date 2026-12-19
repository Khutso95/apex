import { uid } from './id';
import type { Account, JournalDirection, Transaction, TxType } from './types';

/**
 * Append-only double-entry journal. Amounts are integer cents.
 * Payment gateway (asset) = user cash + bet escrow + casino reserve + house equity.
 * Posted rows are never edited. Reversals are new transactions.
 */
export const FLOAT_CENTS = 5_000_000;

export const ACCOUNT_LABEL: Record<Account, string> = {
  user_cash: 'User cash',
  liability_escrow: 'Liability escrow',
  payment_gateway: 'Payment gateway',
  house: 'House equity',
  casino_reserve: 'Casino reserve',
};

export type Balances = Record<Account, number>;

export type Leg = {
  account: Account;
  direction: JournalDirection;
  amount: number;
};

const ACCOUNTS: Account[] = [
  'user_cash',
  'liability_escrow',
  'payment_gateway',
  'house',
  'casino_reserve',
];

export function emptyBalances(): Balances {
  return {
    user_cash: 0,
    liability_escrow: 0,
    payment_gateway: 0,
    house: 0,
    casino_reserve: 0,
  };
}

export function balances(transactions: Transaction[]): Balances {
  const debit = emptyBalances();
  const credit = emptyBalances();
  for (const tx of transactions) {
    for (const entry of tx.entries) {
      if (entry.direction === 'debit') debit[entry.account] += entry.amount;
      else credit[entry.account] += entry.amount;
    }
  }
  const creditNormal = (account: Account) => credit[account] - debit[account];
  return {
    user_cash: creditNormal('user_cash'),
    liability_escrow: creditNormal('liability_escrow'),
    casino_reserve: creditNormal('casino_reserve'),
    house: creditNormal('house'),
    payment_gateway: debit.payment_gateway - credit.payment_gateway,
  };
}

export function journalTotals(transactions: Transaction[]) {
  let debit = 0;
  let credit = 0;
  for (const tx of transactions) {
    for (const entry of tx.entries) {
      if (entry.direction === 'debit') debit += entry.amount;
      else credit += entry.amount;
    }
  }
  return { debit, credit, balanced: debit === credit };
}

export function identityGap(books: Balances) {
  const liabilities = books.user_cash + books.liability_escrow + books.casino_reserve + books.house;
  return books.payment_gateway - liabilities;
}

export function tradingPnl(house: number) {
  return house - FLOAT_CENTS;
}

export function commit(transactions: Transaction[], type: TxType, memo: string, legs: Leg[]) {
  if (legs.length < 2) throw new Error('A journal entry needs two legs');
  for (const leg of legs) {
    if (!Number.isInteger(leg.amount) || leg.amount <= 0) {
      throw new Error('Amounts must be positive cents');
    }
    if (!ACCOUNTS.includes(leg.account)) throw new Error('Unknown account');
  }
  const debit = legs.filter((leg) => leg.direction === 'debit').reduce((sum, leg) => sum + leg.amount, 0);
  const credit = legs.filter((leg) => leg.direction === 'credit').reduce((sum, leg) => sum + leg.amount, 0);
  if (debit !== credit) throw new Error(`Unbalanced journal ${debit} vs ${credit}`);

  const createdAt = new Date().toISOString();
  const id = uid('tx');
  const tx: Transaction = {
    id,
    type,
    memo,
    createdAt,
    entries: legs.map((leg, index) => ({
      id: `${id}_${index}`,
      txId: id,
      account: leg.account,
      direction: leg.direction,
      amount: leg.amount,
      memo,
      createdAt,
    })),
  };
  const next = [...transactions, tx];
  const books = balances(next);
  if (
    books.user_cash < 0 ||
    books.liability_escrow < 0 ||
    books.casino_reserve < 0 ||
    books.payment_gateway < 0
  ) {
    throw new Error('Insufficient funds');
  }
  if (identityGap(books) !== 0 || !journalTotals(next).balanced) {
    throw new Error('Ledger invariant failed');
  }
  return { transactions: next, tx };
}

export function postFloat(transactions: Transaction[]) {
  return commit(transactions, 'float', 'Operator float', [
    { account: 'payment_gateway', direction: 'debit', amount: FLOAT_CENTS },
    { account: 'house', direction: 'credit', amount: FLOAT_CENTS },
  ]);
}

export function ensureFloat(transactions: Transaction[]) {
  if (transactions.some((tx) => tx.type === 'float')) return transactions;
  return postFloat(transactions).transactions;
}

export function postDeposit(transactions: Transaction[], amount: number, method: string) {
  return commit(transactions, 'deposit', `Deposit · ${method}`, [
    { account: 'payment_gateway', direction: 'debit', amount },
    { account: 'user_cash', direction: 'credit', amount },
  ]);
}

export function postWithdraw(transactions: Transaction[], amount: number, method: string) {
  return commit(transactions, 'withdrawal', `Withdrawal · ${method}`, [
    { account: 'user_cash', direction: 'debit', amount },
    { account: 'payment_gateway', direction: 'credit', amount },
  ]);
}

export function postStake(transactions: Transaction[], amount: number, memo: string) {
  return commit(transactions, 'bet_stake', memo, [
    { account: 'user_cash', direction: 'debit', amount },
    { account: 'liability_escrow', direction: 'credit', amount },
  ]);
}

export function postLoss(transactions: Transaction[], stake: number, memo: string) {
  return commit(transactions, 'bet_loss', memo, [
    { account: 'liability_escrow', direction: 'debit', amount: stake },
    { account: 'house', direction: 'credit', amount: stake },
  ]);
}

export function postPayout(
  transactions: Transaction[],
  type: 'bet_win' | 'bet_void' | 'cashout',
  stake: number,
  payout: number,
  memo: string,
) {
  const legs: Leg[] = [{ account: 'liability_escrow', direction: 'debit', amount: stake }];
  if (payout > 0) legs.push({ account: 'user_cash', direction: 'credit', amount: payout });
  const house = stake - payout;
  if (house > 0) legs.push({ account: 'house', direction: 'credit', amount: house });
  if (house < 0) legs.push({ account: 'house', direction: 'debit', amount: -house });
  return commit(transactions, type, memo, legs);
}

export function postReserve(transactions: Transaction[], amount: number, memo: string) {
  return commit(transactions, 'casino_reserve', memo, [
    { account: 'user_cash', direction: 'debit', amount },
    { account: 'casino_reserve', direction: 'credit', amount },
  ]);
}

export function postSettle(transactions: Transaction[], stake: number, payout: number, memo: string) {
  const legs: Leg[] = [{ account: 'casino_reserve', direction: 'debit', amount: stake }];
  if (payout > 0) legs.push({ account: 'user_cash', direction: 'credit', amount: payout });
  const house = stake - payout;
  if (house > 0) legs.push({ account: 'house', direction: 'credit', amount: house });
  if (house < 0) legs.push({ account: 'house', direction: 'debit', amount: -house });
  return commit(transactions, 'casino_settle', memo, legs);
}
