import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../context/store';
import { money } from '../lib/money';
import { colors, type as font } from '../theme/tokens';
import { useChrome } from './chrome';
import { Icon, type IconName } from './icon';

export function Mark({ size = 28 }: { size?: number }) {
  const bar = Math.max(3, Math.round(size * 0.18));
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <View style={{ width: bar, height: size * 0.42, backgroundColor: colors.paper, borderRadius: 2, opacity: 0.45 }} />
      <View style={{ width: bar, height: size * 0.68, backgroundColor: colors.paper, borderRadius: 2, opacity: 0.75 }} />
      <View style={{ width: bar, height: size, backgroundColor: colors.lime, borderRadius: 2 }} />
    </View>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Mark size={size} />
      <Text style={{ fontFamily: font.display, fontSize: size, color: colors.text, letterSpacing: -1 }}>Apex</Text>
    </View>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  return <View style={styles.screen}>{children}</View>;
}

export function Body({ children }: { children: ReactNode }) {
  const { bottom } = useChrome();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: (bottom || insets.bottom) + 28, gap: 14 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

export function AppHeader({
  title,
  back,
  wallet = false,
}: {
  title?: string;
  back?: boolean;
  wallet?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.headerSide}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn}>
            <Icon name="back" size={18} color={colors.text} />
          </Pressable>
        ) : (
          <Mark size={22} />
        )}
      </View>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.headerSide, styles.headerRight]}>{wallet ? <CashPill /> : null}</View>
    </View>
  );
}

export function CashPill() {
  const { books } = useStore();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Open wallet" onPress={() => router.push('/wallet')} style={styles.pill}>
      <Icon name="wallet" size={14} color={colors.lime} />
      <View>
        <Text style={styles.pillLabel}>Cash</Text>
        <Text style={styles.pillValue}>{money(books.user_cash)}</Text>
      </View>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  tone = 'lime',
  loading,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'lime' | 'ghost' | 'danger' | 'surface';
  loading?: boolean;
  icon?: IconName;
}) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tone === 'lime' && styles.buttonLime,
        tone === 'ghost' && styles.buttonGhost,
        tone === 'danger' && styles.buttonDanger,
        tone === 'surface' && styles.buttonSurface,
        inactive && styles.disabled,
        pressed && !inactive && styles.pressed,
      ]}
    >
      {icon && !loading ? <Icon name={icon} size={18} color={tone === 'lime' ? colors.limeInk : colors.text} /> : null}
      <Text
        style={[
          styles.buttonText,
          tone === 'lime' ? styles.buttonTextInk : styles.buttonTextLight,
          tone === 'ghost' && styles.buttonTextLight,
        ]}
      >
        {loading ? 'Working…' : label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  ...input
}: { label: string; error?: string | null } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.faint}
        {...input}
        style={[styles.input, input.style, error ? styles.inputError : null]}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function Segment<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { id: T; label: string }[];
}) {
  return (
    <View style={styles.segment}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.id)}
            style={[styles.segmentItem, selected && styles.segmentOn]}
          >
            <Text style={[styles.segmentText, selected && styles.segmentTextOn]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Banner({ text, tone = 'info' }: { text: string; tone?: 'info' | 'danger' | 'ok' }) {
  return (
    <View style={[styles.banner, tone === 'danger' && styles.bannerDanger, tone === 'ok' && styles.bannerOk]}>
      <Text style={styles.bannerText}>{text}</Text>
    </View>
  );
}

export function SectionLabel({ title, action }: { title: string; action?: string }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? <Text style={styles.sectionAction}>{action}</Text> : null}
    </View>
  );
}

export function Steps({ step }: { step: number }) {
  const labels = ['Account', 'Code', 'Identity'];
  return (
    <View style={styles.steps}>
      {labels.map((label, index) => (
        <View key={label} style={styles.step}>
          <View style={[styles.stepBar, index <= step && styles.stepBarOn]} />
          <Text style={[styles.stepLabel, index === step && styles.stepLabelOn]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerSide: { width: 118 },
  headerRight: { alignItems: 'flex-end' },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: colors.text,
    fontFamily: font.title,
    fontSize: 18,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pill: {
    backgroundColor: colors.surface2,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  pillLabel: { color: colors.faint, fontFamily: font.medium, fontSize: 9, letterSpacing: 0.6 },
  pillValue: { color: colors.lime, fontFamily: font.monoBold, fontSize: 13 },
  button: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 8,
  },
  buttonLime: { backgroundColor: colors.lime },
  buttonGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.lineStrong },
  buttonDanger: { backgroundColor: colors.down },
  buttonSurface: { backgroundColor: colors.surface2 },
  buttonText: { fontFamily: font.semibold, fontSize: 16 },
  buttonTextInk: { color: colors.limeInk },
  buttonTextLight: { color: colors.text },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.82 },
  field: { gap: 6 },
  fieldLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  input: {
    minHeight: 50,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.line,
    fontFamily: font.body,
    fontSize: 16,
  },
  inputError: { borderColor: colors.down },
  fieldError: { color: colors.down, fontFamily: font.medium, fontSize: 12 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentOn: { backgroundColor: colors.lime },
  segmentText: { color: colors.muted, fontFamily: font.medium, fontSize: 13 },
  segmentTextOn: { color: colors.limeInk },
  banner: { backgroundColor: colors.surface2, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.line },
  bannerDanger: { backgroundColor: 'rgba(255,93,115,0.12)', borderColor: 'rgba(255,93,115,0.35)' },
  bannerOk: { backgroundColor: 'rgba(61,220,151,0.12)', borderColor: 'rgba(61,220,151,0.35)' },
  bannerText: { color: colors.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sectionTitle: {
    color: colors.faint,
    fontFamily: font.semibold,
    fontSize: 12,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  sectionAction: { color: colors.muted, fontFamily: font.medium, fontSize: 12 },
  steps: { flexDirection: 'row', gap: 8 },
  step: { flex: 1, gap: 6 },
  stepBar: { height: 3, borderRadius: 2, backgroundColor: colors.surface3 },
  stepBarOn: { backgroundColor: colors.lime },
  stepLabel: { color: colors.faint, fontFamily: font.medium, fontSize: 11 },
  stepLabelOn: { color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 12,
  },
});
