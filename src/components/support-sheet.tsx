import { Check, ChevronLeft, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { toast } from '@/components/toast';
import { KINDS, type MessageKind, raiseMessage, TOPICS, type Topic } from '@/lib/support';
import { color, font, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Telling us something went wrong.
 *
 * Three steps, each on its own screen, because the alternative — one form
 * with a kind picker, a topic picker and a text box — asks someone who is
 * already annoyed to make three decisions before they can say anything.
 *
 * The kind comes first and it is phrased as a sentence the customer would
 * actually say ("Something went wrong"), not as a CRM category name
 * ("Complaint"). The mapping to the CRM's own vocabulary happens in
 * lib/support.ts, which is where it belongs.
 *
 * Nothing here promises a response time. We do not control staffing, and a
 * promise the shop cannot keep is worse than no promise.
 */
export function SupportSheet({
  open,
  onClose,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  onSent: () => void;
}) {
  const [kind, setKind] = useState<MessageKind | null>(null);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [body, setBody] = useState('');

  const step = kind === null ? 'kind' : topic === null ? 'topic' : 'body';

  const reset = () => {
    setKind(null);
    setTopic(null);
    setBody('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const back = () => {
    if (step === 'body') setTopic(null);
    else if (step === 'topic') setKind(null);
  };

  const send = () => {
    if (!kind || !topic) return;
    if (body.trim().length < 4) {
      toast('Tell us a bit more first', 'error');
      return;
    }
    raiseMessage(kind, topic, body);
    reset();
    onSent();
    // Deliberately no "we'll reply within X" — see the note above.
    toast('Sent. You can see it under Messages.');
  };

  const title =
    step === 'kind'
      ? 'What would you like to tell us?'
      : step === 'topic'
        ? 'What is it about?'
        : KINDS.find((k) => k.key === kind)?.label ?? '';

  return (
    <Sheet open={open} onClose={close} avoidKeyboard>
            <View style={styles.head}>
              {step !== 'kind' ? (
                <Pressable onPress={back} hitSlop={14} accessibilityLabel="Back">
                  <ChevronLeft size={22} color={color.ink} strokeWidth={2.6} />
                </Pressable>
              ) : (
                <View style={{ width: 22 }} />
              )}
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>
              <Pressable onPress={close} hitSlop={14} accessibilityLabel="Close">
                <X size={20} color={color.inkDim} strokeWidth={2.4} />
              </Pressable>
            </View>

            {step === 'kind' &&
              KINDS.map((k) => (
                <Pressable
                  key={k.key}
                  onPress={() => setKind(k.key)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.option, pressed && { opacity: 0.85 }]}>
                  <Text style={styles.emoji}>{k.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optionTitle}>{k.label}</Text>
                    <Text style={styles.optionBlurb}>{k.blurb}</Text>
                  </View>
                </Pressable>
              ))}

            {step === 'topic' && (
              <View style={styles.topics}>
                {TOPICS.map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setTopic(t)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.topic, pressed && { opacity: 0.85 }]}>
                    <Text style={styles.topicText}>{t}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            {step === 'body' && (
              <>
                <View style={styles.chosen}>
                  <Text style={styles.chosenText}>{topic}</Text>
                </View>
                <TextInput
                  value={body}
                  onChangeText={setBody}
                  placeholder="Tell us what happened, in your own words."
                  placeholderTextColor={color.inkFaint}
                  multiline
                  autoFocus
                  textAlignVertical="top"
                  accessibilityLabel="Your message"
                  style={styles.input}
                />
                <Pressable
                  onPress={send}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.send, pressed && { opacity: 0.9 }]}>
                  <Check size={18} color="#fff" strokeWidth={3} />
                  <Text style={styles.sendText}>Send to FudFarmer</Text>
                </Pressable>
                <Text style={styles.fine}>
                  This goes to the team who handle your account. You will see their reply here.
                </Text>
              </>
            )}
    </Sheet>
  );
}

const styles = StyleSheet.create({

  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.lg,
  },
  title: { flex: 1, ...type.h2, color: color.ink },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.sm,
    ...shadow.card,
  },
  emoji: { fontSize: 26 },
  optionTitle: { fontFamily: font.extrabold, fontSize: 15, color: color.ink },
  optionBlurb: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 2,
    lineHeight: 18,
  },

  topics: { gap: space.sm },
  topic: {
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    paddingHorizontal: space.lg,
    height: 52,
    justifyContent: 'center',
    ...shadow.card,
  },
  topicText: { fontFamily: font.bold, fontSize: 15, color: color.ink },

  chosen: {
    alignSelf: 'flex-start',
    backgroundColor: color.brandWash,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginBottom: space.md,
  },
  chosenText: { fontFamily: font.extrabold, fontSize: 11, color: color.brand },
  input: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    minHeight: 136,
    fontFamily: font.medium,
    fontSize: 15,
    color: color.ink,
    lineHeight: 21,
    ...shadow.card,
  },
  send: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  sendText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },
  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    marginTop: space.md,
    lineHeight: 17,
  },
});
