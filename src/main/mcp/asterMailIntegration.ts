import { AsterMailAction, AsterMailFailure } from '../../shared/asterMail/constants';
import type {
  AsterMailActionResult, AsterMailAuthorizationOptions, AsterMailAvailability, AsterMailBridge, AsterMailConfirmationReference, AsterMailConfirmationRequest,
} from '../../shared/asterMail/types';

/** Provider seam for managed OAuth and trusted desktop confirmation. */
export type AsterMailProvider = AsterMailBridge;

export const isAsterMailConfirmationReference = (value: unknown): value is AsterMailConfirmationReference => {
  if (!value || typeof value !== 'object') return false;
  const request = value as Partial<AsterMailConfirmationReference>;
  return [request.confirmationId, request.toolCallId].every(id => typeof id === 'string' && id.trim().length > 0 && id.length <= 256);
};
export const isAsterMailConfirmationRequest = (value: unknown): value is AsterMailConfirmationRequest => {
  if (!value || typeof value !== 'object') return false;
  const request = value as Partial<AsterMailConfirmationRequest>;
  return isAsterMailConfirmationReference(value) && typeof request.messageId === 'string' && request.messageId.length > 0 && request.messageId.length <= 256
    && (request.action === AsterMailAction.Confirm || request.action === AsterMailAction.Cancel);
};

/** One user action makes at most one provider call. No retry, queue or mail cache. */
export class AsterMailIntegration implements AsterMailBridge {
  constructor(private readonly provider?: AsterMailProvider) {}

  async getAvailability(confirmation?: AsterMailConfirmationReference): Promise<AsterMailAvailability> {
    return this.provider?.getAvailability(confirmation) ?? { authorization: false, confirmation: false };
  }

  async authorize(options?: AsterMailAuthorizationOptions): Promise<AsterMailActionResult> {
    if (!this.provider) return { success: false, code: AsterMailFailure.NotReady };
    return this.provider.authorize(options);
  }

  async cancelAuthorization(): Promise<AsterMailActionResult> {
    return this.provider?.cancelAuthorization?.() ?? { success: false, code: AsterMailFailure.NotReady };
  }

  async disconnect(): Promise<AsterMailActionResult> {
    return this.provider?.disconnect?.() ?? { success: false, code: AsterMailFailure.NotReady };
  }

  async resolveConfirmation(request: AsterMailConfirmationRequest): Promise<AsterMailActionResult> {
    if (!isAsterMailConfirmationRequest(request)) return { success: false, code: AsterMailFailure.InvalidRequest };
    if (!this.provider) return { success: false, code: AsterMailFailure.NotReady };
    // Only identifiers cross this boundary; never accept a renderer-provided body/token.
    return this.provider.resolveConfirmation({
      messageId: request.messageId, toolCallId: request.toolCallId, confirmationId: request.confirmationId, action: request.action,
    });
  }
}
