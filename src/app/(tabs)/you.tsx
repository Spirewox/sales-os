import { router } from 'expo-router';
import {
  ChevronRight,
  LogOut,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Star,
} from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddressRow } from '@/components/address-row';
import { AddressSheet } from '@/components/address-sheet';
import { useBottomRoom } from '@/components/cart-bar';
import { SupportSheet } from '@/components/support-sheet';
import { TierRow } from '@/components/tier-row';
import {
  type Address,
  addressesSnapshot,
  defaultAddressId,
  serverAddressesSnapshot,
  setDefaultAddress,
  subscribeAddresses,
} from '@/lib/addresses';
import {
  clearSession,
  serverSessionSnapshot,
  sessionSnapshot,
  subscribeSession,
} from '@/lib/auth';
import { STORES, STORE_OF } from '@/lib/catalog';
import { formatPhone, profileFor } from '@/lib/crm';
import { serverStoreSnapshot, setStore, storeSnapshot, subscribeStore } from '@/lib/prefs';
import {
  openCount,
  serverSupportSnapshot,
  type SupportMessage,
  supportSnapshot,
  subscribeSupport,
} from '@/lib/support';
import { color, font, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Your account.
 *
 * Five things belong here and nothing else: who we think you are, where you
 * collect, where we deliver to, how you reach us, and the way out.
 * Everything that is about money lives on the Wallet tab and everything
 * about status lives on Rewards — putting a balance here too would give the
 * app two places to disagree with itself.
 *
 * The two place-related sections are deliberately next to each other and
 * deliberately NOT merged. A shop is one of four fixed locations the
 * business runs; an address is somewhere the customer lives. They are
 * different kinds of thing with different questions attached, and a single
 * "Locations" section would make somebody read both lists to find either.
 */
export default function YouScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const addresses = useSyncExternalStore(
    subscribeAddresses,
    addressesSnapshot,
    serverAddressesSnapshot
  );
  /** null when closed, an Address when editing, 'new' when writing one. */
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  // Read through the same subscription as the list, so marking a different
  // address as the default repaints the ticks without an effect.
  const defaultId = addresses.length ? defaultAddressId() : null;
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const messages = useSyncExternalStore(
    subscribeSupport,
    supportSnapshot,
    serverSupportSnapshot
  );
  const [writing, setWriting] = useState(false);
  const room = useBottomRoom();
  const [pickingStore, setPickingStore] = useState(false);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const store = STORE_OF[storeId];
  const open = openCount(messages);

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{
          paddingTop: insets.top + space.lg,
          paddingBottom: room,
          paddingHorizontal: space.lg,
        }}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>You</Text>

        {!!profile && (
          <View style={styles.card}>
            <Text style={styles.name}>{profile.name}</Text>
            <View style={styles.phoneRow}>
              <Phone size={13} color={color.inkDim} strokeWidth={2.4} />
              <Text style={styles.meta}>{formatPhone(profile.phone)}</Text>
            </View>

            <View style={{ marginTop: space.md }}>
              <TierRow tier={profile.tier} onPress={() => router.push('/rewards')} />
            </View>
          </View>
        )}

        <Text style={styles.section}>Where you collect</Text>
        {/* Expanded in place rather than behind a modal: there are four shops
            and the whole list fits, so a sheet would be two taps to do what
            one does. */}
        <Pressable
          onPress={() => setPickingStore((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: pickingStore }}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
          <View style={styles.rowIcon}>
            <MapPin size={17} color={color.brand} strokeWidth={2.3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{store?.name ?? 'Pick a shop'}</Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {store ? `${store.area}, ${store.city}` : 'Choose where to collect your orders'}
            </Text>
          </View>
          <Text style={styles.change}>{pickingStore ? 'Done' : 'Change'}</Text>
        </Pressable>

        {pickingStore &&
          STORES.map((s) => {
            const on = s.id === storeId;
            return (
              <Pressable
                key={s.id}
                onPress={() => {
                  setStore(s.id);
                  setPickingStore(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [
                  styles.storeOption,
                  on && styles.storeOptionOn,
                  pressed && { opacity: 0.85 },
                ]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.storeName, on && { color: color.brand }]}>{s.name}</Text>
                  <Text style={styles.storeWhere}>{s.landmark}</Text>
                </View>
                {on && <View style={styles.dot} />}
              </Pressable>
            );
          })}

        {/* The heading's own top margin lives on the ROW, not on the text
            inside it. Left on the text, it pushed the heading down past the
            Add button it is supposed to sit level with. */}
        <View style={styles.sectionRow}>
          <Text style={[styles.section, { marginTop: 0, marginBottom: 0 }]}>
            Delivery addresses
          </Text>
          <Pressable
            onPress={() => setEditing('new')}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Add an address"
            style={styles.add}>
            <Plus size={14} color={color.brand} strokeWidth={2.8} />
            <Text style={styles.addText}>Add</Text>
          </Pressable>
        </View>

        {addresses.length === 0 ? (
          /* Empty states earn their space or they are furniture. This one
             says what the thing is for, because somebody who has only ever
             collected from a shop has no reason to know the app can bring
             it instead. */
          <Pressable
            onPress={() => setEditing('new')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.emptyAddr, pressed && { opacity: 0.85 }]}>
            <Text style={styles.emptyAddrTitle}>No addresses saved</Text>
            <Text style={styles.emptyAddrBody}>
              Save one and you can have an order brought to you instead of collecting it.
            </Text>
          </Pressable>
        ) : (
          addresses.map((a) => (
            <View key={a.id} style={{ marginBottom: 6 }}>
              <AddressRow
                address={a}
                /* The default marker only means something when there is
                   more than one address to be the default of. */
                selected={addresses.length > 1 && a.id === defaultId}
                onPress={() => setDefaultAddress(a.id)}
                onEdit={() => setEditing(a)}
              />
            </View>
          ))
        )}
        {addresses.length > 1 && (
          <View style={styles.defaultNote}>
            <Star size={12} color={color.inkFaint} strokeWidth={2.6} />
            <Text style={styles.defaultNoteText}>
              Tap one to make it the address checkout starts on.
            </Text>
          </View>
        )}

        <Text style={styles.section}>Messages</Text>
        <Pressable
          onPress={() => setWriting(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
          <View style={styles.rowIcon}>
            <MessageSquare size={17} color={color.brand} strokeWidth={2.3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Tell us something</Text>
            <Text style={styles.rowSub}>A problem, a question, or something good</Text>
          </View>
          <ChevronRight size={17} color={color.inkFaint} strokeWidth={2.6} />
        </Pressable>

        {messages.length > 0 && (
          <>
            {open > 0 && (
              <Text style={styles.openNote}>
                {open} {open === 1 ? 'message is' : 'messages are'} still with the team.
              </Text>
            )}
            {messages.map((m) => (
              <MessageRow key={m.id} message={m} />
            ))}
          </>
        )}

        <Pressable
          onPress={clearSession}
          accessibilityRole="button"
          style={({ pressed }) => [styles.signOut, pressed && { opacity: 0.85 }]}>
          <LogOut size={17} color={color.danger} strokeWidth={2.3} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>

        <Text style={styles.fine}>
          Signing out does not close your account. Your orders, wallet and level stay exactly as
          they are.
        </Text>
      </ScrollView>

      <SupportSheet
        open={writing}
        onClose={() => setWriting(false)}
        onSent={() => setWriting(false)}
      />

      <AddressSheet
        open={editing !== null}
        editing={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

/**
 * One message and, when there is one, the reply.
 *
 * 'Sent' deliberately does not claim anyone has looked at it yet — see the
 * status vocabulary in lib/support.ts. Saying "received" when nobody has
 * opened it is the small lie that makes the next one not believed.
 */
function MessageRow({ message: m }: { message: SupportMessage }) {
  const date = new Date(m.createdAt).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
  });
  const tone =
    m.status === 'Resolved'
      ? { fg: color.brand, bg: color.brandWash }
      : m.status === 'Seen'
        ? { fg: color.warn, bg: color.amberWash }
        : { fg: color.inkDim, bg: color.surface2 };

  return (
    <View style={styles.message}>
      <View style={styles.messageTop}>
        <Text style={styles.messageTopic}>{m.topic}</Text>
        <View style={[styles.status, { backgroundColor: tone.bg }]}>
          <Text style={[styles.statusText, { color: tone.fg }]}>{m.status}</Text>
        </View>
      </View>
      <Text style={styles.messageBody}>{m.body}</Text>
      <Text style={styles.messageDate}>
        {m.kind} · {date}
      </Text>

      {!!m.reply && (
        <View style={styles.reply}>
          <Text style={styles.replyLabel}>FUDFARMER REPLIED</Text>
          <Text style={styles.replyBody}>{m.reply}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  title: { ...type.h1, color: color.ink },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginTop: space.lg,
    ...shadow.card,
  },
  name: { fontFamily: font.extrabold, fontSize: 24, color: color.ink, letterSpacing: -0.7 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  meta: { fontFamily: font.medium, fontSize: 13, color: color.inkDim },

  section: { ...type.h2, color: color.ink, marginTop: space.xl, marginBottom: space.md },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xl,
    marginBottom: space.md,
  },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addText: { fontFamily: font.bold, fontSize: 13, color: color.brand },
  emptyAddr: {
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    padding: space.lg,
  },
  emptyAddrTitle: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  emptyAddrBody: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    marginTop: 3,
    lineHeight: 16,
  },
  defaultNote: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: space.sm },
  defaultNoteText: { fontFamily: font.medium, fontSize: 11, color: color.inkFaint },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    ...shadow.card,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  rowSub: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 2 },
  change: { fontFamily: font.bold, fontSize: 13, color: color.brand },

  storeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    marginTop: space.sm,
    ...shadow.card,
  },
  storeOptionOn: { borderWidth: 2, borderColor: color.brand },
  storeName: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  storeWhere: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.brand },

  openNote: {
    fontFamily: font.bold,
    fontSize: 11,
    color: color.inkDim,
    marginTop: space.md,
    marginBottom: space.sm,
  },
  message: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginTop: space.sm,
    ...shadow.card,
  },
  messageTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: space.sm,
  },
  messageTopic: { flex: 1, fontFamily: font.bold, fontSize: 13, color: color.ink },
  status: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
  statusText: { fontFamily: font.extrabold, fontSize: 10, letterSpacing: 0.3 },
  messageBody: { fontFamily: font.medium, fontSize: 15, color: color.ink, lineHeight: 20 },
  messageDate: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 6 },
  reply: {
    marginTop: space.md,
    backgroundColor: color.brandWash,
    borderRadius: radius.tile,
    padding: space.md,
  },
  replyLabel: { ...type.label, color: color.brand, marginBottom: 4 },
  replyBody: { fontFamily: font.medium, fontSize: 13, color: color.ink, lineHeight: 19 },

  signOut: {
    marginTop: space.xxl,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: color.clayWash,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  signOutText: { fontFamily: font.extrabold, fontSize: 15, color: color.danger },
  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    lineHeight: 17,
    marginTop: space.md,
    paddingHorizontal: space.md,
  },
});
