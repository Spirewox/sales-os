import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Landmark, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';


import { Sheet } from '@/components/sheet';
import { toast } from '@/components/toast';
import { PAYMENT_DETAILS } from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Transfer to an account.
 *
 * One component for topping up the wallet and for paying down credit, on
 * purpose: two copies would drift, and the copy that drifts is the one that
 * sends money to the wrong place.
 *
 * The flow is pick an amount, get account details and a reference, go and
 * make the transfer in your bank app. Nothing here moves money. The app can
 * only tell you where to send it and what to quote; staff confirm receipt,
 * which is what makes it real.
 */
export function TransferSheet({
  open,
  title,
  presets,
  defaultAmount,
  maxAmount,
  afterNote,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  presets?: number[];
  defaultAmount: number;
  /** Caps the amount. Used by repayment so nobody can over-pay a debt. */
  maxAmount?: number;
  afterNote: string;
  onConfirm: (amount: number) => string;
  onClose: () => void;
}) {
  /**
   * One state, held as digits. An `amount` number plus a `custom` string
   * meant two sources for one figure and a decision about which one wins;
   * the field people read before they move money is the wrong place for
   * that. The digits are grouped on the way out and stripped on the way in,
   * so ₦120,000 is what they see and 120000 is what they get.
   */
  const [digits, setDigits] = useState(String(defaultAmount));
  const [issued, setIssued] = useState<{ amount: number; reference: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // The sheet stays mounted while closed, so `amount` would otherwise keep
  // whatever `defaultAmount` was at first render. Repayment passes the
  // outstanding balance of the record being paid, which is 0 until one is
  // picked — without this, the first debt someone opens starts at nothing.
  // Resetting on the closed→open edge during render is React's own pattern
  // for adjusting state to a prop; an effect would show one frame of the
  // stale amount first, and on a payment screen that frame is a wrong number.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDigits(String(defaultAmount));
      setIssued(null);
    }
  }

  const typed = digits === '' ? 0 : Number(digits);
  const value = maxAmount != null ? Math.min(typed, maxAmount) : typed;
  const shown = digits === '' ? '' : typed.toLocaleString('en-NG');

  const copy = async (text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Could not copy. Select the number instead.', 'error');
    }
  };

  const go = () => {
    if (value <= 0) {
      toast('Enter an amount', 'error');
      return;
    }
    setIssued({ amount: value, reference: onConfirm(value) });
  };

  const close = () => {
    setIssued(null);
    setDigits(String(defaultAmount));
    onClose();
  };

  return (
    <Sheet open={open} onClose={close} avoidKeyboard>
          <View style={styles.head}>
            <Text style={styles.title}>{issued ? 'Send your transfer' : title}</Text>
            <Pressable onPress={close} hitSlop={14} accessibilityLabel="Close">
              <X size={20} color={color.inkDim} strokeWidth={2.4} />
            </Pressable>
          </View>

          {!issued ? (
            <>
              {!!presets?.length && (
                <View style={styles.presets}>
                  {presets.map((p) => {
                    const on = digits === String(p);
                    return (
                      <Pressable
                        key={p}
                        onPress={() => setDigits(String(p))}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={[styles.preset, on && styles.presetOn]}>
                        <Text style={[styles.presetText, on && { color: color.brand }]}>
                          {naira(p)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <Text style={styles.label}>Amount</Text>
              <View style={styles.amountRow}>
                <Text style={styles.currency}>₦</Text>
                <TextInput
                  value={shown}
                  onChangeText={(t) => setDigits(t.replace(/\D/g, ''))}
                  placeholder="0"
                  placeholderTextColor={color.inkFaint}
                  keyboardType="number-pad"
                  accessibilityLabel="Amount in naira"
                  style={styles.amountInput}
                />
              </View>
              {maxAmount != null && typed > maxAmount && (
                /* Capped rather than rejected: someone paying down a debt
                   should not be able to send more than they owe, and telling
                   them after they have transferred is too late. */
                <Text style={styles.capped}>
                  Capped at {naira(maxAmount)}, which is all that is outstanding.
                </Text>
              )}

              <Pressable
                onPress={go}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primary, pressed && { opacity: 0.9 }]}>
                <Landmark size={17} color="#fff" strokeWidth={2.4} />
                <Text style={styles.primaryText}>Get transfer details</Text>
              </Pressable>
            </>
          ) : (
            <>
              {PAYMENT_DETAILS.isPlaceholder && (
                /* These are not FudFarmer's real bank details and must not be
                   shown as if they were. Inventing plausible account numbers
                   in a payment flow is how people send money into the void. */
                <View style={styles.warn}>
                  <Text style={styles.warnLabel}>PROTOTYPE: NOT A REAL ACCOUNT</Text>
                  <Text style={styles.warnBody}>
                    These bank details are placeholders. Do not send money.
                  </Text>
                </View>
              )}

              <View style={styles.card}>
                <Text style={styles.label}>Transfer</Text>
                <Text style={styles.amountBig}>{naira(issued.amount)}</Text>

                <Row label="Account name" value={PAYMENT_DETAILS.accountName} />
                <Row
                  label="Account number"
                  value={PAYMENT_DETAILS.accountNumber}
                  mono
                  onCopy={() => copy(PAYMENT_DETAILS.accountNumber)}
                  copied={copied}
                />
                <Row label="Bank" value={PAYMENT_DETAILS.bank} />
                <Row label="Reference" value={issued.reference} mono highlight />
              </View>

              <Text style={styles.after}>{afterNote}</Text>

              <Pressable
                onPress={close}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primary, pressed && { opacity: 0.9 }]}>
                <Text style={styles.primaryText}>Done</Text>
              </Pressable>
            </>
          )}
    </Sheet>
  );
}

/**
 * `mono` is for the two values someone has to reproduce exactly in their bank
 * app. Geist Mono's fixed advance and slashed zero are the point: a mistyped
 * digit sends money nowhere, and the reference is what staff match the
 * transfer against. The account name and bank are read, not retyped.
 */
function Row({
  label,
  value,
  onCopy,
  copied,
  highlight,
  mono,
}: {
  label: string;
  value: string;
  onCopy?: () => void;
  copied?: boolean;
  highlight?: boolean;
  mono?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowRight}>
        {/* Selectable on purpose: clipboard access fails often on mobile and
            people fall back to retyping these. */}
        <Text
          selectable
          numberOfLines={1}
          style={[
            styles.rowValue,
            mono && styles.rowMono,
            highlight && { color: color.brand },
          ]}>
          {value}
        </Text>
        {!!onCopy && (
          <Pressable
            onPress={onCopy}
            hitSlop={12}
            accessibilityLabel={`Copy ${label}`}
            style={styles.copyBtn}>
            {copied ? (
              <Check size={14} color={color.brand} strokeWidth={3} />
            ) : (
              <Copy size={14} color={color.inkDim} strokeWidth={2.4} />
            )}
          </Pressable>
        )}
      </View>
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

  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.lg },
  preset: {
    paddingHorizontal: 14,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  presetOn: { backgroundColor: color.brandWash },
  presetText: { fontFamily: font.bold, fontSize: 13, color: color.ink, ...numeric },

  label: { ...type.label, color: color.inkFaint, marginBottom: space.sm },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    height: 60,
    paddingHorizontal: space.lg,
    ...shadow.card,
  },
  currency: { fontFamily: font.extrabold, fontSize: 24, color: color.inkDim },
  amountInput: {
    flex: 1,
    fontFamily: font.extrabold,
    fontSize: 24,
    color: color.ink,
    height: '100%',
    ...numeric,
  },
  capped: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: space.sm },

  primary: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  primaryText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },

  warn: {
    backgroundColor: color.clayWash,
    borderRadius: radius.tile,
    padding: 14,
    marginBottom: space.lg,
  },
  warnLabel: { ...type.label, color: color.clay, marginBottom: 4 },
  warnBody: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, lineHeight: 18 },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    ...shadow.card,
  },
  amountBig: {
    fontFamily: font.extrabold,
    fontSize: 28,
    color: color.ink,
    letterSpacing: -0.9,
    marginBottom: space.md,
    ...numeric,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  rowLabel: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim, flexShrink: 0 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  rowValue: { fontFamily: font.extrabold, fontSize: 13, color: color.ink, textAlign: 'right' },
  rowMono: { fontFamily: font.monoBold, letterSpacing: -0.2 },
  copyBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: color.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  after: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    lineHeight: 19,
    marginTop: space.lg,
  },
});
