import { Image } from 'expo-image';
import { router } from 'expo-router';
import {
  BatteryCharging,
  CheckCircle2,
  ChevronLeft,
  Clock,
  MapPin,
  TriangleAlert,
} from 'lucide-react-native';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toast } from '@/components/toast';
import {
  activeRental,
  type Cabinet,
  cabinets,
  canRent,
  costOf,
  elapsed,
  type Rental,
  rentalsSnapshot,
  returnPoints,
  serverRentalsSnapshot,
  simulateReturn,
  startRental,
  subscribeRentals,
  TARIFF,
} from '@/lib/charge';
import { STORE_OF } from '@/lib/catalog';
import { serverStoreSnapshot, storeSnapshot, subscribeStore } from '@/lib/prefs';
import { verticalIcon } from '@/lib/product-images';
import { balanceOf, serverWalletSnapshot, subscribeWallet, walletSnapshot } from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Borrow a power bank.
 *
 * The thing this screen is really for is the hour AFTER someone leaves the
 * shop: a unit is out, a meter is running, and it has to come back. That is
 * the strongest reason anyone has to open this app on a day they are not
 * buying food, so the running rental is the screen — availability and pricing
 * only matter until you have one.
 *
 * Nothing here ends a rental. The customer ends it by pushing the unit into
 * any slot; the app watches and says so while it waits. There is deliberately
 * no button that claims otherwise.
 */
export default function ChargeScreen() {
  const insets = useSafeAreaInsets();
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const ledger = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);
  const rentals = useSyncExternalStore(subscribeRentals, rentalsSnapshot, serverRentalsSnapshot);

  const store = STORE_OF[storeId];
  const here = useMemo(() => cabinets(storeId), [storeId]);
  const live = activeRental(rentals);
  const balance = balanceOf(ledger);
  const eligible = canRent(balance, rentals);
  const past = rentals.filter((r) => r.state === 'returned').slice(0, 3);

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
        <View style={{ flex: 1 }}>
          <Text style={styles.barTitle}>Charge</Text>
          {!live && !!store && <Text style={styles.barSub}>At {store.name}</Text>}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xxl }]}
        showsVerticalScrollIndicator={false}>
        {live ? <LiveRental rental={live} /> : <Borrow here={here} eligible={eligible} />}

        {past.length > 0 && (
          <>
            <Text style={styles.section}>Before</Text>
            {past.map((r) => (
              <View key={r.id} style={styles.pastRow}>
                <View style={styles.pastIcon}>
                  <CheckCircle2 size={16} color={color.brand} strokeWidth={2.4} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pastTitle}>{r.cabinetCode}</Text>
                  <Text style={styles.pastMeta}>
                    {new Date(r.startedAt).toLocaleDateString('en-NG', {
                      day: 'numeric',
                      month: 'short',
                    })}{' '}
                    · {elapsed(r.startedAt, new Date(r.endedAt ?? r.startedAt).getTime())}
                  </Text>
                </View>
                <Text style={styles.pastCost}>{naira(r.charged ?? 0)}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/* ─────────── a unit is out ─────────── */

function LiveRental({ rental: r }: { rental: Rental }) {
  // The meter is the point of this screen, so it has to actually move.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const points = useMemo(() => returnPoints(), []);

  if (r.state === 'ejecting') {
    return (
      <View style={styles.hero}>
        <Image
          source={verticalIcon('charge')}
          style={styles.object}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
          alt=""
        />
        <Text style={styles.heroLabel}>OPENING THE CABINET</Text>
        <Text style={styles.heroValue}>Wait at {r.cabinetCode}</Text>
        <Text style={styles.heroBody}>
          A unit is being released. Take it when the slot opens — nothing is charged until you
          have it.
        </Text>
      </View>
    );
  }

  const cost = costOf(r.startedAt);
  const capped = cost >= TARIFF.dailyCap;

  return (
    <>
      <View style={styles.hero}>
        <Image
          source={verticalIcon('charge')}
          style={styles.object}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
          alt=""
        />
        <Text style={styles.heroLabel}>YOU HAVE ONE OUT</Text>
        <Text style={styles.heroValue}>{naira(cost)}</Text>
        <View style={styles.heroRow}>
          <Clock size={13} color="#fff" strokeWidth={2.6} />
          <Text style={styles.heroMeta}>
            {elapsed(r.startedAt)} · from {r.cabinetCode}
            {r.slot ? `, slot ${r.slot}` : ''}
          </Text>
        </View>
        <Text style={styles.heroBody}>
          {capped
            ? `That is the most you will pay today. It stays ${naira(TARIFF.dailyCap)} until the unit is back.`
            : `${naira(TARIFF.perHour)} an hour, never more than ${naira(TARIFF.dailyCap)} in a day.`}
        </Text>
      </View>

      {/* No "end rental" button, on purpose — see lib/charge.ts. The cabinet
          is what ends it, so the screen's job is to say where one is. */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Push it into any free slot</Text>
        <Text style={styles.cardBody}>
          The cabinet ends the rental itself, and this screen updates when it does. You do not
          have to tell us.
        </Text>
        {points.map((c) => (
          <View key={c.id} style={styles.point}>
            <MapPin size={14} color={color.brand} strokeWidth={2.5} />
            <Text style={styles.pointText}>
              <Text style={styles.pointStore}>{STORE_OF[c.storeId]?.name ?? c.storeId}</Text> ·{' '}
              {c.where} · {c.refundable} free {c.refundable === 1 ? 'slot' : 'slots'}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.note}>
        <TriangleAlert size={14} color={color.warn} strokeWidth={2.5} />
        <Text style={styles.noteText}>
          {naira(TARIFF.dailyCap)} of your wallet is held while the unit is out. If it never
          comes back we charge {naira(TARIFF.lossFee)}.
        </Text>
      </View>

      {/* DEMO ONLY — stands in for the vendor's signed return callback, which
          needs a server. Marked rather than hidden so nobody mistakes it for
          a real control, and it goes when the callback lands. */}
      <Pressable
        onPress={() => {
          simulateReturn(r.id);
          toast('Returned. Thanks.');
        }}
        accessibilityRole="button"
        style={({ pressed }) => [styles.demo, pressed && { opacity: 0.85 }]}>
        <Text style={styles.demoLabel}>DEMO</Text>
        <Text style={styles.demoText}>Pretend the cabinet took it back</Text>
      </Pressable>
    </>
  );
}

/* ─────────── nothing out yet ─────────── */

function Borrow({
  here,
  eligible,
}: {
  here: Cabinet[];
  eligible: ReturnType<typeof canRent>;
}) {
  const open = here.filter((c) => c.online);
  const withUnits = open.filter((c) => c.loanable > 0);

  return (
    <>
      <View style={styles.pitch}>
        <Image
          source={verticalIcon('charge')}
          style={styles.pitchObject}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
          alt=""
        />
        <Text style={styles.pitchTitle}>Take one with you</Text>
        <Text style={styles.pitchBody}>
          Borrow a power bank from the shop and drop it at any FudFarmer when you are done.
        </Text>
        <View style={styles.rate}>
          <Text style={styles.rateValue}>{naira(TARIFF.perHour)}</Text>
          <Text style={styles.rateUnit}>an hour</Text>
          <View style={styles.rateDivider} />
          <Text style={styles.rateValue}>{naira(TARIFF.dailyCap)}</Text>
          <Text style={styles.rateUnit}>a day, at most</Text>
        </View>
      </View>

      {here.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No cabinet here yet</Text>
          <Text style={styles.cardBody}>
            This shop does not have one. Change where you collect to see another.
          </Text>
        </View>
      ) : (
        here.map((c) => (
          <CabinetRow key={c.id} cabinet={c} eligible={eligible} />
        ))
      )}

      {withUnits.length > 0 && eligible.ok === false && eligible.reason === 'balance' && (
        <View style={styles.note}>
          <TriangleAlert size={14} color={color.warn} strokeWidth={2.5} />
          <Text style={styles.noteText}>
            We hold {naira(TARIFF.dailyCap)} of your wallet while a unit is out, so you need that
            much in it first. You are {naira(eligible.shortBy)} short.
          </Text>
        </View>
      )}
    </>
  );
}

function CabinetRow({
  cabinet: c,
  eligible,
}: {
  cabinet: Cabinet;
  eligible: ReturnType<typeof canRent>;
}) {
  const unavailable = !c.online || c.loanable <= 0;
  const blocked = unavailable || !eligible.ok;

  const take = () => {
    const r = startRental(c.id);
    if (!r) toast('That cabinet just went out of reach. Try again.', 'error');
  };

  return (
    <View style={styles.card}>
      <View style={styles.cabHead}>
        <View style={[styles.cabIcon, unavailable && { backgroundColor: color.surface2 }]}>
          <BatteryCharging
            size={18}
            color={unavailable ? color.inkFaint : color.brand}
            strokeWidth={2.4}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cabCode}>{c.code}</Text>
          <Text style={styles.cabWhere}>{c.where}</Text>
        </View>
      </View>

      <Text style={[styles.cabCount, unavailable && { color: color.inkFaint }]}>
        {!c.online
          ? 'Offline — we cannot reach this one'
          : c.loanable > 0
            ? `${c.loanable} ready to take · ${c.refundable} free ${c.refundable === 1 ? 'slot' : 'slots'}`
            : `All out · ${c.refundable} free ${c.refundable === 1 ? 'slot' : 'slots'} to return to`}
      </Text>

      <Pressable
        onPress={take}
        disabled={blocked}
        accessibilityRole="button"
        accessibilityState={{ disabled: blocked }}
        style={({ pressed }) => [styles.cta, blocked && styles.ctaOff, pressed && { opacity: 0.9 }]}>
        <Text style={[styles.ctaText, blocked && { color: color.inkDim }]}>
          {!c.online
            ? 'Unavailable'
            : c.loanable <= 0
              ? 'None left here'
              : !eligible.ok && eligible.reason === 'already-out'
                ? 'You already have one'
                : !eligible.ok
                  ? 'Top up to borrow'
                  : 'Borrow one'}
        </Text>
      </Pressable>
    </View>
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
  barSub: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim },

  body: { paddingHorizontal: space.lg, paddingTop: space.sm },

  /* a unit is out */
  hero: {
    backgroundColor: color.brand,
    borderRadius: 26,
    padding: space.xl,
    overflow: 'hidden',
    marginBottom: space.md,
    ...shadow.lift,
  },
  object: { position: 'absolute', right: -12, top: -6, width: 112, height: 112 },
  heroLabel: { ...type.label, color: 'rgba(255,255,255,0.72)' },
  heroValue: {
    fontFamily: font.extrabold,
    fontSize: 34,
    color: '#fff',
    letterSpacing: -1.3,
    marginTop: 6,
    ...numeric,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  heroMeta: { fontFamily: font.semibold, fontSize: 13, color: '#fff', ...numeric },
  heroBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.92)',
    marginTop: space.md,
    maxWidth: '82%',
    lineHeight: 18,
  },

  /* nothing out */
  pitch: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    marginBottom: space.md,
    overflow: 'hidden',
    ...shadow.card,
  },
  pitchObject: { position: 'absolute', right: -10, top: -8, width: 104, height: 104 },
  pitchTitle: { ...type.h1, color: color.ink, maxWidth: '72%' },
  pitchBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 4,
    maxWidth: '78%',
    lineHeight: 19,
  },
  rate: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: space.lg },
  rateValue: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, ...numeric },
  rateUnit: { fontFamily: font.semibold, fontSize: 12, color: color.inkDim },
  rateDivider: { width: 1, height: 16, backgroundColor: color.line, marginHorizontal: space.sm },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.md,
    ...shadow.card,
  },
  cardTitle: { ...type.h2, color: color.ink },
  cardBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 4,
    lineHeight: 19,
  },

  cabHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  cabIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cabCode: { fontFamily: font.extrabold, fontSize: 15, color: color.ink, ...numeric },
  cabWhere: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 1 },
  cabCount: { fontFamily: font.bold, fontSize: 13, color: color.inkDim, marginTop: space.md, ...numeric },

  cta: {
    marginTop: space.md,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaOff: { backgroundColor: color.surface2 },
  ctaText: { fontFamily: font.extrabold, fontSize: 14, color: '#fff' },

  point: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md },
  pointText: { flex: 1, fontFamily: font.medium, fontSize: 13, color: color.inkDim, lineHeight: 18 },
  pointStore: { fontFamily: font.extrabold, color: color.ink },

  note: {
    flexDirection: 'row',
    gap: space.sm,
    backgroundColor: color.amberWash,
    borderRadius: radius.tile,
    padding: space.md,
    marginBottom: space.md,
  },
  noteText: { flex: 1, fontFamily: font.semibold, fontSize: 12, color: color.inkDim, lineHeight: 17 },

  demo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: color.inkFaint,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 8,
  },
  demoLabel: { ...type.label, color: color.clay },
  demoText: { fontFamily: font.semibold, fontSize: 12, color: color.inkDim },

  section: { ...type.h2, color: color.ink, marginTop: space.lg, marginBottom: space.md },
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
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastTitle: { fontFamily: font.bold, fontSize: 14, color: color.ink, ...numeric },
  pastMeta: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },
  pastCost: { fontFamily: font.extrabold, fontSize: 14, color: color.ink, ...numeric },
});
