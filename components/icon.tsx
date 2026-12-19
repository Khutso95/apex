import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';
import type { SportId } from '../lib/types';

export type IconName =
  | 'all'
  | 'soccer'
  | 'horses'
  | 'rugby'
  | 'cricket'
  | 'dogs'
  | 'golf'
  | 'boxing'
  | 'mma'
  | 'f1'
  | 'darts'
  | 'tennis'
  | 'basketball'
  | 'football'
  | 'sports'
  | 'casino'
  | 'bets'
  | 'wallet'
  | 'search'
  | 'back'
  | 'person'
  | 'dice'
  | 'crash'
  | 'slots'
  | 'cards'
  | 'wheel'
  | 'deposit'
  | 'withdraw';

const ICONS: Record<IconName, { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }> = {
  all: { ios: 'sportscourt.fill', android: 'grid_view', web: 'grid_view' },
  soccer: { ios: 'soccerball', android: 'sports_soccer', web: 'sports_soccer' },
  horses: { ios: 'figure.equestrian.sports', android: 'sports_score', web: 'sports_score' },
  rugby: { ios: 'figure.rugby', android: 'sports_rugby', web: 'sports_rugby' },
  cricket: { ios: 'figure.cricket', android: 'sports_cricket', web: 'sports_cricket' },
  dogs: { ios: 'dog.fill', android: 'pets', web: 'pets' },
  golf: { ios: 'figure.golf', android: 'sports_golf', web: 'sports_golf' },
  boxing: { ios: 'figure.boxing', android: 'sports_mma', web: 'sports_mma' },
  mma: { ios: 'figure.martial.arts', android: 'sports_martial_arts', web: 'sports_martial_arts' },
  f1: { ios: 'flag.checkered', android: 'sports_motorsports', web: 'sports_motorsports' },
  darts: { ios: 'target', android: 'target', web: 'target' },
  tennis: { ios: 'tennis.racket', android: 'sports_tennis', web: 'sports_tennis' },
  basketball: { ios: 'figure.basketball', android: 'sports_basketball', web: 'sports_basketball' },
  football: { ios: 'figure.american.football', android: 'sports_football', web: 'sports_football' },
  sports: { ios: 'sportscourt.fill', android: 'sports', web: 'sports' },
  casino: { ios: 'suit.club.fill', android: 'casino', web: 'casino' },
  bets: { ios: 'list.bullet', android: 'receipt_long', web: 'receipt_long' },
  wallet: { ios: 'wallet.pass', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  person: { ios: 'person.crop.circle', android: 'person', web: 'person' },
  dice: { ios: 'dice.fill', android: 'casino', web: 'casino' },
  crash: { ios: 'gauge.with.dots.needle.67percent', android: 'speed', web: 'speed' },
  slots: { ios: 'square.grid.3x3.fill', android: 'style', web: 'style' },
  cards: { ios: 'suit.club.fill', android: 'playing_cards', web: 'playing_cards' },
  wheel: { ios: 'record.circle', android: 'radio_button_checked', web: 'radio_button_checked' },
  deposit: { ios: 'arrow.down.circle', android: 'payments', web: 'payments' },
  withdraw: { ios: 'arrow.up.circle', android: 'savings', web: 'savings' },
};

export const SPORT_ICON: Record<'all' | SportId, IconName> = {
  all: 'all',
  soccer: 'soccer',
  horses: 'horses',
  rugby: 'rugby',
  cricket: 'cricket',
  greyhounds: 'dogs',
  golf: 'golf',
  boxing: 'boxing',
  mma: 'mma',
  motorsport: 'f1',
  darts: 'darts',
  tennis: 'tennis',
  basketball: 'basketball',
  football: 'football',
};

export const GAME_ICON: Record<string, IconName> = {
  dice: 'dice',
  crash: 'crash',
  slots: 'slots',
  blackjack: 'cards',
  roulette: 'wheel',
  'studio-live': 'person',
  'studio-slots': 'slots',
};

const TAB_ICON: Record<string, IconName> = {
  index: 'sports',
  casino: 'casino',
  bets: 'bets',
  wallet: 'wallet',
};

export function tabIcon(name: string): IconName {
  return TAB_ICON[name] ?? 'sports';
}

export function Icon({ name, size = 18, color }: { name: IconName; size?: number; color: ColorValue }) {
  return <SymbolView name={ICONS[name]} tintColor={color} size={size} />;
}
