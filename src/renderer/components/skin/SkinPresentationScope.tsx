import './skinPresentation.css';

import React, { type CSSProperties } from 'react';

import {
  resolveSkinBackdropVisibility,
  type SkinPresentation,
} from '../../../shared/skin/presentation';
import { useSkin } from '../../providers/SkinProvider';

type SkinPresentationStyle = CSSProperties & Record<`--aster-skin-${string}`, string>;

export const buildSkinPresentationStyle = (
  presentation: SkinPresentation,
): SkinPresentationStyle => ({
  '--aster-skin-canvas': presentation.palette.canvas,
  '--aster-skin-panel': presentation.palette.panel,
  '--aster-skin-panel-raised': presentation.palette.panelRaised,
  '--aster-skin-accent': presentation.palette.accent,
  '--aster-skin-accent-foreground': presentation.palette.accentForeground,
  '--aster-skin-accent-alt': presentation.palette.accentAlt,
  '--aster-skin-foreground': presentation.palette.foreground,
  '--aster-skin-muted': presentation.palette.muted,
  '--aster-skin-border': presentation.palette.border,
  '--aster-skin-focus-x': `${(presentation.art?.focusX ?? 0.5) * 100}%`,
  '--aster-skin-focus-y': `${(presentation.art?.focusY ?? 0.5) * 100}%`,
});

interface SkinPresentationScopeProps extends React.HTMLAttributes<HTMLDivElement> {
  enabled: boolean;
}

const SkinPresentationScope: React.FC<SkinPresentationScopeProps> = ({
  children,
  enabled,
  style,
  ...props
}) => {
  const { activeSkin } = useSkin();
  const presentation = enabled ? activeSkin?.presentation : undefined;

  return (
    <div
      {...props}
      data-skin-presentation={presentation?.mode}
      data-skin-backdrop-visibility={presentation ? resolveSkinBackdropVisibility(presentation) : undefined}
      style={presentation ? { ...style, ...buildSkinPresentationStyle(presentation) } : style}
    >
      {children}
    </div>
  );
};

export default SkinPresentationScope;
