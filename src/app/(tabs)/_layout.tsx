import { type Href, Redirect } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Home, type LucideIcon, ShoppingBag, User, Wallet } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartBar } from '@/components/cart-bar';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { color, font, radius, shadow, tabBar } from '@/theme/tokens';

/**
 * The tab bar is a floating pill, not a system bar.
 *
 * That rules out `NativeTabs`, which is bound to platform chrome, so this uses
 * the headless tabs from `expo-router/ui`: `Tabs` owns the navigation state,
 * `TabSlot` renders the active screen, and every trigger renders whatever we
 * give it. Nothing here is styling around a navigator's defaults.
 */

type TabDef = { name: string; href: Href; label: string; Icon: LucideIcon };

const TABS: TabDef[] = [
  { name: 'index', href: '/', label: 'Home', Icon: Home },
  { name: 'shop', href: '/shop', label: 'Shop', Icon: ShoppingBag },
  { name: 'wallet', href: '/wallet', label: 'Wallet', Icon: Wallet },
  { name: 'you', href: '/you', label: 'You', Icon: User },
];

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);

  // The whole app is behind a proven phone number. Guarding here rather than
  // in each screen means a deep link into a tab cannot skip the OTP.
  // `undefined` is "not known yet", not "signed out" — rendering the claim
  // screen on it would flash the gate at someone who is already signed in.
  if (session === undefined) return null;
  if (!session) return <Redirect href="/claim" />;

  return (
    <Tabs>
      <TabSlot />

      {/* Above the screens, below the tab bar: the basket follows you across
          tabs instead of living on one of them. */}
      <CartBar />
      {/* The bar floats above the home indicator; screens add their own
          bottom padding to clear it.
          The triggers must be DIRECT children of TabList — it reads them to
          build the route list, and a wrapper View in between leaves it with
          no routes and nothing rendered. So this one View is both the
          positioner and the pill, and the style is flattened because
          `asChild` clones it into a Slot that rejects style arrays. */}
      <TabList asChild>
        <View
          style={StyleSheet.flatten([
            styles.bar,
            { bottom: Math.max(insets.bottom, tabBar.inset) },
          ])}>
          {TABS.map(({ name, href, label, Icon }) => (
            <TabTrigger key={name} name={name} href={href} asChild>
              <TabButton label={label} Icon={Icon} />
            </TabTrigger>
          ))}
        </View>
      </TabList>
    </Tabs>
  );
}

/**
 * `TabTrigger asChild` hands the child an `isFocused` flag along with the
 * press handlers, so the active state comes from the router rather than being
 * tracked separately and drifting out of step with it.
 */
type TabButtonProps = TabTriggerSlotProps & { label: string; Icon: LucideIcon };

function TabButton({ label, Icon, isFocused, ref, ...props }: TabButtonProps) {
  const tint = isFocused ? color.brand : color.inkFaint;
  return (
    <Pressable
      {...props}
      // expo-router types this slot's ref against View-the-component while
      // Pressable wants the element instance — an upstream mismatch in
      // expo-router 58 on RN 0.88 (the stock template ships with the same
      // error in app-tabs.web.tsx). Forwarded rather than dropped, because
      // the trigger uses it; cast narrowed to this one prop.
      ref={ref as React.Ref<React.ComponentRef<typeof Pressable>>}
      accessibilityRole="button"
      accessibilityState={{ selected: !!isFocused }}
      accessibilityLabel={label}
      style={styles.tab}>
      <Icon size={21} color={tint} strokeWidth={isFocused ? 2.5 : 2} />
      <Text style={[styles.tabLabel, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: tabBar.height,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    ...shadow.bar,
  },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, flex: 1, height: '100%' },
  tabLabel: { fontFamily: font.bold, fontSize: 11, letterSpacing: -0.1 },
});
