import { Squares2X2Icon, UserGroupIcon } from '@heroicons/react/24/outline';
import React from 'react';

import { i18nService } from '../../services/i18n';
import { MainView } from '../../types/navigation';
import { MANAGEMENT_PAGE_TITLE_TEXT } from '../common/managementTypography';
import SidebarExpertIcon from '../icons/SidebarExpertIcon';
import SidebarKitsIcon from '../icons/SidebarKitsIcon';
import SidebarMcpIcon from '../icons/SidebarMcpIcon';
import SkillIcon from '../icons/SkillIcon';
import {
  SKILLS_CONNECTORS_SECTION_LABEL_KEYS,
  SKILLS_CONNECTORS_SECTION_ORDER,
  SkillsConnectorsSection,
} from './sections';

const sectionTargets = {
  [SkillsConnectorsSection.Discover]: { view: MainView.Marketplace, Icon: Squares2X2Icon },
  [SkillsConnectorsSection.Experts]: { view: MainView.Experts, Icon: SidebarExpertIcon },
  [SkillsConnectorsSection.Teams]: { view: MainView.Teams, Icon: UserGroupIcon },
  [SkillsConnectorsSection.Kits]: { view: MainView.Kits, Icon: SidebarKitsIcon },
  [SkillsConnectorsSection.Skills]: { view: MainView.Skills, Icon: SkillIcon },
  [SkillsConnectorsSection.Connectors]: { view: MainView.Connectors, Icon: SidebarMcpIcon },
} as const;

export const MARKETPLACE_TABS = SKILLS_CONNECTORS_SECTION_ORDER.map(section => ({
  section,
  label: SKILLS_CONNECTORS_SECTION_LABEL_KEYS[section],
  ...sectionTargets[section],
}));

interface MarketplaceTabsProps {
  activeSection: SkillsConnectorsSection;
  onSelect: (section: SkillsConnectorsSection) => void;
}

const MarketplaceTabs: React.FC<MarketplaceTabsProps> = ({ activeSection, onSelect }) => (
  <div
    role="tablist"
    aria-label={i18nService.t('skillsAndConnectors')}
    className="scrollbar-hidden flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [container-type:inline-size]"
  >
    {MARKETPLACE_TABS.map(({ section, label, Icon }) => {
      const isActive = activeSection === section;
      return (
        <button
          key={section}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onSelect(section)}
          className={`non-draggable flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 [@container(max-width:560px)]:px-2 ${MANAGEMENT_PAGE_TITLE_TEXT} font-semibold transition-colors ${
            isActive
              ? 'bg-surface-raised text-foreground'
              : 'text-secondary hover:text-foreground'
          }`}
        >
          <Icon className="h-4 w-4 shrink-0 [@container(max-width:680px)]:hidden" />
          {i18nService.t(label)}
        </button>
      );
    })}
  </div>
);

export default MarketplaceTabs;
