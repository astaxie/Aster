import type React from 'react';

const DefaultAgentIcon: React.FC<{ className?: string }> = ({ className }) => (
  <img className={className} src="logo.png" alt="" draggable={false} />
);

export default DefaultAgentIcon;
