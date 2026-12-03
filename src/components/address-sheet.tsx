import { Home, MapPin, Phone, Signpost, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { toast } from '@/components/toast';
import { type Address, removeAddress, saveAddress, usable } from '@/lib/addresses';
import { color, font, radius, size, space, type } from '@/theme/tokens';

/**
 * Writing down where you live.
 *
 * This used to be two bare inputs wedged into the checkout sheet, under the
 * delivery option, below the fold, next to a Pay button. Asking somebody to
 * compose their address in that space is asking them to abandon the order.
 *
 * Four fields, and only two of them required:
 *
 *   LABEL     so a list of addresses is a list of places rather than a list
 *             of streets to read. Suggested rather than enumerated — the
 *             three chips are a shortcut, not the options.
 *   STREET    the address proper.
 *   LANDMARK  optional, and the field that actually gets a rider to the
 *             gate here. "Opposite the filling station" is worth more than
 *             a house number in most of Lagos.
 *   PHONE     per address, not per account. A delivery to the office is
 *             answered by whoever is at the office.
 *
 * Nothing is validated beyond "somebody typed something". There is no
 * geocoder behind this and pretending otherwise — a green tick, a "verified"
 * badge — would be the app claiming to know a place is reachable when the
 * first thing that will test that claim is a rider on a bike.
 */
const SUGGESTIONS = ['Home', 'Office', "Mum's"];

export function AddressSheet({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** The address being changed, or null to write a new one. */
  editing: Address | null;
  onClose: () => void;
  onSaved?: (a: Address) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} avoidKeyboard>
      {/* The form mounts with the sheet and dies with it, and is keyed on the
          address it is editing.
          
          The fields have to start from whatever is being edited, and the
          obvious way — an effect that copies props into state when `open`
          turns true — is a cascade of setStates during an effect, which the
          React Compiler rejects and which is a worse way to say "this is a
          different form now". Mounting is how React says that. A closed
          sheet keeps no half-typed draft, and opening a different address
          cannot show the last one's street. */}
      {open && (
        <AddressForm
          key={editing?.id ?? 'new'}
          editing={editing}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Sheet>
  );
}

function AddressForm({
  editing,
  onClose,
  onSaved,
}: {
  editing: Address | null;
  onClose: () => void;
  onSaved?: (a: Address) => void;
}) {
  const [label, setLabel] = useState(editing?.label ?? '');
  const [line, setLine] = useState(editing?.line ?? '');
  const [landmark, setLandmark] = useState(editing?.landmark ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const draft: Omit<Address, 'id'> = {
    label: label.trim() || 'Address',
    line,
    landmark,
    phone,
  };
  const ok = usable({ ...draft, id: 'draft' });

  const save = () => {
    const saved = saveAddress({ ...draft, id: editing?.id });
    onSaved?.(saved);
    onClose();
    toast(editing ? 'Address updated' : `${saved.label} saved`);
  };

  const del = () => {
    if (!editing) return;
    removeAddress(editing.id);
    onClose();
    toast(`${editing.label} removed`);
  };

  return (
    <>
      <View style={styles.head}>
        <Text style={styles.title}>{editing ? 'Edit address' : 'New address'}</Text>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
          <X size={20} color={color.inkDim} strokeWidth={2.4} />
        </Pressable>
      </View>

      <Field icon={Home} value={label} onChange={setLabel} placeholder="Name it — Home, Office…" />
      {/* Shortcuts, not a menu. Typing over them is the normal path. */}
      <View style={styles.chips}>
        {SUGGESTIONS.map((s) => (
          <Pressable
            key={s}
            onPress={() => setLabel(s)}
            accessibilityRole="button"
            style={[styles.chip, label === s && styles.chipOn]}>
            <Text style={[styles.chipText, label === s && { color: color.brand }]}>{s}</Text>
          </Pressable>
        ))}
      </View>

      <Field
        icon={MapPin}
        value={line}
        onChange={setLine}
        placeholder="Street and area"
        multiline
      />
      <Field
        icon={Signpost}
        value={landmark}
        onChange={setLandmark}
        placeholder="Landmark or directions (optional)"
      />
      <Field
        icon={Phone}
        value={phone}
        onChange={setPhone}
        placeholder="Phone for the rider"
        keyboard="phone-pad"
      />

      <Text style={styles.note}>
        A person reads this and calls you. Write it the way you would say it.
      </Text>

      <Pressable
        onPress={save}
        disabled={!ok}
        accessibilityRole="button"
        style={({ pressed }) => [styles.save, !ok && styles.saveOff, pressed && ok && { opacity: 0.9 }]}>
        <Text style={[styles.saveText, !ok && { color: color.inkDim }]}>
          {ok ? 'Save address' : 'Street and phone needed'}
        </Text>
      </Pressable>

      {!!editing &&
        (confirmDelete ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>Remove {editing.label}?</Text>
            <Pressable onPress={del} hitSlop={10} accessibilityRole="button">
              <Text style={styles.confirmYes}>Remove</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmDelete(false)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.confirmNo}>Keep</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => setConfirmDelete(true)}
            accessibilityRole="button"
            style={styles.delete}>
            <Trash2 size={14} color={color.inkDim} strokeWidth={2.4} />
            <Text style={styles.deleteText}>Remove this address</Text>
          </Pressable>
        ))}
    </>
  );
}

function Field({
  icon: Icon,
  value,
  onChange,
  placeholder,
  multiline,
  keyboard,
}: {
  icon: typeof MapPin;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboard?: 'phone-pad';
}) {
  return (
    <View style={styles.field}>
      {/* The icon aligns to the first line, so a street that wraps to two
          does not leave its pin floating in the middle of the box. */}
      <Icon size={16} color={color.inkFaint} strokeWidth={2.4} style={{ marginTop: 2 }} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={color.inkFaint}
        multiline={multiline}
        keyboardType={keyboard}
        accessibilityLabel={placeholder}
        /* No minimum height on the multiline field. Reserving two lines for
           a street that is usually one left an obviously empty box among
           four full ones, which reads as a field that failed to render.
           A multiline input grows on its own when it needs to. */
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.lg,
  },
  title: { ...type.h2, color: color.ink },

  field: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    marginBottom: space.sm,
  },
  input: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: size.body,
    color: color.ink,
    padding: 0,
  },

  chips: { flexDirection: 'row', gap: space.sm, marginBottom: space.md },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: color.surface2,
  },
  chipOn: { backgroundColor: color.brandWash },
  chipText: { fontFamily: font.bold, fontSize: size.meta, color: color.inkDim },

  note: {
    fontFamily: font.medium,
    fontSize: size.meta,
    color: color.inkFaint,
    lineHeight: 17,
    marginTop: space.sm,
  },

  save: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveOff: { backgroundColor: color.sand },
  saveText: { fontFamily: font.extrabold, fontSize: size.body, color: '#fff' },

  delete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: space.md,
    paddingVertical: space.sm,
  },
  deleteText: { fontFamily: font.bold, fontSize: size.caption, color: color.inkDim },
  confirm: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    marginTop: space.md,
    paddingVertical: space.sm,
  },
  confirmText: { fontFamily: font.bold, fontSize: size.caption, color: color.ink },
  confirmYes: { fontFamily: font.bold, fontSize: size.caption, color: color.danger },
  confirmNo: { fontFamily: font.bold, fontSize: size.caption, color: color.brand },
});
