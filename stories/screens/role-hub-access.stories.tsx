import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs';
import { RoleHubAccess, type HubAccessMode } from '@/app/(app)/settings/role-hub-access';
import type { Hub } from '@/types';

const hubs: Hub[] = [
  { id: 'lagos', name: 'Lagos', isActive: true, locationType: 'hub' },
  { id: 'crownland', name: 'Crownland', isActive: true, locationType: 'hub' },
] as Hub[];

const meta: Meta<typeof RoleHubAccess> = { title: 'Screens/Role hub access', component: RoleHubAccess };
export default meta;
type Story = StoryObj<typeof RoleHubAccess>;

function Editable() {
  const [mode, setMode] = useState<HubAccessMode>('selected');
  const [locations, setLocations] = useState(['lagos']);
  return <RoleHubAccess mode={mode} hubs={hubs} locations={locations} onChange={(next, ids) => {
    setMode(next);
    setLocations(ids);
  }} />;
}

export const SelectedHubs: Story = { render: () => <Editable /> };
export const CompanyAdmin: Story = { args: { mode: 'all', hubs, locations: [] } };
