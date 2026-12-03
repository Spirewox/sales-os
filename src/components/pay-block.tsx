import { Check, ChevronDown, CreditCard, Wallet as WalletIcon } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { affordable, labelOf, options, type PayMethod } from '@/lib/pay';
import { color, font, naira, numeric, radius, space } from '@/theme/tokens';

/**
 * The payment control, wherever money is taken.
 *
 * One row carrying the chosen method, which opens to the full list. It was
 * two big tiles per decision, which made a basket with one line in it taller
 * than the screen; collapsed, accepting the default is one line.
 *
 * The same control now appears on the basket, a Wi-Fi pass, an animal share
 * and an event seat. Before this, three of those four could not take a card
 * at all, so a customer whose wallet was short had to go and top it up for a
 * ₦300 Wi-Fi hour.
 */
export function PayBlock({
  amount,
  balance,
  busy,
  note,
  verb = 'Pay',
  extra,
  onPay,
}: {
  amount: number;
  balance: number;
  busy?: boolean;
  /** What paying MEANS here. The mechanism is shared; the consequence is
   *  not, and each screen has to say its own. */
  note?: string;
  /** 'Pay' for a purchase, 'Hold' where a person still has to confirm. */
  verb?: string;
  /** Anything the caller needs between the chooser and the button, such as
   *  a delivery address. */
  extra?: ReactNode;
  onPay: (method: PayMethod) => void;
}) {
  const [method, setMethod] = useState<PayMethod>('wallet');
  const [open, setOpen] = useState(false);

  const list = options(balance, naira);
  const can = affordable(method, amount, balance);
  const short = amount - balance;

  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Paying by ${labelOf(method)}. Tap to change.`}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
        {method === 'wallet' ? (
          <WalletIcon size={17} color={color.inkDim} strokeWidth={2.4} />
        ) : (
          <CreditCard size={17} color={color.inkDim} strokeWidth={2.4} />
        )}
        <Text style={styles.label}>{labelOf(method)}</Text>
        <Text style={styles.value} numberOfLines={1}>
          {method === 'wallet' ? naira(balance) : 'Pay now'}
        </Text>
        <ChevronDown
          size={15}
          color={color.inkFaint}
          strokeWidth={2.6}
          style={open ? { transform: [{ rotate: '180deg' }] } : undefined}
        />
      </Pressable>

      {open && (
        <View style={styles.options}>
          {list.map((o) => (
            <Pressable
              key={o.id}
              onPress={() => {
                setMethod(o.id);
                setOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: method === o.id }}
              style={[styles.option, method === o.id && styles.optionOn]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.optionLabel, method === o.id && { color: color.brand }]}>
                  {o.label}
                </Text>
                {!!o.sub && <Text style={styles.optionSub}>{o.sub}</Text>}
              </View>
              {method === o.id && <Check size={16} color={color.brand} strokeWidth={3} />}
            </Pressable>
          ))}
        </View>
      )}

      {extra}

      <Pressable
        onPress={can && !busy ? () => onPay(method) : undefined}
        disabled={!can || busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: !can || busy }}
        style={({ pressed }) => [
          styles.button,
          !can && styles.buttonOff,
          pressed && can && { opacity: 0.9 },
        ]}>
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={[styles.buttonText, !can && { color: color.inkDim }]}>
            {can ? `${verb} ${naira(amount)}` : `Short by ${naira(short)}`}
          </Text>
        )}
      </Pressable>

      {/* When the wallet cannot cover it, say the thing that fixes it rather
          than only the thing that is wrong. */}
      {!can && (
        <Text style={styles.hint}>Choose card or transfer above, or top up your wallet.</Text>
      )}
      {!!note && can && <Text style={styles.hint}>{note}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.line,
  },
  label: { fontFamily: font.bold, fontSize: 14, color: color.ink },
  value: {
    flex: 1,
    textAlign: 'right',
    fontFamily: font.semibold,
    fontSize: 13,
    color: color.inkDim,
    ...numeric,
  },
  options: { paddingVertical: space.sm, gap: 6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    borderRadius: radius.tile,
    backgroundColor: color.surface2,
  },
  optionOn: { backgroundColor: color.brandWash },
  optionLabel: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  optionSub: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },

  button: {
    marginTop: space.lg,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonOff: { backgroundColor: color.surface2 },
  buttonText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },
  hint: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: space.md,
  },
});
