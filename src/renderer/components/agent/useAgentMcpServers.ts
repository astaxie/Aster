import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { mcpService } from '../../services/mcp';
import { getEnabledAgentMcpServers } from '../../services/mcpRegistryPresentation';
import type { RootState } from '../../store';
import { setMcpServers } from '../../store/slices/mcpSlice';

export function useAgentMcpServers(isOpen: boolean, isMainAgent: boolean) {
  const dispatch = useDispatch();
  const servers = useSelector((state: RootState) => state.mcp.servers);

  // The connector marketplace may not have been opened since startup.
  useEffect(() => {
    if (!isOpen) return;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      const loaded = await mcpService.loadServers();
      if (request === version) dispatch(setMcpServers(loaded));
    };
    const unsubscribe = mcpService.onChanged(refresh);
    void refresh();
    return () => {
      version++;
      unsubscribe();
    };
  }, [dispatch, isOpen]);

  return useMemo(() => getEnabledAgentMcpServers(servers, isMainAgent), [servers, isMainAgent]);
}
