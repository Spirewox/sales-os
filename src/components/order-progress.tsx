import { Check, Clock, MapPin, Package, Store, Truck } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { STAGES_ARE_SIMULATED, etaLine } from '@/lib/delivery';
import { fulfilmentOf, type Track } from '@/lib/orders';
import type { CustomerOrder } from '@/lib/types';
import { color, font, radius, size, space, type } from '@/theme/tokens';

/**
 * Where your order has got to.
 *
 * A vertical timeline rather than a horizontal bar, for two reasons. The
 * steps have names worth reading — "out for delivery" is news, "33%" is not
 * — and a horizontal four-step tracker on a phone gives each label about
 * seventy points of width, which is where tracking UIs end up with
 * "Out for..." and a tooltip nobody taps.
 *
 * The current step is the only one at full strength. Steps behind it are
 * ticked and dimmed, steps ahead are faint. That ordering is the whole point
 * of the component: a glance should land on the one line that is true now.
 *
 * The ETA leads, above the timeline, because it is the actual question.
 * Nobody opens this to find out that their order was placed.
 */
export function OrderProgress({
  order,
  track,
  now,
}: {
  order: CustomerOrder;
  track: Track;
  now: number;
}) {
  const f = fulfilmentOf(order);
  const atIndex = track.plan.findIndex((s) => s.key === track.step.key);
  const finished = track.step.key === 'done';
  const cancelled = order.state === 'Cancelled';

  if (cancelled) {
    return (
      <View style={styles.cancelled}>
        <Text style={styles.cancelledText}>
          This order was cancelled. Nothing is coming.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <View style={styles.bubble}>
          {finished ? (
            <Check size={16} color={color.brand} strokeWidth={3} />
          ) : f.mode === 'delivery' ? (
            <Truck size={16} color={color.brand} strokeWidth={2.4} />
          ) : (
            <Store size={16} color={color.brand} strokeWidth={2.4} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.now}>{track.step.label}</Text>
          {!finished && (
            <Text style={styles.eta}>{etaLine(order.date, f.mode, now)}</Text>
          )}
        </View>
      </View>

      <View style={styles.steps}>
        {track.plan.map((step, i) => {
          const done = i < atIndex;
          const at = i === atIndex;
          return (
            <View key={step.key} style={styles.step}>
              <View style={styles.rail}>
                <View
                  style={[
                    styles.dot,
                    done && styles.dotDone,
                    at && styles.dotAt,
                  ]}>
                  {done && <Check size={9} color="#fff" strokeWidth={4} />}
                </View>
                {/* No tail under the last step — a line running off the
                    bottom of a finished list reads as a step that failed
                    to load. */}
                {i < track.plan.length - 1 && (
                  <View style={[styles.tail, done && styles.tailDone]} />
                )}
              </View>
              <View style={styles.stepBody}>
                <Text
                  style={[
                    styles.stepLabel,
                    at && styles.stepLabelAt,
                    !at && !done && styles.stepLabelAhead,
                  ]}>
                  {step.label}
                </Text>
                {at && <Text style={styles.stepDetail}>{step.detail}</Text>}
              </View>
            </View>
          );
        })}
      </View>

      {/* Where it is going, under the timeline — the timeline answers "when",
          this answers "where", and they are different questions. */}
      {f.mode === 'delivery' && !!f.address && (
        <View style={styles.where}>
          <MapPin size={14} color={color.inkDim} strokeWidth={2.4} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.whereLabel}>{f.address.label}</Text>
            <Text style={styles.whereLine}>
              {f.address.landmark ? `${f.address.line} — ${f.address.landmark}` : f.address.line}
            </Text>
            {!!f.address.phone && <Text style={styles.whereLine}>{f.address.phone}</Text>}
          </View>
        </View>
      )}
      {f.mode === 'pickup' && !!f.collectFrom && (
        <View style={styles.where}>
          <Package size={14} color={color.inkDim} strokeWidth={2.4} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.whereLabel}>Collect from {f.collectFrom}</Text>
          </View>
        </View>
      )}

      {/* Said plainly, once, at the bottom. The whole panel above is worked
          out from a clock on this device — see lib/delivery.ts — and an app
          that shows a confident timeline without saying where it came from
          is making a promise the business never made. */}
      {track.simulated && STAGES_ARE_SIMULATED && !finished && (
        <View style={styles.caveat}>
          <Clock size={12} color={color.warn} strokeWidth={2.6} />
          <Text style={styles.caveatText}>
            Estimated. The shop has not reported this order yet.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: color.surface2,
    borderRadius: radius.card,
    padding: space.lg,
  },

  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  bubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  now: { ...type.h2, color: color.ink },
  eta: { fontFamily: font.bold, fontSize: size.caption, color: color.brand, marginTop: 1 },

  steps: { marginTop: space.lg },
  step: { flexDirection: 'row', gap: space.md },
  rail: { alignItems: 'center', width: 16 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: color.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  dotDone: { backgroundColor: color.brand },
  // The live step is a ring, not a fill: it reads as open and ongoing where
  // the ticks behind it read as closed.
  dotAt: { backgroundColor: color.surface2, borderWidth: 4, borderColor: color.brand },
  tail: { flex: 1, width: 2, backgroundColor: color.sand, marginVertical: 2 },
  tailDone: { backgroundColor: color.brand },

  stepBody: { flex: 1, paddingBottom: space.md },
  stepLabel: { fontFamily: font.semibold, fontSize: size.caption, color: color.inkDim },
  stepLabelAt: { fontFamily: font.extrabold, fontSize: size.body, color: color.ink },
  stepLabelAhead: { color: color.inkFaint },
  stepDetail: {
    fontFamily: font.medium,
    fontSize: size.meta,
    color: color.inkDim,
    marginTop: 2,
    lineHeight: 16,
  },

  where: {
    flexDirection: 'row',
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: color.line,
    paddingTop: space.md,
  },
  whereLabel: { fontFamily: font.bold, fontSize: size.caption, color: color.ink },
  whereLine: { fontFamily: font.medium, fontSize: size.meta, color: color.inkDim, marginTop: 1, lineHeight: 16 },

  caveat: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: space.md },
  caveatText: { flex: 1, fontFamily: font.semibold, fontSize: size.meta, color: color.warn },

  cancelled: {
    backgroundColor: color.clayWash,
    borderRadius: radius.card,
    padding: space.lg,
  },
  cancelledText: { fontFamily: font.bold, fontSize: size.caption, color: color.clay, lineHeight: 18 },
});
