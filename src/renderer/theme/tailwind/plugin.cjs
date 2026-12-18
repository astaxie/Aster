/**
 * Tailwind CSS v3 plugin — bridges --aster-* CSS variables into Tailwind utility classes.
 *
 * Usage in tailwind.config.js:
 *   plugins: [require('./src/renderer/theme/tailwind/plugin.cjs')]
 *
 * Provides: bg-background, text-foreground, bg-primary, border-border, etc.
 * Also provides legacy claude.* aliases for backward compatibility.
 *
 * Colors return the bare CSS variable when no Tailwind opacity modifier is
 * applied (e.g. bg-background, text-foreground), and only wrap in color-mix()
 * when a fractional opacity modifier is present (e.g. text-foreground/90,
 * bg-surface-raised/30). Keeping opaque colors off color-mix() ensures
 * Chromium computes standard rgb(...) values instead of CSS Color 4
 * color(srgb 0..1), which legacy rich-text paste parsers (such as POPO Docs)
 * misinterpret as near-black rgb(1, 1, 1) / rgb(0, 0, 0).
 */
const plugin = require('tailwindcss/plugin');

const withAlpha = (variable) => ({ opacityVariable, opacityValue }) => {
  if (opacityVariable !== undefined || opacityValue === undefined || opacityValue === '1') {
    return `var(${variable})`;
  }
  return `color-mix(in srgb, var(${variable}) calc(${opacityValue} * 100%), transparent)`;
};

module.exports = plugin(function () {
  // The plugin itself is a no-op; we only extend the theme below.
}, {
  theme: {
    extend: {
      colors: {
        // === Semantic theme colors (driven by CSS variables) ===
        background:    withAlpha('--aster-background'),
        foreground:    withAlpha('--aster-foreground'),
        primary: {
          DEFAULT:     withAlpha('--aster-primary'),
          foreground:  withAlpha('--aster-primary-foreground'),
          hover:       withAlpha('--aster-primary-hover'),
          muted:       withAlpha('--aster-primary-muted'),
          dark:        withAlpha('--aster-primary-hover'),  // backward compat alias
        },
        action: {
          DEFAULT:     withAlpha('--aster-action'),
          foreground:  withAlpha('--aster-action-foreground'),
          hover:       withAlpha('--aster-action-hover'),
        },
        accent: {
          DEFAULT:     withAlpha('--aster-accent'),
          foreground:  withAlpha('--aster-accent-foreground'),
        },
        surface: {
          DEFAULT:     withAlpha('--aster-surface'),
          foreground:  withAlpha('--aster-surface-foreground'),
          raised:      withAlpha('--aster-surface-raised'),
          overlay:     withAlpha('--aster-surface-overlay'),
          inset:       withAlpha('--aster-surface-raised'),  // alias
        },
        'chat-user': {
          DEFAULT:     withAlpha('--aster-chat-user'),
          foreground:  withAlpha('--aster-chat-user-foreground'),
        },
        border: {
          DEFAULT:     withAlpha('--aster-border'),
          subtle:      withAlpha('--aster-border-subtle'),
          input:       withAlpha('--aster-input-border'),
        },
        muted:         withAlpha('--aster-text-muted'),
        destructive: {
          DEFAULT:     withAlpha('--aster-destructive'),
          foreground:  withAlpha('--aster-destructive-foreground'),
        },
        success:       withAlpha('--aster-success'),
        warning:       withAlpha('--aster-warning'),

        // === Legacy claude.* aliases (map to --aster-* for backward compat) ===
        claude: {
          bg:                withAlpha('--aster-background'),
          surface:           withAlpha('--aster-surface'),
          surfaceHover:      withAlpha('--aster-surface-raised'),
          surfaceMuted:      withAlpha('--aster-surface-raised'),
          surfaceInset:      withAlpha('--aster-surface-raised'),
          border:            withAlpha('--aster-border'),
          borderLight:       withAlpha('--aster-border-subtle'),
          text:              withAlpha('--aster-text-primary'),
          textSecondary:     withAlpha('--aster-text-secondary'),
          // dark.* aliases point to the same vars — theme handles light/dark
          darkBg:            withAlpha('--aster-background'),
          darkSurface:       withAlpha('--aster-surface'),
          darkSurfaceHover:  withAlpha('--aster-surface-raised'),
          darkSurfaceMuted:  withAlpha('--aster-surface-raised'),
          darkSurfaceInset:  withAlpha('--aster-surface-raised'),
          darkBorder:        withAlpha('--aster-border'),
          darkBorderLight:   withAlpha('--aster-border-subtle'),
          darkText:          withAlpha('--aster-text-primary'),
          darkTextSecondary: withAlpha('--aster-text-secondary'),
          // Accent
          accent:            withAlpha('--aster-primary'),
          accentHover:       withAlpha('--aster-primary-hover'),
          accentLight:       withAlpha('--aster-primary'),
          accentMuted:       withAlpha('--aster-primary-muted'),
        },
        secondary: {
          DEFAULT: withAlpha('--aster-text-secondary'),
          dark:    withAlpha('--aster-border'),
        },
      },
      borderRadius: {
        theme: 'var(--aster-radius)',
      },
    },
  },
});
