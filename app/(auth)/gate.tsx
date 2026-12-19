import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Button, Screen, Wordmark } from '../../components/ui';
import { useStore } from '../../context/store';
import { REGIONS } from '../../data/geo';
import { colors, type as font } from '../../theme/tokens';

export default function GateScreen() {
  const insets = useSafeAreaInsets();
  const { setGeo } = useStore();
  const [checking, setChecking] = useState(true);
  const [code, setCode] = useState('GB');
  const selected = REGIONS.find((region) => region.code === code) ?? REGIONS[0];

  useEffect(() => {
    const timer = setTimeout(() => setChecking(false), 900);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Screen>
      <Body>
        <View style={{ height: insets.top }} />
        <Wordmark />
        <Text style={styles.title}>Region check</Text>
        <Text style={styles.copy}>
          Apex Bet opens the book only in permitted regions. This check runs before registration or wagering.
        </Text>
        {checking ? (
          <View style={styles.scan}>
            <View style={styles.scanBar} />
            <Text style={styles.copy}>Checking this device’s region…</Text>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {REGIONS.map((region) => {
              const on = region.code === code;
              return (
                <Pressable key={region.code} onPress={() => setCode(region.code)} style={[styles.row, on && styles.rowOn]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{region.name}</Text>
                    <Text style={styles.detail}>{region.detail}</Text>
                  </View>
                  <Text style={[styles.badge, region.allowed ? styles.ok : styles.no]}>{region.allowed ? 'Open' : 'Blocked'}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <Button
          label={selected.allowed ? 'Continue' : 'Unavailable in this region'}
          disabled={checking || !selected.allowed}
          onPress={() => {
            setGeo({ code: selected.code, name: selected.name, allowed: selected.allowed });
            router.replace('/welcome');
          }}
        />
        <Text style={styles.fine}>18+ · You must be in a permitted region to wager.</Text>
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontFamily: font.display, fontSize: 36, letterSpacing: -1 },
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  scan: { minHeight: 120, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  scanBar: { width: 120, height: 4, borderRadius: 2, backgroundColor: colors.lime },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  rowOn: { borderColor: colors.lime },
  name: { color: colors.text, fontFamily: font.semibold, fontSize: 15 },
  detail: { color: colors.faint, fontFamily: font.medium, fontSize: 12, marginTop: 2 },
  badge: { fontFamily: font.semibold, fontSize: 12 },
  ok: { color: colors.up },
  no: { color: colors.down },
  fine: { color: colors.faint, fontFamily: font.medium, fontSize: 12, textAlign: 'center' },
});
