import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MatchCard } from '../../../components/MatchCard';
import { Icon, SPORT_ICON } from '../../../components/icon';
import { Body, CashPill, Mark, Screen } from '../../../components/ui';
import { useStore } from '../../../context/store';
import { SPORT_FILTERS } from '../../../data/board';
import type { SportId } from '../../../lib/types';
import { colors, type as font } from '../../../theme/tokens';

export default function SportsScreen() {
  const insets = useSafeAreaInsets();
  const { events, user, geo, feedSource, bookOnline } = useStore();
  const [sport, setSport] = useState<'all' | SportId>('all');
  const [board, setBoard] = useState<'live' | 'upcoming'>('live');
  const [query, setQuery] = useState('');
  const initials = `${user?.firstName?.[0] ?? 'A'}${user?.lastName?.[0] ?? ''}`.toUpperCase();

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return events.filter((event) => {
      if (sport !== 'all' && event.sport !== sport) return false;
      if (board === 'live' ? !event.live && !event.finished : event.live || event.finished) return false;
      if (!needle) return true;
      const runners = event.markets.flatMap((market) => market.outcomes.map((outcome) => outcome.label)).join(' ');
      return `${event.home} ${event.away} ${event.league} ${runners}`.toLowerCase().includes(needle);
    });
  }, [events, sport, board, query]);

  const liveCount = events.filter((event) => event.live && (sport === 'all' || event.sport === sport)).length;
  const upcomingCount = events.filter((event) => !event.live && !event.finished && (sport === 'all' || event.sport === sport)).length;
  const ordered = [...filtered].sort((a, b) => Number(b.live) - Number(a.live));
  const groups = new Map<string, typeof filtered>();
  for (const event of ordered) groups.set(event.league, [...(groups.get(event.league) ?? []), event]);

  return (
    <Screen>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.brandRow}>
          <Mark size={22} />
          <View>
            <Text style={styles.brand}>APEX</Text>
            <Text style={styles.sub}>
              {geo?.code ?? '—'} · {bookOnline ? (feedSource === 'licensed' ? 'Licensed feed' : 'Live book') : 'Book offline'}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <CashPill />
          <Pressable accessibilityLabel="Profile" onPress={() => router.push('/profile')} style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </Pressable>
        </View>
      </View>
      <Body>
        <View style={styles.filters}>
          {SPORT_FILTERS.map((item) => {
            const on = sport === item.id;
            return (
              <Pressable key={item.id} onPress={() => setSport(item.id)} style={[styles.chip, on && styles.chipOn]}>
                <Icon name={SPORT_ICON[item.id]} size={16} color={on ? colors.lime : colors.muted} />
                <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.switch}>
          <Pressable onPress={() => setBoard('live')} style={[styles.switchItem, board === 'live' && styles.switchOn]}>
            <View style={styles.liveRow}>
              <View style={[styles.livePip, board === 'live' && styles.livePipOn]} />
              <Text style={[styles.switchText, board === 'live' && styles.switchTextOn]}>Live {liveCount}</Text>
            </View>
          </Pressable>
          <Pressable onPress={() => setBoard('upcoming')} style={[styles.switchItem, board === 'upcoming' && styles.switchOn]}>
            <Text style={[styles.switchText, board === 'upcoming' && styles.switchTextOn]}>Upcoming {upcomingCount}</Text>
          </Pressable>
        </View>
        <View style={styles.search}>
          <Icon name="search" size={16} color={colors.faint} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search teams, horses, or leagues"
            placeholderTextColor={colors.faint}
            style={styles.searchInput}
          />
        </View>
        {filtered.length === 0 ? <Text style={styles.empty}>No markets in this view.</Text> : null}
        {[...groups.entries()].map(([league, leagueEvents]) => (
          <View key={league} style={styles.group}>
            <View style={styles.leagueBar}>
              <Text style={styles.league} numberOfLines={1}>
                {league}
              </Text>
              <Text style={styles.leagueCount}>{leagueEvents.length}</Text>
            </View>
            {leagueEvents.map((event) => (
              <MatchCard key={event.id} event={event} />
            ))}
          </View>
        ))}
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: colors.text, fontFamily: font.display, fontSize: 22, letterSpacing: -0.6, lineHeight: 24 },
  sub: { color: colors.muted, fontFamily: font.medium, fontSize: 11, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontFamily: font.monoBold, fontSize: 11 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  chip: { width: '20%', alignItems: 'center', gap: 4, paddingHorizontal: 2, paddingTop: 4, paddingBottom: 8, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  chipOn: { borderBottomColor: colors.lime },
  chipText: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  chipTextOn: { color: colors.text },
  switch: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  switchItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  switchOn: { borderBottomColor: colors.lime },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  livePip: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.faint },
  livePipOn: { backgroundColor: colors.live },
  switchText: { color: colors.muted, fontFamily: font.semibold, fontSize: 14 },
  switchTextOn: { color: colors.text },
  search: {
    minHeight: 40,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, minHeight: 40, color: colors.text, fontFamily: font.body, fontSize: 14 },
  group: { marginHorizontal: -16, backgroundColor: colors.bg },
  leagueBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.bgRaised },
  league: { flex: 1, color: colors.text, fontFamily: font.semibold, fontSize: 13 },
  leagueCount: { color: colors.faint, fontFamily: font.mono, fontSize: 11 },
  empty: { color: colors.muted, fontFamily: font.medium, textAlign: 'center', paddingVertical: 24 },
});
