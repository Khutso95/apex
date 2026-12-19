import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader, Body, Screen, Segment } from '../../../components/ui';
import { betSubtitle, betTitle, useStore } from '../../../context/store';
import { formatOdds } from '../../../lib/format';
import { money } from '../../../lib/money';
import { cashoutQuote } from '../../../lib/odds';
import type { Bet } from '../../../lib/types';
import { colors, type as font } from '../../../theme/tokens';

const STATUS: Record<Bet['status'], string> = {
  open: 'Open',
  won: 'Won',
  lost: 'Lost',
  void: 'Void',
  cashed: 'Cashed out',
};

export default function BetsScreen() {
  const { bets, events, cashOut, oddsFormat } = useStore();
  const [tab, setTab] = useState<'open' | 'settled'>('open');
  const [error, setError] = useState<string | null>(null);
  const rows = bets.filter((bet) => (tab === 'open' ? bet.status === 'open' : bet.status !== 'open'));

  return (
    <Screen>
      <AppHeader title="My bets" wallet />
      <Body>
        <Segment
          value={tab}
          onChange={setTab}
          options={[
            { id: 'open', label: 'Open' },
            { id: 'settled', label: 'Settled' },
          ]}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {rows.length === 0 ? <Text style={styles.empty}>{tab === 'open' ? 'Your open slips will land here.' : 'Settled bets will show here.'}</Text> : null}
        {rows.map((bet) => {
          const quote = cashoutQuote(bet, events);
          return (
            <View key={bet.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.title}>{betTitle(bet)}</Text>
                <Text style={[styles.status, bet.status === 'won' && styles.won, bet.status === 'lost' && styles.lost]}>{STATUS[bet.status]}</Text>
              </View>
              <Text style={styles.sub}>{betSubtitle(bet)}</Text>
              <Text style={styles.meta}>
                Stake {money(bet.stake)} · {formatOdds(bet.placedOdds, oddsFormat)} · Return {money(bet.potential)}
              </Text>
              {bet.status === 'open' ? (
                <>
                  <Pressable
                    disabled={quote == null}
                    onPress={async () => {
                      const reason = await cashOut(bet.id);
                      setError(reason);
                    }}
                    style={[styles.cash, quote == null && styles.off]}
                  >
                    <Text style={styles.cashText}>{quote == null ? 'Cash out unavailable' : `Cash out ${money(quote)}`}</Text>
                  </Pressable>
                  <Text style={styles.meta}>{openRule(bet)}</Text>
                </>
              ) : (
                <Text style={styles.meta}>{settledRule(bet)}</Text>
              )}
            </View>
          );
        })}
      </Body>
    </Screen>
  );
}

function openRule(bet: Bet) {
  const leg = bet.legs[0];
  if (!leg || bet.type === 'parlay' || bet.type === 'each_way') return 'Settles when the event result lands.';
  if (leg.label === 'Draw') return 'You win if the match is a draw. Any winner loses the stake.';
  if (leg.market === 'Full time result' || leg.market === 'Moneyline' || leg.label.endsWith(' to win')) {
    const team = leg.label.replace(/ to win$/, '');
    return `You win if ${team} wins. Any other result loses the stake.`;
  }
  return 'Settles when the event result lands.';
}

function settledRule(bet: Bet) {
  if (bet.status === 'won') return `Right guess. Paid ${money(bet.payout ?? 0)}.`;
  if (bet.status === 'lost') return 'Wrong guess. The stake is lost.';
  if (bet.status === 'void') return 'No result. The stake is back in cash.';
  return bet.payout != null ? `Paid ${money(bet.payout)}` : 'Settled';
}

const styles = StyleSheet.create({
  empty: { color: colors.muted, fontFamily: font.medium, textAlign: 'center', paddingVertical: 28 },
  error: { color: colors.down, fontFamily: font.medium },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { color: colors.text, fontFamily: font.semibold, fontSize: 16, flex: 1 },
  sub: { color: colors.muted, fontFamily: font.body, fontSize: 13 },
  meta: { color: colors.faint, fontFamily: font.mono, fontSize: 12 },
  status: { color: colors.lime, fontFamily: font.semibold, fontSize: 12 },
  won: { color: colors.up },
  lost: { color: colors.down },
  cash: { minHeight: 44, borderRadius: 12, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  cashText: { color: colors.limeInk, fontFamily: font.semibold },
  off: { opacity: 0.45 },
});
