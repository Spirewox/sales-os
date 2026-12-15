'use client';

import { FilterSelect } from '@/components/app';
import type { Hub } from '@/types';
import { LocationsPicker } from './locations-picker';

export type HubAccessMode = 'all' | 'selected' | 'assigned';

const modes: { value: HubAccessMode; label: string }[] = [
  { value: 'all', label: 'All hubs' },
  { value: 'selected', label: 'Selected hubs' },
  { value: 'assigned', label: 'Use user assignments' },
];

export function RoleHubAccess({ mode, hubs, locations, onChange }: Readonly<{
  mode: HubAccessMode;
  hubs: Hub[];
  locations: string[];
  onChange?: (mode: HubAccessMode, ids: string[]) => void;
}>) {
  if (!onChange) return <p className="text-sm text-muted-foreground">{modes.find((option) => option.value === mode)?.label}</p>;

  return (
    <div className="space-y-3">
      <FilterSelect
        ariaLabel="Hub access"
        value={mode}
        onChange={(value) => {
          const option = modes.find((entry) => entry.value === value);
          if (option) onChange(option.value, locations);
        }}
        options={modes}
      />
      {mode === 'selected' && (
        <LocationsPicker hubs={hubs} editableIds={new Set(hubs.filter((hub) => hub.isActive).map((hub) => hub.id))} value={locations} onChange={(ids) => onChange('selected', ids)} idPrefix="role-scope" />
      )}
    </div>
  );
}
