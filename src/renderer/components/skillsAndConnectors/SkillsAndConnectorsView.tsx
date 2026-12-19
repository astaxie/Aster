import React, { useEffect, useRef, useState } from 'react';

import type { BotWorkspaceTarget } from '../dsh/pluginViewModel';
import ComposeIcon from '../icons/ComposeIcon';
import SidebarToggleIcon from '../icons/SidebarToggleIcon';
import { reportKitAction } from '../kits/analytics';
import KitsManager from '../kits/KitsManager';
import { McpManager } from '../mcp';
import { reportMcpAction } from '../mcp/analytics';
import { SkillsManager } from '../skills';
import { reportSkillAction } from '../skills/analytics';
import { MAC_TRAFFIC_LIGHT_INSET_CLASS } from '../window/windowZoom';
import MarketplaceDiscover, { type MarketplaceSelection } from './MarketplaceDiscover';
import MarketplaceTabs from './MarketplaceTabs';
import { SkillsConnectorsSection } from './sections';
import TeamsManager from './TeamsManager';

interface SkillsAndConnectorsViewProps {
  activeSection: SkillsConnectorsSection;
  onReturnToTask: (sessionId: string) => Promise<void>;
  onSectionChange: (section: SkillsConnectorsSection) => void;
  onShowBots: (target: BotWorkspaceTarget) => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onNewChat?: () => void;
  onCreateSkillByChat?: () => void;
  onUseSkill?: (skillId: string) => void;
  onTryAsking?: (text: string, kitId: string) => void;
  onUseKit?: (kitId: string) => void;
  updateBadge?: React.ReactNode;
  skillsReadOnly?: boolean;
}

const SkillsAndConnectorsView: React.FC<SkillsAndConnectorsViewProps> = ({
  activeSection,
  onReturnToTask,
  onSectionChange,
  onShowBots,
  isSidebarCollapsed,
  onToggleSidebar,
  onNewChat,
  onCreateSkillByChat,
  onUseSkill,
  onTryAsking,
  onUseKit,
  updateBadge,
  skillsReadOnly,
}) => {
  const isMac = window.aster.platform === 'darwin';
  const isWindows = window.aster.platform === 'win32';
  const [selection, setSelection] = useState<MarketplaceSelection>();
  const [query, setQuery] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Each section has its own content height; keep the switch landing at the top.
  useEffect(() => {
    setSelection(undefined);
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [activeSection]);

  const handleSectionSelect = (section: SkillsConnectorsSection) => {
    if (section === activeSection) return;
    if (section === SkillsConnectorsSection.Kits || section === SkillsConnectorsSection.Connectors || section === SkillsConnectorsSection.Skills) {
      const report = section === SkillsConnectorsSection.Kits ? reportKitAction
        : section === SkillsConnectorsSection.Connectors ? reportMcpAction : reportSkillAction;
      report('section_change', {
        source: 'skills_connectors_view',
        fromSection: activeSection,
        targetSection: section,
      });
    }
    onSectionChange(section);
  };

  return (
    <div
      data-skin-management-page="true"
      className="relative z-10 flex-1 flex flex-col bg-background h-full"
    >
      <div className="draggable flex h-12 items-center px-4 border-b border-border shrink-0">
        {isSidebarCollapsed && !isWindows && (
          <div className={`non-draggable mr-3 flex items-center gap-1 ${isMac ? MAC_TRAFFIC_LIGHT_INSET_CLASS : ''}`}>
            <button
              type="button"
              onClick={onToggleSidebar}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-secondary hover:bg-surface-raised transition-colors"
            >
              <SidebarToggleIcon className="h-4 w-4" isCollapsed={true} />
            </button>
            <button
              type="button"
              onClick={onNewChat}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-secondary hover:bg-surface-raised transition-colors"
            >
              <ComposeIcon className="h-4 w-4" />
            </button>
            {updateBadge}
          </div>
        )}
        {/* Section titles form the page header: quiet pill tabs, active
            marked by a soft raised background rather than an underline (the
            managers below already own the underline language). */}
        <MarketplaceTabs activeSection={activeSection} onSelect={handleSectionSelect} />
      </div>

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto min-h-0 [scrollbar-gutter:stable]">
        <div className="mx-auto w-full max-w-[1120px] px-8 py-6">
          {activeSection === SkillsConnectorsSection.Discover ? (
            <MarketplaceDiscover
              query={query}
              onQueryChange={setQuery}
              onSelect={item => {
                setSelection(item);
                handleSectionSelect(item.section);
              }}
            />
          ) : activeSection === SkillsConnectorsSection.Teams ? (
            <TeamsManager initialTeam={selection?.team} initialMember={selection?.member} onShowBots={onShowBots} />
          ) : activeSection === SkillsConnectorsSection.Kits ? (
            <KitsManager initialKit={selection?.kit} onTryAsking={onTryAsking} onUseKit={onUseKit} />
          ) : activeSection === SkillsConnectorsSection.Connectors ? (
            <McpManager
              initialConnectorId={selection?.connectorId}
              initialShowAll={selection?.section === activeSection && (!selection.connectorId || !!query.trim())}
              onReturnToTask={onReturnToTask}
            />
          ) : (
            <SkillsManager
              initialSkill={selection?.skill}
              initialShowAll={selection?.section === activeSection && (!selection.skill || !!query.trim())}
              readOnly={skillsReadOnly}
              onCreateByChat={onCreateSkillByChat}
              onUseSkill={onUseSkill}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default SkillsAndConnectorsView;
