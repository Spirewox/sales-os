'use client';

import { useCallback, useMemo, useState } from 'react';
import { useUrlState } from '@/hooks/use-url-state';
import { useDataScope } from '@/hooks/use-data-scope';
import { useHubs } from '@/hooks/use-queries';
import { useHubContext } from '@/contexts/hub-context';

import { HAS_API } from '@/lib/require-api';
import { allLocationsLabel, resolveFilterHub, visibleHubs } from '@/lib/hub-visibility';
import { hasOutlet, locationsFor, type LocationKind } from '@/lib/location-kinds';

/** The URL key a page's own location filter is kept in. */
export const PAGE_LOCATION_PARAM = 'loc';

/**
 * A page's location filter. It starts from the app-wide location (the sidebar switcher), and a
 * choice made on the page only narrows that page: it is kept in the URL (?loc=), so it survives a
 * refresh or a shared link, and never changes the app-wide location or other pages.
 *
 * `kind` says which locations the page's picker offers: stock and finance pages include Kitchens,
 * Outlet-only pages (POS) leave them out, kitchen pages offer only Kitchens (see lib/location-kinds).
 */
/**
 * Whether the signed-in person has an Outlet to record a manual sale at. Company-wide users always do;
 * someone who works only at a Kitchen does not (Kitchen sales come from Kitchen jobs).
 */
export function useHasOutlet(): boolean {
  const { canSwitchHubs: isGlobal, hubId, visibleHubIds } = useDataScope();
  const { data: hubs } = useHubs();
  const visibleKey = visibleHubIds.join(',');
  return useMemo(
    () => isGlobal || hasOutlet(visibleHubs(hubs ?? [], { isGlobal, hubId, visibleHubIds: visibleKey ? visibleKey.split(',') : [] })),
    [hubs, isGlobal, hubId, visibleKey],
  );
}

export function useHubScopeFilter(kind: LocationKind = 'stock') {
  const shared = useHubContext();
  const { get, set } = useUrlState();
  const fromUrl = get(PAGE_LOCATION_PARAM);
  const selected = fromUrl ?? shared?.selectedHub ?? 'All';
  const setSelected = useCallback((name: string) => set({ [PAGE_LOCATION_PARAM]: name }), [set]);
  return useHubScope(selected, setSelected, kind);
}

/** The app-wide location, for the sidebar switcher: choosing here scopes every page. */
export function useAppHubScopeFilter() {
  const shared = useHubContext();
  const [localHub, setLocalHub] = useState<string>('All');
  return useHubScope(shared?.selectedHub ?? localHub, shared?.setSelectedHub ?? setLocalHub);
}

function useHubScope(selectedHub: string, setFilterHub: (name: string) => void, kind: LocationKind = 'stock') {
  const { canSwitchHubs: isGlobal, hubId, hubName, visibleHubIds } = useDataScope();
  const { data: hubs = [] } = useHubs();
  // The API returns permitted locations. Also constrain cached results while a session changes:
  // a manager of several locations sees exactly those, others their hub and its RSPs.
  const visibleKey = visibleHubIds.join(',');
  const activeHubs = useMemo(
    () => locationsFor(kind, visibleHubs(hubs, { isGlobal, hubId, visibleHubIds: visibleKey ? visibleKey.split(',') : [] })),
    [hubs, isGlobal, hubId, visibleKey, kind],
  );
  const canSwitchHubs = isGlobal || activeHubs.length > 1;

  const lockedHubName = useMemo(() => {
    if (hubName && activeHubs.some((hub) => hub.id === hubId)) return hubName;
    if (hubId) {
      const match = activeHubs.find((h) => h.id === hubId);
      if (match) return match.name;
    }
    return activeHubs[0]?.name ?? '';
  }, [hubName, hubId, activeHubs]);

  // A location this user cannot see (a link from an admin, say) falls back to all of theirs.
  const filterHub = resolveFilterHub(selectedHub, activeHubs);

  const hubIdForApi = useMemo(() => {
    if (!HAS_API || !canSwitchHubs || filterHub === 'All') return undefined;
    return activeHubs.find((h) => h.name === filterHub)?.id;
  }, [canSwitchHubs, filterHub, activeHubs]);

  const hubOptions = useMemo(
    () => (canSwitchHubs ? ['All', ...activeHubs.map((h) => h.name)] : []),
    [canSwitchHubs, activeHubs],
  );

  const hubOptionsDetailed = useMemo(
    () =>
      canSwitchHubs
        ? activeHubs.map((h) => ({
            id: h.id,
            name: h.name,
            locationType: h.locationType,
          }))
        : [],
    [canSwitchHubs, activeHubs],
  );

  const matchesHub = (locationName: string | undefined) =>
    filterHub === 'All' || locationName === filterHub;

  const defaultHubName = isGlobal
    ? activeHubs[0]?.name ?? lockedHubName
    : lockedHubName;

  const defaultHubId = useMemo(() => {
    const name = defaultHubName;
    return activeHubs.find((h) => h.name === name)?.id;
  }, [defaultHubName, activeHubs, hubId]);

  return {
    canSwitchHubs,
    /** "All locations" for an admin, "All my locations" for a manager of several. */
    allLabel: allLocationsLabel(isGlobal),
    hubName: lockedHubName,
    filterHub,
    setFilterHub,
    hubIdForApi,
    hubOptions,
    hubOptionsDetailed,
    activeHubs,
    matchesHub,
    defaultHubName,
    defaultHubId,
  };
}

export type HubScopeFilter = ReturnType<typeof useHubScopeFilter>;
