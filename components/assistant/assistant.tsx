'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowUpRight, Loader2, Send, X } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { useAssistant } from '@/hooks/use-assistant';
import { DEFAULT_PERIOD, periodToApiParams } from '@/hooks/use-insights-api';
import { useHubScopeFilter } from '@/hooks/use-hub-scope';
import { hasPermission, type Permission } from '@/lib/permissions';
import type { AskBlock, AskResult } from '@/lib/ask';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { SantaHat, useFestiveActive } from '@/components/seasonal/festive';
import { BolaCanvas } from './bola-canvas';
import type { BolaMood } from './bola-model';

/**
 * Bola, the Sales OS assistant: lives in the bottom-right corner of every page and opens a chat.
 * She answers questions about the business (people with analytics access), takes people to pages,
 * and shows how to do things, always within what their role allows. She steps aside for bars pinned
 * to the bottom, stays off the Ask page (which is the same chat, full size) and off for cashiers.
 */

type Turn = { id: number; question: string; answer?: AskResult; error?: string };

const HIDE_KEY = 'bola-hidden';
const GREETED_KEY = 'bola-greeted';
/** Spacing steps Bola can sit at, lowest first, so she clears a bar without inline lengths. */
const LIFTS = ['bottom-4', 'bottom-20', 'bottom-28', 'bottom-36', 'bottom-44'] as const;
const LIFT_PX = [16, 80, 112, 144, 176];

/** How high the bars pinned to the bottom reach, so Bola can sit just above them. */
function useBottomBarLift(): (typeof LIFTS)[number] {
  const [lift, setLift] = useState<(typeof LIFTS)[number]>('bottom-4');
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let reach = 0;
        document.querySelectorAll<HTMLElement>('[data-bottom-bar]').forEach((el) => {
          const r = el.getBoundingClientRect();
          // A bar counts when it sits on the bottom edge or floats just above it (bars use bottom-4).
          if (r.height > 0 && r.bottom > window.innerHeight - 32) reach = Math.max(reach, window.innerHeight - r.top);
        });
        const i = LIFT_PX.findIndex((px) => px >= reach + 8);
        setLift(LIFTS[reach === 0 ? 0 : i === -1 ? LIFTS.length - 1 : i]);
      });
    };
    measure();
    const watch = new MutationObserver(measure);
    watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', measure);
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); cancelAnimationFrame(frame); };
  }, []);
  return lift;
}

export function Assistant() {
  const { user } = useAuth();
  const pathname = usePathname();
  const search = useSearchParams();
  const onAsk = pathname === '/analytics' && search.get('tab') === 'reports' && search.get('mode') === 'ask';
  const [hidden, setHidden] = useState(() => typeof window !== 'undefined' && sessionStorage.getItem(HIDE_KEY) === '1');
  // Off for cashiers and on the till (POS only), and on Ask, which is the same chat at full size.
  if (!user || user.roleName === 'cashier' || pathname.startsWith('/pos') || onAsk || hidden) return null;
  return <AssistantCorner onHide={() => { sessionStorage.setItem(HIDE_KEY, '1'); setHidden(true); }} />;
}

function AssistantCorner({ onHide }: Readonly<{ onHide: () => void }>) {
  const { user } = useAuth();
  const pathname = usePathname();
  const search = useSearchParams();
  const hubScope = useHubScopeFilter();
  const lift = useBottomBarLift();
  const festive = useFestiveActive();
  const ask = useAssistant();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [threadId, setThreadId] = useState<string | undefined>();
  const [mood, setMood] = useState<BolaMood>('wave');
  const [greeting, setGreeting] = useState(false);
  const moodTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const endRef = useRef<HTMLDivElement>(null);
  const turnSeq = useRef(0);

  /** A mood for a while, then back to resting. */
  const flash = (m: BolaMood, ms: number) => {
    clearTimeout(moodTimer.current);
    setMood(m);
    moodTimer.current = setTimeout(() => setMood('idle'), ms);
  };

  // Hello on arrival: a wave (the starting mood), and once a session a short greeting bubble.
  useEffect(() => {
    moodTimer.current = setTimeout(() => setMood('idle'), 3000);
    if (sessionStorage.getItem(GREETED_KEY) !== '1') {
      const show = setTimeout(() => { setGreeting(true); sessionStorage.setItem(GREETED_KEY, '1'); }, 1500);
      const hide = setTimeout(() => setGreeting(false), 9000);
      return () => { clearTimeout(show); clearTimeout(hide); clearTimeout(moodTimer.current); };
    }
    return () => clearTimeout(moodTimer.current);
  }, []);

  // Dozes off after a quiet minute with the chat closed; wakes when someone comes near.
  useEffect(() => {
    if (open || mood !== 'idle') return;
    const sleep = setTimeout(() => setMood('sleeping'), 60_000);
    return () => clearTimeout(sleep);
  }, [open, mood]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [turns, ask.isPending]);

  const suggestions = useMemo(() => {
    const all: [Permission | null, string][] = [
      ['credits.view', 'Take me to overdue credits'],
      ['sales.create', 'How do I record a sale?'],
      ['analytics.view', 'How are sales this month?'],
      ['customers.create', 'How do I add a customer?'],
      ['inventory.view', 'Take me to inventory'],
      [null, 'What is this page for?'],
    ];
    return all.filter(([p]) => !p || hasPermission(user, p)).map(([, s]) => s).slice(0, 4);
  }, [user]);

  const send = (text: string) => {
    const question = text.trim();
    if (!question || ask.isPending) return;
    setQ('');
    const id = ++turnSeq.current;
    setTurns((t) => [...t, { id, question }]);
    const page = `${pathname}${search.toString() ? `?${search.toString()}` : ''}`;
    ask.mutate(
      { question, page, thread_id: threadId, ...(hubScope.hubIdForApi ? { hub_id: hubScope.hubIdForApi } : {}), ...periodToApiParams({ preset: DEFAULT_PERIOD }) },
      {
        onSuccess: (r) => {
          if (r.thread_id) setThreadId(r.thread_id);
          setTurns((t) => t.map((x) => (x.id === id ? { ...x, answer: r } : x)));
          const pointing = r.blocks?.some((b) => b.type === 'link' || b.type === 'steps');
          flash(!r.ok ? 'puzzled' : pointing ? 'point' : 'happy', !r.ok ? 3000 : 2600);
        },
        onError: (e) => {
          setTurns((t) => t.map((x) => (x.id === id ? { ...x, error: e instanceof Error ? e.message : 'Bola could not answer that. Try again.' } : x)));
          flash('puzzled', 3000);
        },
      },
    );
  };

  // While Bola works on an answer she thinks, whatever she was doing.
  const shown: BolaMood = ask.isPending ? 'thinking' : mood;

  const openChat = () => { setGreeting(false); setOpen(true); flash('wave', 1800); };

  return (
    <>
      <div className={cn('fixed right-4 z-40 md:right-6', lift)}>
        {greeting && !open && (
          <div role="status" className="absolute right-full bottom-10 mr-2 w-max max-w-56 rounded-xl border bg-card p-3 text-sm shadow-lg">
            <p>Hi, I&apos;m Bola. Need a hand? Ask me anything.</p>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="Close the greeting" className="absolute top-1 right-1" onClick={() => setGreeting(false)}>
              <X aria-hidden />
            </Button>
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Ask Bola, your Sales OS helper"
          aria-expanded={open}
          className="relative h-24 w-20"
          onClick={openChat}
          onMouseEnter={() => { if (mood === 'idle' || mood === 'sleeping') flash('wave', 1800); }}
        >
          <BolaCanvas mood={shown} className="h-24 w-20" />
          {festive && <SantaHat className="absolute -top-7.5 left-5 size-10" />}
        </Button>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader className="flex-row items-center gap-3 border-b">
            <BolaCanvas mood={shown} className="h-20 w-16 shrink-0" />
            <div className="min-w-0 flex-1">
              <SheetTitle>Bola</SheetTitle>
              <SheetDescription>Your Sales OS helper. I can answer questions, take you to a page or show you how to do things.</SheetDescription>
              <Button type="button" variant="link" size="xs" onClick={() => { setOpen(false); onHide(); }}>
                Hide Bola until next time
              </Button>
            </div>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4" aria-live="polite">
            {turns.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Try one of these:</p>
                {suggestions.map((s) => (
                  <Button key={s} type="button" variant="outline" size="sm" className="mr-2" onClick={() => send(s)}>{s}</Button>
                ))}
              </div>
            )}
            {turns.map((t) => (
              <div key={t.id} className="space-y-2">
                <p className="ml-auto w-fit max-w-full rounded-xl bg-muted px-3 py-2 text-sm font-medium">{t.question}</p>
                {t.answer && <Reply answer={t.answer} threadId={threadId} onNavigate={() => setOpen(false)} />}
                {t.error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{t.error}</p>}
                {!t.answer && !t.error && (
                  <p className="flex w-fit items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                    {ask.statusText ? `${ask.statusText}…` : 'Bola is thinking…'}
                  </p>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <form className="flex items-end gap-2 border-t p-4" onSubmit={(e) => { e.preventDefault(); send(q); }}>
            <label htmlFor="bola-question" className="sr-only">Ask Bola</label>
            <Textarea
              id="bola-question"
              rows={1}
              value={q}
              maxLength={500}
              placeholder="Ask Bola anything"
              className="max-h-32 min-h-10 resize-none"
              onChange={(e) => { setQ(e.target.value); if (!ask.isPending) setMood(e.target.value ? 'listening' : 'idle'); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(q); } }}
            />
            <Button type="submit" size="control" disabled={!q.trim() || ask.isPending} aria-busy={ask.isPending || undefined}>
              <Send aria-hidden /> Ask
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** One of Bola's replies: her words, then links, steps and figures; charts and lists open in Ask. */
function Reply({ answer, threadId, onNavigate }: Readonly<{ answer: AskResult; threadId?: string; onNavigate: () => void }>) {
  const blocks: AskBlock[] = answer.blocks?.length ? answer.blocks : [{ type: 'text', text: answer.narrative }];
  const more = blocks.some((b) => b.type === 'chart' || b.type === 'table' || b.type === 'records') || (!answer.blocks?.length && answer.rows.length > 0);
  return (
    <div className="w-fit max-w-full space-y-3 rounded-xl border bg-card p-3 text-sm">
      {blocks.map((b, i) => {
        if (b.type === 'text') return <p key={i} className="leading-relaxed">{b.text}</p>;
        if (b.type === 'link') {
          return (
            <Button key={i} variant="outline" size="sm" render={<Link href={b.href} onClick={onNavigate} />} nativeButton={false}>
              <ArrowUpRight aria-hidden /> {b.label}
            </Button>
          );
        }
        if (b.type === 'steps') {
          return (
            <div key={i} className="space-y-2">
              <p className="font-medium">{b.title}</p>
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">{b.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              {b.link && (
                <Button variant="outline" size="sm" render={<Link href={b.link.href} onClick={onNavigate} />} nativeButton={false}>
                  <ArrowUpRight aria-hidden /> {b.link.label}
                </Button>
              )}
            </div>
          );
        }
        if (b.type === 'kpis') {
          return (
            <dl key={i} className="grid grid-cols-2 gap-x-4 gap-y-2">
              {b.items.slice(0, 6).map((it) => (
                <div key={it.label} className="min-w-0">
                  <dt className="truncate text-xs text-muted-foreground">{it.label}</dt>
                  <dd className="font-semibold tabular-nums">{it.kind === 'label' ? it.text : it.kind === 'money' ? `₦${Math.round(it.value).toLocaleString('en-NG')}` : it.kind === 'percent' ? `${Math.round(it.value * 10) / 10}%` : Math.round(it.value).toLocaleString('en-NG')}</dd>
                </div>
              ))}
            </dl>
          );
        }
        return null;
      })}
      {more && threadId && (
        <Button variant="link" size="sm" render={<Link href={`/analytics?tab=reports&mode=ask&thread=${threadId}`} onClick={onNavigate} />} nativeButton={false}>
          See the full answer in Ask
        </Button>
      )}
    </div>
  );
}
