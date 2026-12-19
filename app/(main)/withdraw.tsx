import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { BankPicker } from '../../components/BankPicker';
import { AppHeader, Banner, Body, Button, Field, Screen } from '../../components/ui';
import { useStore } from '../../context/store';
import type { BankId } from '../../lib/banks';
import { amountToCents, money, sanitizeMoneyInput } from '../../lib/money';
import { colors, type as font } from '../../theme/tokens';

export default function WithdrawScreen() {
  const { withdraw, books } = useStore();
  const [amount, setAmount] = useState('20');
  const [bank, setBank] = useState<BankId>('Capitec');
  const [holder, setHolder] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const cents = amountToCents(amount);
    if (cents == null) {
      setError('Enter an amount');
      return;
    }
    const name = holder.trim().replace(/\s+/g, ' ');
    if (name.length < 2) {
      setError('Enter the account holder name');
      return;
    }
    setLoading(true);
    setError(null);
    const reason = await withdraw(cents, `${bank} · ${name}`);
    setLoading(false);
    if (reason) setError(reason);
    else router.back();
  };

  return (
    <Screen>
      <AppHeader title="Withdraw" back />
      <Body>
        <Text style={styles.copy}>Available {money(books.user_cash)}. The payout is recorded against the bank and account holder you enter.</Text>
        {error ? <Banner tone="danger" text={error} /> : null}
        <Field label="Amount" value={amount} onChangeText={(value) => setAmount(sanitizeMoneyInput(value))} keyboardType="decimal-pad" />
        <BankPicker value={bank} onChange={setBank} />
        <Field label="Account holder" value={holder} onChangeText={setHolder} placeholder="Name on the account" autoCapitalize="words" />
        <Button label={loading ? 'Posting…' : `Withdraw to ${bank}`} onPress={submit} loading={loading} />
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
});
