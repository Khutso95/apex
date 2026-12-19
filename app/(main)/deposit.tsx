import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BankPicker } from '../../components/BankPicker';
import { AppHeader, Banner, Body, Button, Field, Screen } from '../../components/ui';
import { useStore } from '../../context/store';
import type { BankId } from '../../lib/banks';
import { amountToCents, money, sanitizeMoneyInput } from '../../lib/money';
import { depositedToday, exclusionActive } from '../../lib/play';
import { colors, type as font } from '../../theme/tokens';

export default function DepositScreen() {
  const { deposit, play, transactions } = useStore();
  const [amount, setAmount] = useState('50');
  const [bank, setBank] = useState<BankId>('Capitec');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const cents = amountToCents(amount);
    if (cents == null) {
      setError('Enter an amount');
      return;
    }
    setLoading(true);
    setError(null);
    const reason = await deposit(cents, bank);
    setLoading(false);
    if (reason) setError(reason);
    else router.back();
  };

  return (
    <Screen>
      <AppHeader title="Deposit" back />
      <Body>
        <Text style={styles.copy}>Choose the bank. The amount posts to your cash and the ledger names that bank.</Text>
        {exclusionActive(play) ? <Banner tone="danger" text="Self-excluded. Deposits are closed until the exclusion ends." /> : null}
        {play.dailyDepositCents != null ? (
          <Text style={styles.copy}>
            Daily limit {money(play.dailyDepositCents)}. Used today {money(depositedToday(transactions))}.
          </Text>
        ) : null}
        {play.pendingDepositAt ? (
          <Text style={styles.copy}>
            {play.pendingUnlimited ? 'Removing the daily limit' : `Raising the daily limit to ${money(play.pendingDepositCents ?? 0)}`} starts 24 hours after {play.pendingDepositAt.slice(0, 16).replace('T', ' ')}.
          </Text>
        ) : null}
        {error ? <Banner tone="danger" text={error} /> : null}
        <Field label="Amount" value={amount} onChangeText={(value) => setAmount(sanitizeMoneyInput(value))} keyboardType="decimal-pad" />
        <View style={styles.chips}>
          {['25', '50', '100', '250'].map((value) => (
            <Pressable key={value} onPress={() => setAmount(value)} style={styles.chip}>
              <Text style={styles.chipText}>R{value}</Text>
            </Pressable>
          ))}
        </View>
        <BankPicker value={bank} onChange={setBank} />
        <Button label={`Deposit from ${bank}`} onPress={submit} loading={loading} />
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 36, borderRadius: 10, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: colors.text, fontFamily: font.medium },
});
