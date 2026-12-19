import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/icon';
import { Screen } from '../../components/ui';
import { colors, type as font } from '../../theme/tokens';

const ROWS = [
  ['Arsenal', 'To win', '+164'],
  ['Draw', 'Neither side', '+240'],
  ['Chelsea', 'To win', '+175'],
] as const;

const FLOOR = [
  { icon: 'sports' as const, label: 'Sports', detail: 'Live prices' },
  { icon: 'casino' as const, label: 'Casino', detail: 'Dice to tables' },
  { icon: 'wallet' as const, label: 'Cash', detail: 'One wallet' },
];

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={['#FF8A62', '#FF5C39', '#D63A18']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 20 }]}>
          <View style={styles.brandRow}>
            <View style={styles.mark}>
              <View style={[styles.bar, { height: 10, opacity: 0.45 }]} />
              <View style={[styles.bar, { height: 16, opacity: 0.72 }]} />
              <View style={[styles.bar, { height: 24 }]} />
            </View>
            <Text style={styles.kicker}>Live book</Text>
          </View>
          <Text style={styles.brand}>Apex</Text>
          <Text style={styles.headline}>Bet the{'\n'}winner.</Text>
          <Text style={styles.lede}>Win, and the payout goes to your cash.</Text>
        </LinearGradient>

        <View style={styles.sheet}>
          <View style={styles.ticket}>
            <View style={styles.ticketHead}>
              <Text style={styles.ticketKicker}>Sample slip</Text>
              <Text style={styles.ticketLeague}>Premier League</Text>
            </View>
            {ROWS.map(([name, caption, price], index) => (
              <View key={name} style={[styles.row, index > 0 && styles.rowLine]}>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowName}>{name}</Text>
                  <Text style={styles.rowCaption}>{caption}</Text>
                </View>
                <Text style={styles.price}>{price}</Text>
              </View>
            ))}
          </View>

          <View style={styles.floor}>
            {FLOOR.map((item) => (
              <View key={item.label} style={styles.floorItem}>
                <Icon name={item.icon} size={18} color={colors.lime} />
                <Text style={styles.floorLabel}>{item.label}</Text>
                <Text style={styles.floorDetail}>{item.detail}</Text>
              </View>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create account"
            onPress={() => router.push({ pathname: '/register', params: { mode: 'up' } })}
            style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>Create account</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign in"
            onPress={() => router.push({ pathname: '/register', params: { mode: 'in' } })}
            style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryText}>Sign in</Text>
          </Pressable>
          <Text style={styles.fine}>18+ · Stakes settle against your cash balance</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 22, paddingBottom: 72, gap: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mark: { width: 28, height: 24, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  bar: { width: 6, borderRadius: 2, backgroundColor: colors.limeInk },
  kicker: {
    color: colors.limeInk,
    fontFamily: font.monoBold,
    fontSize: 11,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  brand: { color: colors.limeInk, fontFamily: font.display, fontSize: 64, lineHeight: 66, letterSpacing: -2.4, marginTop: 18 },
  headline: { color: colors.limeInk, fontFamily: font.display, fontSize: 42, lineHeight: 44, letterSpacing: -1.4 },
  lede: { color: 'rgba(28,11,7,0.78)', fontFamily: font.medium, fontSize: 15, lineHeight: 22, maxWidth: 320, marginTop: 6 },
  sheet: { marginTop: -40, paddingHorizontal: 16, gap: 14 },
  ticket: {
    backgroundColor: colors.paper,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 2,
  },
  ticketHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  ticketKicker: { color: colors.lime, fontFamily: font.monoBold, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  ticketLeague: { color: colors.faint, fontFamily: font.medium, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: 'rgba(11,14,18,0.08)' },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { color: colors.paperInk, fontFamily: font.semibold, fontSize: 16 },
  rowCaption: { color: '#5C6772', fontFamily: font.medium, fontSize: 12 },
  price: { color: colors.paperInk, fontFamily: font.monoBold, fontSize: 16 },
  floor: { flexDirection: 'row', gap: 8 },
  floorItem: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 4,
  },
  floorLabel: { color: colors.text, fontFamily: font.semibold, fontSize: 14 },
  floorDetail: { color: colors.faint, fontFamily: font.medium, fontSize: 11 },
  primary: {
    minHeight: 54,
    borderRadius: 999,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.paperInk, fontFamily: font.semibold, fontSize: 16 },
  secondary: {
    minHeight: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  secondaryText: { color: colors.text, fontFamily: font.semibold, fontSize: 16 },
  pressed: { opacity: 0.82 },
  fine: { color: colors.faint, fontFamily: font.medium, fontSize: 12, textAlign: 'center' },
});
