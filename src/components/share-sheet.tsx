import { CalendarDays, Clock, MessageCircle, Minus, Plus, Wallet } from 'lucide-react-native';
import { useState, useSyncExternalStore } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { toast } from '@/components/toast';
import { type Announcement, daysLeft, requestShare } from '@/lib/announcements';
import { whatsappLink } from '@/lib/catalog';
import {
  balanceOf,
  serverWalletSnapshot,
  spend,
  subscribeWallet,
  walletSnapshot,
} from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * A share, in full, and the only place one is committed to.
 *
 * The shelf card is a summary — animal, price, slots, deadline — because a
 * browse view is the wrong place to explain a ₦48,000 commitment. Everything
 * that decides whether to actually join is here: what a share yields, how far
 * through the animal is, when joining closes, when it is cut, how many you
 * want and what that totals.
 *
 * It lives in one component because a share can be opened from three places —
 * the shop directory, the shelf for that animal, and the What's on screen —
 * and three copies of a flow that takes someone's money is three copies that
 * can disagree about how many slots are left.
 *
 * ──────────────────────────────────────────────────────────────────────
 * TWO WAYS TO TAKE A SHARE, AND NEITHER OF THEM CONFIRMS IT.
 *
 * Paying from the wallet is the fast path and the default when the balance
 * covers it: this was the one screen in the app that named a price and then
 * sent you to WhatsApp to pay it. Asking without paying stays, because a
 * share is a negotiated thing for plenty of customers and a wallet that is
 * short should not end the conversation.
 *
 * What paying does NOT do is secure the slot. `sharesLeft` is a constant in
 * the seed data that never decrements, so this device cannot know whether
 * the share filled an hour ago. The money is therefore described as held
 * against the request, not as a purchase, and the copy says a person
 * settles it. THE REFUND PROMISE IN THAT COPY IS A BUSINESS RULE NOBODY HAS
 * CONFIRMED — it has to be agreed, and implemented server-side, before this
 * ships.
 * ──────────────────────────────────────────────────────────────────────
 */
export function ShareSheet({
  announcement: a,
  alreadyMine,
  onClose,
}: {
  announcement: Announcement;
  alreadyMine: number;
  onClose: () => void;
}) {
  const [count, setCount] = useState(1);
  const ledger = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);
  const balance = balanceOf(ledger);
  const left = a.sharesLeft ?? 0;
  const total = a.totalShares ?? 0;
  const price = a.pricePerShare ?? 0;
  const closes = daysLeft(a.endsOn);
  const gone = left <= 0;
  const scarce = total > 0 && left / total <= 0.25;
  const max = Math.max(1, left);

  const due = price * count;
  const affordable = balance >= due;
  const short = due - balance;

  /** Wallet first, request second: a request written before the debit is a
   *  share someone never paid for. */
  const payFromWallet = () => {
    const entry = spend(due, `${a.title} · ${count} ${count === 1 ? 'share' : 'shares'}`);
    if (!entry) {
      toast('Your balance has changed. Check it and try again.', 'error');
      return;
    }
    requestShare(a.id, count, { paid: due, ledgerId: entry.id });
    onClose();
    toast(`Paid ${naira(due)}. We will confirm your share.`);
  };

  const send = async () => {
    requestShare(a.id, count);
    const body = [
      `Hi FudFarmer, I'd like ${count} ${count === 1 ? 'share' : 'shares'} of the ${a.title}.`,
      '',
      `That is ${naira(price * count)}.`,
      a.collectionOn ? `Collection: ${a.collectionOn}` : null,
    ]
      .filter((l) => l !== null)
      .join('\n');

    onClose();
    toast('Asked for your share. We will confirm it.');

    const url = whatsappLink(body);
    // The request is already recorded; WhatsApp is how staff confirm it, so a
    // device without WhatsApp loses the shortcut, not the request.
    if (await Linking.canOpenURL(url)) await Linking.openURL(url);
  };

  return (
    <Sheet open onClose={onClose}>
      <View style={styles.head}>
        <Text style={styles.emoji}>{a.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{a.title}</Text>
          <Text style={styles.blurb}>{a.blurb}</Text>
        </View>
      </View>

      <View style={styles.facts}>
        <Fact label="A SHARE COSTS" value={naira(price)} />
        <View style={styles.divider} />
        <Fact label="YOU GET" value={a.yieldPerShare ?? '—'} />
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${total ? ((total - left) / total) * 100 : 100}%` },
            scarce && { backgroundColor: color.clay },
          ]}
        />
      </View>
      <Text style={[styles.left, scarce && !gone && { color: color.clay }]}>
        {gone ? 'Every share has been taken' : `${left} of ${total} shares left`}
      </Text>

      <View style={styles.chips}>
        <Chip
          icon={Clock}
          label={closes === 0 ? 'Closes today' : `${closes} ${closes === 1 ? 'day' : 'days'} to join`}
        />
        {!!a.collectionOn && (
          <Chip
            icon={CalendarDays}
            label={`Cut ${new Date(a.collectionOn).toLocaleDateString('en-NG', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}`}
          />
        )}
      </View>

      {alreadyMine > 0 && (
        <Text style={styles.mine}>
          You have already asked for {alreadyMine}. Anything below adds to it.
        </Text>
      )}

      {gone ? (
        <View style={[styles.send, styles.sendOff]}>
          <Text style={[styles.sendText, { color: color.inkDim }]}>Fully taken</Text>
        </View>
      ) : (
        <>
          <Text style={styles.howMany}>How many shares?</Text>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => setCount((c) => Math.max(1, c - 1))}
              accessibilityRole="button"
              accessibilityLabel="One fewer share"
              style={styles.step}>
              <Minus size={18} color={color.ink} strokeWidth={3} />
            </Pressable>
            <View style={styles.count}>
              <Text style={styles.countValue}>{count}</Text>
              <Text style={styles.countLabel}>{count === 1 ? 'share' : 'shares'}</Text>
            </View>
            <Pressable
              onPress={() => setCount((c) => Math.min(max, c + 1))}
              accessibilityRole="button"
              accessibilityLabel="One more share"
              style={styles.step}>
              <Plus size={18} color={color.ink} strokeWidth={3} />
            </Pressable>
          </View>

          {count >= max && <Text style={styles.capped}>That is every share left.</Text>}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{naira(price * count)}</Text>
          </View>

          {/* The wallet leads when it can cover the share. When it cannot,
              it still appears — greyed, with the exact shortfall — because
              "you are ₦12,500 short" is a useful thing to learn and a hidden
              button teaches nothing. */}
          <Pressable
            onPress={affordable ? payFromWallet : undefined}
            disabled={!affordable}
            accessibilityRole="button"
            accessibilityState={{ disabled: !affordable }}
            accessibilityLabel={
              affordable
                ? `Pay ${naira(due)} from your wallet`
                : `Wallet is ${naira(short)} short of ${naira(due)}`
            }
            style={({ pressed }) => [
              styles.send,
              !affordable && styles.sendOff,
              pressed && { opacity: 0.9 },
            ]}>
            <Wallet size={17} color={affordable ? '#fff' : color.inkDim} strokeWidth={2.5} />
            <Text style={[styles.sendText, !affordable && { color: color.inkDim }]}>
              {affordable ? `Pay ${naira(due)} from wallet` : `${naira(short)} short`}
            </Text>
          </Pressable>

          <Pressable
            onPress={send}
            accessibilityRole="button"
            style={({ pressed }) => [styles.ask, pressed && { opacity: 0.9 }]}>
            <MessageCircle size={16} color={color.brand} strokeWidth={2.5} />
            <Text style={styles.askText}>
              {affordable ? 'Ask on WhatsApp instead' : 'Ask for it on WhatsApp'}
            </Text>
          </Pressable>

          <Text style={styles.fine}>
            {affordable
              ? 'Paying holds the money against your share rather than buying it outright. Our team confirms the slot, and if it has already gone the money returns to your wallet.'
              : 'Top up your wallet to pay here, or ask on WhatsApp and settle it with our team.'}
          </Text>
        </>
      )}
    </Sheet>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

function Chip({ icon: Icon, label }: { icon: typeof Clock; label: string }) {
  return (
    <View style={styles.chip}>
      <Icon size={12} color={color.inkDim} strokeWidth={2.6} />
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space.md },
  emoji: { fontSize: 40 },
  title: { ...type.h1, color: color.ink },
  blurb: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 2,
    lineHeight: 18,
  },

  facts: { flexDirection: 'row', alignItems: 'center', marginTop: space.xl },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: color.line, marginHorizontal: space.xl },
  factLabel: { ...type.label, color: color.inkFaint },
  factValue: { fontFamily: font.extrabold, fontSize: 17, color: color.ink, marginTop: 4, ...numeric },

  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: color.surface2,
    overflow: 'hidden',
    marginTop: space.xl,
  },
  fill: { height: '100%', borderRadius: 4, backgroundColor: color.brand },
  left: { fontFamily: font.bold, fontSize: 13, color: color.inkDim, marginTop: space.sm, ...numeric },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { fontFamily: font.bold, fontSize: 11, color: color.inkDim },

  mine: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: space.md },

  howMany: { ...type.h2, color: color.ink, marginTop: space.xl },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginTop: space.md },
  step: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  count: { flex: 1, alignItems: 'center' },
  countValue: { fontFamily: font.extrabold, fontSize: 28, color: color.ink, ...numeric },
  countLabel: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim },
  capped: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: space.md },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  totalLabel: { ...type.h2, color: color.ink },
  totalValue: { fontFamily: font.extrabold, fontSize: 24, color: color.ink, ...numeric },

  send: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  sendOff: { backgroundColor: color.surface2 },
  sendText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },

  ask: {
    marginTop: space.sm,
    height: 50,
    borderRadius: radius.pill,
    backgroundColor: color.brandWash,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  askText: { fontFamily: font.extrabold, fontSize: 14, color: color.brand },
  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: space.md,
  },
});
