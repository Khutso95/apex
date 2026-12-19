import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../context/store';
import { formatOdds, oddsCents } from '../lib/format';
import { success, warn } from '../lib/haptics';
import { amountToCents, MAX_RETURN, MAX_STAKE, money, sanitizeMoneyInput } from '../lib/money';
import { eachWayPlace, findOutcome } from '../lib/odds';
import { exclusionActive } from '../lib/play';
import type { BetMode } from '../lib/types';
import { colors, type as font } from '../theme/tokens';
import { SLIP_BAR, useChrome } from './chrome';

const ACCEPTANCE = [
  { id: 'all' as const, label: 'All' },
  { id: 'higher' as const, label: 'Higher' },
  { id: 'reject' as const, label: 'Reject' },
];

export function SlipDock() {
  const insets = useSafeAreaInsets();
  const { showSlip, tabHeight, onTabs } = useChrome();
  const {
    slip,
    events,
    acceptance,
    setAcceptance,
    oddsFormat,
    books,
    removeLeg,
    clearSlip,
    refreshSlipOdds,
    placeSlip,
    play,
  } = useStore();
  const [dismissedCount, setDismissedCount] = useState<number | null>(null);
  if (slip.length === 0 && dismissedCount !== null) setDismissedCount(null);
  const open = slip.length > 0 && dismissedCount !== slip.length;
  const [stake, setStake] = useState('10');
  const [mode, setMode] = useState<BetMode>('parlay');
  const [eachWay, setEachWay] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      slip.map((leg) => {
        const found = findOutcome(events, leg.outcomeId);
        return {
          leg,
          current: found?.outcome.odds ?? null,
          suspended: !found || found.outcome.suspended,
        };
      }),
    [slip, events],
  );

  if (!showSlip || slip.length === 0) return null;

  const changed = rows.some((row) => row.current != null && oddsCents(row.current) !== oddsCents(row.leg.odds));
  const shortened = rows.some((row) => row.current != null && oddsCents(row.current) < oddsCents(row.leg.odds));
  const suspended = rows.some((row) => row.suspended);
  const sameGame = new Set(slip.map((leg) => leg.eventId)).size !== slip.length;
  const parlayOk = slip.length > 1 && !sameGame;
  const activeMode: BetMode = parlayOk && mode === 'parlay' ? 'parlay' : 'single';
  const place = slip.length === 1 ? eachWayPlace(events, slip[0].outcomeId) : null;
  const usingEachWay = Boolean(eachWay && place && !place.outcome.suspended);
  const stakeCents = amountToCents(stake);
  const groups = activeMode === 'parlay' ? [rows] : rows.map((row) => [row]);
  const combinedFor = (group: typeof rows) => group.reduce((product, row) => product * (row.current ?? row.leg.odds), 1);
  const totalStake = stakeCents == null ? 0 : usingEachWay ? stakeCents * 2 : stakeCents * groups.length;
  const potential =
    stakeCents == null
      ? 0
      : usingEachWay
        ? Math.floor(stakeCents * (rows[0]?.current ?? rows[0]?.leg.odds ?? 1)) + Math.floor(stakeCents * (place?.outcome.odds ?? 1))
        : groups.reduce((sum, group) => sum + Math.floor(stakeCents * combinedFor(group)), 0);
  const tooRich = potential > MAX_RETURN;
  const broke = stakeCents != null && totalStake > books.user_cash;
  const oddsBlocked = suspended || (acceptance === 'reject' && changed) || (acceptance === 'higher' && shortened);

  let label = usingEachWay ? 'Place each-way' : activeMode === 'parlay' ? 'Place parlay' : slip.length > 1 ? `Place ${slip.length} singles` : 'Place bet';
  let action: 'place' | 'refresh' | 'none' = 'place';
  let block: string | null = null;
  if (exclusionActive(play)) {
    block = 'Self-excluded. New bets stay closed until it ends.';
    action = 'none';
  } else if (!stakeCents) {
    block = 'Enter a stake.';
    action = 'none';
  } else if (suspended) {
    block = 'This market is suspended.';
    action = 'none';
  } else if (acceptance === 'reject' && changed) {
    label = 'Update to new odds';
    action = 'refresh';
  } else if (acceptance === 'higher' && shortened) {
    label = 'Accept shorter odds';
    action = 'refresh';
  } else if (broke) {
    block = `Cash is ${money(books.user_cash)}. Deposit before this bet can be placed.`;
    action = 'none';
  } else if (tooRich) {
    block = `Return exceeds ${money(MAX_RETURN)}.`;
    action = 'none';
  }

  const submit = async () => {
    if (action === 'refresh') {
      refreshSlipOdds();
      setError(null);
      return;
    }
    if (action !== 'place' || stakeCents == null) return;
    const reason = await placeSlip(stakeCents, activeMode, usingEachWay);
    if (reason) {
      warn();
      setError(reason);
      return;
    }
    success();
    setError(null);
    setDismissedCount(slip.length);
  };

  return (
    <View pointerEvents="box-none" style={[styles.host, open ? styles.hostOpen : { bottom: tabHeight }]}>
      {open ? <Pressable accessibilityLabel="Close bet slip" style={styles.scrim} onPress={() => setDismissedCount(slip.length)} /> : null}
      <View style={[styles.sheet, !open && styles.sheetClosed, { paddingBottom: open && !onTabs ? Math.max(insets.bottom, 12) : 10 }]}>
        <View style={[styles.bar, !open && { minHeight: SLIP_BAR - 20 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Close bet slip' : 'Open bet slip'} onPress={() => setDismissedCount(open ? slip.length : null)} style={styles.barCopy}>
            <Text style={[styles.barTitle, !open && styles.barTitleClosed]}>Betslip · {slip.length}</Text>
            <Text style={[styles.barSub, !open && styles.barSubClosed]}>{potential > 0 ? `To return ${money(potential)}` : 'Set a stake'}</Text>
          </Pressable>
          {open ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Close bet slip" onPress={() => setDismissedCount(slip.length)} hitSlop={8}>
              <Text style={styles.chevron}>Close</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Place bet" onPress={() => setDismissedCount(null)} style={styles.placeMini}>
              <Text style={[styles.placeMiniText, styles.placeMiniTextClosed]}>Place bet</Text>
            </Pressable>
          )}
        </View>
        {open ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} style={styles.scroll}>
            <View style={styles.acceptRow}>
              {ACCEPTANCE.map((option) => {
                const selected = acceptance === option.id;
                return (
                  <Pressable key={option.id} onPress={() => setAcceptance(option.id)} style={[styles.accept, selected && styles.acceptOn]}>
                    <Text style={[styles.acceptText, selected && styles.acceptTextOn]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.help}>
              {acceptance === 'all'
                ? 'Any price change is accepted when you place.'
                : acceptance === 'higher'
                  ? 'A shorter price needs your confirmation.'
                  : 'Any price change blocks the slip until you update it.'}
            </Text>
            {rows.map((row) => {
              const moved = row.current != null && oddsCents(row.current) !== oddsCents(row.leg.odds);
              return (
                <View key={row.leg.outcomeId} style={styles.leg}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.legEvent} numberOfLines={1}>
                      {row.leg.eventLabel}
                    </Text>
                    <Text style={styles.legName} numberOfLines={1}>
                      {row.leg.marketName} · {row.leg.outcomeLabel}
                    </Text>
                  </View>
                  <Text style={[styles.legOdds, moved && (row.current! > row.leg.odds ? styles.up : styles.down)]}>
                    {row.suspended ? 'SUSP' : formatOdds(row.current ?? row.leg.odds, oddsFormat)}
                  </Text>
                  <Pressable accessibilityLabel="Remove selection" onPress={() => removeLeg(row.leg.outcomeId)} hitSlop={8}>
                    <Text style={styles.remove}>×</Text>
                  </Pressable>
                </View>
              );
            })}
            {place ? (
              <Pressable accessibilityRole="button" onPress={() => setEachWay((value) => !value)} style={[styles.accept, { flex: 0 }, usingEachWay && styles.acceptOn]}>
                <Text style={[styles.acceptText, usingEachWay && styles.acceptTextOn]}>{usingEachWay ? 'Each-way on' : 'Each-way'}</Text>
              </Pressable>
            ) : null}
            {usingEachWay ? <Text style={styles.help}>Stake is placed twice: once to win, once to place. The place part uses the place price.</Text> : null}
            {slip.length > 1 ? (
              <View style={styles.modeRow}>
                <ModeChip label="Singles" selected={activeMode === 'single'} onPress={() => setMode('single')} />
                <ModeChip label="Parlay" selected={activeMode === 'parlay'} disabled={!parlayOk} onPress={() => setMode('parlay')} />
              </View>
            ) : null}
            {sameGame && slip.length > 1 ? <Text style={styles.help}>Same-game picks stay as singles.</Text> : null}
            <Text style={styles.stakeLabel}>{usingEachWay ? 'Stake each way' : activeMode === 'single' && slip.length > 1 ? 'Stake per bet' : 'Stake'}</Text>
            <TextInput
              value={stake}
              onChangeText={(value) => setStake(sanitizeMoneyInput(value))}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.faint}
              style={styles.stakeInput}
            />
            <View style={styles.chips}>
              {['5', '10', '25', '50'].map((amount) => (
                <Pressable key={amount} onPress={() => setStake(amount)} style={styles.chip}>
                  <Text style={styles.chipText}>R{amount}</Text>
                </Pressable>
              ))}
              <Pressable
                onPress={() => {
                  const room = activeMode === 'single' && slip.length > 1 ? Math.floor(books.user_cash / slip.length) : books.user_cash;
                  setStake((Math.min(MAX_STAKE, Math.max(0, room)) / 100).toFixed(2).replace(/\.00$/, ''));
                }}
                style={styles.chip}
              >
                <Text style={styles.chipText}>Max</Text>
              </Pressable>
            </View>
            <View style={styles.summary}>
              <Text style={styles.summaryLabel}>Total stake</Text>
              <Text style={styles.summaryValue}>{money(totalStake)}</Text>
            </View>
            <View style={styles.summary}>
              <Text style={styles.summaryLabel}>To return</Text>
              <Text style={styles.returnValue}>{money(potential)}</Text>
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {block ? <Text style={styles.error}>{block}</Text> : null}
            {rows.every((row) => isMatchGuess(row.leg.marketName, row.leg.outcomeLabel)) ? (
              <Text style={styles.help}>
                {rows.length === 1 ? guessRule(rows[0].leg.outcomeLabel) : 'Every leg has to be right.'} A right guess pays {money(potential)}. A wrong guess loses the stake.
              </Text>
            ) : null}
            {changed && !oddsBlocked ? <Text style={styles.help}>Prices moved. This slip takes the current numbers.</Text> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              disabled={action === 'none'}
              onPress={submit}
              style={[styles.place, action === 'none' && styles.placeOff]}
            >
              <Text style={styles.placeText}>{label}</Text>
            </Pressable>
            {broke ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Deposit" onPress={() => router.push('/deposit')} style={styles.clear}>
                <Text style={styles.depositText}>Deposit</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={clearSlip} style={styles.clear}>
              <Text style={styles.clearText}>Clear slip</Text>
            </Pressable>
          </ScrollView>
        ) : null}
      </View>
    </View>
  );
}

function isMatchGuess(market: string, label: string) {
  return market === 'Full time result' || market === 'Moneyline' || label === 'Draw' || label.endsWith(' to win');
}

function guessRule(label: string) {
  if (label === 'Draw') return 'You win if the match is a draw.';
  const team = label.replace(/ to win$/, '');
  return `You win if ${team} wins.`;
}

function ModeChip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.mode, selected && styles.modeOn, disabled && styles.placeOff]}>
      <Text style={[styles.modeText, selected && styles.modeTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, zIndex: 30 },
  hostOpen: { top: 0, bottom: 0, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    backgroundColor: colors.bgRaised,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 16,
    maxHeight: '88%',
  },
  sheetClosed: { backgroundColor: colors.lime, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopWidth: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 12 },
  barCopy: { flex: 1 },
  barTitle: { color: colors.text, fontFamily: font.semibold, fontSize: 15 },
  barTitleClosed: { color: colors.limeInk },
  barSub: { color: colors.lime, fontFamily: font.mono, fontSize: 12, marginTop: 2 },
  barSubClosed: { color: colors.limeInk },
  chevron: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  placeMini: { minHeight: 36, borderRadius: 6, paddingHorizontal: 14, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  placeMiniText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 14 },
  placeMiniTextClosed: { color: colors.text },
  scroll: { flexGrow: 0 },
  body: { gap: 10, paddingTop: 12, paddingBottom: 8 },
  acceptRow: { flexDirection: 'row', gap: 8 },
  accept: {
    flex: 1,
    minHeight: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  acceptOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  acceptText: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  acceptTextOn: { color: colors.limeInk },
  help: { color: colors.muted, fontFamily: font.body, fontSize: 12, lineHeight: 17 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legEvent: { color: colors.faint, fontFamily: font.medium, fontSize: 11 },
  legName: { color: colors.text, fontFamily: font.semibold, fontSize: 14 },
  legOdds: { color: colors.text, fontFamily: font.monoBold, fontSize: 14 },
  up: { color: colors.up },
  down: { color: colors.down },
  remove: { color: colors.muted, fontSize: 22, paddingHorizontal: 4 },
  modeRow: { flexDirection: 'row', gap: 8 },
  mode: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  modeOn: { backgroundColor: colors.surface3 },
  modeText: { color: colors.muted, fontFamily: font.medium },
  modeTextOn: { color: colors.text },
  stakeLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  stakeInput: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontFamily: font.monoBold,
    fontSize: 22,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chips: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    minHeight: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  chipText: { color: colors.text, fontFamily: font.medium, fontSize: 13 },
  summary: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { color: colors.muted, fontFamily: font.medium },
  summaryValue: { color: colors.text, fontFamily: font.mono },
  returnValue: { color: colors.lime, fontFamily: font.monoBold, fontSize: 16 },
  error: { color: colors.down, fontFamily: font.medium, fontSize: 13 },
  place: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  placeOff: { opacity: 0.45 },
  placeText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
  clear: { alignItems: 'center', paddingVertical: 6 },
  clearText: { color: colors.muted, fontFamily: font.medium },
  depositText: { color: colors.paper, fontFamily: font.semibold, fontSize: 14 },
});
