// The app's colours, in one place, for both themes. Values are from Radix Colors (MIT), whose light and dark scales are
// designed as pairs: "sage" for neutrals (a grey with a hint of green), "jade" for the brand, and red, amber and blue for status.
// Screens never use these hex values. They use the names (bg-surface, text-fg, border-line), and the theme picks the value.

export type ThemeColors = {
  // Surfaces, from the back of the screen to the front.
  canvas: string; // behind everything
  surface: string; // cards, sheets, the tab bar
  field: string; // the fill of inputs and pressed rows
  // Lines.
  line: string; // hairline borders and dividers
  lineStrong: string; // the outline of an input, which must stay visible
  // Text.
  fg: string; // main text
  fgMuted: string; // secondary text, hints, placeholders
  // The brand.
  brand: string; // the fill of the main button, and selected states
  onBrand: string; // text and icons on the brand fill
  brandSoft: string; // a light wash of the brand, for badges and highlights
  brandSoftFg: string; // text on that wash
  // Status. Each has a solid (for buttons) and a soft wash with its text (for badges and messages).
  danger: string;
  onDanger: string;
  dangerSoft: string;
  dangerSoftFg: string;
  warningSoft: string;
  warningSoftFg: string;
  infoSoft: string;
  infoSoftFg: string;
  neutralSoft: string;
  neutralSoftFg: string;
};

export const light: ThemeColors = {
  canvas: '#f7f9f8',
  surface: '#ffffff',
  field: '#eef1f0',
  line: '#dfe2e0',
  lineStrong: '#7c8481',
  fg: '#1a211e',
  fgMuted: '#5f6563',
  brand: '#1f7e64',
  onBrand: '#ffffff',
  brandSoft: '#e6f7ed',
  brandSoftFg: '#1c6f58',
  danger: '#ce2c31',
  onDanger: '#ffffff',
  dangerSoft: '#feebec',
  dangerSoftFg: '#b7262b',
  warningSoft: '#fff7c2',
  warningSoftFg: '#8a5200',
  infoSoft: '#e6f4fe',
  infoSoftFg: '#0b63b4',
  neutralSoft: '#eef1f0',
  neutralSoftFg: '#3f4643',
};

// Dark is not light turned upside down: surfaces are dark grey, not black, and rise by getting lighter, and the accents are
// softened so they do not glare on a dark background.
export const dark: ThemeColors = {
  canvas: '#101211',
  surface: '#171918',
  field: '#202221',
  line: '#2e3130',
  lineStrong: '#717d79',
  fg: '#eceeed',
  fgMuted: '#adb5b2',
  brand: '#27b08b',
  onBrand: '#07110e',
  brandSoft: '#0f2e22',
  brandSoftFg: '#4fe0b6',
  danger: '#ec5d5e',
  onDanger: '#190b0b',
  dangerSoft: '#3b1219',
  dangerSoftFg: '#ff9592',
  warningSoft: '#302008',
  warningSoftFg: '#ffca16',
  infoSoft: '#0d2847',
  infoSoftFg: '#70b8ff',
  neutralSoft: '#272a29',
  neutralSoftFg: '#c9d0cd',
};

export const themes = { light, dark } as const;
export type Scheme = keyof typeof themes;
