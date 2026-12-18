import { describe, expect, test, vi } from 'vitest';

import { AsterMailAction, AsterMailError, AsterMailFailure } from '../../shared/asterMail/constants';
import { AsterMailIntegration, type AsterMailProvider,isAsterMailConfirmationRequest } from './asterMailIntegration';

describe('Aster Mail integration boundary', () => {
  test('does not simulate authorization or sending before a provider is installed', async () => {
    const integration = new AsterMailIntegration();
    expect(await integration.getAvailability()).toEqual({ authorization: false, confirmation: false });
    expect(await integration.authorize()).toEqual({ success: false, code: AsterMailFailure.NotReady });
    expect(await integration.resolveConfirmation({ messageId: 'message', toolCallId: 'call', confirmationId: 'confirmation', action: AsterMailAction.Confirm }))
      .toEqual({ success: false, code: AsterMailFailure.NotReady });
  });

  test('rejects malformed confirmation references', () => {
    for (const request of [null, {}, { messageId: 'm', toolCallId: 't', action: 'send' }, { messageId: '', toolCallId: 't', action: AsterMailAction.Confirm }]) {
      expect(isAsterMailConfirmationRequest(request)).toBe(false);
    }
  });

  test('returns a quota error after one call and does not forward renderer payloads', async () => {
    const resolveConfirmation = vi.fn(async () => ({ success: false as const, code: AsterMailError.RateLimited }));
    const provider: AsterMailProvider = {
      getAvailability: async () => ({ authorization: false, confirmation: true }),
      authorize: async () => ({ success: false, code: AsterMailFailure.NotReady }),
      resolveConfirmation,
    };
    const integration = new AsterMailIntegration(provider);
    const request = { messageId: 'message', toolCallId: 'call', confirmationId: 'confirmation', action: AsterMailAction.Confirm, body: 'changed by renderer', confirmation_token: 'untrusted' };
    expect(await integration.resolveConfirmation(request)).toEqual({ success: false, code: AsterMailError.RateLimited });
    expect(resolveConfirmation).toHaveBeenCalledExactlyOnceWith({ messageId: 'message', toolCallId: 'call', confirmationId: 'confirmation', action: AsterMailAction.Confirm });
  });
});
