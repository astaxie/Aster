import { AsterMailFailure } from '../../shared/asterMail/constants';
import type { AsterMailActionResult, AsterMailBridge } from '../../shared/asterMail/types';

const unavailable = (): AsterMailActionResult => ({ success: false, code: AsterMailFailure.Unavailable });

/** Explicit user actions only. Rate limits are returned to the UI, never retried. */
export const asterMailService: AsterMailBridge = {
  async getAvailability(reference) {
    if (typeof window === 'undefined' || !window.aster?.mcp?.asterMail) return { authorization: false, confirmation: false };
    return window.aster.mcp.asterMail.getAvailability(reference);
  },
  async authorize(options) {
    try {
      if (typeof window === 'undefined') return unavailable();
      return await window.aster?.mcp?.asterMail?.authorize(options) ?? unavailable();
    } catch {
      return unavailable();
    }
  },
  async resolveConfirmation(request) {
    try {
      if (typeof window === 'undefined') return unavailable();
      return await window.aster?.mcp?.asterMail?.resolveConfirmation(request) ?? unavailable();
    } catch {
      return unavailable();
    }
  },
  async cancelAuthorization() {
    try { return await window.aster?.mcp?.asterMail?.cancelAuthorization?.() ?? unavailable(); }
    catch { return unavailable(); }
  },
  async disconnect() {
    try { return await window.aster?.mcp?.asterMail?.disconnect?.() ?? unavailable(); }
    catch { return unavailable(); }
  },
};
