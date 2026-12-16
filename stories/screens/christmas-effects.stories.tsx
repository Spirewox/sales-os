import type { Meta, StoryObj } from '@storybook/nextjs';
import ChristmasLayer from '@/components/seasonal/christmas-layer';
import { FairyLights, SantaHat, SidebarGarland, SnowDrift } from '@/components/seasonal/decorations';
import { SleighTeam } from '@/components/seasonal/reindeer';
import { BolaCanvas } from '@/components/assistant/bola-canvas';
import { Button } from '@/components/ui/button';

/** A stand-in page area, so the effects can be judged against real surfaces in both themes. */
function Frame() {
  return (
    <div className="relative flex h-dvh overflow-hidden bg-background">
      <aside className="relative w-64 shrink-0 border-r border-sidebar-border bg-sidebar p-5">
        <p className="text-sm font-semibold text-sidebar-foreground">Sales OS</p>
        <SidebarGarland className="absolute top-0 right-14" />
      </aside>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <main className="flex-1 space-y-4 p-10">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Click empty background for a puff of snow. The reindeer cross about 7 seconds in; click them as they pass.</p>
          <div className="grid max-w-3xl grid-cols-3 gap-4">
            {['Sales today', 'Open credits', 'New customers'].map((t) => (
              <div key={t} className="rounded-xl border bg-card p-4">
                <p className="text-xs text-muted-foreground">{t}</p>
                <p className="text-xl font-semibold tabular-nums">128</p>
              </div>
            ))}
          </div>
        </main>
        <FairyLights className="absolute inset-x-0 top-0 z-30" />
        <SnowDrift className="absolute inset-x-0 bottom-0 z-30" />
      </div>
      <ChristmasLayer />
    </div>
  );
}

const meta: Meta = {
  title: 'Screens/Christmas effects',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Seasonal layer for the signed-in app, 1 December to 6 January: snow, fairy lights, a drift, a sidebar garland, a reindeer flight and a hat for Bola. Nothing takes pointer events; reduced motion shows still decorations. Off on POS and kitchen, and switchable from the account menu.',
      },
    },
  },
};
export default meta;

export const Page: StoryObj = { render: () => <Frame /> };

export const Pieces: StoryObj = {
  render: () => (
    <div className="space-y-6 p-6">
      <div className="relative h-10 overflow-hidden rounded-xl border bg-background"><FairyLights /></div>
      <svg viewBox="0 0 240 70" className="w-72"><SleighTeam /></svg>
      <div className="flex items-end gap-6">
        <div className="rounded-xl border bg-sidebar"><SidebarGarland /></div>
        <SantaHat className="size-16" />
        {/* the same button, box and hat placement as the corner button in components/assistant/assistant.tsx */}
        <Button type="button" variant="ghost" size="icon-lg" aria-label="Ask Bola, your Sales OS helper" className="relative mt-8 h-24 w-20">
          <BolaCanvas mood="idle" className="h-24 w-20" />
          <SantaHat className="absolute -top-7.5 left-5 size-10" />
        </Button>
      </div>
      <div className="w-96 rounded-xl border bg-background pt-6"><SnowDrift /></div>
    </div>
  ),
};
