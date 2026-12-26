import { RoleTabs, type TabDef } from '../../src/components/RoleTabs';

const tabs: TabDef[] = [
  { name: 'index', title: 'Dashboard', icon: 'bar-chart-2' },
  { name: 'bookings', title: 'Bookings', icon: 'calendar' },
  { name: 'facilities', title: 'Facilities', icon: 'home' },
];

export default function Layout() {
  return <RoleTabs tabs={tabs} hidden={['facilities/create', 'facilities/[id]', 'manage-court/[id]']} />;
}
