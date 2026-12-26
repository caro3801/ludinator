export type ThemeName = 'normal' | 'contrast'

export type ColorToken =
  | 'color-bg'
  | 'color-surface'
  | 'color-text'
  | 'color-text-muted'
  | 'color-border'
  | 'color-border-strong'
  | 'color-accent'
  | 'color-accent-hover'
  | 'color-on-accent'
  | 'color-accent-subtle'
  | 'color-accent-subtle-text'
  | 'color-warning-bg'
  | 'color-warning-text'
  | 'color-success-bg'
  | 'color-success-text'
  | 'color-danger'
  | 'color-on-danger'
  | 'color-danger-hover'
  | 'color-danger-subtle-text'
  | 'color-focus'
  | 'color-focus-halo'
  | 'color-series-1'
  | 'color-series-2'

export type SemanticToken = ColorToken | 'border-width'

export interface ContrastPair {
  readonly fg: ColorToken
  readonly bg: ColorToken
  readonly kind: 'text' | 'ui'
  readonly min: 4.5 | 3
}

export interface Tokens {
  scale: Record<string, string>
  themes: Record<ThemeName, Record<SemanticToken, string>>
}

export const tokens: Tokens = {
  scale: {
    'space-1': '0.25rem',
    'space-2': '0.5rem',
    'space-3': '0.75rem',
    'space-4': '1rem',
    'space-5': '1.5rem',
    'space-6': '2rem',
    'space-7': '3rem',
    'space-8': '4rem',
    'radius-sm': '4px',
    'radius-md': '8px',
    'radius-lg': '12px',
    'font-family': "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    'font-size-xs': '0.75rem',
    'font-size-sm': '0.875rem',
    'font-size-md': '1rem',
    'font-size-lg': '1.125rem',
    'font-size-xl': '1.375rem',
    'font-size-2xl': '1.75rem',
    'font-weight-regular': '400',
    'font-weight-semibold': '600',
    'font-weight-bold': '700',
    'line-height': '1.5',
    'target-min': '2.75rem',
    'target-large': '3.25rem',
    'bottom-nav-height': '4rem',
    'app-bar-height': '4rem',
    'page-max-width': '60rem',
    'focus-ring-width': '3px',
    'focus-ring-halo': '6px',
    'duration': '150ms',
    'z-raised': '1',
    'z-overlay': '100',
    'z-toast': '1000',
  },
  themes: {
    normal: {
      'color-bg': '#f7f7f9',
      'color-surface': '#ffffff',
      'color-text': '#1d1d24',
      'color-text-muted': '#5b5b68',
      'color-border': '#e6e6ec',
      'color-border-strong': '#8a8a98',
      'color-accent': '#4f46e5',
      'color-accent-hover': '#4338ca',
      'color-on-accent': '#ffffff',
      'color-accent-subtle': '#eef2ff',
      'color-accent-subtle-text': '#3730a3',
      'color-warning-bg': '#fef3c7',
      'color-warning-text': '#92400e',
      'color-success-bg': '#dcfce7',
      'color-success-text': '#166534',
      'color-danger': '#b91c1c',
      'color-on-danger': '#ffffff',
      'color-danger-hover': '#991b1b',
      'color-danger-subtle-text': '#991b1b',
      'color-focus': '#000000', // dark ink, distinct from the accent fill (>= 3:1 against it)
      'color-focus-halo': '#c7d2fe',
      'color-series-1': '#3730a3', // chart series (adults): dark indigo
      'color-series-2': '#d9480f', // chart series (children): orange, >= 1.5:1 from series 1
      'border-width': '1px',
    },
    contrast: {
      'color-bg': '#ffffff',
      'color-surface': '#ffffff',
      'color-text': '#000000',
      'color-text-muted': '#000000',
      'color-border': '#000000',
      'color-border-strong': '#000000',
      'color-accent': '#4a40e0', // light enough for the black focus ring (>= 3:1), white text >= 4.5:1
      'color-accent-hover': '#1b1399',
      'color-on-accent': '#ffffff',
      'color-accent-subtle': '#ffffff',
      'color-accent-subtle-text': '#1b1399',
      'color-warning-bg': '#fff8d6',
      'color-warning-text': '#4a2200',
      'color-success-bg': '#e6f9ec',
      'color-success-text': '#0b3d1a',
      'color-danger': '#a30000',
      'color-on-danger': '#ffffff',
      'color-danger-hover': '#7a0000',
      'color-danger-subtle-text': '#8a0000',
      'color-focus': '#000000',
      'color-focus-halo': '#ffd400',
      'color-series-1': '#1b1399',
      'color-series-2': '#b45309',
      'border-width': '2px',
    },
  },
}

export const contrastPairs: ReadonlyArray<ContrastPair> = [
  { fg: 'color-text', bg: 'color-bg', kind: 'text', min: 4.5 },
  { fg: 'color-text', bg: 'color-surface', kind: 'text', min: 4.5 },
  { fg: 'color-text-muted', bg: 'color-surface', kind: 'text', min: 4.5 },
  { fg: 'color-text-muted', bg: 'color-bg', kind: 'text', min: 4.5 },
  { fg: 'color-on-accent', bg: 'color-accent', kind: 'text', min: 4.5 },
  { fg: 'color-on-accent', bg: 'color-accent-hover', kind: 'text', min: 4.5 },
  { fg: 'color-accent', bg: 'color-surface', kind: 'text', min: 4.5 },
  { fg: 'color-accent', bg: 'color-bg', kind: 'text', min: 4.5 },
  { fg: 'color-accent-subtle-text', bg: 'color-accent-subtle', kind: 'text', min: 4.5 },
  { fg: 'color-accent-subtle-text', bg: 'color-surface', kind: 'text', min: 4.5 },
  { fg: 'color-text', bg: 'color-accent-subtle', kind: 'text', min: 4.5 },
  { fg: 'color-warning-text', bg: 'color-warning-bg', kind: 'text', min: 4.5 },
  { fg: 'color-success-text', bg: 'color-success-bg', kind: 'text', min: 4.5 },
  { fg: 'color-on-danger', bg: 'color-danger', kind: 'text', min: 4.5 },
  { fg: 'color-on-danger', bg: 'color-danger-hover', kind: 'text', min: 4.5 },
  { fg: 'color-danger-subtle-text', bg: 'color-surface', kind: 'text', min: 4.5 },
  { fg: 'color-danger', bg: 'color-surface', kind: 'ui', min: 3 },
  { fg: 'color-border-strong', bg: 'color-surface', kind: 'ui', min: 3 },
  { fg: 'color-border-strong', bg: 'color-bg', kind: 'ui', min: 3 },
  { fg: 'color-focus', bg: 'color-surface', kind: 'ui', min: 3 },
  { fg: 'color-focus', bg: 'color-bg', kind: 'ui', min: 3 },
  // The ring touches accent fills (primary button, selected segmented option) and its own halo.
  { fg: 'color-focus', bg: 'color-accent', kind: 'ui', min: 3 },
  { fg: 'color-focus', bg: 'color-focus-halo', kind: 'ui', min: 3 },
  // Combinations found in components/*.css (cross-checked in both themes).
  { fg: 'color-text-muted', bg: 'color-accent-subtle', kind: 'text', min: 4.5 }, // list meta, hovered item
  { fg: 'color-accent-subtle-text', bg: 'color-bg', kind: 'text', min: 4.5 }, // ghost button, list add on the page
  { fg: 'color-danger-subtle-text', bg: 'color-bg', kind: 'text', min: 4.5 }, // field error on the page
  { fg: 'color-danger', bg: 'color-bg', kind: 'ui', min: 3 }, // invalid input border against the page
  // Notice block (components/notice.css): border of each tone against its own background.
  { fg: 'color-accent', bg: 'color-accent-subtle', kind: 'ui', min: 3 }, // info border
  { fg: 'color-warning-text', bg: 'color-warning-bg', kind: 'ui', min: 3 }, // warning border
  // Buttons on a warning notice (inline confirmation of an irreversible action).
  { fg: 'color-danger', bg: 'color-warning-bg', kind: 'ui', min: 3 }, // danger button fill
  { fg: 'color-border-strong', bg: 'color-warning-bg', kind: 'ui', min: 3 }, // secondary button border
  { fg: 'color-focus', bg: 'color-warning-bg', kind: 'ui', min: 3 }, // focus ring on either button
  // Filter chip (components/chip.css): focus ring on a pressed chip; its accent border is covered above (accent on accent-subtle).
  { fg: 'color-focus', bg: 'color-accent-subtle', kind: 'ui', min: 3 },
  // Bar chart (components/bar-chart.css): each series fill against a card and against the page.
  // The two series also stay >= 1.5:1 apart (tokens.test.ts; not a ContrastPair, whose min is 4.5 or 3).
  { fg: 'color-series-1', bg: 'color-surface', kind: 'ui', min: 3 },
  { fg: 'color-series-2', bg: 'color-surface', kind: 'ui', min: 3 },
  { fg: 'color-series-1', bg: 'color-bg', kind: 'ui', min: 3 },
  { fg: 'color-series-2', bg: 'color-bg', kind: 'ui', min: 3 },
]
