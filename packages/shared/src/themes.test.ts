import { describe, expect, it } from 'vitest';
import { contrastRatio, THEME_PRESETS, themeCssVars, themePreset } from './themes';

describe('contrastRatio', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 1);
  });
});

describe.each(Object.values(THEME_PRESETS))('theme "$name"', ({ colors }) => {
  // WCAG AA: 4.5:1 for normal text.
  const AA = 4.5;
  const backgrounds = {
    surface: colors.surface,
    ivory: colors.ivory,
    panel: colors.panel,
    panelAlt: colors.panelAlt,
  };

  it.each(Object.entries(backgrounds))('body text is readable on %s', (_, bg) => {
    expect(contrastRatio(colors.ink, bg)).toBeGreaterThanOrEqual(AA);
  });

  it.each(Object.entries(backgrounds))('secondary text is readable on %s', (_, bg) => {
    expect(contrastRatio(colors.muted, bg)).toBeGreaterThanOrEqual(AA);
  });

  it('button text is readable', () => {
    expect(contrastRatio(colors.accentInk, colors.accent)).toBeGreaterThanOrEqual(AA);
  });

  it('error text is readable', () => {
    expect(contrastRatio(colors.danger, colors.surface)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colors.danger, colors.ivory)).toBeGreaterThanOrEqual(AA);
  });
});

describe('themePreset', () => {
  it('falls back to ivory for unknown presets', () => {
    expect(themePreset('neon').id).toBe('ivory');
    expect(themePreset(undefined).id).toBe('ivory');
    expect(themeCssVars('sage')['--w-accent']).toBe('#3e5a3a');
  });
});
