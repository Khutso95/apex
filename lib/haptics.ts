import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

function run(action: () => Promise<void>) {
  if (Platform.OS === 'web') return;
  action().catch(() => undefined);
}

export function tap() {
  run(() => Haptics.selectionAsync());
}

export function success() {
  run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

export function warn() {
  run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
}
