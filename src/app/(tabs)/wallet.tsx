import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  ChevronRight,
  Clock,
  Landmark,
  Receipt,
} from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBottomRoom } from '@/components/cart-bar';
import { OrderSheet } from '@/components/order-sheet';
import { RewardsCard } from '@/components/rewards-card';
import { TransferSheet } from '@/components/transfer-sheet';
import { WalletCard } from '@/components/wallet-card';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { creditFor, profileFor } from '@/lib/crm';
import {
  pendingFor,
  repaymentsSnapshot,
  requestRepayment,
  serverRepaymentsSnapshot,
  subscribeRepayments,
} from '@/lib/payments';
import {
  allOrders,
  localOrdersSnapshot,
  orderForLedger,
  serverLocalOrdersSnapshot,
  subscribeOrders,
} from '@/lib/orders';
import { TIER_OF } from '@/lib/tiers';
import type { CreditSummary, CustomerOrder, Tier } from '@/lib/types';
import {
  balanceOf,
  type LedgerEntry,
  pendingOf,
  requestTopUp,
  serverWalletSnapshot,
  subscribeWallet,
  TOPUP_PRESETS,
  walletSnapshot,
} from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Money, in both directions.
 *
 * The wallet and the credit book are deliberately NOT combined. The wallet is
 * money FudFarmer holds for the customer; credit is money the customer owes
 * FudFarmer. A single blended figure would let someone misread their position
 * badly, and the accounts that carry both are the large B2B buyers, which is
 * exactly the trust you cannot afford to lose.
 *
 * They also look nothing alike on purpose: green and "you have" on one side,
 * clay and "you owe" on the other. Someone glancing at either screen should
 * know within a second which way the money runs.
 *
 * Customers with no credit account never see the switch at all.
 */
export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const [view, setView] = useState<'wallet' | 'credit'>('wallet');

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const credit = useMemo(() => (session ? creditFor(session.customerId) : []), [session]);

  const hasCredit = credit.length > 0;
  const owing = credit.reduce((a, r) => a + r.amountOwed, 0);

  return (
    <View style={styles.screen}>
      {hasCredit && (
        <View style={[styles.segWrap, { paddingTop: insets.top + 10 }]}>
          <View style={styles.seg}>
            <Seg label="Wallet" active={view === 'wallet'} onPress={() => setView('wallet')} />
            <Seg
              label={owing > 0 ? `Credit · ${naira(owing)}` : 'Credit'}
              active={view === 'credit'}
              onPress={() => setView('credit')}
            />
          </View>
        </View>
      )}

      {view === 'wallet' ? (
        <WalletView
          tier={profile?.tier}
          totalSpent={profile?.totalSpent ?? 0}
          totalOrders={profile?.totalOrders ?? 0}
          customerId={session?.customerId}
          topInset={hasCredit ? 0 : insets.top + 10}
        />
      ) : (
        <CreditView records={credit} />
      )}
    </View>
  );
}

function Seg({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.segBtn, active && styles.segBtnOn]}>
      <Text style={[styles.segText, active && { color: color.ink }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/* ─────────── wallet ─────────── */

function WalletView({
  tier,
  totalSpent,
  totalOrders,
  customerId,
  topInset,
}: {
  tier?: Tier;
  totalSpent: number;
  totalOrders: number;
  customerId?: string;
  topInset: number;
}) {
  const entries = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);
  const local = useSyncExternalStore(
    subscribeOrders,
    localOrdersSnapshot,
    serverLocalOrdersSnapshot
  );
  const [topUpOpen, setTopUpOpen] = useState(false);
  const room = useBottomRoom();
  const [showing, setShowing] = useState<CustomerOrder | null>(null);

  const balance = balanceOf(entries);
  const pending = pendingOf(entries);
  const pct = tier ? TIER_OF[tier].walletDiscountPct : 0;

  // Everything bought, from either route: paid in the app, or paid at the
  // shop and logged in the CRM. A wallet-only history would show the two
  // orders this device happened to raise and silently drop the rest.
  const purchases = useMemo(
    () => (customerId ? allOrders(customerId, local) : []),
    [customerId, local]
  );

  return (
    <>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.body, { paddingBottom: room, paddingTop: topInset + space.sm }]}
        showsVerticalScrollIndicator={false}>
        <WalletCard
          balance={balance}
          pending={pending}
          discountPct={pct}
          onTopUp={() => setTopUpOpen(true)}
        />

        {!!tier && (
          <View style={{ marginTop: space.md }}>
            <RewardsCard tier={tier} totalSpent={totalSpent} totalOrders={totalOrders} />
          </View>
        )}

        <Text style={styles.section}>Purchases</Text>
        {purchases.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing bought yet</Text>
            <Text style={styles.emptyBody}>
              Everything you buy shows here, itemised — whether you pay in the app or at the
              shop.
            </Text>
          </View>
        ) : (
          purchases.map((o) => (
            <PurchaseRow key={o.id} order={o} onPress={() => setShowing(o)} />
          ))
        )}

        <Text style={styles.section}>Wallet activity</Text>
        {entries.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.emptyBody}>
              Top up and every movement shows here, with a running balance.
            </Text>
          </View>
        ) : (
          entries.map((e) => (
            <LedgerRow
              key={e.id}
              entry={e}
              // A spend line can open the order it paid for. The two are the
              // same event — money out, goods in — and making the row inert
              // was what left "Order · 3 items" unanswerable.
              order={orderForLedger(e.id, local)}
              onOpenOrder={setShowing}
            />
          ))
        )}

        <Text style={styles.fine}>
          Your wallet is money we hold for you. It never expires, and you can ask for it back
          at any time.
        </Text>
      </ScrollView>

      <TransferSheet
        open={topUpOpen}
        title="Top up your wallet"
        presets={TOPUP_PRESETS}
        defaultAmount={TOPUP_PRESETS[1]}
        afterNote="Put the reference on your transfer so we can match it. Your wallet credits once we confirm the money landed, usually within the hour during opening times."
        onConfirm={(amount) => requestTopUp(amount).reference ?? ''}
        onClose={() => setTopUpOpen(false)}
      />

      <OrderSheet order={showing} onClose={() => setShowing(null)} />
    </>
  );
}

/** One purchase, closed. Amount and date carry the glance; the item names
 *  carry the recognition, which is what people actually scan for. */
function PurchaseRow({ order: o, onPress }: { order: CustomerOrder; onPress: () => void }) {
  const date = new Date(o.date).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
  const names = o.lines.map((l) => l.name).join(', ');

  // A cancelled order is in the list because hiding it would leave a customer
  // hunting for a purchase they remember making — but it is not money spent,
  // so it must not wear the same green tick and the same solid figure as one.
  const tone =
    o.state === 'Cancelled'
      ? { fg: color.inkFaint, bg: color.surface2, amount: color.inkFaint }
      : o.state === 'On credit'
        ? { fg: color.clay, bg: color.clayWash, amount: color.ink }
        : o.state === 'Requested'
          ? { fg: color.warn, bg: color.amberWash, amount: color.inkDim }
          : { fg: color.brand, bg: color.brandWash, amount: color.ink };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${naira(o.amount)}, ${o.state}, on ${date}. ${o.lines.length} items. Open breakdown.`}
      style={({ pressed }) => [styles.purchase, pressed && { opacity: 0.85 }]}>
      <View style={[styles.purchaseIcon, { backgroundColor: tone.bg }]}>
        {o.state === 'Cancelled' ? (
          <Ban size={17} color={tone.fg} strokeWidth={2.3} />
        ) : (
          <Receipt size={17} color={tone.fg} strokeWidth={2.3} />
        )}
      </View>

      <View style={{ flex: 1 }}>
        <View style={styles.purchaseTop}>
          <Text style={[styles.purchaseAmount, { color: tone.amount }]}>{naira(o.amount)}</Text>
          <Text style={styles.purchaseDate}>{date}</Text>
        </View>
        <Text style={styles.purchaseItems} numberOfLines={1}>
          {names}
        </Text>
        <Text style={styles.purchaseMeta}>
          {o.lines.length} {o.lines.length === 1 ? 'item' : 'items'} ·{' '}
          <Text style={{ color: tone.fg }}>
            {o.channel === 'App' ? 'Paid in the app' : o.state}
          </Text>
        </Text>
      </View>

      <ChevronRight size={18} color={color.inkFaint} strokeWidth={2.6} />
    </Pressable>
  );
}

function LedgerRow({
  entry: e,
  order,
  onOpenOrder,
}: {
  entry: LedgerEntry;
  order?: CustomerOrder;
  onOpenOrder?: (o: CustomerOrder) => void;
}) {
  const isIn = e.amount > 0;
  const pending = e.status === 'pending';
  const date = new Date(e.createdAt).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
  });

  const body = (
    <>
      <View
        style={[
          styles.ledgerIcon,
          {
            backgroundColor: pending
              ? color.amberWash
              : isIn
                ? color.brandWash
                : color.surface2,
          },
        ]}>
        {pending ? (
          <Clock size={17} color={color.warn} strokeWidth={2.3} />
        ) : isIn ? (
          <ArrowDownLeft size={17} color={color.brand} strokeWidth={2.4} />
        ) : (
          <ArrowUpRight size={17} color={color.inkDim} strokeWidth={2.4} />
        )}
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.ledgerTitle} numberOfLines={1}>
          {e.description}
        </Text>
        <Text style={styles.ledgerMeta}>
          {date}
          {!!e.reference && <Text style={{ color: color.inkFaint }}> · {e.reference}</Text>}
        </Text>
        {pending && (
          <Text style={styles.ledgerPending}>Waiting for us to confirm your transfer</Text>
        )}
        {!!order && <Text style={styles.ledgerLink}>See what this paid for</Text>}
      </View>

      <Text
        style={[
          styles.ledgerAmount,
          { color: pending ? color.inkFaint : isIn ? color.brand : color.ink },
        ]}>
        {isIn ? '+' : '-'}
        {naira(Math.abs(e.amount))}
      </Text>
    </>
  );

  if (!order || !onOpenOrder) {
    return <View style={[styles.ledger, pending && { opacity: 0.75 }]}>{body}</View>;
  }

  return (
    <Pressable
      onPress={() => onOpenOrder(order)}
      accessibilityRole="button"
      accessibilityLabel={`${e.description}, ${naira(Math.abs(e.amount))}. See what this paid for.`}
      style={({ pressed }) => [styles.ledger, pressed && { opacity: 0.85 }]}>
      {body}
    </Pressable>
  );
}

/* ─────────── credit ─────────── */

function CreditView({ records }: { records: CreditSummary[] }) {
  const all = useSyncExternalStore(
    subscribeRepayments,
    repaymentsSnapshot,
    serverRepaymentsSnapshot
  );
  const [paying, setPaying] = useState<CreditSummary | null>(null);
  const room = useBottomRoom();

  const open = records.filter((r) => r.amountOwed > 0);
  const totalOwed = open.reduce((a, r) => a + r.amountOwed, 0);
  const overdue = open.some((r) => r.status === 'Overdue');
  const totalPending = open.reduce((a, r) => a + pendingFor(r.id, all), 0);
  // Oldest debt first: it is the one running up age, and it is what the shop
  // would apply a payment to anyway.
  const oldest = open
    .slice()
    .sort((a, b) => +new Date(a.dateIssued) - +new Date(b.dateIssued))[0];

  if (records.length === 0) {
    return (
      <View style={styles.none}>
        <CheckCircle2 size={32} color={color.brand} strokeWidth={2.2} />
        <Text style={styles.noneTitle}>Nothing owing</Text>
        <Text style={styles.noneBody}>
          You do not have a credit account with us. Everything you have bought is paid for.
        </Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: room }]}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.owedCard, overdue && { backgroundColor: color.clay }]}>
          <Text style={[styles.owedLabel, overdue && { color: 'rgba(255,255,255,0.75)' }]}>
            YOU OWE
          </Text>
          <Text style={[styles.owedValue, overdue && { color: '#fff' }]}>{naira(totalOwed)}</Text>
          {overdue && (
            <View style={styles.owedWarn}>
              <AlertTriangle size={14} color="#fff" strokeWidth={2.5} />
              <Text style={styles.owedWarnText}>Past due. Please settle this.</Text>
            </View>
          )}
          {totalOwed > totalPending && (
            <Pressable
              onPress={() => setPaying(oldest)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.payBtn,
                overdue ? { backgroundColor: color.bg } : { backgroundColor: color.brand },
                pressed && { opacity: 0.9 },
              ]}>
              <Landmark size={16} color={overdue ? color.clay : '#fff'} strokeWidth={2.4} />
              <Text style={[styles.payBtnText, overdue && { color: color.clay }]}>
                Transfer to pay
              </Text>
            </Pressable>
          )}
        </View>

        {records.map((r) => (
          <CreditCard
            key={r.id}
            record={r}
            pending={pendingFor(r.id, all)}
            onPay={() => setPaying(r)}
          />
        ))}

        <Text style={styles.fine}>
          This is money owed to FudFarmer. It is separate from your wallet, and the two are never
          combined.
        </Text>
      </ScrollView>

      {/* Mounted only once a record is chosen, so the sheet always has one.
          The alternative — keeping it mounted and asserting the record is
          there — is how the first version crashed, and it also meant the
          amount field kept whatever cap the previously opened debt had. */}
      {!!paying && <RepaySheet record={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function RepaySheet({ record, onClose }: { record: CreditSummary; onClose: () => void }) {
  const all = useSyncExternalStore(
    subscribeRepayments,
    repaymentsSnapshot,
    serverRepaymentsSnapshot
  );
  // Capped at what is actually outstanding, less anything already sent and
  // awaiting confirmation, so two taps cannot pay the same debt twice.
  const cap = Math.max(0, record.amountOwed - pendingFor(record.id, all));

  return (
    <TransferSheet
      open
      title="Pay your account"
      defaultAmount={cap}
      maxAmount={cap}
      afterNote="Put the reference on your transfer so we can match it to this account. Your balance updates once we confirm the money landed."
      onConfirm={(amount) => requestRepayment(record.id, amount).reference}
      onClose={onClose}
    />
  );
}

function CreditCard({
  record: r,
  pending,
  onPay,
}: {
  record: CreditSummary;
  pending: number;
  onPay: () => void;
}) {
  const paid = r.originalAmount - r.amountOwed;
  const pct = r.originalAmount > 0 ? Math.min(100, (paid / r.originalAmount) * 100) : 0;
  const settled = r.amountOwed <= 0;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <View style={styles.creditCard}>
      <View style={styles.creditHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.creditAmount}>{naira(r.originalAmount)}</Text>
          <Text style={styles.creditMeta}>Taken {day(r.dateIssued)}</Text>
        </View>
        <View
          style={[
            styles.status,
            {
              backgroundColor:
                r.status === 'Overdue'
                  ? color.clayWash
                  : r.status === 'Clear'
                    ? color.brandWash
                    : color.amberWash,
            },
          ]}>
          <Text
            style={[
              styles.statusText,
              {
                color:
                  r.status === 'Overdue'
                    ? color.clay
                    : r.status === 'Clear'
                      ? color.brand
                      : color.warn,
              },
            ]}>
            {r.status}
          </Text>
        </View>
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${pct}%`, backgroundColor: settled ? color.brand : color.clay },
          ]}
        />
      </View>
      <Text style={styles.progress}>
        <Text style={{ color: color.brand }}>{naira(paid)} paid</Text>
        {!settled && <Text style={{ color: color.inkDim }}> · {naira(r.amountOwed)} to go</Text>}
      </Text>

      {pending > 0 && (
        <Text style={styles.creditPending}>
          {naira(pending)} sent, waiting for us to confirm it
        </Text>
      )}

      {!settled && r.amountOwed > pending && (
        <Pressable
          onPress={onPay}
          accessibilityRole="button"
          style={({ pressed }) => [styles.creditPay, pressed && { opacity: 0.9 }]}>
          <Text style={styles.creditPayText}>Pay this</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },

  segWrap: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  seg: {
    flexDirection: 'row',
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    padding: 4,
  },
  segBtn: { flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segBtnOn: { backgroundColor: color.surface, ...shadow.card },
  segText: { fontFamily: font.extrabold, fontSize: 13, color: color.inkDim },


  body: { paddingHorizontal: space.lg, paddingTop: space.lg },


  section: { ...type.h2, color: color.ink, marginTop: space.xl, marginBottom: space.md },

  emptyCard: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xxl,
    alignItems: 'center',
    ...shadow.card,
  },
  emptyTitle: { fontFamily: font.extrabold, fontSize: 15, color: color.ink },
  emptyBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },

  purchase: {
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
    ...shadow.card,
  },
  purchaseIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  purchaseTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  purchaseAmount: { fontFamily: font.extrabold, fontSize: 15, color: color.ink, ...numeric },
  purchaseDate: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim },
  purchaseItems: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim, marginTop: 2 },
  purchaseMeta: { fontFamily: font.bold, fontSize: 11, color: color.inkDim, marginTop: 3 },
  ledgerLink: { fontFamily: font.bold, fontSize: 11, color: color.brand, marginTop: 3 },

  ledger: {
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
    ...shadow.card,
  },
  ledgerIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  ledgerTitle: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  ledgerMeta: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },
  ledgerPending: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: 3 },
  ledgerAmount: { fontFamily: font.extrabold, fontSize: 15, ...numeric },

  /* credit: clay and "you owe", never green */
  owedCard: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    ...shadow.lift,
  },
  owedLabel: { ...type.label, color: color.inkFaint },
  owedValue: {
    fontFamily: font.extrabold,
    fontSize: 28,
    color: color.ink,
    letterSpacing: -1,
    marginTop: 6,
    ...numeric,
  },
  owedWarn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  owedWarnText: { fontFamily: font.bold, fontSize: 13, color: '#fff' },
  payBtn: {
    marginTop: space.lg,
    height: 52,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  payBtnText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },

  creditCard: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    marginTop: space.md,
    ...shadow.card,
  },
  creditHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginBottom: space.md },
  creditAmount: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, ...numeric },
  creditMeta: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },
  status: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontFamily: font.extrabold, fontSize: 10, letterSpacing: 0.3 },
  track: { height: 8, borderRadius: 4, backgroundColor: color.surface2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  progress: { fontFamily: font.semibold, fontSize: 13, marginTop: space.sm },
  creditPending: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: 6 },
  creditPay: {
    marginTop: space.md,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: color.clayWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditPayText: { fontFamily: font.extrabold, fontSize: 13, color: color.clay },

  none: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xxl },
  noneTitle: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, marginTop: space.lg },
  noneBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },

  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: space.xl,
    paddingHorizontal: space.md,
  },
});
