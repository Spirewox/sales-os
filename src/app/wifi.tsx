import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ChevronLeft, Info, KeyRound, MapPin, Wifi } from 'lucide-react-native';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toast } from '@/components/toast';
import { WifiLoginSheet } from '@/components/wifi-login-sheet';
import { WifiPaySheet } from '@/components/wifi-pay-sheet';
import { STORES } from '@/lib/catalog';
import { verticalIcon } from '@/lib/product-images';
import { type PayMethod, settle } from '@/lib/pay';
import { balanceOf, serverWalletSnapshot, subscribeWallet, walletSnapshot } from '@/lib/wallet';
import {
  activePass,
  expiryOf,
  fractionUsed,
  loginLive,
  type Pass,
  type Plan,
  PLANS,
  passesSnapshot,
  recordPass,
  serverPassesSnapshot,
  subscribePasses,
  timeLeft,
} from '@/lib/wifi';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Wi-Fi by the hour, the day, the week or the month.
 *
 * The running pass is the screen when there is one, for the same reason the
 * power bank rental is: a thing counting down in someone's pocket is a reason
 * to open the app on a day they are not shopping.
 *
 * Every line here is careful about one thing — the app does not connect you,
 * disconnect you, or extend anything. It sells a pass and shows the time left
 * on it. The router decides what the network actually does, and if this
 * screen implied otherwise the app would get blamed for the router's
 * behaviour.
 */
export default function WifiScreen() {
  const insets = useSafeAreaInsets();
  const passes = useSyncExternalStore(subscribePasses, passesSnapshot, serverPassesSnapshot);
  const ledger = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);

  const live = activePass(passes);
  const balance = balanceOf(ledger);
  // The pass whose code is on screen. Held by id rather than by object so a
  // tick of the countdown does not leave the sheet showing a stale copy.
  const [showing, setShowing] = useState<string | null>(null);
  const shown = useMemo(() => passes.find((p) => p.id === showing) ?? null, [passes, showing]);
  // The plan being paid for. A plan row opens this rather than spending; the
  // sheet is where the money actually moves. The end time is pinned here, in
  // the tap, so the sheet can show it without reading the clock mid-render.
  const [buying, setBuying] = useState<{ plan: Plan; endsAt: number } | null>(null);
  const past = useMemo(
    () => passes.filter((p) => p.id !== live?.id).slice(0, 3),
    [passes, live]
  );

  const [busy, setBusy] = useState(false);

  /** Called by the pay sheet, never by a plan row. */
  const pay = async (plan: Plan, method: PayMethod) => {
    setBusy(true);
    // Money first, pass second: a pass written before the payment clears is
    // a countdown someone never paid for.
    const out = await settle(plan.price, `Wi-Fi · ${plan.label}`, method);
    setBusy(false);
    if (!out.ok) {
      if (!('cancelled' in out)) toast(out.reason, 'error');
      return;
    }
    const pass = recordPass(plan, plan.price);
    setBuying(null);
    // Straight to the code. Paying for a pass and then having to find where
    // the login lives is the one thing this flow cannot afford: the customer
    // is standing in the shop with a dead connection.
    setShowing(pass.id);
    toast(`Paid ${naira(plan.price)}. Your ${plan.label} pass is running.`);
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}>
          <ChevronLeft size={22} color={color.ink} strokeWidth={2.6} />
        </Pressable>
        <Text style={styles.barTitle}>Wi-Fi</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xxl }]}
        showsVerticalScrollIndicator={false}>
        {live ? <Running pass={live} onShowCode={() => setShowing(live.id)} /> : <Pitch />}

        <Text style={styles.section}>{live ? 'Add more time' : 'Choose a pass'}</Text>
        {PLANS.map((p) => (
          <PlanRow key={p.id} plan={p} affordable={balance >= p.price} onBuy={() => setBuying({ plan: p, endsAt: expiryOf(p) })}
          />
        ))}

        <View style={styles.where}>
          <MapPin size={14} color={color.brand} strokeWidth={2.5} />
          <Text style={styles.whereText}>
            Works at {STORES.map((s) => s.name).join(', ')}.
          </Text>
        </View>

        {/* The whole point of the screen, said plainly rather than buried. */}
        <View style={styles.note}>
          <Info size={14} color={color.inkDim} strokeWidth={2.5} />
          <Text style={styles.noteText}>
            Connect to the FudFarmer network in your phone&rsquo;s Wi-Fi settings. This screen
            shows what you have left — it does not connect or disconnect you.
          </Text>
        </View>

        {past.length > 0 && (
          <>
            <Text style={styles.section}>Before</Text>
            {past.map((p) => (
              <Pressable
                key={p.id}
                onPress={p.login ? () => setShowing(p.id) : undefined}
                accessibilityRole={p.login ? 'button' : undefined}
                style={({ pressed }) => [styles.pastRow, pressed && { opacity: 0.85 }]}>
                <View style={styles.pastIcon}>
                  <Wifi size={15} color={color.inkDim} strokeWidth={2.4} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pastTitle}>{p.label}</Text>
                  {/* Says plainly that the code is dead rather than leaving a
                      spent pass looking like one you could still use. */}
                  <Text style={styles.pastMeta}>
                    {new Date(p.startedAt).toLocaleDateString('en-NG', {
                      day: 'numeric',
                      month: 'short',
                    })}
                    {p.login ? (loginLive(p) ? ' · code live' : ' · code expired') : ''}
                  </Text>
                </View>
                <Text style={styles.pastCost}>{naira(p.paid)}</Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      <WifiPaySheet
        plan={buying?.plan ?? null}
        endsAt={buying?.endsAt ?? null}
        balance={balance}
        open={buying !== null}
        onClose={() => setBuying(null)}
        busy={busy}
        onPay={(m) => buying && pay(buying.plan, m)}
      />
      <WifiLoginSheet pass={shown} open={shown !== null} onClose={() => setShowing(null)} />
    </View>
  );
}

function Running({ pass: p, onShowCode }: { pass: Pass; onShowCode: () => void }) {
  // A minute is the finest useful grain. A second hand would promise a
  // precision the router is not keeping.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const used = fractionUsed(p);
  const ends = new Date(p.expiresAt);

  return (
    <View style={styles.hero}>
      <Image
        source={verticalIcon('wifi')}
        style={styles.object}
        contentFit="contain"
        accessibilityElementsHidden
        importantForAccessibility="no"
        alt=""
      />
      <Text style={styles.heroLabel}>WI-FI RUNNING</Text>
      <Text style={styles.heroValue}>{timeLeft(p)}</Text>
      <Text style={styles.heroMeta}>
        left on your {p.label} pass
      </Text>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(2, (1 - used) * 100)}%` }]} />
      </View>

      <Text style={styles.heroBody}>
        Runs out{' '}
        {ends.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' })} at{' '}
        {ends.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}.
      </Text>

      {/* The code is the reason someone opens this screen twice. It gets a
          real button rather than a tappable card, because a card that happens
          to be pressable is a card nobody presses.
          Hidden, not disabled, on a pass that predates logins: a button that
          opens nothing is worse than no button. */}
      {p.login && (
      <Pressable
        onPress={onShowCode}
        accessibilityRole="button"
        accessibilityLabel="Show your Wi-Fi login"
        style={({ pressed }) => [styles.codeBtn, pressed && { opacity: 0.86 }]}>
        <KeyRound size={15} color={color.brand} strokeWidth={2.6} />
        <Text style={styles.codeBtnText}>Show my login</Text>
      </Pressable>
      )}
    </View>
  );
}

function Pitch() {
  return (
    <View style={styles.pitch}>
      <Image
        source={verticalIcon('wifi')}
        style={styles.pitchObject}
        contentFit="contain"
        accessibilityElementsHidden
        importantForAccessibility="no"
        alt=""
      />
      <Text style={styles.pitchTitle}>Get online at the shop</Text>
      <Text style={styles.pitchBody}>
        Buy an hour while you shop, or a month that keeps working every time you come in.
      </Text>
    </View>
  );
}

function PlanRow({
  plan: p,
  affordable,
  onBuy,
}: {
  plan: Plan;
  affordable: boolean;
  onBuy: () => void;
}) {
  return (
    <Pressable
      onPress={onBuy}
      accessibilityRole="button"
      accessibilityLabel={`${p.label} of Wi-Fi, ${naira(p.price)}. ${p.blurb}.`}
      style={({ pressed }) => [styles.plan, p.best && styles.planBest, pressed && { opacity: 0.88 }]}>
      <View style={{ flex: 1 }}>
        <View style={styles.planTop}>
          <Text style={styles.planLabel}>{p.label}</Text>
          {p.best && (
            <View style={styles.bestChip}>
              <Text style={styles.bestText}>BEST VALUE</Text>
            </View>
          )}
        </View>
        <Text style={styles.planBlurb}>{p.blurb}</Text>
      </View>

      <View style={styles.planBuy}>
        <Text style={styles.planPrice}>{naira(p.price)}</Text>
        {!affordable && <Text style={styles.planShort}>Top up</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },

  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  barTitle: { ...type.h1, color: color.ink },

  body: { paddingHorizontal: space.lg, paddingTop: space.sm },

  hero: {
    backgroundColor: color.brand,
    borderRadius: 4,
    padding: space.xl,
    overflow: 'hidden',
    ...shadow.lift,
  },
  object: { position: 'absolute', right: -10, top: -8, width: 112, height: 112 },
  heroLabel: { ...type.label, color: 'rgba(255,255,255,0.72)' },
  heroValue: {
    fontFamily: font.extrabold,
    fontSize: 36,
    color: '#fff',
    letterSpacing: -1.4,
    marginTop: 6,
    ...numeric,
  },
  heroMeta: { fontFamily: font.semibold, fontSize: 13, color: 'rgba(255,255,255,0.92)' },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.26)',
    overflow: 'hidden',
    marginTop: space.lg,
  },
  fill: { height: '100%', borderRadius: 4, backgroundColor: '#fff' },
  heroBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.92)',
    marginTop: space.md,
    maxWidth: '82%',
    lineHeight: 18,
  },

  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    height: 44,
    marginTop: space.lg,
  },
  codeBtnText: { fontFamily: font.extrabold, fontSize: 13, color: color.brand, letterSpacing: -0.2 },

  pitch: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    overflow: 'hidden',
    ...shadow.card,
  },
  pitchObject: { position: 'absolute', right: -8, top: -6, width: 100, height: 100 },
  pitchTitle: { ...type.h1, color: color.ink, maxWidth: '72%' },
  pitchBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 4,
    maxWidth: '76%',
    lineHeight: 19,
  },

  section: { ...type.h2, color: color.ink, marginTop: space.xl, marginBottom: space.md },

  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.sm,
    ...shadow.card,
  },
  planBest: { borderColor: color.brand, borderWidth: 1.5 },
  planTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  planLabel: { fontFamily: font.extrabold, fontSize: 16, color: color.ink },
  bestChip: {
    backgroundColor: color.brandWash,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  bestText: { fontFamily: font.extrabold, fontSize: 9, color: color.brand, letterSpacing: 0.4 },
  planBlurb: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 2 },
  planBuy: { alignItems: 'flex-end' },
  planPrice: { fontFamily: font.extrabold, fontSize: 16, color: color.ink, ...numeric },
  planShort: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: 2 },

  where: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.md,
    paddingHorizontal: space.xs,
  },
  whereText: { flex: 1, fontFamily: font.semibold, fontSize: 12, color: color.inkDim, lineHeight: 17 },

  note: {
    flexDirection: 'row',
    gap: space.sm,
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    padding: space.md,
    marginTop: space.md,
  },
  noteText: { flex: 1, fontFamily: font.medium, fontSize: 12, color: color.inkDim, lineHeight: 17 },

  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    marginBottom: space.sm,
    ...shadow.card,
  },
  pastIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastTitle: { fontFamily: font.bold, fontSize: 14, color: color.ink },
  pastMeta: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },
  pastCost: { fontFamily: font.extrabold, fontSize: 14, color: color.ink, ...numeric },
});
