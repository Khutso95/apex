import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { AppHeader, Banner, Body, Button, Field, Screen, Steps } from '../../components/ui';
import { useStore } from '../../context/store';
import { colors, type as font } from '../../theme/tokens';

export default function OtpScreen() {
  const { pending, verifyOtp, resendOtp } = useStore();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const submit = (value: string) => {
    const next = value.replace(/\D/g, '').slice(0, 6);
    setError(null);
    setCode(next);
    if (next.length !== 6) return;
    const reason = verifyOtp(next);
    if (reason) setError(reason);
    else router.replace('/kyc');
  };

  return (
    <Screen>
      <AppHeader title="Verify code" back />
      <Body>
        <Steps step={1} />
        <Text style={styles.copy}>
          {pending
            ? `Enter the 6-digit code issued for your ${pending.channel}.`
            : 'Start registration again to get a code.'}
        </Text>
        {pending ? (
          <ViewCard label="Verification code" value={pending.code} />
        ) : (
          <Banner tone="danger" text="No verification is in progress." />
        )}
        {error ? <Banner tone="danger" text={error} /> : null}
        {note ? <Banner tone="ok" text={note} /> : null}
        <Field
          label="One-time code"
          value={code}
          onChangeText={submit}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="000000"
        />
        <Button
          label="Resend code"
          tone="ghost"
          disabled={!pending}
          onPress={() => {
            const reason = resendOtp();
            if (reason) setError(reason);
            else {
              setCode('');
              setNote('A new code is ready.');
            }
          }}
        />
      </Body>
    </Screen>
  );
}

function ViewCard({ label, value }: { label: string; value: string }) {
  return (
    <Banner tone="info" text={`${label}  ${value}`} />
  );
}

const styles = StyleSheet.create({
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 15, lineHeight: 22 },
});
