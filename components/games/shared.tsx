import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useStore } from '../../context/store';
import { verifyCommit } from '../../lib/fair';
import { amountToCents, money, sanitizeMoneyInput } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';

export function useRound(game: string) {
  const { reserveCasino, settleCasino } = useStore();
  const round = useRef<{ stake: number; settled: boolean } | null>(null);
  const settleRef = useRef(settleCasino);

  useEffect(() => {
    settleRef.current = settleCasino;
  }, [settleCasino]);

  useEffect(() => {
    return () => {
      const current = round.current;
      if (current && !current.settled) {
        current.settled = true;
        settleRef.current(current.stake, 0, `${game} · left the round`);
      }
    };
  }, [game]);

  const begin = async (stake: number, memo: string) => {
    if (round.current && !round.current.settled) return { ok: false as const, reason: 'Finish the open round first' };
    const reserved = await reserveCasino(stake, memo);
    if (!reserved.ok) return reserved;
    round.current = { stake, settled: false };
    return { ok: true as const };
  };

  const addStake = async (extra: number, memo: string) => {
    const current = round.current;
    if (!current || current.settled) return { ok: false as const, reason: 'No open round' };
    const reserved = await reserveCasino(extra, memo);
    if (!reserved.ok) return reserved;
    current.stake += extra;
    return { ok: true as const };
  };

  const finish = async (payout: number, memo: string) => {
    const current = round.current;
    if (!current || current.settled) return null;
    current.settled = true;
    return settleRef.current(current.stake, payout, memo);
  };

  return { begin, finish, addStake };
}

export function StakePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>Stake</Text>
      <TextInput
        value={value}
        onChangeText={(next) => onChange(sanitizeMoneyInput(next))}
        keyboardType="decimal-pad"
        placeholder="10.00"
        placeholderTextColor={colors.faint}
        style={styles.input}
      />
      <View style={styles.row}>
        {['5', '10', '25', '50'].map((amount) => (
          <Pressable key={amount} onPress={() => onChange(amount)} style={styles.chip}>
            <Text style={styles.chipText}>R{amount}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function readStake(value: string) {
  const cents = amountToCents(value);
  if (cents == null || cents <= 0) return { ok: false as const, reason: 'Enter a stake' };
  return { ok: true as const, cents };
}

export function ProofCard({
  hash,
  serverSeed,
  clientSeed,
  nonce,
  result,
}: {
  hash: string;
  serverSeed?: string | null;
  clientSeed: string;
  nonce: number;
  result?: string;
}) {
  const matches = serverSeed ? verifyCommit(serverSeed, hash) : null;
  return (
    <View style={styles.proof}>
      <Text style={styles.proofTitle}>Provably fair</Text>
      <Line label="Commitment" value={hash} />
      <Line label="Client seed" value={clientSeed || 'apex'} />
      <Line label="Nonce" value={String(nonce)} />
      {result ? <Line label="Result" value={result} /> : null}
      {serverSeed ? <Line label="Server seed" value={serverSeed} /> : <Text style={styles.note}>Seed stays hidden until the round resolves.</Text>}
      {matches != null ? (
        <Text style={[styles.note, { color: matches ? colors.up : colors.down }]}>
          {matches ? 'Hash matches the revealed seed.' : 'Hash does not match.'}
        </Text>
      ) : null}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.note}>{label}</Text>
      <Text selectable style={styles.mono}>
        {value}
      </Text>
    </View>
  );
}

export function payoutLabel(cents: number) {
  return money(cents);
}

const styles = StyleSheet.create({
  label: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  input: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 14,
    fontFamily: font.monoBold,
    fontSize: 22,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 34, borderRadius: 9, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: colors.text, fontFamily: font.medium },
  proof: { gap: 8, backgroundColor: colors.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.line },
  proofTitle: { color: colors.text, fontFamily: font.semibold, fontSize: 13, letterSpacing: 0.4 },
  note: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  mono: { color: colors.text, fontFamily: font.mono, fontSize: 11 },
});
