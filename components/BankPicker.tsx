import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { BANKS, type BankId } from '../lib/banks';
import { colors, type as font } from '../theme/tokens';

export function BankPicker({ value, onChange }: { value: BankId; onChange: (bank: BankId) => void }) {
  return (
    <View style={styles.list}>
      {BANKS.map((bank) => {
        const on = bank.id === value;
        return (
          <Pressable key={bank.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(bank.id)} style={[styles.row, on && styles.rowOn]}>
            <View style={styles.plate}>
              <Image source={bank.logo} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
            </View>
            <Text style={styles.name}>{bank.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    minHeight: 56,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rowOn: { borderColor: colors.lime },
  plate: {
    width: 84,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  logo: { width: 72, height: 28 },
  name: { color: colors.text, fontFamily: font.semibold, fontSize: 16 },
});
