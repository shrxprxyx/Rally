import { View } from 'react-native';
import { Card } from './Card';
import { Text } from './Text';

// One number with its label, for the dashboard: a small grey label over a large bold figure. The figure stays on one line and
// shrinks to fit, so a large amount such as ₹1,25,000 is never broken across two lines.
export function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card accessibilityLabel={`${label}, ${value}`}>
      <Text tone="muted">{label}</Text>
      <View>
        <Text variant="display" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} className="text-[36px] leading-[40px]">
          {value}
        </Text>
      </View>
    </Card>
  );
}
