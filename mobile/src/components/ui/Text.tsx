import { Text as NativeText, type TextProps as NativeTextProps, type TextStyle } from 'react-native';
import { cx } from './cx';

// The type scale. Screens pick a variant and never set a size or weight themselves, so the text looks the same everywhere.
// Sizes are in dp and scale with the phone's font-size setting. Big text is tightened a little, which is what keeps it crisp.
export type TextVariant = 'hero' | 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
export type TextTone = 'default' | 'muted' | 'brand' | 'danger' | 'onBrand';

const VARIANTS: Record<TextVariant, { className: string; style?: TextStyle; header?: boolean }> = {
  // The big serif headline on the sign-in, register and setup screens.
  hero: { className: 'font-serif text-[44px] leading-[48px]', style: { letterSpacing: -1 }, header: true },
  display: { className: 'font-sans-bold text-[32px] leading-[38px]', style: { letterSpacing: -0.8 }, header: true },
  title: { className: 'font-sans-bold text-[26px] leading-[32px]', style: { letterSpacing: -0.6 }, header: true },
  heading: { className: 'font-sans-semibold text-[18px] leading-[24px]', style: { letterSpacing: -0.2 }, header: true },
  body: { className: 'font-sans text-[16px] leading-[24px]' },
  label: { className: 'font-sans-medium text-[14px] leading-[20px]' },
  caption: { className: 'font-sans text-[13px] leading-[18px]' },
};

const TONES: Record<TextTone, string> = {
  default: 'text-fg',
  muted: 'text-fg-muted',
  brand: 'text-brand',
  danger: 'text-danger',
  onBrand: 'text-on-brand',
};

type Props = NativeTextProps & { variant?: TextVariant; tone?: TextTone; className?: string };

export function Text({ variant = 'body', tone = 'default', className, style, ...rest }: Props) {
  const spec = VARIANTS[variant];
  return (
    <NativeText
      accessibilityRole={spec.header ? 'header' : undefined}
      {...rest}
      className={cx(spec.className, TONES[tone], className)}
      style={[spec.style, style]}
    />
  );
}
