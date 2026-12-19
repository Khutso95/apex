import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader, Body, Button, Screen } from '../../../components/ui';
import { useStore } from '../../../context/store';
import { timeLabel } from '../../../lib/format';
import { ACCOUNT_LABEL, FLOAT_CENTS, identityGap, journalTotals } from '../../../lib/ledger';
import { money } from '../../../lib/money';
import type { Transaction } from '../../../lib/types';
import { colors, type as font } from '../../../theme/tokens';

function cashAfter(transactions: Transaction[]) {
  const sorted = [...transactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const rows: { tx: Transaction; cash: number }[] = [];
  for (const tx of sorted) {
    const previous = rows.length === 0 ? 0 : rows[rows.length - 1].cash;
    const delta = tx.entries.reduce((sum, entry) => {
      if (entry.account !== 'user_cash') return sum;
      return sum + (entry.direction === 'credit' ? entry.amount : -entry.amount);
    }, 0);
    rows.push({ tx, cash: previous + delta });
  }
  return rows.reverse();
}

export default function WalletScreen() {
  const { books, transactions, integrityOk, trading } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const journal = journalTotals(transactions);
  const gap = identityGap(books);
  const activity = useMemo(() => cashAfter(transactions), [transactions]);

  return (
    <Screen>
      <AppHeader title="Wallet" />
      <Body>
        <View style={styles.hero}>
          <Text style={styles.kicker}>Available cash</Text>
          <Text style={styles.balance}>{money(books.user_cash)}</Text>
          <View style={styles.rule} />
        </View>
        <View style={styles.tiles}>
          <Tile label="In bets" value={money(books.liability_escrow)} />
          <Tile label="In play" value={money(books.casino_reserve)} />
          <Tile label="Trading P&L" value={money(trading, true)} />
        </View>
        <View style={styles.actions}>
          <View style={{ flex: 1 }}><Button label="Deposit" icon="deposit" onPress={() => router.push('/deposit')} /></View>
          <View style={{ flex: 1 }}><Button label="Withdraw" icon="withdraw" tone="surface" onPress={() => router.push('/withdraw')} /></View>
        </View>
        <View style={styles.audit}>
          <View style={styles.auditHead}>
            <Text style={styles.auditTitle}>Ledger integrity</Text>
            <Text style={[styles.ok, !integrityOk && styles.bad]}>{integrityOk ? 'Balanced' : 'Out of balance'}</Text>
          </View>
          <Text style={styles.copy}>Append-only. Posted rows are never edited. Debits stay equal to credits.</Text>
          <Line label="Sum of debits" value={money(journal.debit)} />
          <Line label="Sum of credits" value={money(journal.credit)} />
          <Line label="Payment gateway" value={money(books.payment_gateway)} />
          <Line label="User cash + escrow + reserve + house" value={money(books.user_cash + books.liability_escrow + books.casino_reserve + books.house)} />
          <Line label="Identity gap" value={money(gap)} />
          <Text style={styles.copy}>House equity includes a {money(FLOAT_CENTS)} operator float so winning withdrawals can clear.</Text>
        </View>
        <Text style={styles.kicker}>Activity</Text>
        {activity.map(({ tx, cash }) => (
          <Pressable key={tx.id} onPress={() => setOpenId((current) => (current === tx.id ? null : tx.id))} style={styles.tx}>
            <View style={styles.txTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>{tx.memo}</Text>
                <Text style={styles.txTime}>{timeLabel(tx.createdAt)}</Text>
              </View>
              <Text style={styles.txCash}>{money(userDelta(tx), true)}</Text>
            </View>
            {openId === tx.id ? (
              <View style={{ gap: 6 }}>
                {tx.entries.map((entry) => (
                  <Text key={entry.id} style={styles.entry}>
                    {entry.direction === 'debit' ? 'DR' : 'CR'} {ACCOUNT_LABEL[entry.account]} {money(entry.amount)}
                  </Text>
                ))}
                <Text style={styles.txTime}>Cash after posting {money(cash)}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
        <Text style={styles.fine}>Every movement posts to your cash balance.</Text>
      </Body>
    </Screen>
  );
}

function userDelta(tx: Transaction) {
  return tx.entries.reduce((sum, entry) => {
    if (entry.account !== 'user_cash') return sum;
    return sum + (entry.direction === 'credit' ? entry.amount : -entry.amount);
  }, 0);
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 4 },
  rule: { height: 3, width: 56, backgroundColor: colors.lime, borderRadius: 2, marginTop: 6 },
  kicker: { color: colors.faint, fontFamily: font.monoBold, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  balance: { color: colors.text, fontFamily: font.display, fontSize: 52, letterSpacing: -1.6 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 10, gap: 4, borderWidth: 1, borderColor: colors.line },
  tileLabel: { color: colors.faint, fontFamily: font.medium, fontSize: 11 },
  tileValue: { color: colors.text, fontFamily: font.mono, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10 },
  audit: { backgroundColor: colors.surface, borderRadius: 18, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.line },
  auditHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  auditTitle: { color: colors.text, fontFamily: font.semibold, fontSize: 16 },
  ok: { color: colors.up, fontFamily: font.semibold, fontSize: 12 },
  bad: { color: colors.down },
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 13, lineHeight: 18 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 12, flex: 1 },
  lineValue: { color: colors.text, fontFamily: font.mono, fontSize: 12 },
  tx: { backgroundColor: colors.surface, borderRadius: 14, padding: 12, gap: 8, borderWidth: 1, borderColor: colors.line },
  txTop: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  txTitle: { color: colors.text, fontFamily: font.semibold, fontSize: 14 },
  txTime: { color: colors.faint, fontFamily: font.medium, fontSize: 12 },
  txCash: { color: colors.text, fontFamily: font.mono, fontSize: 13 },
  entry: { color: colors.muted, fontFamily: font.mono, fontSize: 12 },
  fine: { color: colors.faint, fontFamily: font.medium, fontSize: 12, textAlign: 'center' },
});
