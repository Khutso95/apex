import { Stack } from 'expo-router';
import { View } from 'react-native';
import { SlipDock } from '../../components/SlipDock';
import { colors } from '../../theme/tokens';

export default function MainLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="event/[id]" />
        <Stack.Screen name="game/[id]" />
        <Stack.Screen name="deposit" />
        <Stack.Screen name="withdraw" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="api" />
      </Stack>
      <SlipDock />
    </View>
  );
}
