import { Check, MapPin, Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Address } from '@/lib/addresses';
import { color, font, radius, size, space } from '@/theme/tokens';

/**
 * One saved address, as a row.
 *
 * The same row at checkout and in the account, because they are the same
 * thing being asked about and a person who has learned to read it in one
 * place should not have to learn it again in the other. What differs is only
 * what the row DOES: at checkout it is a choice, in the account it is a
 * thing to edit.
 *
 * The label leads, in the heavier weight, and the street follows it quietly.
 * Somebody scanning this list is looking for "Office", not for a street they
 * already know by heart — and a list where every row leads with a Lagos
 * street address is a list nobody can scan at all.
 */
export function AddressRow({
  address: a,
  selected,
  onPress,
  onEdit,
}: {
  address: Address;
  /** Shows the tick. Only meaningful where the row is a choice. */
  selected?: boolean;
  onPress?: () => void;
  /** Adds the pencil. Left off at checkout, where editing an address mid-pay
   *  is a detour away from the one thing the sheet is for. */
  onEdit?: () => void;
}) {
  return (
    <View style={[styles.row, selected && styles.rowOn]}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityState={onPress ? { selected: !!selected } : undefined}
        accessibilityLabel={`${a.label}. ${a.line}.`}
        style={styles.main}>
        <MapPin
          size={16}
          color={selected ? color.brand : color.inkFaint}
          strokeWidth={2.4}
          style={{ marginTop: 1 }}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, selected && { color: color.brand }]}>{a.label}</Text>
          <Text style={styles.line} numberOfLines={2}>
            {a.line}
          </Text>
          {!!a.landmark && (
            <Text style={styles.landmark} numberOfLines={1}>
              {a.landmark}
            </Text>
          )}
          {!!a.phone && <Text style={styles.phone}>{a.phone}</Text>}
        </View>
        {selected && <Check size={16} color={color.brand} strokeWidth={3} />}
      </Pressable>

      {!!onEdit && (
        <Pressable
          onPress={onEdit}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${a.label}`}
          style={styles.edit}>
          <Pencil size={15} color={color.inkDim} strokeWidth={2.4} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    paddingRight: space.sm,
  },
  rowOn: { backgroundColor: color.brandWash },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 11,
  },
  label: { fontFamily: font.bold, fontSize: size.caption, color: color.ink },
  line: { fontFamily: font.medium, fontSize: size.meta, color: color.inkDim, marginTop: 1, lineHeight: 16 },
  landmark: { fontFamily: font.medium, fontSize: size.meta, color: color.inkFaint, marginTop: 1 },
  phone: { fontFamily: font.semibold, fontSize: size.meta, color: color.inkFaint, marginTop: 2 },
  edit: { padding: space.sm },
});
