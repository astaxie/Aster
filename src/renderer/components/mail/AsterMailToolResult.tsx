import { useEffect, useState } from 'react';

import { AsterMailMessageMode, AsterMailView } from '../../../shared/asterMail/constants';
import type { AsterMailPresentation } from '../../../shared/asterMail/types';
import { asterMailService } from '../../services/asterMail';
import { getAsterMailPresentation } from '../../services/asterMailPresentation';
import type { ConsolidatedItem, ToolGroupItem } from '../cowork/messageDisplayUtils';
import AsterMailCard from './AsterMailCard';

export function buildAsterMailPresentations(items: ConsolidatedItem[]): Map<string, AsterMailPresentation> {
  const presentations = new Map<string, AsterMailPresentation>();
  for (const item of items) {
    if (item.type !== 'tool_group') continue;
    const { toolUse, toolResult } = item.group;
    if (!toolResult) continue;
    const presentation = getAsterMailPresentation({
      toolName: toolUse.metadata?.toolName ?? '',
      details: toolResult.metadata?.toolResultDetails,
      text: toolResult.metadata?.toolResult ?? toolResult.content,
      isError: Boolean(toolResult.metadata?.isError || toolResult.metadata?.error),
      args: toolUse.metadata?.toolInput,
    });
    if (toolResult.metadata?.isFinal === false || toolResult.metadata?.isStreaming) {
      if (presentation?.kind !== AsterMailView.Message || presentation.mode !== AsterMailMessageMode.Confirmation) continue;
    }
    if (presentation) presentations.set(toolUse.id, presentation);
  }
  return presentations;
}

export default function AsterMailToolResult({ group, presentation }: {
  group: ToolGroupItem; presentation: AsterMailPresentation;
}) {
  const [actionsAvailable, setActionsAvailable] = useState(false);
  const confirmation = presentation.kind === AsterMailView.Message && presentation.mode === AsterMailMessageMode.Confirmation;
  const confirmationId = presentation.kind === AsterMailView.Message ? presentation.confirmationId : undefined;
  const toolCallId = group.toolUse.metadata?.toolUseId ?? group.toolUse.id;
  useEffect(() => {
    setActionsAvailable(false);
    if (!confirmation || !confirmationId) return;
    let active = true;
    void asterMailService.getAvailability({ confirmationId, toolCallId }).then(value => {
      if (active) setActionsAvailable(value.confirmation);
    }).catch(() => { if (active) setActionsAvailable(false); });
    return () => { active = false; };
  }, [confirmation, confirmationId, toolCallId]);
  return <AsterMailCard presentation={presentation} actionsAvailable={actionsAvailable} onAction={action => asterMailService.resolveConfirmation({
    messageId: group.toolUse.id,
    toolCallId, confirmationId: confirmationId ?? '',
    action,
  })} />;
}
