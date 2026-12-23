import { RoleTabs, type TabDef } from '../../src/components/RoleTabs';

// SRS section 11.4. Games arrive in Phase 2.
const tabs: TabDef[] = [
  { name: 'index', title: 'Courts', icon: 'map-pin' },
  { name: 'bookings', title: 'Bookings', icon: 'calendar' },
  { name: 'wallet', title: 'Wallet', icon: 'credit-card' },
  { name: 'profile', title: 'Profile', icon: 'user' },
];

export default function Layout() {
  return <RoleTabs tabs={tabs} hidden={['courts/[id]', 'bookings/[id]']} />;
}
