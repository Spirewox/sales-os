import { Redirect } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  MapPin,
  Phone as PhoneIcon,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toast } from '@/components/toast';
import {
  completeRegistration,
  requestCode,
  serverSessionSnapshot,
  sessionSnapshot,
  submitMatchRequest,
  subscribeSession,
  verifyCode,
} from '@/lib/auth';
import { STORES } from '@/lib/catalog';
import { DEMO_NUMBERS, formatPhone, isValidPhone } from '@/lib/crm';
import { setStore } from '@/lib/prefs';
import { color, font, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Getting in.
 *
 *   gate ──┬── returning ── phone ── code ──┬── matched → in
 *          │                                └── no match → details + store → staff queue
 *          └── new ──────── details ── phone ── code ── store ──┬── number already ours → linked
 *                                                               └── genuinely new → registered
 *
 * Two rules hold throughout, and both are the server's job in a real build:
 *
 *  1. The OTP gates everything. Nothing is shown and nothing is created
 *     before the number is proven.
 *  2. We never confirm or deny that a number is on file. "We sent you a code"
 *     reads identically to a customer and to someone fishing for whether a
 *     business buys here.
 */

type Path = 'returning' | 'new';
type Step = 'gate' | 'details' | 'phone' | 'code' | 'store' | 'match' | 'queued';

export default function ClaimScreen() {
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);

  const [path, setPath] = useState<Path>('returning');
  const [step, setStep] = useState<Step>('gate');

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [business, setBusiness] = useState('');
  const [isBusiness, setIsBusiness] = useState(false);
  const [storeId, setStoreId] = useState('');

  const [busy, setBusy] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
  }, [step]);

  // `completeRegistration` and `verifyCode` save the session themselves, and
  // the subscription above picks it up — so the way out of this screen is the
  // session appearing, not a navigation call buried in a handler.
  if (session) return <Redirect href="/" />;

  const choose = (p: Path) => {
    setPath(p);
    setStep(p === 'new' ? 'details' : 'phone');
  };

  const sendCode = () => {
    if (!isValidPhone(phone)) {
      toast('Enter a valid Nigerian mobile number', 'error');
      return;
    }
    setBusy(true);
    const res = requestCode(phone);
    setBusy(false);
    if (!res.ok) {
      setCooldown(res.retryAfter ?? 30);
      toast(`Wait ${res.retryAfter}s before asking again`, 'error');
      return;
    }
    setDevCode(res.devCode ?? '');
    setCooldown(30);
    setStep('code');
  };

  const check = () => {
    if (code.trim().length !== 6) {
      toast('Enter the 6-digit code', 'error');
      return;
    }
    setBusy(true);
    // The register path must NOT be signed in here: it still has a store to
    // collect, and if the number turns out to be known it deserves an
    // explanation rather than a silent landing in someone's account.
    const res = verifyCode(phone, code, { signIn: path !== 'new' });
    setBusy(false);

    if (res.outcome === 'locked') {
      toast('Too many attempts. Request a new code.', 'error');
      setStep('phone');
      setCode('');
      return;
    }
    if (res.outcome === 'bad_code') {
      toast('That code is not right', 'error');
      setCode('');
      return;
    }

    // The number is proven from here on. For a new signup both outcomes —
    // known number or not — continue to the store step; completeRegistration
    // decides whether to link or create.
    if (path === 'new') {
      setStep('store');
      return;
    }
    if (res.outcome === 'review') setStep('match');
  };

  const finishRegistration = () => {
    if (!storeId) {
      toast('Choose the store you buy from', 'error');
      return;
    }
    const res = completeRegistration({
      name: name.trim(),
      phone,
      type: isBusiness ? 'B2B' : 'B2C',
      companyName: isBusiness && business.trim() ? business.trim() : undefined,
      storeId,
    });
    setStore(storeId);
    // They said they were new, but the number was already ours. Linking the
    // record they have beats creating a duplicate — and saying so plainly
    // beats pretending nothing happened.
    if (res.matchedExisting) {
      toast('Good news: we already had you. Your history is here.');
    }
  };

  const sendMatch = () => {
    if (name.trim().length < 2) {
      toast('Tell us your name so we can find you', 'error');
      return;
    }
    submitMatchRequest(phone, name.trim(), business.trim() || undefined, storeId || undefined);
    setStep('queued');
  };

  const back = () => {
    if (step === 'details' || step === 'phone') return setStep('gate');
    if (step === 'code') {
      setStep(path === 'new' ? 'details' : 'phone');
      setCode('');
      return;
    }
    if (step === 'store' || step === 'match') setStep('code');
  };

  const copy = HEADINGS[step];
  const showBack = step !== 'gate' && step !== 'queued';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          {showBack && (
            <Pressable
              onPress={back}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={styles.backBtn}>
              <ArrowLeft size={18} color={color.ink} strokeWidth={2.4} />
            </Pressable>
          )}
          {!showBack && (
            <Text style={styles.logo}>
              füd<Text style={styles.logoLight}>farmer</Text> Go
            </Text>
          )}
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.body}>
            {step === 'code' ? `We sent a 6-digit code to ${formatPhone(phone)}.` : copy.body}
          </Text>
        </View>

        {step === 'gate' && (
          <View style={{ gap: space.md }}>
            <GateCard
              emoji={'\u{1F44B}'}
              title="I've bought before"
              body="Find my orders, rewards and balance"
              onPress={() => choose('returning')}
            />
            <GateCard
              emoji={'\u{1F331}'}
              title="I'm new here"
              body="Create an account in under a minute"
              onPress={() => choose('new')}
            />
          </View>
        )}

        {step === 'details' && (
          <View style={{ gap: space.lg }}>
            <Field
              label="Your name"
              value={name}
              onChangeText={setName}
              placeholder="Your full name"
              autoComplete="name"
            />
            <Pressable onPress={() => setIsBusiness((v) => !v)} style={styles.checkRow}>
              <View style={[styles.checkbox, isBusiness && { backgroundColor: color.brand }]}>
                {isBusiness && <Check size={13} color="#fff" strokeWidth={3.5} />}
              </View>
              <Text style={styles.checkLabel}>I&rsquo;m buying for a business</Text>
            </Pressable>
            {isBusiness && (
              <Field
                label="Business name"
                value={business}
                onChangeText={setBusiness}
                placeholder="Your business"
                autoComplete="organization"
              />
            )}
            <Primary
              onPress={() => {
                if (name.trim().length < 2) {
                  toast('Tell us your name', 'error');
                  return;
                }
                setStep('phone');
              }}
              label="Continue"
              Icon={ArrowRight}
            />
          </View>
        )}

        {step === 'phone' && (
          <View>
            <Text style={styles.label}>Mobile number</Text>
            <View style={styles.inputRow}>
              <PhoneIcon size={18} color={color.inkFaint} strokeWidth={2.2} />
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="0803 123 4567"
                placeholderTextColor={color.inkFaint}
                keyboardType="phone-pad"
                autoComplete="tel"
                style={styles.input}
                onSubmitEditing={sendCode}
              />
            </View>
            <Primary
              onPress={sendCode}
              busy={busy}
              label="Send code"
              Icon={ArrowRight}
              style={{ marginTop: space.lg }}
            />
            {path === 'returning' && <DemoHint onPick={setPhone} />}
          </View>
        )}

        {step === 'code' && (
          <View>
            {!!devCode && <MockBanner code={devCode} />}
            {/* Mono so the six digits stop shifting sideways as they are typed:
                proportional figures re-centre the string on every keystroke,
                which reads like a glitch in a field people are already nervous
                about. */}
            <TextInput
              ref={codeRef}
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              placeholderTextColor={color.inkFaint}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              maxLength={6}
              style={styles.codeInput}
              onSubmitEditing={check}
            />
            <Primary
              onPress={check}
              busy={busy}
              label="Verify"
              Icon={ShieldCheck}
              style={{ marginTop: space.lg }}
            />
            <View style={styles.codeFoot}>
              <Pressable onPress={back}>
                <Text style={styles.footLink}>Change number</Text>
              </Pressable>
              <Pressable onPress={sendCode} disabled={cooldown > 0}>
                <View style={styles.resend}>
                  {cooldown > 0 && <Clock size={13} color={color.inkFaint} strokeWidth={2.4} />}
                  <Text style={[styles.footLink, cooldown > 0 ? styles.footMuted : styles.footBrand]}>
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>
        )}

        {(step === 'store' || step === 'match') && (
          <View style={{ gap: space.lg }}>
            {step === 'match' && (
              <>
                <Field
                  label="Your name"
                  value={name}
                  onChangeText={setName}
                  placeholder="Your full name"
                  autoComplete="name"
                />
                <Field
                  label="Business name (optional)"
                  value={business}
                  onChangeText={setBusiness}
                  placeholder="Your business"
                  autoComplete="organization"
                />
              </>
            )}

            <View>
              <Text style={styles.label}>
                {step === 'store' ? 'Your store' : 'Which store do you buy from?'}
              </Text>
              <StoreChoice value={storeId} onChange={setStoreId} />
            </View>

            {step === 'store' ? (
              <Primary onPress={finishRegistration} label="Create my account" Icon={Sparkles} />
            ) : (
              <>
                <Primary onPress={sendMatch} label="Submit" Icon={ArrowRight} />
                <Text style={styles.fine}>
                  A person checks every match before any account is linked, so nobody can reach
                  your history by guessing your details.
                </Text>
              </>
            )}
          </View>
        )}

        {step === 'queued' && (
          <View style={styles.card}>
            <ShieldCheck size={28} color={color.brand} strokeWidth={2.2} />
            <Text style={styles.queuedTitle}>{formatPhone(phone)} verified</Text>
            <Text style={styles.queuedBody}>
              We have your details. Once our team links your records, your orders, rewards and
              balance appear here automatically.
            </Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const HEADINGS: Record<Step, { title: string; body: string }> = {
  gate: {
    title: 'Welcome',
    body: 'Fresh meat, fish and farm produce, and a few good nights out.',
  },
  details: { title: 'Tell us about you', body: 'Just a name to start. You can add the rest later.' },
  phone: { title: 'What’s your number?', body: 'We’ll text you a code to confirm it’s you.' },
  code: { title: 'Check your messages', body: '' },
  store: {
    title: 'Where do you shop?',
    body: 'Pick the store you collect from. It sets what we can sell you.',
  },
  match: {
    title: 'Help us find you',
    body: 'That number is not on your record yet. Tell us who you are and our team will link it.',
  },
  queued: { title: 'We’re on it', body: 'Our team will match your details and confirm on WhatsApp.' },
};

/* ─────────── pieces ─────────── */

function GateCard({
  emoji,
  title,
  body,
  onPress,
}: {
  emoji: string;
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.gate, pressed && styles.pressed]}>
      <View style={styles.gateEmoji}>
        <Text style={{ fontSize: 24 }}>{emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.gateTitle}>{title}</Text>
        <Text style={styles.gateBody}>{body}</Text>
      </View>
      <ArrowRight size={17} color={color.inkFaint} strokeWidth={2.4} />
    </Pressable>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput placeholderTextColor={color.inkFaint} style={styles.input} {...props} />
      </View>
    </View>
  );
}

function Primary({
  onPress,
  label,
  Icon,
  busy,
  style,
}: {
  onPress: () => void;
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  busy?: boolean;
  style?: object;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [styles.primary, pressed && styles.pressed, style]}>
      {busy ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <>
          <Text style={styles.primaryText}>{label}</Text>
          <Icon size={18} color="#fff" strokeWidth={2.5} />
        </>
      )}
    </Pressable>
  );
}

function StoreChoice({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <View style={{ gap: space.sm }}>
      {STORES.map((s) => {
        const on = s.id === value;
        return (
          <Pressable
            key={s.id}
            onPress={() => onChange(s.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.store, on && styles.storeOn]}>
            <MapPin size={16} color={on ? color.brand : color.inkFaint} strokeWidth={2.3} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.storeName, on && { color: color.brand }]}>{s.name}</Text>
              {!!s.area && <Text style={styles.storeArea}>{s.area}</Text>}
            </View>
            {on && <Check size={15} color={color.brand} strokeWidth={3} />}
          </Pressable>
        );
      })}
    </View>
  );
}

function MockBanner({ code }: { code: string }) {
  return (
    <View style={styles.mock}>
      <Text style={styles.mockLabel}>PROTOTYPE: NO SMS SENT</Text>
      <Text style={styles.mockBody}>
        Your code is <Text style={styles.mockCode}>{code}</Text>. A real build sends this by SMS
        and never shows it on screen.
      </Text>
    </View>
  );
}

function DemoHint({ onPick }: { onPick: (phone: string) => void }) {
  return (
    <View style={styles.demo}>
      <Text style={styles.label}>Demo accounts</Text>
      <View style={{ gap: space.sm }}>
        {DEMO_NUMBERS.map((d) => (
          <Pressable key={d.phone} onPress={() => onPick(d.phone)} style={styles.demoRow}>
            <Text style={styles.demoName}>{d.name}</Text>
            <Text style={styles.demoPhone}>{formatPhone(d.phone)}</Text>
          </Pressable>
        ))}
        <Text style={styles.fine}>
          Or type any other number to see the profile-match flow.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { paddingHorizontal: 22, flexGrow: 1, justifyContent: 'center' },

  head: { marginBottom: space.xxl },
  backBtn: {
    height: 40,
    width: 40,
    borderRadius: 20,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.lg,
    ...shadow.card,
  },
  logo: { fontFamily: font.extrabold, fontSize: 24, color: color.brand, letterSpacing: -0.7, marginBottom: space.xl },
  logoLight: { fontFamily: font.medium, color: color.ink },
  title: { ...type.display, color: color.ink, lineHeight: 34 },
  body: { ...type.body, color: color.inkDim, marginTop: space.sm, lineHeight: 21 },

  label: { ...type.label, color: color.inkFaint, marginBottom: space.sm },

  gate: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    ...shadow.card,
  },
  gateEmoji: {
    height: 48,
    width: 48,
    borderRadius: 14,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: { fontFamily: font.bold, fontSize: 15, color: color.ink, letterSpacing: -0.2 },
  gateBody: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 2 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },

  inputRow: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    height: 56,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...shadow.card,
  },
  input: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: color.ink, height: '100%' },

  codeInput: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    height: 68,
    textAlign: 'center',
    fontFamily: font.mono,
    fontSize: 28,
    letterSpacing: 8,
    color: color.ink,
    ...shadow.card,
  },
  codeFoot: {
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footLink: { fontFamily: font.bold, fontSize: 13, color: color.inkDim, ...numeric },
  footBrand: { color: color.brand },
  footMuted: { color: color.inkFaint },

  checkRow: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    ...shadow.card,
  },
  checkbox: {
    height: 20,
    width: 20,
    borderRadius: 6,
    backgroundColor: color.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkLabel: { fontFamily: font.bold, fontSize: 15, color: color.ink },

  primary: {
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  primaryText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },

  store: {
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    paddingHorizontal: space.lg,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    ...shadow.card,
  },
  storeOn: { backgroundColor: color.brandWash },
  storeName: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  storeArea: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },

  mock: {
    backgroundColor: color.amberWash,
    borderRadius: radius.tile,
    padding: 14,
    marginBottom: space.lg,
  },
  mockLabel: { ...type.label, color: color.warn, marginBottom: 4 },
  mockBody: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, lineHeight: 19 },
  mockCode: { fontFamily: font.monoBold, color: color.ink, letterSpacing: 1.5 },

  demo: {
    marginTop: space.xxl,
    paddingTop: space.xl,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  demoRow: {
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    height: 46,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...shadow.card,
  },
  demoName: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  demoPhone: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim },

  fine: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, lineHeight: 18 },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: 20,
    ...shadow.card,
  },
  queuedTitle: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, marginTop: space.md },
  queuedBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 4,
    lineHeight: 20,
  },
});
