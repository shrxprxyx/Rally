import { Image, View } from 'react-native';
import { initialsOf } from '../../lib/initials';
import { Text } from './Text';

// A round badge with a person's photo, or their initials when they have none. Decoration: the person's name is read out where it matters.
export function Avatar({ name, size = 40, uri }: { name: string; size?: number; uri?: string | null }) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center overflow-hidden rounded-full border border-line bg-brand-soft"
      style={{ width: size, height: size }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} />
      ) : (
        <Text variant="label" style={{ fontSize: size * 0.34, lineHeight: size * 0.42 }}>
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
}
