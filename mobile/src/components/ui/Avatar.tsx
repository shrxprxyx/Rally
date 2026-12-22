import { View } from 'react-native';
import { initialsOf } from '../../lib/initials';
import { Text } from './Text';

// A round badge with a person's initials. Decoration: the person's name is read out where it matters.
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center rounded-full border border-line bg-brand-soft"
      style={{ width: size, height: size }}
    >
      <Text variant="label" style={{ fontSize: size * 0.34, lineHeight: size * 0.42 }}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}
