import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../../context/store';
import { commitHash, diceRoll } from '../../lib/fair';
import { randomHex } from '../../lib/id';
import { MAX_RETURN, money } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';
import { ProofCard, readStake, StakePicker, useRound } from './shared';

export function DiceGame() {
  const { clientSeed, takeNonce } = useStore();
  const { begin, finish } = useRound('Apex Dice');
  const [stake, setStake] = useState('10');
  const [target, setTarget] = useState(50);
  const [mode, setMode] = useState<'over' | 'under'>('over');
  const [roll, setRoll] = useState<number | null>(null);
  const [message, setMessage] = useState('Set a target and roll.');
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<{ hash: string; seed: string | null; nonce: number; result?: string } | null>(null);

  const chance = (mode === 'over' ? 100 - target : target) / 100;
  const multiplier = Math.floor((0.98 / chance) * 100) / 100;

  const play = async () => {
    const parsed = readStake(stake);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    const potential = Math.floor(parsed.cents * multiplier);
    if (potential > MAX_RETURN) {
      setMessage(`That target pays more than the ${money(MAX_RETURN)} return cap.`);
      return;
    }
    const reserved = await begin(parsed.cents, 'Apex Dice · reserve');
    if (!reserved.ok) {
      setMessage(reserved.reason);
      return;
    }
    const serverSeed = randomHex(32);
    const hash = commitHash(serverSeed);
    const nonce = takeNonce();
    const value = diceRoll(serverSeed, clientSeed || 'apex', nonce);
    setProof({ hash, seed: null, nonce });
    setBusy(true);
    setRoll(null);
    await wait(700);
    const threshold = target * 100;
    const points = Math.round(value * 100);
    const win = mode === 'over' ? points >= threshold : points < threshold;
    const payout = win ? potential : 0;
    finish(payout, win ? `Apex Dice · ${multiplier.toFixed(2)}x` : 'Apex Dice · loss');
    setRoll(value);
    setProof({ hash, seed: serverSeed, nonce, result: value.toFixed(2) });
    setMessage(win ? `Win ${money(payout)}` : 'No win. Stake stays with the house.');
    setBusy(false);
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.hero}>
        <Text style={styles.roll}>{roll == null ? '—' : roll.toFixed(2)}</Text>
        <Text style={styles.caption}>{message}</Text>
      </View>
      <View style={styles.modeRow}>
        {(['over', 'under'] as const).map((item) => (
          <Pressable key={item} onPress={() => setMode(item)} style={[styles.mode, mode === item && styles.modeOn]}>
            <Text style={[styles.modeText, mode === item && styles.modeTextOn]}>{item === 'over' ? 'Roll over' : 'Roll under'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.targetRow}>
        <Pressable onPress={() => setTarget((value) => Math.max(4, value - 1))} style={styles.step}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.target}>{target.toFixed(2)}</Text>
          <Text style={styles.caption}>{(chance * 100).toFixed(0)}% · {multiplier.toFixed(2)}x</Text>
        </View>
        <Pressable onPress={() => setTarget((value) => Math.min(96, value + 1))} style={styles.step}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
      <StakePicker value={stake} onChange={setStake} />
      <Pressable accessibilityRole="button" accessibilityLabel="Roll" disabled={busy} onPress={play} style={[styles.play, busy && { opacity: 0.5 }]}>
        <Text style={styles.playText}>{busy ? 'Rolling…' : 'Roll'}</Text>
      </Pressable>
      {proof ? <ProofCard hash={proof.hash} serverSeed={proof.seed} clientSeed={clientSeed || 'apex'} nonce={proof.nonce} result={proof.result} /> : null}
    </View>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 140,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    gap: 6,
  },
  roll: { color: colors.lime, fontFamily: font.display, fontSize: 64 },
  caption: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  modeRow: { flexDirection: 'row', gap: 8 },
  mode: { flex: 1, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  modeOn: { backgroundColor: colors.lime },
  modeText: { color: colors.muted, fontFamily: font.semibold },
  modeTextOn: { color: colors.limeInk },
  targetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  target: { color: colors.text, fontFamily: font.monoBold, fontSize: 28 },
  step: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.text, fontSize: 24 },
  play: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  playText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
});
