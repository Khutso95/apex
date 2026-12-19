import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../../context/store';
import { commitHash, slotResult, SLOT_TABLE } from '../../lib/fair';
import { randomHex } from '../../lib/id';
import { MAX_RETURN, money } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';
import { ProofCard, readStake, StakePicker, useRound } from './shared';

const CYCLE = ['A', 'M', 'K', 'Q', 'J', '10'];

export function SlotsGame() {
  const { clientSeed, takeNonce } = useStore();
  const { begin, finish } = useRound('Triple Apex');
  const [stake, setStake] = useState('10');
  const [reels, setReels] = useState<[string, string, string]>(['A', 'K', 'Q']);
  const [message, setMessage] = useState('Three matching faces pay the table.');
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<{ hash: string; seed: string | null; nonce: number; result?: string } | null>(null);

  const spin = async () => {
    const parsed = readStake(stake);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    if (parsed.cents * 15 > MAX_RETURN) {
      setMessage(`Lower the stake to stay inside the ${money(MAX_RETURN)} return cap.`);
      return;
    }
    const reserved = await begin(parsed.cents, 'Triple Apex · reserve');
    if (!reserved.ok) {
      setMessage(reserved.reason);
      return;
    }
    const serverSeed = randomHex(32);
    const nonce = takeNonce();
    const row = slotResult(serverSeed, clientSeed || 'apex', nonce);
    setProof({ hash: commitHash(serverSeed), seed: null, nonce });
    setBusy(true);
    for (let step = 0; step < 8; step += 1) {
      setReels([CYCLE[(step + 1) % 6], CYCLE[(step + 3) % 6], CYCLE[(step + 5) % 6]]);
      await wait(70);
    }
    setReels(row.reels);
    const payout = Math.floor(parsed.cents * row.mult);
    finish(payout, payout > 0 ? `Triple Apex · ${row.label}` : 'Triple Apex · no line');
    setProof({ hash: commitHash(serverSeed), seed: serverSeed, nonce, result: row.reels.join(' ') });
    setMessage(payout > 0 ? `${row.label} · ${money(payout)}` : 'No line');
    setBusy(false);
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.reels}>
        {reels.map((symbol, index) => (
          <View key={`${symbol}-${index}`} style={styles.reel}>
            <Text style={styles.symbol}>{symbol}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.caption}>{message}</Text>
      <StakePicker value={stake} onChange={setStake} />
      <Pressable disabled={busy} onPress={spin} style={[styles.play, busy && { opacity: 0.5 }]}>
        <Text style={styles.playText}>{busy ? 'Spinning…' : 'Spin'}</Text>
      </Pressable>
      <View style={styles.table}>
        {SLOT_TABLE.filter((row) => row.mult > 0).map((row) => (
          <Text key={row.label} style={styles.caption}>
            {row.reels.join(' ')} · {row.mult.toFixed(1)}x · {row.weight}%
          </Text>
        ))}
      </View>
      {proof ? <ProofCard hash={proof.hash} serverSeed={proof.seed} clientSeed={clientSeed || 'apex'} nonce={proof.nonce} result={proof.result} /> : null}
    </View>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const styles = StyleSheet.create({
  reels: { flexDirection: 'row', gap: 10 },
  reel: {
    flex: 1,
    aspectRatio: 0.8,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { color: colors.lime, fontFamily: font.display, fontSize: 42 },
  caption: { color: colors.muted, fontFamily: font.medium, fontSize: 13, textAlign: 'center' },
  play: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  playText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
  table: { gap: 4 },
});
