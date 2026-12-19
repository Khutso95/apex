import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useStore } from '../../context/store';
import { colors } from '../../theme/tokens';

export default function AuthLayout() {
  const { ready, geo, signedIn, user } = useStore();
  const router = useRouter();
  const routed = useRef(false);

  useEffect(() => {
    if (!ready || routed.current) return;
    routed.current = true;
    if (!geo?.allowed) router.replace('/gate');
    else if (!signedIn) router.replace('/welcome');
    else if (user?.kyc !== 'approved') router.replace('/kyc');
  }, [ready, geo, signedIn, user, router]);

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="gate" />
      <Stack.Screen name="welcome" />
      <Stack.Screen name="register" />
      <Stack.Screen name="otp" />
      <Stack.Screen name="kyc" />
    </Stack>
  );
}
