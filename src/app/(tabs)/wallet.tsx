import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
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
import { router } from 'expo-router';
import { OrderSheet } from '@/components/order-sheet';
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
  byDay,
  dayLabel,
  flowSince,
  spendByKind,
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
  customerId,
  topInset,
}: {
  tier?: Tier;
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

  const flow = useMemo(() => flowSince(entries), [entries]);
  const breakdown = useMemo(() => spendByKind(entries), [entries]);
  const biggest = breakdown[0]?.total ?? 1;
  const days = useMemo(() => byDay(entries), [entries]);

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

        {/* ── How the money moved ──
            A balance says how much is left. It does not say whether you are
            putting in as much as you take out, which is the question people
            actually bring to a wallet. Thirty days, both directions, from
            the ledger that was already there. */}
        {(flow.in > 0 || flow.out > 0) && (
          <View style={styles.flowCard}>
            <Text style={styles.flowTitle}>Last 30 days</Text>
            <View style={styles.flowRow}>
              <Flow icon={ArrowDownLeft} label="In" value={flow.in} tone={color.brand} />
              <View style={styles.flowDivider} />
              <Flow icon={ArrowUpRight} label="Out" value={flow.out} tone={color.clay} />
            </View>
            {/* The bar is the comparison the two figures only imply. */}
            {flow.in + flow.out > 0 && (
              <View style={styles.flowBar}>
                <View
                  style={[
                    styles.flowFill,
                    { flex: Math.max(flow.in, 1), backgroundColor: color.brand },
                  ]}
                />
                <View
                  style={[
                    styles.flowFill,
                    { flex: Math.max(flow.out, 1), backgroundColor: color.clay },
                  ]}
                />
              </View>
            )}
          </View>
        )}

        {/* ── Where it went ──
            Grouped off each spend's own description, which is written by the
            thing being sold. Nothing is inferred about the customer. */}
        {breakdown.length > 0 && (
          <>
            <Text style={styles.section}>Where it went</Text>
            <View style={styles.card}>
              {breakdown.map((b, i) => (
                <View key={b.label} style={[styles.spendRow, i > 0 && styles.spendRowTop]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.spendLabel} numberOfLines={1}>
                      {b.label}
                    </Text>
                    <View style={styles.spendTrack}>
                      <View
                        style={[
                          styles.spendFill,
                          { width: `${Math.max(4, (b.total / biggest) * 100)}%` },
                        ]}
                      />
                    </View>
                  </View>
                  <Text style={styles.spendValue}>{naira(b.total)}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Orders have their own screen now. A second copy of that list here
            made the wallet answer two questions badly instead of one well:
            this tab is about money, /orders is about goods. */}
        <Pressable
          onPress={() => router.push('/orders')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.ordersRow, pressed && { opacity: 0.9 }]}>
          <View style={styles.ordersIcon}>
            <Receipt size={17} color={color.brand} strokeWidth={2.4} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ordersTitle}>Your orders</Text>
            <Text style={styles.ordersBlurb}>
              {purchases.length
                ? `${purchases.length} ${purchases.length === 1 ? 'order' : 'orders'}, itemised`
                : 'Everything you buy, itemised'}
            </Text>
          </View>
          <ChevronRight size={18} color={color.inkFaint} strokeWidth={2.5} />
        </Pressable>

        <Text style={styles.section}>Activity</Text>
        {entries.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.emptyBody}>
              Top up and every movement shows here, with a running balance.
            </Text>
          </View>
        ) : (
          days.map(({ day, entries: group }) => (
            <View key={day}>
              <Text style={styles.dayHead}>{dayLabel(day)}</Text>
              {group.map((e) => (
                <LedgerRow
                  key={e.id}
                  entry={e}
                  // A spend line can open the order it paid for. The two are
                  // the same event — money out, goods in — and making the row
                  // inert was what left "Order · 3 items" unanswerable.
                  order={orderForLedger(e.id, local)}
                  onOpenOrder={setShowing}
                />
              ))}
            </View>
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

/** One direction of the month's money. The icon and the colour carry the
 *  direction so the figure does not need a sign in front of it. */
function Flow({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof ArrowDownLeft;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <View style={styles.flowHead}>
        <Icon size={14} color={tone} strokeWidth={2.8} />
        <Text style={styles.flowLabel}>{label}</Text>
      </View>
      <Text style={[styles.flowValue, { color: tone }]}>{naira(value)}</Text>
    </View>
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
  // The date lives on the day header above the group now. Repeating it on
  // every row under a heading that already says "Today" is the kind of
  // duplication that makes a list feel like a spreadsheet.
  const time = new Date(e.createdAt).toLocaleTimeString('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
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
          {time}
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

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    ...shadow.card,
  },

  /* ── last 30 days ── */
  flowCard: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginTop: space.md,
    ...shadow.card,
  },
  flowTitle: { ...type.label, color: color.inkFaint },
  flowRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.md },
  flowDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: color.line,
    marginHorizontal: space.lg,
  },
  flowHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flowLabel: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim },
  flowValue: { fontFamily: font.extrabold, fontSize: 20, letterSpacing: -0.5, ...numeric },
  flowBar: {
    flexDirection: 'row',
    gap: 3,
    height: 6,
    marginTop: space.lg,
  },
  flowFill: { height: '100%', borderRadius: 3 },

  /* ── where it went ── */
  spendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  spendRowTop: { borderTopWidth: 1, borderTopColor: color.line },
  spendLabel: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  spendTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: color.surface2,
    marginTop: 6,
    overflow: 'hidden',
  },
  spendFill: { height: '100%', borderRadius: 3, backgroundColor: color.brand },
  spendValue: { fontFamily: font.extrabold, fontSize: 13, color: color.ink, ...numeric },

  /* ── link to orders ── */
  ordersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.md,
    marginTop: space.lg,
    ...shadow.card,
  },
  ordersIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ordersTitle: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  ordersBlurb: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },

  dayHead: {
    ...type.label,
    color: color.inkFaint,
    marginTop: space.lg,
    marginBottom: space.sm,
  },

  segWrap: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  seg: {
    flexDirection: 'row',
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    padding: 4,
  },
  segBtn: { flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segBtnOn: { backgroundColor: color.surface, ...shadow.card },
  segText: { fontFamily: font.bold, fontSize: 13, color: color.inkDim },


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
  creditPayText: { fontFamily: font.bold, fontSize: 13, color: color.clay },

  none: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xxl },
  noneTitle: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, marginTop: space.lg },
  noneBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 6,
    lineHeight: 19,
  },

  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    lineHeight: 17,
    marginTop: space.xl,
    paddingHorizontal: space.md,
  },
});
