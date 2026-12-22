import { View } from 'react-native';
import { Text } from './Text';

// One number with its label, for the dashboard: a small grey label over a large bold figure.
export function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} className="gap-2 rounded-[20px] border border-line bg-surface p-5">
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <Text variant="display" className="text-[36px] leading-[40px]">
        {String(value)}
      </Text>
    </View>
  );
}
