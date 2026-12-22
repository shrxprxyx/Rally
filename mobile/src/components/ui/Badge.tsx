import { Text, View } from 'react-native';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

// Dark text on a light tint of the same colour: 7:1 or better, so the label reads clearly outdoors.
const TONES: Record<BadgeTone, { box: string; text: string }> = {
  neutral: { box: 'bg-slate-100', text: 'text-slate-800' },
  success: { box: 'bg-emerald-100', text: 'text-emerald-900' },
  warning: { box: 'bg-amber-100', text: 'text-amber-900' },
  danger: { box: 'bg-red-100', text: 'text-red-900' },
  info: { box: 'bg-sky-100', text: 'text-sky-900' },
};

// A short status word. The colour backs up the word and never replaces it, so it still reads for people who cannot tell colours apart.
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const { box, text } = TONES[tone];
  return (
    <View accessible accessibilityLabel={label} className={`self-start rounded-full px-3 py-1 ${box}`}>
      <Text className={`text-xs font-semibold ${text}`}>{label}</Text>
    </View>
  );
}
