import { expect, test } from 'vitest';

import { AsterMailScope, AsterMailTool } from '../../shared/asterMail/constants';
import { getAsterMailNativeTools, getAsterMailRequestedScopes, getAsterMailScopes } from '../../shared/asterMail/scopes';

test('legacy credentials stay read-only, deletion is opt-in and raw protected tools are never exposed', () => {
  expect(getAsterMailScopes()).toEqual([AsterMailScope.Read]);
  expect(getAsterMailRequestedScopes()).not.toContain(AsterMailScope.Delete);
  expect(getAsterMailRequestedScopes(true)).toContain(AsterMailScope.Delete);
  const tools = getAsterMailNativeTools(Object.values(AsterMailScope));
  expect(tools).toContain(AsterMailTool.CreateDraft);
  expect(tools).toContain(AsterMailTool.UpdateDraft);
  expect(tools).toContain(AsterMailTool.UpdateMessageReadState);
  expect(tools).toContain(AsterMailTool.UpdateMessageFlagState);
  expect(tools).toHaveLength(12);
  for (const tool of [AsterMailTool.SendMessage, AsterMailTool.ReplyMessage, AsterMailTool.ForwardMessage, AsterMailTool.TrashMessage]) expect(tools).not.toContain(tool);
});

test('message read and flag updates require compose access, independent of read/send/delete access', () => {
  const updates = [AsterMailTool.UpdateMessageReadState, AsterMailTool.UpdateMessageFlagState];
  expect(getAsterMailNativeTools([AsterMailScope.Compose])).toEqual(expect.arrayContaining(updates));
  for (const scopes of [[], [AsterMailScope.Read], [AsterMailScope.Send, AsterMailScope.Delete]]) {
    for (const tool of updates) expect(getAsterMailNativeTools(scopes)).not.toContain(tool);
  }
});
