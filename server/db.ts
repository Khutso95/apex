import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Bet, BetLeg, JournalEntry, PlayControls, Transaction } from '../lib/types';

export type StoredAccount = {
  token: string;
  userId: string;
  transactions: Transaction[];
  bets: Bet[];
  play: PlayControls;
};

const directory = join(dirname(fileURLToPath(import.meta.url)), 'data');
const databaseFile = join(directory, 'apexbet.sqlite');
const legacyFile = join(directory, 'state.json');

mkdirSync(directory, { recursive: true });

const db = new DatabaseSync(databaseFile);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS accounts (
    user_id TEXT PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    daily_deposit_cents INTEGER,
    pending_deposit_cents INTEGER,
    pending_unlimited INTEGER NOT NULL DEFAULT 0,
    pending_deposit_at TEXT,
    excluded_until TEXT
  );
  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    type TEXT NOT NULL,
    memo TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY,
    tx_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    account TEXT NOT NULL,
    direction TEXT NOT NULL,
    amount INTEGER NOT NULL,
    memo TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS bets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    type TEXT NOT NULL,
    stake INTEGER NOT NULL,
    placed_odds REAL NOT NULL,
    potential INTEGER NOT NULL,
    status TEXT NOT NULL,
    payout INTEGER,
    created_at TEXT NOT NULL,
    settled_at TEXT
  );
  CREATE TABLE IF NOT EXISTS bet_legs (
    bet_id TEXT NOT NULL REFERENCES bets(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    outcome_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    label TEXT NOT NULL,
    event_label TEXT NOT NULL,
    market TEXT NOT NULL,
    odds REAL NOT NULL,
    PRIMARY KEY (bet_id, seq)
  );
`);

function nullableInt(value: number | null) {
  return value == null ? null : value;
}

export function persistAccount(account: StoredAccount) {
  const replaceAccount = db.prepare(`
    INSERT INTO accounts (user_id, token, daily_deposit_cents, pending_deposit_cents, pending_unlimited, pending_deposit_at, excluded_until)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      token = excluded.token,
      daily_deposit_cents = excluded.daily_deposit_cents,
      pending_deposit_cents = excluded.pending_deposit_cents,
      pending_unlimited = excluded.pending_unlimited,
      pending_deposit_at = excluded.pending_deposit_at,
      excluded_until = excluded.excluded_until
  `);
  const deleteTransactions = db.prepare('DELETE FROM transactions WHERE user_id = ?');
  const deleteBets = db.prepare('DELETE FROM bets WHERE user_id = ?');
  const insertTransaction = db.prepare('INSERT INTO transactions (id, user_id, seq, type, memo, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const insertEntry = db.prepare('INSERT INTO entries (id, tx_id, seq, account, direction, amount, memo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const insertBet = db.prepare('INSERT INTO bets (id, user_id, seq, type, stake, placed_odds, potential, status, payout, created_at, settled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const insertLeg = db.prepare('INSERT INTO bet_legs (bet_id, seq, outcome_id, event_id, label, event_label, market, odds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');

  db.exec('BEGIN IMMEDIATE');
  try {
    const play = account.play;
    replaceAccount.run(
      account.userId,
      account.token,
      nullableInt(play.dailyDepositCents),
      nullableInt(play.pendingDepositCents),
      play.pendingUnlimited ? 1 : 0,
      play.pendingDepositAt,
      play.excludedUntil,
    );
    deleteTransactions.run(account.userId);
    deleteBets.run(account.userId);
    account.transactions.forEach((tx, seq) => {
      insertTransaction.run(tx.id, account.userId, seq, tx.type, tx.memo, tx.createdAt);
      tx.entries.forEach((entry, entrySeq) => {
        insertEntry.run(entry.id, tx.id, entrySeq, entry.account, entry.direction, entry.amount, entry.memo, entry.createdAt);
      });
    });
    account.bets.forEach((bet, seq) => {
      insertBet.run(bet.id, account.userId, seq, bet.type, bet.stake, bet.placedOdds, bet.potential, bet.status, bet.payout ?? null, bet.createdAt, bet.settledAt ?? null);
      bet.legs.forEach((leg, legSeq) => {
        insertLeg.run(bet.id, legSeq, leg.outcomeId, leg.eventId, leg.label, leg.eventLabel, leg.market, leg.odds);
      });
    });
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function deleteAccount(userId: string) {
  db.prepare('DELETE FROM accounts WHERE user_id = ?').run(userId);
}

export function loadAccounts(): StoredAccount[] {
  const accountRows = db.prepare('SELECT * FROM accounts').all() as {
    user_id: string;
    token: string;
    daily_deposit_cents: number | null;
    pending_deposit_cents: number | null;
    pending_unlimited: number;
    pending_deposit_at: string | null;
    excluded_until: string | null;
  }[];
  const transactionRows = db.prepare('SELECT * FROM transactions ORDER BY user_id, seq').all() as {
    id: string;
    user_id: string;
    type: Transaction['type'];
    memo: string;
    created_at: string;
  }[];
  const entryRows = db.prepare('SELECT * FROM entries ORDER BY tx_id, seq').all() as {
    id: string;
    tx_id: string;
    account: JournalEntry['account'];
    direction: JournalEntry['direction'];
    amount: number;
    memo: string;
    created_at: string;
  }[];
  const betRows = db.prepare('SELECT * FROM bets ORDER BY user_id, seq').all() as {
    id: string;
    user_id: string;
    type: Bet['type'];
    stake: number;
    placed_odds: number;
    potential: number;
    status: Bet['status'];
    payout: number | null;
    created_at: string;
    settled_at: string | null;
  }[];
  const legRows = db.prepare('SELECT * FROM bet_legs ORDER BY bet_id, seq').all() as {
    bet_id: string;
    outcome_id: string;
    event_id: string;
    label: string;
    event_label: string;
    market: string;
    odds: number;
  }[];

  const entriesByTx = new Map<string, JournalEntry[]>();
  for (const entry of entryRows) {
    const list = entriesByTx.get(entry.tx_id) ?? [];
    list.push({
      id: entry.id,
      txId: entry.tx_id,
      account: entry.account,
      direction: entry.direction,
      amount: entry.amount,
      memo: entry.memo,
      createdAt: entry.created_at,
    });
    entriesByTx.set(entry.tx_id, list);
  }
  const transactionsByUser = new Map<string, Transaction[]>();
  for (const tx of transactionRows) {
    const list = transactionsByUser.get(tx.user_id) ?? [];
    list.push({ id: tx.id, type: tx.type, memo: tx.memo, createdAt: tx.created_at, entries: entriesByTx.get(tx.id) ?? [] });
    transactionsByUser.set(tx.user_id, list);
  }
  const legsByBet = new Map<string, BetLeg[]>();
  for (const leg of legRows) {
    const list = legsByBet.get(leg.bet_id) ?? [];
    list.push({
      outcomeId: leg.outcome_id,
      eventId: leg.event_id,
      label: leg.label,
      eventLabel: leg.event_label,
      market: leg.market,
      odds: leg.odds,
    });
    legsByBet.set(leg.bet_id, list);
  }
  const betsByUser = new Map<string, Bet[]>();
  for (const bet of betRows) {
    const list = betsByUser.get(bet.user_id) ?? [];
    list.push({
      id: bet.id,
      type: bet.type,
      legs: legsByBet.get(bet.id) ?? [],
      stake: bet.stake,
      placedOdds: bet.placed_odds,
      potential: bet.potential,
      status: bet.status,
      createdAt: bet.created_at,
      ...(bet.settled_at ? { settledAt: bet.settled_at } : {}),
      ...(bet.payout == null ? {} : { payout: bet.payout }),
    });
    betsByUser.set(bet.user_id, list);
  }

  return accountRows.map((row) => ({
    token: row.token,
    userId: row.user_id,
    transactions: transactionsByUser.get(row.user_id) ?? [],
    bets: betsByUser.get(row.user_id) ?? [],
    play: {
      dailyDepositCents: row.daily_deposit_cents,
      pendingDepositCents: row.pending_deposit_cents,
      pendingUnlimited: row.pending_unlimited === 1,
      pendingDepositAt: row.pending_deposit_at,
      excludedUntil: row.excluded_until,
    },
  }));
}

function importLegacy() {
  const count = db.prepare('SELECT COUNT(*) AS count FROM accounts').get() as { count: number };
  if (count.count > 0 || !existsSync(legacyFile)) return;
  const raw = JSON.parse(readFileSync(legacyFile, 'utf8')) as { accounts?: StoredAccount[] };
  for (const account of raw.accounts ?? []) {
    if (account?.token && account.userId && account.play) persistAccount(account);
  }
  renameSync(legacyFile, `${legacyFile}.imported`);
}

importLegacy();
