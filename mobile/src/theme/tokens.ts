// The app's colours. Rally is dark only: near-black surfaces, neutral greys, a white primary action, and colour kept for
// meaning (success, warning, danger, info). Screens never use these hex values. They use the names (bg-surface, text-fg,
// border-line), so changing the look means changing this file.

export type ThemeColors = {
  // Surfaces, from the back of the screen to the front.
  canvas: string; // behind everything
  surface: string; // cards, sheets, the tab bar
  field: string; // the fill of inputs and search boxes
  // Lines.
  line: string; // hairline borders and dividers
  lineStrong: string; // the outline of an input
  // Text.
  fg: string; // main text
  fgMuted: string; // secondary text, hints, placeholders
  // The primary action is white on dark, not a colour.
  brand: string; // the fill of the main button
  onBrand: string; // text and icons on it
  brandSoft: string; // a raised neutral: the selected choice, an icon's disc
  brandSoftFg: string; // text on it
  // Status. Each has a solid (for buttons) and a soft wash with its text (for badges and messages).
  danger: string;
  onDanger: string;
  dangerSoft: string;
  dangerSoftFg: string;
  successSoft: string;
  successSoftFg: string;
  warningSoft: string;
  warningSoftFg: string;
  infoSoft: string;
  infoSoftFg: string;
  neutralSoft: string;
  neutralSoftFg: string;
};

export const colors: ThemeColors = {
  canvas: '#0a0a0a',
  surface: '#141414',
  field: '#111111',
  line: '#262626',
  lineStrong: '#474747',
  fg: '#fafafa',
  fgMuted: '#a1a1a1',
  brand: '#fafafa',
  onBrand: '#0a0a0a',
  brandSoft: '#262626',
  brandSoftFg: '#fafafa',
  danger: '#ef4444',
  onDanger: '#0a0a0a',
  dangerSoft: '#3b1219',
  dangerSoftFg: '#ff9592',
  successSoft: '#0f2e22',
  successSoftFg: '#4fe0b6',
  warningSoft: '#302008',
  warningSoftFg: '#ffca16',
  infoSoft: '#0d2847',
  infoSoftFg: '#70b8ff',
  neutralSoft: '#262626',
  neutralSoftFg: '#d4d4d4',
};
