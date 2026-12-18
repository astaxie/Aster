import React from 'react';

const SidebarBotIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
    <rect x="3.5" y="6.5" width="17" height="14" rx="5" />
    <path d="M12 6V3H9M9 12v2m6-2v2M1.5 12v3m21-3v3" />
  </svg>
);

export default SidebarBotIcon;
