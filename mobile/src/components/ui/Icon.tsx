import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json';
import { Text } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import type { ThemeColors } from '../../theme/tokens';

// Feather line icons. The font file is embedded in the app by the expo-font plugin (app.config.ts), so an icon is drawn
// on the first frame with nothing to load. An icon is decoration: the button or row that holds it carries the spoken label.
export type IconName = keyof typeof glyphs;
export type IconTone = keyof Pick<ThemeColors, 'fg' | 'fgMuted' | 'brand' | 'onBrand' | 'danger' | 'onDanger' | 'brandSoftFg' | 'successSoftFg' | 'dangerSoftFg' | 'warningSoftFg' | 'infoSoftFg'>;

export function Icon({ name, size = 20, tone = 'fg' }: { name: IconName; size?: number; tone?: IconTone }) {
  const { colors } = useTheme();
  return (
    <Text
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      allowFontScaling={false}
      style={{ fontFamily: 'Feather', fontSize: size, lineHeight: size, color: colors[tone], includeFontPadding: false }}
    >
      {String.fromCodePoint(glyphs[name])}
    </Text>
  );
}
