import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChrome } from '../../../components/chrome';
import { useStore } from '../../../context/store';
import { Icon, tabIcon } from '../../../components/icon';
import { colors, type as font } from '../../../theme/tokens';

type TabBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
  emitter: {
    emit: (event: { type: string; target: string; canPreventDefault?: boolean }) => { defaultPrevented: boolean };
  };
};

const TITLES: Record<string, string> = {
  index: 'Sports',
  casino: 'Casino',
  bets: 'Bets',
  wallet: 'Wallet',
};

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <AppTabBar {...(props as unknown as TabBarProps)} />}>
      <Tabs.Screen name="index" options={{ title: 'Sports' }} />
      <Tabs.Screen name="casino" options={{ title: 'Casino' }} />
      <Tabs.Screen name="bets" options={{ title: 'Bets' }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet' }} />
    </Tabs>
  );
}

function AppTabBar({ state, navigateToTab, emitter }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { setTabHeight } = useChrome();
  const { bets } = useStore();
  const open = bets.filter((bet) => bet.status === 'open').length;
  return (
    <View
      onLayout={(event) => setTabHeight(Math.round(event.nativeEvent.layout.height))}
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}
    >
      <View style={styles.bar}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const color = focused ? colors.lime : colors.faint;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={[styles.item, focused && styles.itemOn]}
          >
            <Icon name={tabIcon(route.name)} size={18} color={color} />
            <Text style={[styles.label, { color }]}>{TITLES[route.name] ?? route.name}</Text>
            {route.name === 'bets' && open > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{open}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.bgRaised, borderTopWidth: 1, borderTopColor: colors.line },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.bgRaised,
    paddingTop: 6,
    paddingBottom: 4,
  },
  item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 46, borderTopWidth: 2, borderTopColor: 'transparent' },
  itemOn: { borderTopColor: colors.lime },
  label: { fontFamily: font.medium, fontSize: 11 },
  badge: {
    position: 'absolute',
    top: -2,
    right: '28%',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 10 },
});
