import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader, Banner, Body, Screen } from '../../components/ui';
import { bookBase } from '../../lib/api';
import { colors, type as font } from '../../theme/tokens';

type Route = { method: string; path: string; auth: string; detail: string };

export default function ApiScreen() {
  const [routes, setRoutes] = useState<Route[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`${bookBase()}/v1`)
      .then((response) => {
        if (!response.ok) throw new Error('api');
        return response.json() as Promise<{ routes?: Route[] }>;
      })
      .then((data) => {
        if (live) setRoutes(data.routes ?? []);
      })
      .catch(() => {
        if (live) setOffline(true);
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <Screen>
      <AppHeader title="API" back />
      <Body>
        <Text style={styles.lede}>The app posts cash and bets to these routes on the book.</Text>
        <Text style={styles.base}>{bookBase()}</Text>
        {offline ? <Banner tone="danger" text="The book did not answer." /> : null}
        {routes.map((route) => (
          <View key={`${route.method} ${route.path}`} style={styles.row}>
            <Text style={[styles.verb, route.method === 'POST' && styles.verbPost]}>{route.method}</Text>
            <View style={styles.copy}>
              <Text style={styles.path}>{route.path}</Text>
              <Text style={styles.detail}>{route.detail}</Text>
              <Text style={styles.auth}>{route.auth}</Text>
            </View>
          </View>
        ))}
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { color: colors.muted, fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  base: { color: colors.lime, fontFamily: font.monoBold, fontSize: 13 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.surface, borderRadius: 14, padding: 12 },
  verb: {
    width: 58,
    textAlign: 'center',
    overflow: 'hidden',
    borderRadius: 6,
    paddingVertical: 4,
    backgroundColor: colors.paper,
    color: colors.paperInk,
    fontFamily: font.monoBold,
    fontSize: 12,
  },
  verbPost: { backgroundColor: colors.lime, color: colors.limeInk },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  path: { color: colors.text, fontFamily: font.mono, fontSize: 14 },
  detail: { color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  auth: { color: colors.faint, fontFamily: font.medium, fontSize: 12 },
});
