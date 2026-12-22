import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';
import { themes, type ThemeColors } from './tokens';

// Every text and control pairing the UI uses, in both themes. If a colour is changed and a pair stops being readable,
// this fails, so a theme tweak cannot quietly make the app hard to read.
const TEXT = 4.5;
const EDGE = 3;

const textPairs: [string, keyof ThemeColors, keyof ThemeColors][] = [
  ['main text on the screen', 'fg', 'canvas'],
  ['main text on a card', 'fg', 'surface'],
  ['main text on a field', 'fg', 'field'],
  ['secondary text on the screen', 'fgMuted', 'canvas'],
  ['secondary text on a card', 'fgMuted', 'surface'],
  ['placeholder and hint on a field', 'fgMuted', 'field'],
  ['button label on the brand fill', 'onBrand', 'brand'],
  ['button label on the danger fill', 'onDanger', 'danger'],
  ['brand text on its wash', 'brandSoftFg', 'brandSoft'],
  ['danger text on its wash', 'dangerSoftFg', 'dangerSoft'],
  ['warning text on its wash', 'warningSoftFg', 'warningSoft'],
  ['info text on its wash', 'infoSoftFg', 'infoSoft'],
  ['neutral text on its wash', 'neutralSoftFg', 'neutralSoft'],
  ['danger text on the screen', 'danger', 'canvas'],
  ['brand text on the screen (ghost button)', 'brand', 'canvas'],
  ['danger text on a card', 'danger', 'surface'],
  ['brand text on a card', 'brand', 'surface'],
];

describe.each(Object.entries(themes))('%s theme', (_name, colors) => {
  it.each(textPairs)('%s is readable (4.5:1)', (_label, fg, bg) => {
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(TEXT);
  });

  it('keeps the outline of an input visible (3:1) on the screen, a card and a field fill', () => {
    for (const behind of ['canvas', 'surface', 'field'] as const) {
      expect(contrast(colors.lineStrong, colors[behind])).toBeGreaterThanOrEqual(EDGE);
    }
  });

  it('keeps the brand fill visible against the screen and a card (3:1)', () => {
    expect(contrast(colors.brand, colors.canvas)).toBeGreaterThanOrEqual(EDGE);
    expect(contrast(colors.brand, colors.surface)).toBeGreaterThanOrEqual(EDGE);
  });

  it('puts the layers in order: a card is distinct from the screen, and hairlines are distinct from both', () => {
    expect(colors.surface).not.toBe(colors.canvas);
    expect(colors.line).not.toBe(colors.surface);
    expect(colors.line).not.toBe(colors.canvas);
  });
});

// The Tailwind config is plain JavaScript and cannot import the tokens, so it lists the colour names itself.
// This keeps the two lists from drifting apart: a token without a class, or a class without a token, fails here.
describe('tailwind colour names', () => {
  it('match the keys of ThemeColors exactly', async () => {
    const { createRequire } = await import('node:module');
    const config = createRequire(import.meta.url)('../../tailwind.config.js') as { theme: { extend: { colors: Record<string, string> } } };
    const kebab = (key: string) => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    const expected = Object.keys(themes.light).map(kebab).sort();
    expect(Object.keys(config.theme.extend.colors).sort()).toEqual(expected);
    expect(Object.keys(themes.dark).map(kebab).sort()).toEqual(expected);
  });
});
