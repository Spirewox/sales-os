import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  MessageCircle,
  Users,
} from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PayBlock } from '@/components/pay-block';
import { Sheet } from '@/components/sheet';
import { toast } from '@/components/toast';
import { type FudEvent, upcomingEvents, whatsappLink } from '@/lib/catalog';
import { type PayMethod, settle } from '@/lib/pay';
import { balanceOf, serverWalletSnapshot, subscribeWallet, walletSnapshot } from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Events.
 *
 * Evenings the business runs in Ikeja — Jollof Friday, Suya & Small Chops
 * Night — with a venue, a start time, a ticket price and fifty seats.
 *
 * This screen exists because the launcher's Events tile opened What's on,
 * which lists animal shares and sales. The one thing in the app called
 * "Events" showed you meat, and the real events sat in the catalogue
 * unreferenced by anything.
 *
 * ──────────────────────────────────────────────────────────────────────
 * A SEAT IS NOT BOOKED BY THIS APP. `seatsLeft` is a number in the seed
 * data that nothing decrements, so this device cannot know whether the last
 * seat went an hour ago. Paying holds the money against the request; a
 * person confirms it, exactly as with an animal share. The copy says so,
 * and must keep saying so until a server owns the seat count.
 * ──────────────────────────────────────────────────────────────────────
 */
export default function EventsScreen() {
  const insets = useSafeAreaInsets();
  const ledger = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);
  const balance = balanceOf(ledger);
  const events = useMemo(() => upcomingEvents(), []);
  // Held by id: the list is rebuilt on every render of this screen, and a
  // captured event object would go stale behind an open sheet.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = useMemo(() => events.find((e) => e.id === openId) ?? null, [events, openId]);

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
        <Text style={styles.barTitle}>Events</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xxl }]}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>
          Food nights at the Ikeja shop. A ticket covers the food and the drinks on the night —
          these are not animal shares, and nothing is collected afterwards.
        </Text>

        {events.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing booked in</Text>
            <Text style={styles.emptyBody}>
              The next Jollof Friday or Suya Night will show here once a date is set.
            </Text>
          </View>
        ) : (
          events.map((e) => (
            <EventCard key={e.id} event={e} onOpen={() => setOpenId(e.id)} />
          ))
        )}
      </ScrollView>

      <EventSheet event={open} balance={balance} onClose={() => setOpenId(null)} />
    </View>
  );
}

/**
 * The summary card.
 *
 * Name, when, what a seat costs and how many are left — the four things that
 * decide whether to look further. The venue, the full description and the
 * seat stepper are a tap behind it, because a list of four events each
 * carrying a booking form is a list nobody can scan.
 */
function EventCard({ event: e, onOpen }: { event: FudEvent; onOpen: () => void }) {
  const when = new Date(e.date);
  const gone = e.seatsLeft <= 0;
  const scarce = !gone && e.seatsLeft / e.seats <= 0.2;

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${e.name}, ${when.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })}, ${naira(e.price)} a seat`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}>
      <View style={styles.head}>
        <Text style={styles.emoji}>{e.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{e.name}</Text>
          <Text style={styles.tagline} numberOfLines={1}>
            {e.tagline}
          </Text>
        </View>
        <ChevronRight size={18} color={color.inkFaint} strokeWidth={2.6} />
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.summaryWhen}>
          {when.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' })}
          {' · '}
          {e.startTime}
        </Text>
        <Text style={styles.summaryPrice}>{naira(e.price)}</Text>
      </View>

      <View style={styles.chips}>
        <View style={[styles.chip, gone && { backgroundColor: color.clayWash }]}>
          <Text style={[styles.chipText, (gone || scarce) && { color: color.clay }]}>
            {gone ? 'Fully booked' : `${e.seatsLeft} of ${e.seats} seats left`}
          </Text>
        </View>
        {e.dateUnconfirmed && (
          <View style={[styles.chip, { backgroundColor: color.amberWash }]}>
            <Text style={[styles.chipText, { color: color.warn }]}>date to confirm</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

/** Everything about one evening, and the only place a seat is committed to. */
function EventSheet({
  event: e,
  balance,
  onClose,
}: {
  event: FudEvent | null;
  balance: number;
  onClose: () => void;
}) {
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  if (!e) return null;
  const due = e.price * seats;
  const when = new Date(e.date);
  // Under a fifth left is worth saying out loud; a precise count on every
  // card turns the whole screen into a countdown.
  const scarce = e.seatsLeft > 0 && e.seatsLeft / e.seats <= 0.2;
  const gone = e.seatsLeft <= 0;

  const ask = async () => {
    const body = [
      `Hi FudFarmer, I'd like ${seats} ${seats === 1 ? 'seat' : 'seats'} for ${e.name}.`,
      '',
      `${when.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })}, ${e.startTime}`,
      `That is ${naira(due)}.`,
    ].join('\n');
    const url = whatsappLink(body);
    if (await Linking.canOpenURL(url)) await Linking.openURL(url);
    else toast('WhatsApp is not installed on this phone.', 'error');
  };

  const payFor = async (method: PayMethod) => {
    setBusy(true);
    const out = await settle(
      due,
      `${e.name} · ${seats} ${seats === 1 ? 'seat' : 'seats'}`,
      method
    );
    setBusy(false);
    if (!out.ok) {
      if (!('cancelled' in out)) toast(out.reason, 'error');
      return;
    }
    toast(`Paid ${naira(due)}. We will confirm your ${seats === 1 ? 'seat' : 'seats'}.`);
  };

  return (
    <Sheet open onClose={onClose} tall>
      <View style={styles.head}>
        <Text style={styles.emoji}>{e.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{e.name}</Text>
          <Text style={styles.tagline}>{e.tagline}</Text>
        </View>
      </View>

      <View style={styles.facts}>
        <Fact
          icon={CalendarDays}
          text={when.toLocaleDateString('en-NG', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
          // The site gave a day and no year for one of these, so the date is
          // a reading rather than a fact. Saying so beats quietly being wrong.
          note={e.dateUnconfirmed ? 'date to confirm' : undefined}
        />
        <Fact icon={Clock} text={e.endTime ? `${e.startTime} – ${e.endTime}` : e.startTime} />
        <Fact icon={MapPin} text={`${e.venue}, ${e.city}`} />
        <Fact
          icon={Users}
          text={
            gone
              ? 'Fully booked'
              : `${e.seatsLeft} of ${e.seats} seats left`
          }
          tone={gone ? color.clay : scarce ? color.clay : undefined}
        />
      </View>

      <View style={styles.priceRow}>
        <View>
          <Text style={styles.priceLabel}>A SEAT COSTS</Text>
          <Text style={styles.price}>{naira(e.price)}</Text>
        </View>

        {!gone && (
          <View style={styles.stepper}>
            <Pressable
              onPress={() => setSeats((n) => Math.max(1, n - 1))}
              hitSlop={12}
              accessibilityLabel="One fewer seat">
              <Text style={styles.stepGlyph}>−</Text>
            </Pressable>
            <Text style={styles.seats}>{seats}</Text>
            <Pressable
              onPress={() => setSeats((n) => Math.min(Math.max(1, e.seatsLeft), n + 1))}
              hitSlop={12}
              accessibilityLabel="One more seat">
              <Text style={styles.stepGlyph}>+</Text>
            </Pressable>
          </View>
        )}
      </View>

      {gone ? (
        <View style={[styles.primary, styles.primaryOff]}>
          <Text style={[styles.primaryText, { color: color.inkDim }]}>Fully booked</Text>
        </View>
      ) : (
        <>
          <PayBlock
            amount={due}
            balance={balance}
            busy={busy}
            verb="Hold"
            onPay={payFor}
            note="Paying holds the money against your seat rather than booking it outright. Our team confirms it, and if the night has filled the money returns to your wallet."
          />

          <Pressable
            onPress={ask}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.9 }]}>
            <MessageCircle size={16} color={color.brand} strokeWidth={2.5} />
            <Text style={styles.secondaryText}>Ask on WhatsApp instead</Text>
          </Pressable>


        </>
      )}
    </Sheet>
  );
}

function Fact({
  icon: Icon,
  text,
  note,
  tone,
}: {
  icon: typeof Clock;
  text: string;
  note?: string;
  tone?: string;
}) {
  return (
    <View style={styles.fact}>
      <Icon size={14} color={tone ?? color.inkDim} strokeWidth={2.4} />
      <Text style={[styles.factText, !!tone && { color: tone }]} numberOfLines={2}>
        {text}
      </Text>
      {!!note && <Text style={styles.factNote}>{note}</Text>}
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

  body: { paddingHorizontal: space.lg, paddingTop: space.sm },
  intro: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    lineHeight: 19,
    marginBottom: space.lg,
  },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.md,
    ...shadow.card,
  },
  head: { flexDirection: 'row', gap: space.md },
  emoji: { fontSize: 38 },
  name: { ...type.h2, color: color.ink },
  tagline: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 2,
    lineHeight: 18,
  },

  summaryRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space.md,
  },
  summaryWhen: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  summaryPrice: {
    fontFamily: font.extrabold,
    fontSize: 17,
    color: color.ink,
    letterSpacing: -0.4,
    ...numeric,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  chip: {
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { fontFamily: font.bold, fontSize: 11, color: color.inkDim },

  facts: { gap: 7, marginTop: space.lg },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  factText: { flex: 1, fontFamily: font.semibold, fontSize: 12, color: color.inkDim },
  factNote: { fontFamily: font.bold, fontSize: 10, color: color.warn },

  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  priceLabel: { ...type.label, color: color.inkFaint },
  price: {
    fontFamily: font.extrabold,
    fontSize: 20,
    color: color.ink,
    letterSpacing: -0.5,
    marginTop: 2,
    ...numeric,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    height: 44,
  },
  stepGlyph: { fontFamily: font.extrabold, fontSize: 18, color: color.ink },
  seats: {
    fontFamily: font.extrabold,
    fontSize: 15,
    color: color.ink,
    minWidth: 18,
    textAlign: 'center',
    ...numeric,
  },

  primary: {
    marginTop: space.lg,
    height: 50,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryOff: { backgroundColor: color.surface2 },
  primaryText: { fontFamily: font.extrabold, fontSize: 14, color: '#fff' },
  secondary: {
    marginTop: space.sm,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: color.brandWash,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  secondaryText: { fontFamily: font.extrabold, fontSize: 13, color: color.brand },
  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: space.md,
  },

  empty: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    alignItems: 'center',
    ...shadow.card,
  },
  emptyTitle: { ...type.h2, color: color.ink },
  emptyBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 4,
  },
});
