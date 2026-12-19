import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppHeader, Banner, Body, Button, Field, Screen, Steps } from '../../components/ui';
import { useStore } from '../../context/store';
import { displayDob, formatDob, parseDob, validateIdentity } from '../../lib/validate';
import { colors, type as font } from '../../theme/tokens';

const DOCUMENTS = ['Passport', 'Driving licence', 'National ID'];

export default function KycScreen() {
  const { user, completeKyc, signOut } = useStore();
  const [step, setStep] = useState(0);
  const [dob, setDob] = useState(user?.dob ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [postcode, setPostcode] = useState(user?.postcode ?? '');
  const [document, setDocument] = useState(DOCUMENTS[0]);
  const [scanned, setScanned] = useState(false);
  const [live, setLive] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (label: string, done: () => void) => {
    setWorking(label);
    setError(null);
    await wait(1200);
    setWorking(null);
    done();
  };

  return (
    <Screen>
      <AppHeader title="Identity check" />
      <Body>
        <Steps step={2} />
        <Text style={styles.copy}>
          {user ? `${user.firstName}, confirm your details.` : 'Confirm your details.'} Capture your document, then complete the face check.
        </Text>
        {error ? <Banner tone="danger" text={error} /> : null}
        {step === 0 ? (
          <>
            <Field
              label="Date of birth"
              value={dob}
              onChangeText={(value) => setDob(formatDob(value))}
              placeholder="DD/MM/YYYY"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
            />
            <Field label="Address" value={address} onChangeText={setAddress} />
            <Field label="City" value={city} onChangeText={setCity} />
            <Field label="Postcode" value={postcode} onChangeText={setPostcode} autoCapitalize="characters" />
            <Button
              label="Continue"
              onPress={() => {
                const reason = validateIdentity({ dob, address, city, postcode });
                if (reason) setError(reason);
                else {
                  const parsed = parseDob(dob);
                  if (parsed) setDob(displayDob(parsed));
                  setError(null);
                  setStep(1);
                }
              }}
            />
          </>
        ) : null}
        {step === 1 ? (
          <>
            <Text style={styles.label}>Document</Text>
            <View style={styles.docs}>
              {DOCUMENTS.map((item) => (
                <Pressable key={item} onPress={() => setDocument(item)} style={[styles.doc, document === item && styles.docOn]}>
                  <Text style={[styles.docText, document === item && styles.docTextOn]}>{item}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.finder}>
              <Text style={styles.finderText}>{working === 'scan' ? 'Scanning…' : scanned ? `${document} captured` : 'Place the document in frame'}</Text>
            </View>
            <Button
              label={scanned ? 'Document captured' : 'Scan document'}
              disabled={Boolean(working) || scanned}
              loading={working === 'scan'}
              onPress={() => run('scan', () => setScanned(true))}
            />
            <Button label="Continue" disabled={!scanned} onPress={() => setStep(2)} />
          </>
        ) : null}
        {step === 2 ? (
          <>
            <View style={styles.finder}>
              <Text style={styles.finderText}>{working === 'live' ? 'Hold still…' : live ? 'Liveness confirmed' : 'Look straight ahead'}</Text>
            </View>
            <Button
              label={live ? 'Liveness confirmed' : 'Start liveness check'}
              disabled={Boolean(working) || live}
              loading={working === 'live'}
              onPress={() => run('live', () => setLive(true))}
            />
            <Button label="Review" disabled={!live} onPress={() => setStep(3)} />
          </>
        ) : null}
        {step === 3 ? (
          <>
            <View style={styles.summary}>
              <Line label="Name" value={user ? `${user.firstName} ${user.lastName}` : '—'} />
              <Line label="Date of birth" value={dob || '—'} />
              <Line label="Address" value={[address, city, postcode].filter(Boolean).join(', ') || '—'} />
              <Line label="Document" value={document} />
            </View>
            <Button
              label="Submit verification"
              onPress={() => {
                const reason = completeKyc({ dob, address, city, postcode });
                if (reason) {
                  setError(reason);
                  setStep(0);
                }
              }}
            />
          </>
        ) : null}
        <Button label="Sign out" tone="ghost" onPress={signOut} />
      </Body>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const styles = StyleSheet.create({
  copy: { color: colors.muted, fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  label: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  docs: { gap: 8 },
  doc: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  docOn: { borderColor: colors.lime },
  docText: { color: colors.text, fontFamily: font.medium },
  docTextOn: { color: colors.lime },
  finder: { minHeight: 140, borderRadius: 18, borderWidth: 1, borderColor: colors.lime, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  finderText: { color: colors.text, fontFamily: font.semibold, fontSize: 16 },
  summary: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.line },
  line: { gap: 2 },
  lineLabel: { color: colors.faint, fontFamily: font.medium, fontSize: 12 },
  lineValue: { color: colors.text, fontFamily: font.semibold, fontSize: 15 },
});
