import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../../context/store';
import { commitHash, rouletteColor, rouletteNumber } from '../../lib/fair';
import { randomHex } from '../../lib/id';
import { money } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';
import { ProofCard, readStake, StakePicker, useRound } from './shared';

type Outside = 'red' | 'black' | 'even' | 'odd' | 'low' | 'high' | 'dozen1' | 'dozen2' | 'dozen3';

const BETS: { id: Outside; label: string; note: string }[] = [
  { id: 'red', label: 'Red', note: '1:1' },
  { id: 'black', label: 'Black', note: '1:1' },
  { id: 'even', label: 'Even', note: '1:1' },
  { id: 'odd', label: 'Odd', note: '1:1' },
  { id: 'low', label: '1–18', note: '1:1' },
  { id: 'high', label: '19–36', note: '1:1' },
  { id: 'dozen1', label: '1st 12', note: '2:1' },
  { id: 'dozen2', label: '2nd 12', note: '2:1' },
  { id: 'dozen3', label: '3rd 12', note: '2:1' },
];

function hits(bet: Outside, number: number) {
  if (number === 0) return false;
  const color = rouletteColor(number);
  if (bet === 'red') return color === 'red';
  if (bet === 'black') return color === 'black';
  if (bet === 'even') return number % 2 === 0;
  if (bet === 'odd') return number % 2 === 1;
  if (bet === 'low') return number <= 18;
  if (bet === 'high') return number >= 19;
  if (bet === 'dozen1') return number <= 12;
  if (bet === 'dozen2') return number >= 13 && number <= 24;
  return number >= 25;
}

export function RouletteGame() {
  const { clientSeed, takeNonce } = useStore();
  const { begin, finish } = useRound('European Wheel');
  const [stake, setStake] = useState('10');
  const [bet, setBet] = useState<Outside>('red');
  const [pocket, setPocket] = useState<number | null>(null);
  const [message, setMessage] = useState('Single zero. Zero loses outside bets.');
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<{ hash: string; seed: string | null; nonce: number; result?: string } | null>(null);

  const spin = async () => {
    const parsed = readStake(stake);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    const reserved = await begin(parsed.cents, 'European Wheel · reserve');
    if (!reserved.ok) {
      setMessage(reserved.reason);
      return;
    }
    const serverSeed = randomHex(32);
    const nonce = takeNonce();
    const number = rouletteNumber(serverSeed, clientSeed || 'apex', nonce);
    setProof({ hash: commitHash(serverSeed), seed: null, nonce });
    setBusy(true);
    setPocket(null);
    await wait(800);
    const win = hits(bet, number);
    const multiple = bet.startsWith('dozen') ? 3 : 2;
    const payout = win ? parsed.cents * multiple : 0;
    finish(payout, win ? `European Wheel · ${number}` : `European Wheel · ${number} loss`);
    setPocket(number);
    setProof({ hash: commitHash(serverSeed), seed: serverSeed, nonce, result: `${number} ${rouletteColor(number)}` });
    setMessage(win ? `${number} ${rouletteColor(number)}. Returned ${money(payout)}.` : `${number} ${rouletteColor(number)}. No win.`);
    setBusy(false);
  };

  const color = pocket == null ? colors.text : pocket === 0 ? colors.up : rouletteColor(pocket) === 'red' ? colors.down : colors.text;

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.wheel}>
        <Text style={[styles.number, { color }]}>{pocket == null ? '00' : pocket}</Text>
        <Text style={styles.caption}>{message}</Text>
      </View>
      <View style={styles.grid}>
        {BETS.map((item) => {
          const selected = bet === item.id;
          return (
            <Pressable key={item.id} onPress={() => setBet(item.id)} style={[styles.bet, selected && styles.betOn, item.id === 'red' && styles.red, item.id === 'black' && styles.black]}>
              <Text style={[styles.betText, (selected || item.id === 'red' || item.id === 'black') && styles.betTextOn]}>{item.label}</Text>
              <Text style={[styles.note, (selected || item.id === 'red' || item.id === 'black') && styles.betTextOn]}>{item.note}</Text>
            </Pressable>
          );
        })}
      </View>
      <StakePicker value={stake} onChange={setStake} />
      <Pressable disabled={busy} onPress={spin} style={[styles.play, busy && { opacity: 0.5 }]}>
        <Text style={styles.playText}>{busy ? 'Spinning…' : 'Spin'}</Text>
      </Pressable>
      {proof ? <ProofCard hash={proof.hash} serverSeed={proof.seed} clientSeed={clientSeed || 'apex'} nonce={proof.nonce} result={proof.result} /> : null}
    </View>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const styles = StyleSheet.create({
  wheel: {
    minHeight: 150,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    gap: 6,
  },
  number: { fontFamily: font.display, fontSize: 64 },
  caption: { color: colors.muted, fontFamily: font.medium, fontSize: 13, textAlign: 'center', paddingHorizontal: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bet: {
    width: '31%',
    minHeight: 58,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  betOn: { borderColor: colors.lime },
  red: { backgroundColor: '#8E2432' },
  black: { backgroundColor: '#161616' },
  betText: { color: colors.text, fontFamily: font.semibold, fontSize: 13 },
  betTextOn: { color: colors.white },
  note: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  play: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  playText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
});
