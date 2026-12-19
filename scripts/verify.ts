import { handValue } from '../lib/cards';
import {
  commitHash,
  crashPoint,
  diceRoll,
  rouletteColor,
  rouletteNumber,
  shuffledDeck,
  slotResult,
  verifyCommit,
} from '../lib/fair';
import { hmacSha256Hex, sha256Hex } from '../lib/sha256';
import {
  balances,
  commit,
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
  tradingPnl,
} from '../lib/ledger';

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`${String(actual)} !== ${String(expected)}`);
}

function assertThrows(run: () => unknown) {
  try {
    run();
  } catch {
    return;
  }
  throw new Error('Expected a throw');
}

assertEqual(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
assertEqual(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
assertEqual(
  hmacSha256Hex('key', 'The quick brown fox jumps over the lazy dog'),
  'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8',
);

let txs = ensureFloat([]);
assertEqual(identityGap(balances(txs)), 0);
txs = postDeposit(txs, 10_000, 'Card').transactions;
txs = postStake(txs, 2_000, 'stake').transactions;
assertEqual(balances(txs).user_cash, 10_000 - 2_000);
assertEqual(balances(txs).liability_escrow, 2_000);
txs = postPayout(txs, 'bet_win', 2_000, 4_500, 'win').transactions;
assertEqual(balances(txs).user_cash, 12_500);
assertEqual(balances(txs).liability_escrow, 0);
assertEqual(tradingPnl(balances(txs).house), -2_500);

assertThrows(() => postWithdraw(txs.filter((tx) => tx.type !== 'float'), 12_500, 'Card'));
txs = postWithdraw(txs, 12_500, 'Card').transactions;
assertEqual(balances(txs).user_cash, 0);
assertEqual(identityGap(balances(txs)), 0);

txs = postDeposit(txs, 5_000, 'Open banking').transactions;
txs = postReserve(txs, 1_000, 'dice reserve').transactions;
txs = postSettle(txs, 1_000, 0, 'dice loss').transactions;
assertEqual(balances(txs).casino_reserve, 0);
assertEqual(balances(txs).user_cash, 4_000);
txs = postReserve(txs, 2_000, 'crash reserve').transactions;
txs = postSettle(txs, 2_000, 5_000, 'crash win').transactions;
assertEqual(balances(txs).user_cash, 7_000);
assertEqual(balances(txs).casino_reserve, 0);

txs = postStake(txs, 1_000, 'open').transactions;
txs = postLoss(txs, 1_000, 'loss').transactions;
assertEqual(balances(txs).liability_escrow, 0);
assertEqual(balances(txs).user_cash, 6_000);

const before = txs.length;
assertThrows(() => commit(txs, 'deposit', 'bad', [{ account: 'user_cash', direction: 'credit', amount: 100 }]));
assertEqual(txs.length, before);
assertThrows(() => postDeposit(txs, 10.5, 'Card'));
assert(journalTotals(txs).balanced, 'journal');
assertEqual(identityGap(balances(txs)), 0);

const seed = 'server-seed';
const hash = commitHash(seed);
assertEqual(verifyCommit(seed, hash), true);
assertEqual(verifyCommit('other', hash), false);
const roll = diceRoll(seed, 'client', 1);
assert(roll >= 0 && roll < 100, 'dice range');
const point = crashPoint(seed, 'client', 2);
assert(point >= 1 && point <= 1000, 'crash range');
const slot = slotResult(seed, 'client', 3);
assertEqual(slot.reels.length, 3);
const pocket = rouletteNumber(seed, 'client', 4);
assert(pocket >= 0 && pocket <= 36, 'roulette range');
assert(['red', 'black', 'green'].includes(rouletteColor(pocket)), 'roulette color');
const deck = shuffledDeck(seed, 'client', 5);
assertEqual(new Set(deck).size, 52);
assertEqual(handValue([0, 10]).blackjack, true);
assertEqual(handValue([0, 12, 25]).total <= 21, true);

console.log('ledger and fairness checks passed');
console.log(JSON.stringify({ cash: balances(txs).user_cash, gap: identityGap(balances(txs)) }));
