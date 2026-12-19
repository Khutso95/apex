import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../../context/store';
import { commitHash, rangeInt } from '../../lib/fair';
import { randomHex } from '../../lib/id';
import { money } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';
import { ProofCard, readStake, StakePicker, useRound } from './shared';

export function StudioGame({ studio }: { studio: 'live' | 'slots' }) {
  const { clientSeed, takeNonce } = useStore();
  const { begin, finish } = useRound(studio === 'live' ? 'Live dealer bridge' : 'Slots studio bridge');
  const [stake, setStake] = useState('10');
  const [phase, setPhase] = useState<'ready' | 'live' | 'done'>('ready');
  const [message, setMessage] = useState('Launch reserves stake. The session callback settles it.');
  const [proof, setProof] = useState<{ hash: string; seed: string | null; nonce: number; result?: string } | null>(null);
  const title = studio === 'live' ? 'Live dealer bridge' : 'Slots studio bridge';
  const supplier = studio === 'live' ? 'Live tables' : 'Slots';

  const launch = async () => {
    const parsed = readStake(stake);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    const reserved = await begin(parsed.cents, `${title} · reserve`);
    if (!reserved.ok) {
      setMessage(reserved.reason);
      return;
    }
    const serverSeed = randomHex(32);
    const nonce = takeNonce();
    setProof({ hash: commitHash(serverSeed), seed: null, nonce });
    setPhase('live');
    setMessage('Studio session open. Waiting for the callback…');
    await wait(1400);
    const win = rangeInt(serverSeed, clientSeed || 'apex', nonce, 100) < 48;
    const payout = win ? parsed.cents * 2 : 0;
    finish(payout, `${title} · ${win ? 'callback win' : 'callback loss'}`);
    setProof({ hash: commitHash(serverSeed), seed: serverSeed, nonce, result: win ? 'Win' : 'Loss' });
    setMessage(win ? `Callback settled ${money(payout)}.` : 'Callback settled a loss.');
    setPhase('done');
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.window}>
        <Text style={styles.kicker}>STUDIO BRIDGE</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.copy}>
          Sandbox connector for {supplier}. No external session is opened. Reserve and settle use the same ledger endpoints a certified studio would call.
        </Text>
        <View style={[styles.lamp, phase === 'live' && styles.lampOn]} />
        <Text style={styles.copy}>{message}</Text>
      </View>
      {phase !== 'live' ? <StakePicker value={stake} onChange={setStake} /> : null}
      <Pressable disabled={phase === 'live'} onPress={launch} style={[styles.play, phase === 'live' && { opacity: 0.5 }]}>
        <Text style={styles.playText}>{phase === 'live' ? 'In session' : phase === 'done' ? 'Launch again' : 'Launch session'}</Text>
      </Pressable>
      {proof ? <ProofCard hash={proof.hash} serverSeed={proof.seed} clientSeed={clientSeed || 'apex'} nonce={proof.nonce} result={proof.result} /> : null}
    </View>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const styles = StyleSheet.create({
  window: {
    minHeight: 220,
    borderRadius: 22,
    padding: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 8,
  },
  kicker: { color: colors.lime, fontFamily: font.semibold, fontSize: 11, letterSpacing: 1.2 },
  title: { color: colors.text, fontFamily: font.title, fontSize: 26 },
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  lamp: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.faint },
  lampOn: { backgroundColor: colors.live },
  play: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  playText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
});
