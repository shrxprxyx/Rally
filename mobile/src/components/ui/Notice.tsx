import { View } from 'react-native';
import { Icon, type IconName, type IconTone } from './Icon';
import { Text } from './Text';

type Tone = 'danger' | 'info';

const LOOK: Record<Tone, { box: string; text: string; icon: IconName; iconTone: IconTone }> = {
  danger: { box: 'bg-danger-soft', text: 'text-danger-soft-fg', icon: 'alert-circle', iconTone: 'dangerSoftFg' },
  info: { box: 'bg-info-soft', text: 'text-info-soft-fg', icon: 'mail', iconTone: 'infoSoftFg' },
};

// A message about a whole form rather than one field: "Can't reach Rally", or "Check your email". It is announced to
// the screen reader when it appears.
export function Notice({ message, tone = 'danger' }: { message: string; tone?: Tone }) {
  const look = LOOK[tone];
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" className={`flex-row items-start gap-3 rounded-2xl px-4 py-3 ${look.box}`}>
      <View className="pt-0.5">
        <Icon name={look.icon} size={18} tone={look.iconTone} />
      </View>
      <Text variant="label" className={`flex-1 ${look.text}`}>
        {message}
      </Text>
    </View>
  );
}
