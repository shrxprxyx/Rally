import { View } from 'react-native';
import { Text } from 'react-native';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

// A soft wash of the colour with text in a light shade of it. Contrast of every pair is checked in theme/tokens.spec.ts.
const TONES: Record<BadgeTone, { box: string; text: string }> = {
  neutral: { box: 'bg-neutral-soft', text: 'text-neutral-soft-fg' },
  success: { box: 'bg-success-soft', text: 'text-success-soft-fg' },
  warning: { box: 'bg-warning-soft', text: 'text-warning-soft-fg' },
  danger: { box: 'bg-danger-soft', text: 'text-danger-soft-fg' },
  info: { box: 'bg-info-soft', text: 'text-info-soft-fg' },
};

// A short status word. The colour backs up the word and never replaces it, so it still reads for people who cannot tell colours apart.
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { box, text } = TONES[tone];
  return (
    <View accessible accessibilityLabel={label} className={`self-start rounded-full px-3 py-1 ${box}`}>
      <Text className={`font-sans-semibold text-[12px] leading-[16px] ${text}`}>{label}</Text>
    </View>
  );
}
