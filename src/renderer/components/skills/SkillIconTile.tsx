import React, { useState } from 'react';

import SkillIcon from '../icons/SkillIcon';
import { skillPicks } from '../skillsAndConnectors/marketplacePicks';

interface SkillIconTileProps {
  /** Server-provided icon URL. Falls back to the default skill icon when absent. */
  icon?: string;
  skillId?: string;
  className?: string;
  iconClassName?: string;
}

/**
 * Prefer the catalog image, then a task-specific icon for selected skills.
 */
const SkillIconTile: React.FC<SkillIconTileProps> = ({
  icon,
  skillId,
  className = 'h-10 w-10 rounded-[10px]',
  iconClassName = 'h-5 w-5',
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const normalizedIcon = icon?.trim();

  if (normalizedIcon && !imageFailed) {
    return (
      <img
        alt=""
        className={`${className} shrink-0 bg-surface-raised object-cover`}
        draggable={false}
        src={normalizedIcon}
        onError={() => setImageFailed(true)}
      />
    );
  }

  const pick = skillId && skillPicks.get(skillId);
  const Icon = pick ? pick.Icon : SkillIcon;
  const color = pick ? pick.color : 'bg-primary-muted text-primary';
  return (
    <span
      aria-hidden="true"
      className={`${className} inline-flex shrink-0 items-center justify-center ${color}`}
    >
      <Icon className={iconClassName} />
    </span>
  );
};

export default SkillIconTile;
