import { type Href, router } from 'expo-router';
import {
  CalendarDays,
  ChevronRight,
  type LucideIcon,
  MapPin,
  MessageSquare,
  Medal,
  Receipt,
  Wallet as WalletIcon,
} from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { color, font, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Everything the app does, in one list.
 *
 * The launcher grid holds eight tiles because eight is what fits; the app has
 * more than eight things in it. "More" was the tile that admitted that and
 * then did nothing when tapped, which is the worst of both.
 *
 * It lists only destinations that already exist. A "more" menu is the easiest
 * place in an app to park names for features nobody has built — and the list
 * someone scans when they cannot find something is the last place that should
 * be full of dead ends.
 */
interface Entry {
  icon: LucideIcon;
  label: string;
  blurb: string;
  href: Href;
}

const ENTRIES: Entry[] = [
  {
    icon: CalendarDays,
    label: "What's on",
    blurb: 'Animal shares and sales at your shop',
    href: '/whats-on',
  },
  {
    icon: Medal,
    label: 'Rewards',
    blurb: 'Your level, your gifts and the ladder',
    href: '/rewards',
  },
  {
    icon: WalletIcon,
    label: 'Wallet and credit',
    blurb: 'Balance, top-ups and what you owe',
    href: '/wallet',
  },
  {
    icon: Receipt,
    label: 'Your orders',
    blurb: 'Everything you have bought, itemised',
    // Was '/wallet', which showed the money ledger with orders mixed into
    // it. What you bought and what you spent are different questions.
    href: '/orders',
  },
  {
    icon: MessageSquare,
    label: 'Messages',
    blurb: 'Tell us something, and read our reply',
    href: '/you',
  },
  {
    icon: MapPin,
    label: 'Where you collect',
    blurb: 'Change which shop serves you',
    href: '/you',
  },
];

export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose}>
      <Text style={styles.title}>Everything else</Text>

      {ENTRIES.map((e) => (
        <Pressable
          key={e.label}
          onPress={() => {
            onClose();
            router.push(e.href);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${e.label}. ${e.blurb}.`}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
          <View style={styles.icon}>
            <e.icon size={17} color={color.brand} strokeWidth={2.3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{e.label}</Text>
            <Text style={styles.blurb}>{e.blurb}</Text>
          </View>
          <ChevronRight size={17} color={color.inkFaint} strokeWidth={2.6} />
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { ...type.h1, color: color.ink, marginBottom: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    marginBottom: space.sm,
    ...shadow.card,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  blurb: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 2 },
});
