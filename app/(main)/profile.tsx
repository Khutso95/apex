import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader, Banner, Body, Button, Field, Screen, Segment } from '../../components/ui';
import { useStore } from '../../context/store';
import { amountToCents, money } from '../../lib/money';
import { exclusionActive } from '../../lib/play';
import type { ExclusionSpan } from '../../lib/types';
import { colors, type as font } from '../../theme/tokens';

const SPANS: { id: ExclusionSpan; label: string }[] = [
  { id: '24h', label: '24 hours' },
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '6m', label: '6 months' },
];

export default function ProfileScreen() {
  const { user, geo, oddsFormat, setOddsFormat, acceptance, setAcceptance, clientSeed, setClientSeed, signOut, play, setDailyLimit, selfExclude } = useStore();
  const [limit, setLimit] = useState(play.dailyDepositCents != null ? String(play.dailyDepositCents / 100) : '');
  const [excludeFor, setExcludeFor] = useState<ExclusionSpan | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const contact = user?.email || user?.phone || '—';

  return (
    <Screen>
      <AppHeader title="Profile" back />
      <Body>
        <Text style={styles.name}>{user ? `${user.firstName} ${user.lastName}` : 'Guest'}</Text>
        <Text style={styles.meta}>{contact}</Text>
        <Text style={styles.meta}>{geo ? `${geo.name} · ${geo.code}` : 'No region'} · {user?.kyc === 'approved' ? 'Identity verified' : 'Identity incomplete'}</Text>
        <Text style={styles.label}>Odds format</Text>
        <Segment
          value={oddsFormat}
          onChange={setOddsFormat}
          options={[
            { id: 'decimal', label: 'Decimal' },
            { id: 'american', label: 'American' },
          ]}
        />
        <Text style={styles.label}>When prices move</Text>
        <Segment
          value={acceptance}
          onChange={setAcceptance}
          options={[
            { id: 'all', label: 'All' },
            { id: 'higher', label: 'Higher' },
            { id: 'reject', label: 'Reject' },
          ]}
        />
        <Field label="Client seed" value={clientSeed} onChangeText={setClientSeed} autoCapitalize="none" autoCorrect={false} />
        <Text style={styles.meta}>Casino rounds mix this seed with a committed server seed. Change it between rounds.</Text>
        <Text style={styles.label}>Daily deposit limit</Text>
        <Text style={styles.meta}>
          {play.dailyDepositCents == null ? 'No daily cap.' : `Cap ${money(play.dailyDepositCents)}.`} A lower limit applies now. Raising or removing it waits 24 hours.
        </Text>
        <Field label="Rand amount, blank to remove" value={limit} onChangeText={setLimit} keyboardType="decimal-pad" />
        <Button
          label="Save deposit limit"
          tone="surface"
          onPress={async () => {
            const cents = limit.trim() === '' ? null : amountToCents(limit);
            if (limit.trim() !== '' && cents == null) {
              setNote('Enter a rand amount');
              return;
            }
            setNote(await setDailyLimit(cents));
          }}
        />
        <Text style={styles.label}>Self-exclusion</Text>
        {exclusionActive(play) && play.excludedUntil ? (
          <Banner tone="danger" text={`Excluded until ${play.excludedUntil.slice(0, 16).replace('T', ' ')}. This can only be extended.`} />
        ) : (
          <Text style={styles.meta}>Closes new bets, casino stakes, and deposits until the period ends. Withdrawals stay open.</Text>
        )}
        <View style={styles.spans}>
          {SPANS.map((span) => (
            <Pressable key={span.id} accessibilityRole="button" onPress={() => setExcludeFor(span.id)} style={[styles.span, excludeFor === span.id && styles.spanOn]}>
              <Text style={styles.spanText}>{span.label}</Text>
            </Pressable>
          ))}
        </View>
        <Button
          label={excludeFor ? `Exclude for ${SPANS.find((span) => span.id === excludeFor)?.label}` : 'Choose an exclusion'}
          tone="danger"
          onPress={async () => {
            if (!excludeFor) return;
            setNote(await selfExclude(excludeFor));
          }}
        />
        {note ? <Text style={styles.meta}>{note}</Text> : null}
        <Button label="API" tone="surface" onPress={() => router.push('/api')} />
        <Button label="Sign out" tone="surface" onPress={signOut} />
        <Text style={styles.fine}>18+ · Stakes settle against your cash balance. Deposits, stakes, and payouts stay in one journal.</Text>
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { color: colors.text, fontFamily: font.display, fontSize: 32 },
  meta: { color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  label: { color: colors.faint, fontFamily: font.semibold, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  fine: { color: colors.faint, fontFamily: font.medium, fontSize: 12, lineHeight: 18 },
  spans: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  span: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  spanOn: { borderColor: colors.down },
  spanText: { color: colors.text, fontFamily: font.medium, fontSize: 13 },
});
