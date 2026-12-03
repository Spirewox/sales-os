import { LinearGradient } from 'expo-linear-gradient';
import { Clock, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The wallet, as an object you own.
 *
 * It was a green band bled to the screen edges, which read as page chrome —
 * a header that happened to contain a number. A wallet is a thing you carry,
 * so it is a card: inset, cornered, lifted off the page.
 *
 * Nothing decorative sits in it. The balance is the largest figure on the
 * screen and the only thing competing with it was an ornament, so the
 * ornament went.
 *
 * Pending is given its own line rather than folded into the balance. Money
 * announced is not money received, and a wallet that shows one number for
 * both is the wallet that gets argued about.
 */
export function WalletCard({
  balance,
  pending,
  discountPct,
  onTopUp,
}: {
  balance: number;
  pending: number;
  discountPct: number;
  onTopUp: () => void;
}) {
  return (
    <LinearGradient
      colors={['#0a6b2c', '#004f1f']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}>
      <Text style={styles.label}>WALLET BALANCE</Text>
      <Text style={styles.balance}>{naira(balance)}</Text>

      {pending > 0 ? (
        <View style={styles.pending}>
          <Clock size={13} color="#ffffff" strokeWidth={2.6} />
          <Text style={styles.pendingText}>{naira(pending)} waiting to be confirmed</Text>
        </View>
      ) : (
        discountPct > 0 && (
          <Text style={styles.sub}>
            Everything you pay for from here comes at member price
          </Text>
        )
      )}

      <Pressable
        onPress={onTopUp}
        accessibilityRole="button"
        style={({ pressed }) => [styles.topUp, pressed && { opacity: 0.9 }]}>
        <Plus size={18} color={color.brand} strokeWidth={3} />
        <Text style={styles.topUpText}>Top up</Text>
      </Pressable>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 26,
    padding: space.xl,
    overflow: 'hidden',
    ...shadow.lift,
  },
  label: { ...type.label, color: 'rgba(255,255,255,0.72)' },
  balance: {
    fontFamily: font.extrabold,
    fontSize: 34,
    color: '#fff',
    letterSpacing: -1.4,
    marginTop: 6,
    ...numeric,
  },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  pendingText: { fontFamily: font.semibold, fontSize: 13, color: '#fff', ...numeric },
  sub: {
    fontFamily: font.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.92)',
    marginTop: space.sm,
    lineHeight: 18,
  },
  topUp: {
    marginTop: space.lg,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  topUpText: { fontFamily: font.extrabold, fontSize: 15, color: color.brand },
});
