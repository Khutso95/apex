import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../../context/store';
import { commitHash, crashPoint } from '../../lib/fair';
import { randomHex } from '../../lib/id';
import { MAX_RETURN, money } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';
import { ProofCard, readStake, StakePicker, useRound } from './shared';

type Phase = 'idle' | 'running' | 'bust' | 'cashed';

export function CrashGame() {
  const { clientSeed, takeNonce } = useStore();
  const { begin, finish } = useRound('Velocity');
  const finishRef = useRef(finish);
  const [stake, setStake] = useState('10');
  const [roundStake, setRoundStake] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [mult, setMult] = useState(1);
  const [message, setMessage] = useState('Cash out before the bust.');
  const [proof, setProof] = useState<{ hash: string; seed: string | null; nonce: number; result?: string } | null>(null);
  const multRef = useRef(1);
  const bustRef = useRef(1);
  const stakeRef = useRef(0);
  const seedRef = useRef('');
  const roundRef = useRef(0);
  const frame = useRef(0);

  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    if (phase !== 'running') return;
    const id = roundRef.current;
    const started = Date.now();
    const loop = () => {
      if (roundRef.current !== id) return;
      const next = Math.exp(0.22 * ((Date.now() - started) / 1000));
      if (next >= bustRef.current) {
        const bust = bustRef.current;
        multRef.current = bust;
        setMult(bust);
        setPhase('bust');
        finishRef.current(0, `Velocity · bust ${bust.toFixed(2)}x`);
        setProof((current) => (current ? { ...current, seed: seedRef.current, result: `${bust.toFixed(2)}x bust` } : current));
        setMessage(`Bust at ${bust.toFixed(2)}x`);
        return;
      }
      multRef.current = next;
      setMult(next);
      frame.current = requestAnimationFrame(loop);
    };
    frame.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame.current);
  }, [phase]);

  const start = async () => {
    if (phase === 'running') return;
    const parsed = readStake(stake);
    if (!parsed.ok) {
      setMessage(parsed.reason);
      return;
    }
    const reserved = await begin(parsed.cents, 'Velocity · reserve');
    if (!reserved.ok) {
      setMessage(reserved.reason);
      return;
    }
    const serverSeed = randomHex(32);
    const nonce = takeNonce();
    seedRef.current = serverSeed;
    stakeRef.current = parsed.cents;
    setRoundStake(parsed.cents);
    bustRef.current = crashPoint(serverSeed, clientSeed || 'apex', nonce);
    multRef.current = 1;
    setMult(1);
    setProof({ hash: commitHash(serverSeed), seed: null, nonce });
    setMessage('Running');
    roundRef.current += 1;
    setPhase('running');
  };

  const cashOut = () => {
    if (phase !== 'running') return;
    cancelAnimationFrame(frame.current);
    roundRef.current += 1;
    const value = multRef.current;
    const payout = Math.min(MAX_RETURN, Math.floor(stakeRef.current * value));
    finish(payout, `Velocity · cashed ${value.toFixed(2)}x`);
    setPhase('cashed');
    setProof((current) => (current ? { ...current, seed: seedRef.current, result: `${value.toFixed(2)}x` } : current));
    setMessage(payout >= stakeRef.current ? `Cashed ${money(payout)} at ${value.toFixed(2)}x` : `Cashed ${money(payout)}`);
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.hero, phase === 'bust' && styles.bust, phase === 'cashed' && styles.cashed]}>
        <Text style={styles.mult}>{mult.toFixed(2)}x</Text>
        <Text style={styles.caption}>{message}</Text>
      </View>
      {phase !== 'running' ? <StakePicker value={stake} onChange={setStake} /> : null}
      {phase === 'running' ? (
        <Pressable onPress={cashOut} style={styles.play}>
          <Text style={styles.playText}>Cash out {money(Math.floor(roundStake * mult))}</Text>
        </Pressable>
      ) : (
        <Pressable onPress={start} style={styles.play}>
          <Text style={styles.playText}>Start round</Text>
        </Pressable>
      )}
      <Text style={styles.caption}>Payouts cap at {money(MAX_RETURN)}. Leaving the screen settles the round as a bust.</Text>
      {proof ? <ProofCard hash={proof.hash} serverSeed={proof.seed} clientSeed={clientSeed || 'apex'} nonce={proof.nonce} result={proof.result} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 180,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  bust: { backgroundColor: 'rgba(255,59,92,0.16)', borderColor: colors.live },
  cashed: { backgroundColor: colors.limeDim, borderColor: colors.lime },
  mult: { color: colors.text, fontFamily: font.display, fontSize: 72 },
  caption: { color: colors.muted, fontFamily: font.medium, fontSize: 13, textAlign: 'center' },
  play: { minHeight: 52, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  playText: { color: colors.limeInk, fontFamily: font.semibold, fontSize: 16 },
});
