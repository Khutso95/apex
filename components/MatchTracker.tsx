import { StyleSheet, Text, View } from 'react-native';
import type { SportsEvent } from '../lib/types';
import { colors, type as font } from '../theme/tokens';

const PITCH = new Set(['soccer', 'rugby', 'basketball', 'football']);

export function MatchTracker({ event }: { event: SportsEvent }) {
  const tracker = event.tracker;
  if (!tracker || event.kind !== 'match' || !PITCH.has(event.sport)) return null;
  const possession = Math.max(0, Math.min(100, tracker.possessionHome));
  const hold = tracker.holdReason === 'GOAL' ? 'Goal. Markets suspended.' : tracker.holdReason === 'VAR_REVIEW' ? 'VAR review. Markets suspended.' : null;

  return (
    <View style={styles.wrap}>
      {hold ? <Text style={styles.hold}>{hold}</Text> : null}
      <View style={styles.pitch}>
        <View style={styles.halfway} />
        <View style={[styles.ball, { left: `${tracker.ballX * 100}%`, top: `${tracker.ballY * 100}%` }]} />
      </View>
      <View style={styles.bar}>
        <View style={[styles.homeShare, { width: `${possession}%` }]} />
      </View>
      <Text style={styles.meta}>
        {event.home} {possession}% · {event.away} {100 - possession}%
      </Text>
      <Text style={styles.meta}>
        Shots {tracker.shotsHome}–{tracker.shotsAway} · Corners {tracker.cornersHome}–{tracker.cornersAway}
      </Text>
      {tracker.timeline.map((item, index) => (
        <View key={`${item.minute}-${item.type}-${index}`} style={styles.line}>
          <Text style={styles.minute}>{item.minute}</Text>
          <Text style={styles.note}>{item.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  hold: { color: colors.limeInk, backgroundColor: colors.lime, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontFamily: font.semibold, overflow: 'hidden' },
  pitch: { height: 168, borderRadius: 16, backgroundColor: '#143026', overflow: 'hidden' },
  halfway: { position: 'absolute', left: '50%', top: 16, bottom: 16, width: 2, marginLeft: -1, backgroundColor: 'rgba(244,247,251,0.35)' },
  ball: { position: 'absolute', width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: 7, backgroundColor: colors.paper },
  bar: { height: 8, borderRadius: 99, backgroundColor: colors.blue, overflow: 'hidden' },
  homeShare: { height: 8, backgroundColor: colors.lime },
  meta: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  line: { flexDirection: 'row', gap: 10, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
  minute: { width: 52, color: colors.lime, fontFamily: font.monoBold, fontSize: 13 },
  note: { flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 14 },
});
