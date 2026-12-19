import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader, Banner, Body, Button, Field, Screen, Segment, Steps } from '../../components/ui';
import { useStore } from '../../context/store';
import { colors, type as font } from '../../theme/tokens';

export default function RegisterScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const signingIn = params.mode === 'in';
  const { startSignup, signIn, user } = useStore();
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (signingIn) {
      const reason = signIn(identifier, password);
      if (reason) {
        setError(reason);
        return;
      }
      if (user?.kyc === 'approved') router.replace('/');
      else router.replace('/kyc');
      return;
    }
    const reason = startSignup({ firstName, lastName, channel, email, phone, password, adult, terms });
    if (reason) {
      setError(reason);
      return;
    }
    router.push('/otp');
  };

  return (
    <Screen>
      <AppHeader title={signingIn ? 'Sign in' : 'Create account'} back />
      <Body>
        {signingIn ? null : <Steps step={0} />}
        {error ? <Banner tone="danger" text={error} /> : null}
        {signingIn ? (
          <>
            <Field label="Email or phone" value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoCorrect={false} />
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
          </>
        ) : (
          <>
            <Field label="First name" value={firstName} onChangeText={setFirstName} autoComplete="given-name" />
            <Field label="Last name" value={lastName} onChangeText={setLastName} autoComplete="family-name" />
            <Segment
              value={channel}
              onChange={setChannel}
              options={[
                { id: 'email', label: 'Email' },
                { id: 'phone', label: 'Phone' },
              ]}
            />
            {channel === 'email' ? (
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
            ) : (
              <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+44 7700 900123" />
            )}
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder="8+ characters and a number" />
            <Check on={adult} label="I am 18 or older" onPress={() => setAdult((value) => !value)} />
            <Check on={terms} label="I accept the terms and I am wagering my account balance" onPress={() => setTerms((value) => !value)} />
          </>
        )}
        <Button label={signingIn ? 'Sign in' : 'Send code'} onPress={submit} />
        <Pressable onPress={() => router.replace({ pathname: '/register', params: { mode: signingIn ? 'up' : 'in' } })}>
          <Text style={styles.switch}>{signingIn ? 'Need an account? Create one' : 'Already registered? Sign in'}</Text>
        </Pressable>
      </Body>
    </Screen>
  );
}

function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={styles.check}>
      <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
      <Text style={styles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switch: { color: colors.lime, fontFamily: font.medium, textAlign: 'center', fontSize: 14 },
  check: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  tick: { color: colors.limeInk, fontSize: 14, fontFamily: font.semibold },
  checkLabel: { flex: 1, color: colors.text, fontFamily: font.body, fontSize: 14, lineHeight: 20 },
});
