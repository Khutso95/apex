import { useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { BlackjackGame } from '../../../components/games/BlackjackGame';
import { CrashGame } from '../../../components/games/CrashGame';
import { DiceGame } from '../../../components/games/DiceGame';
import { RouletteGame } from '../../../components/games/RouletteGame';
import { SlotsGame } from '../../../components/games/SlotsGame';
import { StudioGame } from '../../../components/games/StudioGame';
import { AppHeader, Body, Screen } from '../../../components/ui';
import { getGame } from '../../../data/games';
import { colors, type as font } from '../../../theme/tokens';

export default function GameScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const game = getGame(id ?? '');
  return (
    <Screen>
      <AppHeader title={game?.name ?? 'Game'} back wallet />
      <Body>
        {game ? <Text style={{ color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 }}>{game.blurb}</Text> : null}
        {id === 'dice' ? <DiceGame /> : null}
        {id === 'crash' ? <CrashGame /> : null}
        {id === 'slots' ? <SlotsGame /> : null}
        {id === 'blackjack' ? <BlackjackGame /> : null}
        {id === 'roulette' ? <RouletteGame /> : null}
        {id === 'studio-live' ? <StudioGame studio="live" /> : null}
        {id === 'studio-slots' ? <StudioGame studio="slots" /> : null}
        {!game ? <Text style={{ color: colors.muted, fontFamily: font.medium }}>That game is not on the floor.</Text> : null}
      </Body>
    </Screen>
  );
}
