import {
  AsterMailBodyFormat, AsterMailError, AsterMailFailure, AsterMailForwardMode, AsterMailLimits,
  AsterMailMessageMode, AsterMailOperationStatus, AsterMailTool, AsterMailView, MailRefreshError,
} from '../../shared/asterMail/constants';
import type {
  AsterMailAddress, AsterMailAttachment, AsterMailMessage, AsterMailPresentation,
} from '../../shared/asterMail/types';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';

const LEGACY_ERROR_PREFIX = LegacyDesktop.Mail.toUpperCase().replace('-', '_') + '_';
const TOOLS = Object.values(AsterMailTool);
const ERROR_CODES = new Set<number>(Object.values(AsterMailError));
const LIST_TOOLS = new Set<AsterMailTool>([
  AsterMailTool.ListMessages, AsterMailTool.SearchMessages, AsterMailTool.ListDrafts,
]);
const CONFIRMATION_TOOLS = new Set<AsterMailTool>([
  AsterMailTool.SendMessage, AsterMailTool.ReplyMessage, AsterMailTool.ForwardMessage, AsterMailTool.TrashMessage,
]);

const record = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const string = (value: unknown): string | undefined => typeof value === 'string' ? value : undefined;

export function resolveAsterMailTool(name: string): AsterMailTool | undefined {
  return TOOLS.find(tool => name === tool || name.endsWith(`__${tool}`) || name.endsWith(`_${tool}`));
}

function addresses(value: unknown): AsterMailAddress[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  return values.flatMap(item => {
    if (typeof item === 'string' && item.trim()) return [{ email: item.trim() }];
    const address = record(item);
    const email = string(address?.email) ?? string(address?.address);
    return email?.trim() ? [{ email: email.trim(), name: string(address?.name) }] : [];
  });
}

function attachments(value: unknown): AsterMailAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    const attachment = record(item);
    const name = string(attachment?.filename) ?? string(attachment?.file_name) ?? string(attachment?.name);
    if (!name) return [];
    const size = attachment?.size ?? attachment?.declared_size;
    return [{
      name,
      id: string(attachment?.part_id) ?? string(attachment?.att_id),
      mimeType: string(attachment?.mime_type) ?? string(attachment?.content_type),
      size: typeof size === 'number' && Number.isSafeInteger(size) && size >= 0 ? size : undefined,
    }];
  });
}

function message(value: unknown): AsterMailMessage | undefined {
  const data = record(value);
  if (!data) return undefined;
  const header = record(data.header) ?? data;
  const bodyObject = record(data.body);
  const body = string(bodyObject?.content) ?? string(data.body) ?? string(data.body_text)
    ?? string(data.body_html) ?? string(data.body_preview) ?? string(data.snippet) ?? string(data.summary);
  const subject = string(header.subject) ?? string(data.subject);
  if (subject === undefined && body === undefined) return undefined;
  const rawFormat = string(bodyObject?.format) ?? string(data.body_format) ?? string(data.format);
  const format = rawFormat === AsterMailBodyFormat.Html || (rawFormat === undefined && data.body_html !== undefined && data.body_text === undefined)
    ? AsterMailBodyFormat.Html
    : rawFormat === AsterMailBodyFormat.Markdown ? AsterMailBodyFormat.Markdown : AsterMailBodyFormat.Plain;
  return {
    id: string(data.message_id) ?? string(data.id),
    from: addresses(header.from), to: addresses(header.to), cc: addresses(header.cc), bcc: addresses(header.bcc),
    subject: subject ?? '', body: body ?? '', format, attachments: attachments(data.attachments),
    date: mailDate(header.sent_date ?? data.received_date ?? data.date ?? data.sent_at),
    // Missing or unrecognized flags never imply that a message has been read.
    unread: typeof data.is_read === 'boolean' ? !data.is_read
      : typeof record(data.flags)?.read === 'boolean' ? !record(data.flags)!.read : undefined,
  };
}

function mailDate(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined;
  const date = new Date(value); // Provider timestamps are milliseconds, never guess seconds.
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function expiry(value: unknown): number | undefined {
  const timestamp = typeof value === 'number'
    ? (value < 1e12 ? value * 1000 : value)
    : typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : undefined;
}

function forwardedSource(value: unknown) {
  const data = record(value);
  return {
    sourceMessage: typeof data?.source_subject === 'string' ? message({
      subject: data.source_subject, from: data.source_from, body: data.source_body, body_format: data.source_body_format,
      attachments: Array.isArray(data.source_attachment_names) ? data.source_attachment_names.map(filename => ({ filename })) : [],
    }) : undefined,
    forwardMode: Object.values(AsterMailForwardMode).find(mode => mode === data?.forward_mode),
  };
}

function payloadOf(details: unknown, text?: string): Record<string, unknown> | undefined {
  const data = record(details);
  const structured = record(data?.structuredContent);
  if (structured) return structured;
  if (data && ('error' in data || 'code' in data || 'data' in data || 'status' in data || 'subject' in data || 'message_id' in data || 'draft_message_id' in data || 'draft_id' in data || 'messages' in data || 'header' in data || 'drafts' in data || 'operation_summary' in data)) return data;
  // Tool text is a fallback for runtimes that do not forward structuredContent.
  if (!text || text.length > 2_000_000) return undefined;
  try {
    const parsed = record(JSON.parse(text));
    return record(parsed?.structuredContent) ?? parsed;
  } catch {
    return undefined;
  }
}

/** Normalize only recognized mail results; leave unknown payloads in the existing tool view. */
export function getAsterMailPresentation(input: {
  toolName: string; details?: unknown; text?: string; isError?: boolean; args?: Record<string, unknown>;
}): AsterMailPresentation | null {
  const tool = resolveAsterMailTool(input.toolName);
  if (!tool) return null;
  if (input.isError && input.text) {
    const error = input.text.replace(LEGACY_ERROR_PREFIX, 'ASTER_MAIL_');
    if (error.includes(MailRefreshError.Unauthorized)) return { kind: AsterMailView.Notice, code: AsterMailError.Unauthorized };
    if (error.includes(MailRefreshError.RateLimited)) return { kind: AsterMailView.Notice, code: AsterMailError.RateLimited };
    if (error.includes(MailRefreshError.Failed)) return { kind: AsterMailView.Notice, code: AsterMailFailure.Failed };
  }
  // DSH serializes native MCP failures as Error-prefixed JSON in the tool output.
  const text = input.isError ? input.text?.replace(/^Error:\s*(?=\{)/, '') : input.text;
  const envelope = payloadOf(input.details, text);
  if (!envelope) return null;
  const data = record(envelope.data) ?? envelope;
  const rawCode = envelope.code ?? record(envelope.error)?.code ?? data.code;
  const code = typeof rawCode === 'number' ? rawCode : typeof rawCode === 'string' ? Number(rawCode) : undefined;
  // Streaming metadata is shallow-merged by the session layer. A final status
  // must take precedence over a retained prepare code/data from an earlier update.
  const resultData = envelope.status !== undefined ? envelope : data;
  const status = Object.values(AsterMailOperationStatus).find(value => value === resultData.status);
  if (status && CONFIRMATION_TOOLS.has(tool)) {
    const summary = message(resultData.operation_summary);
    if (summary && status !== AsterMailOperationStatus.Failed) return {
      kind: AsterMailView.Message, mode: AsterMailMessageMode.Result, tool, message: summary, status,
      ...forwardedSource(resultData.operation_summary),
    };
    return { kind: AsterMailView.Notice, code: code !== undefined && code !== AsterMailError.ConfirmationRequired && ERROR_CODES.has(code)
      ? code as AsterMailError : AsterMailFailure.Failed };
  }
  if (code === AsterMailError.ConfirmationRequired && CONFIRMATION_TOOLS.has(tool)) {
    const summary = message(data.operation_summary ?? envelope.operation_summary);
    if (!summary) return { kind: AsterMailView.Notice, code: AsterMailFailure.InvalidRequest };
    return {
      kind: AsterMailView.Message, mode: AsterMailMessageMode.Confirmation, tool, message: summary,
      // Do not extend a historical confirmation by inventing a new deadline on render.
      expiresAt: expiry(data.expires_at ?? envelope.expires_at),
      confirmationId: string(data.confirmation_id),
      ...forwardedSource(data.operation_summary ?? envelope.operation_summary),
    };
  }
  if (code !== undefined && ERROR_CODES.has(code)) return { kind: AsterMailView.Notice, code: code as AsterMailError };
  if (input.isError) return { kind: AsterMailView.Notice, code: AsterMailFailure.Failed };
  if (LIST_TOOLS.has(tool)) {
    const items = data.messages ?? data.drafts;
    if (!Array.isArray(items)) return null;
    const messages = items.map(message).filter((item): item is AsterMailMessage => item !== undefined);
    // Never silently hide an unreadable result or truncate a valid provider page.
    if (messages.length !== items.length) return null;
    return { kind: AsterMailView.List, messages, hasMore: Boolean(data.next_cursor), ...(data.truncated === true ? { truncated: true } : {}) };
  }
  if (tool === AsterMailTool.GetMessage || tool === AsterMailTool.CreateDraft || tool === AsterMailTool.UpdateDraft) {
    const draftId = string(data.draft_id) ?? string(data.draft_message_id) ?? string(data.message_id);
    const savedDraft = tool !== AsterMailTool.GetMessage && draftId
      && (code === undefined || code === 0 || code === 200);
    const parsed = message(data.message ?? data.draft ?? data)
      ?? (savedDraft && input.args ? message({ ...input.args, message_id: draftId }) : undefined);
    return parsed ? {
      kind: AsterMailView.Message, tool,
      mode: tool === AsterMailTool.GetMessage ? AsterMailMessageMode.Read : AsterMailMessageMode.Draft,
      message: parsed,
    } : null;
  }
  return null;
}

export function getAsterMailLimitKeys(value: AsterMailMessage): string[] {
  const keys: string[] = [];
  if (value.to.length + value.cc.length + value.bcc.length > AsterMailLimits.Recipients) keys.push('asterMailRecipientLimit');
  if (Array.from(value.subject).length > AsterMailLimits.SubjectCharacters) keys.push('asterMailSubjectLimit');
  if (value.attachments.length > AsterMailLimits.AttachmentCount
    || value.attachments.some(item => (item.size ?? 0) > AsterMailLimits.AttachmentBytes)
    || value.attachments.reduce((size, item) => size + (item.size ?? 0), 0) > AsterMailLimits.TotalAttachmentBytes) {
    keys.push('asterMailAttachmentLimit');
  }
  return keys;
}

export function getAsterMailErrorKey(code: AsterMailError | AsterMailFailure): string {
  switch (code) {
    case AsterMailError.InvalidArgument: return 'asterMailInvalidArgument';
    case AsterMailError.AttachmentSizeMismatch:
    case AsterMailError.AttachmentHashMismatch: return 'asterMailAttachmentMismatch';
    case AsterMailError.ConfirmationChanged: return 'asterMailChanged';
    case AsterMailError.ConfirmationExpired: return 'asterMailExpired';
    case AsterMailError.AttachmentInvalid: return 'asterMailAttachmentInvalid';
    case AsterMailError.CursorInvalid: return 'asterMailCursorInvalid';
    case AsterMailError.CursorExpired: return 'asterMailCursorExpired';
    case AsterMailError.Unauthorized: return 'asterMailUnauthorized';
    case AsterMailError.InsufficientScope: return 'asterMailInsufficientScope';
    case AsterMailError.MessageNotFound: return 'asterMailMessageNotFound';
    case AsterMailError.PartNotFound: return 'asterMailPartNotFound';
    case AsterMailError.IdempotencyConflict: return 'asterMailIdempotencyConflict';
    case AsterMailError.OperationInProgress: return 'asterMailInProgressHelp';
    case AsterMailError.IdempotencyRecordExpired: return 'asterMailIdempotencyRecordExpired';
    case AsterMailError.AttachmentTooLarge: return 'asterMailAttachmentLimit';
    case AsterMailError.AttachmentSizeUnknown: return 'asterMailAttachmentSizeUnknown';
    case AsterMailError.MtaRejected: return 'asterMailMtaRejected';
    case AsterMailError.RateLimited: return 'asterMailRateLimited';
    case AsterMailError.OutcomeUnknown: return 'asterMailOperationUnknownHelp';
    case AsterMailFailure.NotReady: return 'asterMailSendPending';
    case AsterMailFailure.Unavailable: return 'asterMailUnavailable';
    case AsterMailFailure.PortBusy: return 'asterMailPortBusy';
    case AsterMailFailure.TimedOut: return 'asterMailAuthTimeout';
    case AsterMailFailure.Denied: return 'asterMailAuthDenied';
    case AsterMailFailure.StorageFailed: return 'asterMailStorageFailed';
    case AsterMailFailure.SyncFailed: return 'asterMailSyncFailed';
    case AsterMailError.ConfirmationRequired:
    case AsterMailFailure.InvalidRequest: return 'asterMailConfirmationIncomplete';
    default: return 'asterMailFailed';
  }
}
