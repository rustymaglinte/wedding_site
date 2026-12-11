/**
 * Wedding site themes. Each preset is a set of colour tokens applied as CSS
 * variables on the public page. Single source of truth: the API validates
 * `theme.preset` against these ids, and a test checks every preset's text
 * contrast meets WCAG AA.
 */

export interface ThemeColors {
  /** Page background. */
  surface: string;
  /** Soft section background (When & Where, RSVP). */
  ivory: string;
  /** Rounded panels (bridal party). */
  panel: string;
  panelAlt: string;
  /** Photo frames and hairlines. */
  frame: string;
  /** Main text. */
  ink: string;
  /** Secondary text. */
  muted: string;
  /** Dotted rules and input borders. */
  rule: string;
  /** Buttons. */
  accent: string;
  /** Text on buttons. */
  accentInk: string;
  danger: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  colors: ThemeColors;
}

export const THEME_PRESETS = {
  ivory: {
    id: 'ivory',
    name: 'Ivory',
    description: 'Warm ivory and charcoal. Timeless and understated.',
    colors: {
      surface: '#ffffff',
      ivory: '#f7f4ef',
      panel: '#efece7',
      panelAlt: '#e4dfd7',
      frame: '#e6e3de',
      ink: '#1c1b19',
      muted: '#5f5a53',
      rule: '#8f897f',
      accent: '#1c1b19',
      accentInk: '#ffffff',
      danger: '#9b2c2c',
    },
  },
  sage: {
    id: 'sage',
    name: 'Sage',
    description: 'Soft greens for garden and outdoor weddings.',
    colors: {
      surface: '#ffffff',
      ivory: '#f2f5ef',
      panel: '#e8eee3',
      panelAlt: '#dbe4d3',
      frame: '#dfe6d9',
      ink: '#1f2a1e',
      muted: '#4f5d4b',
      rule: '#7d8c77',
      accent: '#3e5a3a',
      accentInk: '#ffffff',
      danger: '#9b2c2c',
    },
  },
  blush: {
    id: 'blush',
    name: 'Blush',
    description: 'Romantic blush pink with deep rose accents.',
    colors: {
      surface: '#ffffff',
      ivory: '#fbf3f2',
      panel: '#f6e8e6',
      panelAlt: '#efdad7',
      frame: '#f0e2df',
      ink: '#2b1d1f',
      muted: '#6b5256',
      rule: '#a3868a',
      accent: '#8c3f4c',
      accentInk: '#ffffff',
      danger: '#9b2c2c',
    },
  },
  coastal: {
    id: 'coastal',
    name: 'Coastal',
    description: 'Sea-glass blues for beach and destination weddings.',
    colors: {
      surface: '#ffffff',
      ivory: '#f1f5f7',
      panel: '#e5eef2',
      panelAlt: '#d6e4ea',
      frame: '#dde8ed',
      ink: '#16242c',
      muted: '#4a5c66',
      rule: '#7a909b',
      accent: '#24556b',
      accentInk: '#ffffff',
      danger: '#9b2c2c',
    },
  },
} as const satisfies Record<string, ThemePreset>;

export type ThemePresetId = keyof typeof THEME_PRESETS;
export const THEME_PRESET_IDS = Object.keys(THEME_PRESETS) as ThemePresetId[];
export const DEFAULT_THEME: ThemePresetId = 'ivory';

export function themePreset(id: unknown): ThemePreset {
  return typeof id === 'string' && id in THEME_PRESETS
    ? THEME_PRESETS[id as ThemePresetId]
    : THEME_PRESETS[DEFAULT_THEME];
}

/** CSS custom properties for a preset (consumed by the Tailwind theme tokens). */
export function themeCssVars(id: unknown): Record<string, string> {
  const c = themePreset(id).colors;
  return {
    '--w-surface': c.surface,
    '--w-ivory': c.ivory,
    '--w-panel': c.panel,
    '--w-panel-alt': c.panelAlt,
    '--w-frame': c.frame,
    '--w-ink': c.ink,
    '--w-muted': c.muted,
    '--w-rule': c.rule,
    '--w-accent': c.accent,
    '--w-accent-ink': c.accentInk,
    '--w-danger': c.danger,
  };
}

/** WCAG relative-luminance contrast ratio between two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
