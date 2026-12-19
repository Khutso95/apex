import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GAME_ICON, Icon } from '../../../components/icon';
import { AppHeader, Body, Screen } from '../../../components/ui';
import { useStore } from '../../../context/store';
import { GAMES } from '../../../data/games';
import { money } from '../../../lib/money';
import { colors, type as font } from '../../../theme/tokens';

export default function CasinoScreen() {
  const { books } = useStore();
  return (
    <Screen>
      <AppHeader title="Casino" wallet />
      <Body>
        <View style={styles.balance}>
          <Text style={styles.kicker}>Floor bank</Text>
          <Text style={styles.cash}>{money(books.user_cash)}</Text>
          <Text style={styles.copy}>Originals settle on this device. Studio tables reserve the stake, then settle the callback.</Text>
        </View>
        <View style={styles.grid}>
          {GAMES.map((game) => (
            <Pressable key={game.id} onPress={() => router.push(`/game/${game.id}`)} style={styles.card}>
              <View style={[styles.swatch, { backgroundColor: game.accent }]} />
              <Icon name={GAME_ICON[game.id] ?? 'casino'} size={22} color={game.accent} />
              <Text style={styles.tag}>{game.tag}</Text>
              <Text style={styles.name}>{game.name}</Text>
              <Text style={styles.kind}>{game.kind}</Text>
            </Pressable>
          ))}
        </View>
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  balance: { backgroundColor: colors.surface, borderRadius: 8, padding: 16, gap: 4 },
  kicker: { color: colors.faint, fontFamily: font.monoBold, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  cash: { color: colors.text, fontFamily: font.display, fontSize: 40, letterSpacing: -1 },
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '46%',
    backgroundColor: colors.surface,
    borderRadius: 8,
    padding: 12,
    overflow: 'hidden',
    gap: 6,
    minHeight: 132,
  },
  swatch: { position: 'absolute', top: 0, left: 0, right: 0, height: 4, width: '100%', borderRadius: 0 },
  tag: { color: colors.faint, fontFamily: font.monoBold, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase', marginTop: 8 },
  name: { color: colors.text, fontFamily: font.title, fontSize: 20, letterSpacing: -0.3 },
  kind: { color: colors.muted, fontFamily: font.medium, fontSize: 12 },
});
