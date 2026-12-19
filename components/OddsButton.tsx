import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../context/store';
import { formatOdds } from '../lib/format';
import { tap } from '../lib/haptics';
import { eventLabel } from '../lib/odds';
import type { Market, Outcome, SportsEvent } from '../lib/types';
import { colors, type as font } from '../theme/tokens';

export function OddsButton({
  event,
  marketId,
  marketName,
  outcome,
  layout = 'tile',
  caption,
}: {
  event: SportsEvent;
  marketId: string;
  marketName: string;
  outcome: Outcome;
  layout?: 'tile' | 'price';
  caption?: string;
}) {
  const { slip, toggleSlip, oddsFormat } = useStore();
  const selected = slip.some((leg) => leg.outcomeId === outcome.id);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const previous = useRef(outcome.odds);

  useEffect(() => {
    if (previous.current === outcome.odds) return;
    setFlash(outcome.odds > previous.current ? 'up' : 'down');
    previous.current = outcome.odds;
    const timer = setTimeout(() => setFlash(null), 700);
    return () => clearTimeout(timer);
  }, [outcome.odds]);

  const direction = outcome.prev != null && outcome.prev !== outcome.odds ? (outcome.odds > outcome.prev ? 'up' : 'down') : flash;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${outcome.label} at ${formatOdds(outcome.odds, oddsFormat)}`}
      accessibilityState={{ selected, disabled: outcome.suspended }}
      disabled={outcome.suspended}
      onPress={() => {
        tap();
        toggleSlip({
          outcomeId: outcome.id,
          eventId: event.id,
          marketId,
          marketName,
          outcomeLabel: guessLabel(caption, outcome.label),
          eventLabel: eventLabel(event),
          odds: outcome.odds,
        });
      }}
      style={[
        styles.button,
        layout === 'price' && styles.priceButton,
        selected && styles.selected,
        direction === 'up' && !selected && styles.up,
        direction === 'down' && !selected && styles.down,
        outcome.suspended && styles.suspended,
      ]}
    >
      {layout === 'tile' || caption ? (
        <Text style={[styles.short, selected && styles.shortOn]} numberOfLines={2}>
          {outcome.suspended ? 'SUSP' : caption || outcome.short}
        </Text>
      ) : null}
      <View style={styles.priceRow}>
        {direction && !outcome.suspended ? (
          <Text style={[styles.arrow, direction === 'up' ? styles.upText : styles.downText, selected && styles.shortOn]}>
            {direction === 'up' ? '▲' : '▼'}
          </Text>
        ) : null}
        <Text style={[styles.price, selected && styles.priceOn]}>{outcome.suspended ? '—' : formatOdds(outcome.odds, oddsFormat)}</Text>
      </View>
    </Pressable>
  );
}

function guessLabel(caption: string | undefined, label: string) {
  if (caption === 'To win' || caption === 'Win') return `${label} to win`;
  if (caption?.endsWith(' to win')) return caption;
  return label;
}

const styles = StyleSheet.create({
  priceButton: { flex: 0, width: 72, minWidth: 72, minHeight: 44 },
  button: {
    flex: 1,
    minHeight: 44,
    borderRadius: 4,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selected: { backgroundColor: colors.lime, borderColor: colors.lime },
  up: { backgroundColor: 'rgba(61,220,151,0.16)', borderColor: 'rgba(61,220,151,0.45)' },
  down: { backgroundColor: 'rgba(255,93,115,0.14)', borderColor: 'rgba(255,93,115,0.4)' },
  suspended: { opacity: 0.55 },
  short: { color: colors.faint, fontFamily: font.semibold, fontSize: 10 },
  shortOn: { color: colors.limeInk },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  price: { color: colors.text, fontFamily: font.monoBold, fontSize: 13 },
  priceOn: { color: colors.limeInk },
  arrow: { fontSize: 8 },
  upText: { color: colors.up },
  downText: { color: colors.down },
  runner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  runnerName: { flex: 1, color: colors.text, fontFamily: font.semibold, fontSize: 14 },
  more: { color: colors.faint, fontFamily: font.medium, fontSize: 12 },
});

export function SelectionList({ event, market, limit }: { event: SportsEvent; market: Market; limit?: number }) {
  const rows = limit ? market.outcomes.slice(0, limit) : market.outcomes;
  const extra = limit ? market.outcomes.length - rows.length : 0;
  return (
    <View style={{ gap: 8 }}>
      {rows.map((outcome) => (
        <View key={outcome.id} style={styles.runner}>
          <Text style={styles.runnerName} numberOfLines={1}>
            {outcome.label}
          </Text>
          <OddsButton layout="price" event={event} marketId={market.id} marketName={market.name} outcome={outcome} />
        </View>
      ))}
      {extra > 0 ? <Text style={styles.more}>+ {extra} more on the card</Text> : null}
    </View>
  );
}
