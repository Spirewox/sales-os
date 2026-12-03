import * as Clipboard from 'expo-clipboard';
import { Copy, Wifi } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { toast } from '@/components/toast';
import { loginLive, type Pass, SSID, timeLeft } from '@/lib/wifi';
import { color, font, numeric, radius, space, type } from '@/theme/tokens';

/**
 * The pass you bought, as something you can type into the portal.
 *
 * A countdown on its own is not access. Standing in the shop you need four
 * things in this order: which network, what username, what password, and how
 * long before it stops working. Anything else on this sheet is in the way.
 *
 * The credentials are set in a monospaced-feeling, wide-tracked style and
 * split into their own rows because they get copied character by character
 * by someone squinting between two screens. The alphabet they are drawn from
 * already omits the characters that get misread (see lib/wifi.ts); the
 * layout has to do the rest.
 *
 * ──────────────────────────────────────────────────────────────────────
 * THE CODE DIES WITH THE PASS. The expiry line is not decoration: these are
 * the same thing, and the moment the countdown reaches zero this sheet says
 * so rather than continuing to show a code that opens nothing. An expired
 * code stays visible, struck through — hiding it would leave someone
 * wondering whether they mistyped it.
 * ──────────────────────────────────────────────────────────────────────
 */
export function WifiLoginSheet({
  pass,
  open,
  onClose,
}: {
  pass: Pass | null;
  open: boolean;
  onClose: () => void;
}) {
  // Ticks only while the sheet is up. The expiry is the point of the sheet,
  // so it must not be a value captured when it opened.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, [open]);

  if (!pass?.login) return null;

  const live = loginLive(pass);
  const ends = new Date(pass.expiresAt);

  const copy = async (value: string, what: string) => {
    await Clipboard.setStringAsync(value);
    toast(`${what} copied.`);
  };

  return (
    <Sheet open={open} onClose={onClose}>
      <View style={styles.head}>
        <View style={[styles.mark, !live && styles.markDead]}>
          <Wifi size={20} color={live ? color.brand : color.inkFaint} strokeWidth={2.6} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Your {pass.label} pass</Text>
          <Text style={[styles.sub, !live && { color: color.danger }]}>
            {live ? `${timeLeft(pass)} left` : 'This code has expired'}
          </Text>
        </View>
      </View>

      <Field label="NETWORK" value={SSID} live={live} onCopy={() => copy(SSID, 'Network name')} />
      <Field
        label="USERNAME"
        value={pass.login.username}
        live={live}
        onCopy={() => copy(pass.login!.username, 'Username')}
      />
      <Field
        label="PASSWORD"
        value={pass.login.password}
        live={live}
        onCopy={() => copy(pass.login!.password, 'Password')}
      />

      <View style={[styles.expiry, !live && styles.expiryDead]}>
        <Text style={[styles.expiryLabel, !live && { color: color.danger }]}>
          {live ? 'WORKS UNTIL' : 'STOPPED WORKING'}
        </Text>
        <Text style={[styles.expiryValue, !live && { color: color.danger }]}>
          {/* en-NG throughout the app: a 24-hour clock and day-before-month,
              which is how the expiry reads on every other screen. */}
          {ends.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' })}
          {' at '}
          {ends.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
        </Text>
        <Text style={styles.expiryBody}>
          {live
            ? 'The username and password stop working at that moment. Buy another pass for a new code — the same one is never issued twice.'
            : 'Buy another pass and you will get a new username and password. This pair cannot be revived.'}
        </Text>
      </View>

      <Text style={styles.steps}>
        Open your phone&rsquo;s Wi-Fi settings, join <Text style={styles.ssid}>{SSID}</Text>, then
        type these into the page that opens. The app does not sign you in.
      </Text>
    </Sheet>
  );
}

function Field({
  label,
  value,
  live,
  onCopy,
}: {
  label: string;
  value: string;
  live: boolean;
  onCopy: () => void;
}) {
  return (
    <View style={styles.field}>
      <View style={{ flex: 1 }}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={[styles.fieldValue, !live && styles.dead]} selectable>
          {value}
        </Text>
      </View>
      <Pressable
        onPress={onCopy}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Copy ${label.toLowerCase()}`}
        style={({ pressed }) => [styles.copy, pressed && { opacity: 0.75 }]}>
        <Copy size={16} color={color.brand} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.lg,
  },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markDead: { backgroundColor: color.surface2 },
  title: { ...type.h2, color: color.ink },
  sub: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },

  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginBottom: space.sm,
  },
  fieldLabel: { ...type.label, color: color.inkFaint },
  fieldValue: {
    fontFamily: font.extrabold,
    fontSize: 20,
    color: color.ink,
    letterSpacing: 2,
    marginTop: 2,
    ...numeric,
  },
  dead: { color: color.inkFaint, textDecorationLine: 'line-through' },
  copy: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },

  expiry: {
    backgroundColor: color.brandWash,
    borderRadius: radius.tile,
    padding: space.lg,
    marginTop: space.sm,
  },
  expiryDead: { backgroundColor: color.clayWash },
  expiryLabel: { ...type.label, color: color.brand },
  expiryValue: {
    fontFamily: font.extrabold,
    fontSize: 15,
    color: color.ink,
    letterSpacing: -0.3,
    marginTop: 3,
  },
  expiryBody: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    lineHeight: 17,
    marginTop: 6,
  },

  steps: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    lineHeight: 18,
    marginTop: space.lg,
  },
  ssid: { fontFamily: font.extrabold, color: color.ink },
});
