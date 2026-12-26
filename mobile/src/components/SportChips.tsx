import type { Sport } from '@rally/shared';
import { Pressable, View } from 'react-native';
import { SPORT_OPTIONS, sportLabel } from '../lib/courts';
import { Text } from './ui';

// The five sports as chips that switch on and off. A player picks the sports they play, an owner picks what a court offers.
export function SportChips({ selected, onToggle }: { selected: Sport[]; onToggle: (sport: Sport) => void }) {
  return (
    <View className="flex-row flex-wrap gap-2 pt-1">
      {SPORT_OPTIONS.map((sport) => {
        const on = selected.includes(sport);
        return (
          <Pressable
            key={sport}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={sportLabel(sport)}
            onPress={() => onToggle(sport)}
            className={`min-h-11 justify-center rounded-full border px-4 active:opacity-60 ${on ? 'border-fg bg-brand' : 'border-line bg-field'}`}
          >
            <Text variant="label" tone={on ? 'onBrand' : 'default'}>
              {sportLabel(sport)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
