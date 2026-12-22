import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';
import { colors, type ThemeColors } from './tokens';

// Every text and control pairing the UI uses. If a colour is changed and a pair stops being readable, this fails, so a
// change to the look cannot quietly make the app hard to read.
const TEXT = 4.5;

const textPairs: [string, keyof ThemeColors, keyof ThemeColors][] = [
  ['main text on the screen', 'fg', 'canvas'],
  ['main text on a card', 'fg', 'surface'],
  ['main text on a field', 'fg', 'field'],
  ['secondary text on the screen', 'fgMuted', 'canvas'],
  ['secondary text on a card', 'fgMuted', 'surface'],
  ['placeholder and hint on a field', 'fgMuted', 'field'],
  ['primary button label', 'onBrand', 'brand'],
  ['danger button label', 'onDanger', 'danger'],
  ['text on a raised neutral (the selected choice)', 'brandSoftFg', 'brandSoft'],
  ['danger text on its wash', 'dangerSoftFg', 'dangerSoft'],
  ['success text on its wash', 'successSoftFg', 'successSoft'],
  ['warning text on its wash', 'warningSoftFg', 'warningSoft'],
  ['info text on its wash', 'infoSoftFg', 'infoSoft'],
  ['neutral text on its wash', 'neutralSoftFg', 'neutralSoft'],
  ['danger text on the screen', 'danger', 'canvas'],
  ['danger text on a card', 'danger', 'surface'],
];

describe('dark theme', () => {
  it.each(textPairs)('%s is readable (4.5:1)', (_label, fg, bg) => {
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(TEXT);
  });

  it('keeps the primary button clearly visible against the screen and a card (10:1)', () => {
    expect(contrast(colors.brand, colors.canvas)).toBeGreaterThanOrEqual(10);
    expect(contrast(colors.brand, colors.surface)).toBeGreaterThanOrEqual(10);
  });

  // The outline of an input is deliberately quiet, like the reference design: a dark field on a dark screen with a thin grey
  // border. What identifies a field is its label above it, its icon and its placeholder, and the outline turns white while
  // typing. This sets a floor so it can never become invisible.
  it('keeps the outline of an input at least 2:1 against the screen and 1.9:1 against a card', () => {
    expect(contrast(colors.lineStrong, colors.canvas)).toBeGreaterThanOrEqual(2);
    expect(contrast(colors.lineStrong, colors.surface)).toBeGreaterThanOrEqual(1.9);
  });

  it('puts the layers in order: the screen, then the card, then the hairlines', () => {
    expect(colors.surface).not.toBe(colors.canvas);
    expect(colors.line).not.toBe(colors.surface);
    expect(contrast(colors.surface, colors.canvas)).toBeGreaterThan(1.05);
  });
});

// The Tailwind config is plain JavaScript and cannot import the tokens, so it lists the colour names itself.
// This keeps the two lists from drifting apart: a token without a class, or a class without a token, fails here.
describe('tailwind colour names', () => {
  it('match the keys of ThemeColors exactly', async () => {
    const { createRequire } = await import('node:module');
    const config = createRequire(import.meta.url)('../../tailwind.config.js') as { theme: { extend: { colors: Record<string, string> } } };
    const kebab = (key: string) => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    expect(Object.keys(config.theme.extend.colors).sort()).toEqual(Object.keys(colors).map(kebab).sort());
  });
});
