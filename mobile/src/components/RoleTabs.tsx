import { Tabs } from 'expo-router';
import { Icon, type IconName } from './ui';
import { useTheme } from '../theme/ThemeProvider';

export type TabDef = { name: string; title: string; icon: IconName };

// The bottom tab bar for a role's home: the surface colour, a hairline on top, the selected tab in white and the rest grey.
// The player and the owner differ only in their list of tabs, so both layouts pass theirs here. Each tab owns its own header
// (most draw their own title inside the screen), so the navigator's header is off.
export function RoleTabs({ tabs, hidden = [] }: { tabs: TabDef[]; hidden?: string[] }) {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.fg,
        tabBarInactiveTintColor: colors.fgMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, borderTopWidth: 1, elevation: 0 },
        tabBarLabelStyle: { fontFamily: 'Inter_500Medium', fontSize: 12 },
      }}
    >
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title, tabBarIcon: ({ focused }) => <Icon name={icon} size={22} tone={focused ? 'fg' : 'fgMuted'} /> }}
        />
      ))}
      {/* Screens that belong to a tab but are not tabs themselves, such as a court's details. Opened by a link, not the bar. */}
      {hidden.map((name) => (
        <Tabs.Screen key={name} name={name} options={{ href: null }} />
      ))}
    </Tabs>
  );
}
