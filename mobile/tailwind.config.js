/** @type {import('tailwindcss').Config} */

// Each colour is read from a CSS variable that the ThemeProvider sets for the current theme (src/theme/ThemeProvider.tsx),
// so `bg-surface` is white in the light theme and dark grey in the dark one, and no screen mentions a hex value.
// The names here must match the keys of ThemeColors in src/theme/tokens.ts, in kebab-case. tokens.spec.ts checks it.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const names = [
  'canvas', 'surface', 'field', 'line', 'line-strong', 'fg', 'fg-muted',
  'brand', 'on-brand', 'brand-soft', 'brand-soft-fg',
  'danger', 'on-danger', 'danger-soft', 'danger-soft-fg',
  'warning-soft', 'warning-soft-fg', 'info-soft', 'info-soft-fg', 'neutral-soft', 'neutral-soft-fg',
];

module.exports = {
  // Class mode lets the app switch theme by itself (System, Light, Dark). With nothing chosen it follows the phone.
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((name) => [name, token(name)])),
      // Inter, one font file per weight (embedded by the expo-font plugin in app.config.ts). On Android the weight comes
      // from the file, so these classes set the family and nothing else. Do not add `font-bold` and friends next to them.
      fontFamily: {
        sans: ['Inter_400Regular'],
        'sans-medium': ['Inter_500Medium'],
        'sans-semibold': ['Inter_600SemiBold'],
        'sans-bold': ['Inter_700Bold'],
      },
      // Text drawn with the system font at weight 600 lost its last word on the test phone (Samsung SM-G781B, React Native
      // 0.88): "Book this slot today" drew as "Book this slot". 400, 500, 700 and 800 draw in full. Our own text uses the
      // Inter files above, but any stray `font-semibold` on the system font is mapped to 700 so it cannot do that.
      fontWeight: { semibold: '700' },
    },
  },
  plugins: [],
};
