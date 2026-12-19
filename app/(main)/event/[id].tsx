import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { MatchTracker } from '../../../components/MatchTracker';
import { OddsButton, SelectionList } from '../../../components/OddsButton';
import { AppHeader, Body, Screen } from '../../../components/ui';
import { useStore } from '../../../context/store';
import { SPORT_LABEL } from '../../../data/board';
import { kickoffLabel } from '../../../lib/format';
import { colors, type as font } from '../../../theme/tokens';

export default function EventScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { events } = useStore();
  const event = events.find((item) => item.id === id);

  return (
    <Screen>
      <AppHeader title={event ? event.league : 'Market'} back wallet />
      <Body>
        {!event ? <Text style={styles.muted}>That event is no longer on the board.</Text> : null}
        {event ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.kicker}>
                {SPORT_LABEL[event.sport]} · {event.live ? event.clock || 'LIVE' : kickoffLabel(event.startAt)}
              </Text>
              {event.kind === 'match' ? (
                <>
                  <Score name={event.home} score={event.live ? event.homeScore : null} />
                  <Score name={event.away} score={event.live ? event.awayScore : null} />
                </>
              ) : (
                <>
                  <Text style={styles.teamName}>{event.home}</Text>
                  <Text style={styles.muted}>{event.away}</Text>
                  {event.kind === 'race' ? (
                    <Text style={styles.muted}>Win and place are separate bets. Add both on one runner for an each-way.</Text>
                  ) : null}
                </>
              )}
            </View>
            <MatchTracker event={event} />
            {event.markets.map((market) => (
              <View key={market.id} style={styles.market}>
                <Text style={styles.marketName}>{market.type === '1x2' || market.type === 'moneyline' ? 'Who wins' : market.name}</Text>
                {market.outcomes.length > 3 ? (
                  <SelectionList event={event} market={market} />
                ) : (
                  <View style={styles.outcomes}>
                    {market.outcomes.map((outcome) => (
                      <OddsButton
                        key={outcome.id}
                        event={event}
                        marketId={market.id}
                        marketName={market.name}
                        outcome={outcome}
                        caption={resultCaption(market.type, outcome)}
                      />
                    ))}
                  </View>
                )}
              </View>
            ))}
          </>
        ) : null}
      </Body>
    </Screen>
  );
}

function resultCaption(type: string, outcome: { short: string; label: string }) {
  if (type !== '1x2' && type !== 'moneyline') return undefined;
  if (outcome.short === 'X' || outcome.label === 'Draw') return 'Draw';
  return `${outcome.label} to win`;
}

function Score({ name, score }: { name: string; score: number | null }) {
  return (
    <View style={styles.team}>
      <Text style={styles.teamName}>{name}</Text>
      {score != null ? <Text style={styles.score}>{score}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontFamily: font.medium },
  hero: { backgroundColor: colors.surface, marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  kicker: { color: colors.faint, fontFamily: font.medium, fontSize: 12 },
  team: { flexDirection: 'row', alignItems: 'center' },
  teamName: { flex: 1, color: colors.text, fontFamily: font.semibold, fontSize: 18 },
  score: { color: colors.paper, fontFamily: font.monoBold, fontSize: 20 },
  market: { gap: 8, marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bgRaised, paddingBottom: 12 },
  marketName: { color: colors.text, fontFamily: font.semibold, fontSize: 14 },
  outcomes: { flexDirection: 'row', gap: 6 },
});
