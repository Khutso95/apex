import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { kickoffLabel } from '../lib/format';
import type { SportsEvent } from '../lib/types';
import { colors, type as font } from '../theme/tokens';
import { OddsButton, SelectionList } from './OddsButton';

function LiveDot() {
  const opacity = useMemo(() => new Animated.Value(1), []);
  const nativeDriver = Platform.OS !== 'web';
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.25, duration: 700, useNativeDriver: nativeDriver }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [nativeDriver, opacity]);
  return <Animated.View style={[styles.dot, { opacity }]} />;
}

export function MatchCard({ event }: { event: SportsEvent }) {
  const market = event.markets[0];
  const homePick = market?.outcomes.find((outcome) => outcome.short === '1' || outcome.label === event.home);
  const awayPick = market?.outcomes.find((outcome) => outcome.short === '2' || outcome.label === event.away);
  const drawPick = market?.outcomes.find((outcome) => outcome.short === 'X' || outcome.label === 'Draw');
  const paired = event.kind === 'match' && (market?.type === '1x2' || market?.type === 'moneyline') && Boolean(homePick && awayPick);
  const list = !paired && (event.kind !== 'match' || (market?.outcomes.length ?? 0) > 3);
  const title = event.kind === 'match' ? `${event.home} versus ${event.away}` : event.home;
  const open = () => router.push(`/event/${event.id}`);
  const scored = event.live || event.finished;
  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={open} style={styles.when}>
          {event.live ? (
            <>
              <View style={styles.live}>
                <LiveDot />
                <Text style={styles.liveText}>LIVE</Text>
              </View>
              <Text style={styles.clock} numberOfLines={2}>
                {event.clock || 'In play'}
              </Text>
            </>
          ) : (
            <Text style={styles.whenText} numberOfLines={3}>
              {event.finished ? event.clock || 'FT' : kickoffLabel(event.startAt)}
            </Text>
          )}
        </Pressable>
        {paired && market && homePick && awayPick ? (
          <View style={styles.teams}>
            <PickRow name={event.home} score={scored ? event.homeScore : null} event={event} market={market} outcome={homePick} caption="To win" onOpen={open} />
            {drawPick ? <PickRow name="Draw" event={event} market={market} outcome={drawPick} caption="Draw" onOpen={open} /> : null}
            <PickRow name={event.away} score={scored ? event.awayScore : null} event={event} market={market} outcome={awayPick} caption="To win" onOpen={open} />
          </View>
        ) : (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={open} style={styles.main}>
              {event.kind === 'match' ? (
                <View style={styles.teams}>
                  <Team name={event.home} score={scored ? event.homeScore : null} />
                  <Team name={event.away} score={scored ? event.awayScore : null} />
                </View>
              ) : (
                <View style={styles.teams}>
                  <Text style={styles.teamName} numberOfLines={1}>
                    {event.home}
                  </Text>
                  <Text style={styles.detail} numberOfLines={1}>
                    {event.away}
                  </Text>
                </View>
              )}
            </Pressable>
            {market && !list ? (
              <View style={[styles.odds, { width: market.outcomes.length > 2 ? 198 : 136 }]}>
                {market.outcomes.map((outcome) => (
                  <OddsButton key={outcome.id} event={event} marketId={market.id} marketName={market.name} outcome={outcome} />
                ))}
              </View>
            ) : null}
          </>
        )}
      </View>
      {market && list ? (
        <View style={styles.list}>
          <SelectionList event={event} market={market} limit={4} />
        </View>
      ) : null}
    </View>
  );
}

function verdict(name: string, event: SportsEvent) {
  const draw = event.homeScore === event.awayScore;
  if (name === 'Draw') return draw ? 'Won' : 'Lost';
  if (draw) return 'Tie';
  const homeWon = event.homeScore > event.awayScore;
  const pickedHome = name === event.home;
  return (pickedHome ? homeWon : !homeWon) ? 'Won' : 'Lost';
}

function PickRow({
  name,
  score,
  event,
  market,
  outcome,
  caption,
  onOpen,
}: {
  name: string;
  score?: number | null;
  event: SportsEvent;
  market: SportsEvent['markets'][number];
  outcome: SportsEvent['markets'][number]['outcomes'][number];
  caption: string;
  onOpen: () => void;
}) {
  return (
    <View style={styles.team}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onOpen} style={styles.pickName}>
        <Text style={[styles.teamName, name === 'Draw' && styles.drawName]} numberOfLines={1}>
          {name}
        </Text>
      </Pressable>
      {score != null ? <Text style={styles.score}>{score}</Text> : null}
      {event.finished ? (
        <Text style={[styles.verdict, verdict(name, event) === 'Won' && styles.verdictWon]}>{verdict(name, event)}</Text>
      ) : (
        <OddsButton caption={caption} layout="price" event={event} marketId={market.id} marketName={market.name} outcome={outcome} />
      )}
    </View>
  );
}

function Team({ name, score }: { name: string; score: number | null | undefined }) {
  return (
    <View style={styles.team}>
      <Text style={styles.teamName} numberOfLines={1}>
        {name}
      </Text>
      {score != null ? <Text style={styles.score}>{score}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
  },
  line: { flexDirection: 'row', alignItems: 'flex-start', minWidth: 0 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 8, paddingVertical: 10 },
  when: { width: 64, gap: 4, justifyContent: 'center', paddingLeft: 12, paddingVertical: 8 },
  whenText: { color: colors.faint, fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.live },
  liveText: { color: colors.live, fontFamily: font.monoBold, fontSize: 10, letterSpacing: 0.6 },
  clock: { color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 14 },
  teams: { flex: 1, minWidth: 0, gap: 6, paddingRight: 10, paddingVertical: 8 },
  team: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  pickName: { flex: 1, minWidth: 0 },
  teamName: { flex: 1, color: colors.text, fontFamily: font.semibold, fontSize: 14 },
  drawName: { color: colors.muted, fontFamily: font.medium },
  detail: { color: colors.muted, fontFamily: font.medium, fontSize: 12 },
  score: { color: colors.paper, fontFamily: font.monoBold, fontSize: 14, minWidth: 16, textAlign: 'right' },
  verdict: { width: 72, textAlign: 'center', color: colors.down, fontFamily: font.semibold, fontSize: 13 },
  verdictWon: { color: colors.up },
  odds: { flexDirection: 'row', gap: 4, paddingRight: 10 },
  list: { paddingHorizontal: 12, paddingBottom: 10, gap: 8 },
});
