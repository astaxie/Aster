/**
 * Token Contract — defines all semantic variables a theme must provide.
 *
 * Naming: --aster-{category}-{name}
 * Convention: shadcn/ui background/foreground pairing + Radix 12-step gray scale
 *
 * Every theme (ThemeDefinition.tokens) must supply a value for each key.
 */
export const TOKEN_CONTRACT = {
  // ── Brand ──
  'primary':            '--aster-primary',
  'primary-foreground': '--aster-primary-foreground',
  'primary-hover':      '--aster-primary-hover',
  'primary-muted':      '--aster-primary-muted',

  // ── Action (primary solid CTA buttons) ──
  'action':             '--aster-action',
  'action-foreground':  '--aster-action-foreground',
  'action-hover':       '--aster-action-hover',

  // ── Accent ──
  'accent':             '--aster-accent',
  'accent-foreground':  '--aster-accent-foreground',

  // ── Surface / Background ──
  'background':         '--aster-background',
  'foreground':         '--aster-foreground',
  'surface':            '--aster-surface',
  'surface-foreground': '--aster-surface-foreground',
  'surface-raised':     '--aster-surface-raised',
  'surface-overlay':    '--aster-surface-overlay',

  // ── Chat bubbles ──
  'chat-user':              '--aster-chat-user',
  'chat-user-foreground':   '--aster-chat-user-foreground',
  'chat-bot':               '--aster-chat-bot',
  'chat-bot-foreground':    '--aster-chat-bot-foreground',

  // ── Text hierarchy ──
  'text-primary':       '--aster-text-primary',
  'text-secondary':     '--aster-text-secondary',
  'text-muted':         '--aster-text-muted',

  // ── Borders ──
  'border':             '--aster-border',
  'border-subtle':      '--aster-border-subtle',
  'input-border':       '--aster-input-border',

  // ── Scrollbar ──
  'scroll-thumb':       '--aster-scroll-thumb',
  'scroll-thumb-hover': '--aster-scroll-thumb-hover',

  // ── Decorative gradients ──
  'gradient-1':         '--aster-gradient-1',
  'gradient-2':         '--aster-gradient-2',

  // ── Status ──
  'destructive':            '--aster-destructive',
  'destructive-foreground': '--aster-destructive-foreground',
  'success':                '--aster-success',
  'warning':                '--aster-warning',

  // ── Gray scale 11 steps (gray-1=lightest → gray-11=darkest, all themes) ──
  'gray-1':  '--aster-gray-1',
  'gray-2':  '--aster-gray-2',
  'gray-3':  '--aster-gray-3',
  'gray-4':  '--aster-gray-4',
  'gray-5':  '--aster-gray-5',
  'gray-6':  '--aster-gray-6',
  'gray-7':  '--aster-gray-7',
  'gray-8':  '--aster-gray-8',
  'gray-9':  '--aster-gray-9',
  'gray-10': '--aster-gray-10',
  'gray-11': '--aster-gray-11',

  // ── Radius ──
  'radius':  '--aster-radius',
} as const;

export type TokenName = keyof typeof TOKEN_CONTRACT;
export type CSSVarName = (typeof TOKEN_CONTRACT)[TokenName];

/** All token keys as an array */
export const TOKEN_NAMES = Object.keys(TOKEN_CONTRACT) as TokenName[];
