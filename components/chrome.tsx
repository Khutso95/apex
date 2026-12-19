import { usePathname } from 'expo-router';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../context/store';

export const SLIP_BAR = 76;

type Chrome = {
  bottom: number;
  tabHeight: number;
  showSlip: boolean;
  onTabs: boolean;
  setTabHeight: (height: number) => void;
};

const ChromeContext = createContext<Chrome>({
  bottom: 0,
  tabHeight: 0,
  showSlip: false,
  onTabs: false,
  setTabHeight: () => undefined,
});

const TABS = new Set(['/', '/casino', '/bets', '/wallet']);
const AUTH = new Set(['/gate', '/welcome', '/register', '/otp', '/kyc']);
const HIDE_SLIP = new Set(['/deposit', '/withdraw', '/profile', '/api']);

export function ChromeProvider({ children }: { children: ReactNode }) {
  const path = (usePathname() || '/').replace(/\/$/, '') || '/';
  const insets = useSafeAreaInsets();
  const { slip } = useStore();
  const [tabHeight, setTabHeight] = useState(0);
  const onTabs = TABS.has(path);
  const inApp = !AUTH.has(path);
  const showSlip = inApp && slip.length > 0 && !HIDE_SLIP.has(path) && !path.startsWith('/game');
  const resolvedTab = onTabs ? tabHeight || 64 + insets.bottom : 0;
  const bottom = (showSlip ? SLIP_BAR : 0) + (onTabs ? resolvedTab : inApp ? insets.bottom : 0);
  const value = useMemo(
    () => ({ bottom, tabHeight: resolvedTab, showSlip, onTabs, setTabHeight }),
    [bottom, resolvedTab, showSlip, onTabs, setTabHeight],
  );
  return <ChromeContext.Provider value={value}>{children}</ChromeContext.Provider>;
}

export function useChrome() {
  return useContext(ChromeContext);
}
