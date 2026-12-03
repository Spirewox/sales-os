import { Clock, Wallet } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import type { Plan } from '@/lib/wifi';
import { color, font, naira, numeric, radius, space, type } from '@/theme/tokens';

/**
 * Paying for a pass, as a step you take rather than one you trip over.
 *
 * Tapping a plan row used to debit the wallet on the spot. Twelve thousand
 * naira left on one tap, with nothing between the finger and the money and
 * no way back — the basket has a checkout sheet and a share has one, and the
 * only reason Wi-Fi did not was that its rows looked like a menu.
 *
 * So the row opens this, and this takes the money. It shows the three things
 * worth knowing before paying, in the order they matter:
 *
 *  1. WHEN IT STARTS. Immediately, not when you first connect — the app
 *     cannot see a connection, so starting the clock at purchase is the only
 *     claim it can make good on. Someone buying an hour to use tonight needs
 *     to learn that here and not at nine o'clock.
 *  2. WHAT IT LEAVES. The balance before and after, because the wallet also
 *     pays for food and a pass bought is a kilo of fish not bought.
 *  3. WHAT IT IS NOT. It does not connect you. The code comes next; you
 *     still join the network yourself.
 */
export function WifiPaySheet({
  plan,
  /** When the pass would run out, pinned by the caller at the moment the plan
   *  was chosen. Not computed here: the clock is impure, and a figure
   *  recomputed mid-render would drift from the one shown when it opened. */
  endsAt,
  balance,
  open,
  onClose,
  onPay,
}: {
  plan: Plan | null;
  endsAt: number | null;
  balance: number;
  open: boolean;
  onClose: () => void;
  onPay: () => void;
}) {
  if (!plan) return null;

  const affordable = balance >= plan.price;
  const after = balance - plan.price;
  const short = plan.price - balance;
  const ends = endsAt === null ? null : new Date(endsAt);

  return (
    <Sheet open={open} onClose={onClose}>
      <View style={styles.head}>
        <View style={styles.mark}>
          <Clock size={20} color={color.brand} strokeWidth={2.6} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{plan.label} of Wi-Fi</Text>
          <Text style={styles.sub}>{plan.blurb}</Text>
        </View>
      </View>

      {/* Starts now, said before the money moves rather than after. */}
      <View style={styles.starts}>
        <Text style={styles.startsLabel}>STARTS THE MOMENT YOU PAY</Text>
        <Text style={styles.startsValue}>
          {ends
            ? `Runs until ${ends.toLocaleDateString('en-NG', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })} at ${ends.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}`
            : `Runs for ${plan.label.toLowerCase()} from now`}
        </Text>
      </View>

      <View style={styles.lines}>
        <Line label={`${plan.label} pass`} value={naira(plan.price)} />
        <Line label="Wallet now" value={naira(balance)} muted />
        <View style={styles.rule} />
        {affordable ? (
          <Line label="Wallet after this" value={naira(after)} strong />
        ) : (
          <Line label="You are short" value={naira(short)} strong alert />
        )}
      </View>

      <Pressable
        onPress={affordable ? onPay : undefined}
        disabled={!affordable}
        accessibilityRole="button"
        accessibilityState={{ disabled: !affordable }}
        accessibilityLabel={
          affordable
            ? `Pay ${naira(plan.price)} from your wallet`
            : `Wallet is ${naira(short)} short`
        }
        style={({ pressed }) => [styles.pay, !affordable && styles.payOff, pressed && { opacity: 0.9 }]}>
        <Wallet size={17} color={affordable ? '#fff' : color.inkDim} strokeWidth={2.5} />
        <Text style={[styles.payText, !affordable && { color: color.inkDim }]}>
          {affordable ? `Pay ${naira(plan.price)} from wallet` : 'Top up to buy this'}
        </Text>
      </Pressable>

      <Text style={styles.fine}>
        {affordable
          ? 'Your username and password come up next. You still join the FudFarmer network yourself — paying here does not connect your phone.'
          : 'Top up your wallet from the Wallet tab, then come back. A shorter pass may be within reach today.'}
      </Text>
    </Sheet>
  );
}

function Line({
  label,
  value,
  muted,
  strong,
  alert,
}: {
  label: string;
  value: string;
  muted?: boolean;
  strong?: boolean;
  alert?: boolean;
}) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, strong && styles.lineLabelStrong]}>{label}</Text>
      <Text
        style={[
          styles.lineValue,
          muted && { color: color.inkDim },
          strong && styles.lineValueStrong,
          alert && { color: color.clay },
        ]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...type.h2, color: color.ink },
  sub: { fontFamily: font.semibold, fontSize: 12, color: color.inkDim, marginTop: 2 },

  starts: {
    backgroundColor: color.amberWash,
    borderRadius: radius.tile,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  startsLabel: { ...type.label, color: color.warn },
  startsValue: {
    fontFamily: font.bold,
    fontSize: 14,
    color: color.ink,
    marginTop: 3,
    letterSpacing: -0.2,
  },

  lines: {
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginTop: space.md,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  lineLabel: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim },
  lineLabelStrong: { fontFamily: font.extrabold, fontSize: 14, color: color.ink },
  lineValue: { fontFamily: font.bold, fontSize: 14, color: color.ink, ...numeric },
  lineValueStrong: { fontFamily: font.extrabold, fontSize: 18, letterSpacing: -0.3 },
  rule: { height: 1, backgroundColor: color.line, marginVertical: 6 },

  pay: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  payOff: { backgroundColor: color.surface2 },
  payText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },

  fine: {
    fontFamily: font.medium,
    fontSize: 12,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: space.md,
  },
});
