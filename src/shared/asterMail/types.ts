import type {
  AsterMailAction, AsterMailBodyFormat, AsterMailError, AsterMailFailure, AsterMailForwardMode,
  AsterMailMessageMode, AsterMailOperationStatus, AsterMailOutcome, AsterMailScope, AsterMailTool, AsterMailView,
} from './constants';

export interface AsterMailAddress { email: string; name?: string }
export interface AsterMailAttachment { id?: string; name: string; size?: number; mimeType?: string }

/** Host presentation model. This is not a claim about the final provider wire schema. */
export interface AsterMailMessage {
  id?: string;
  from: AsterMailAddress[];
  to: AsterMailAddress[];
  cc: AsterMailAddress[];
  bcc: AsterMailAddress[];
  subject: string;
  body: string;
  format: AsterMailBodyFormat;
  attachments: AsterMailAttachment[];
  date?: string;
  unread?: boolean;
}

export type AsterMailPresentation =
  | {
    kind: typeof AsterMailView.Message;
    mode: AsterMailMessageMode;
    tool: AsterMailTool;
    message: AsterMailMessage;
    expiresAt?: number;
    confirmationId?: string;
    status?: AsterMailOperationStatus;
    sourceMessage?: AsterMailMessage;
    forwardMode?: AsterMailForwardMode;
  }
  | { kind: typeof AsterMailView.List; messages: AsterMailMessage[]; hasMore: boolean; truncated?: boolean }
  | { kind: typeof AsterMailView.Notice; code: AsterMailError | AsterMailFailure };

export interface AsterMailAvailability {
  authorization: boolean;
  confirmation: boolean;
  account?: string;
  connected?: boolean;
  expiresAt?: number;
  scopes?: AsterMailScope[];
}

export interface AsterMailAuthorizationOptions { allowDelete?: boolean }

/** The adapter must resolve these identifiers against main-process-owned operations. */
export interface AsterMailConfirmationReference { confirmationId: string; toolCallId: string }
export interface AsterMailConfirmationRequest extends AsterMailConfirmationReference {
  messageId: string;
  toolCallId: string;
  action: AsterMailAction;
}

export type AsterMailActionResult =
  | { success: true; outcome: AsterMailOutcome }
  | { success: false; code: AsterMailError | AsterMailFailure };

export interface AsterMailBridge {
  getAvailability(confirmation?: AsterMailConfirmationReference): Promise<AsterMailAvailability>;
  authorize(options?: AsterMailAuthorizationOptions): Promise<AsterMailActionResult>;
  cancelAuthorization?(): Promise<AsterMailActionResult>;
  disconnect?(): Promise<AsterMailActionResult>;
  resolveConfirmation(request: AsterMailConfirmationRequest): Promise<AsterMailActionResult>;
}
