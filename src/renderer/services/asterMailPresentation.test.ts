import { describe, expect, test } from 'vitest';

import {
  AsterMailBodyFormat, AsterMailError, AsterMailFailure, AsterMailForwardMode, AsterMailLimits,
  AsterMailMessageMode, AsterMailOperationStatus, AsterMailTool, AsterMailView,
} from '../../shared/asterMail/constants';
import type { AsterMailMessage } from '../../shared/asterMail/types';
import { LegacyDesktop } from '../../shared/migration/legacyDesktop';
import { getAsterMailErrorKey, getAsterMailLimitKeys, getAsterMailPresentation, resolveAsterMailTool } from './asterMailPresentation';

const summary = { from: { name: 'Sender', email: 'sender@example.com' }, to: ['to@example.com'], cc: ['cc@example.com'], bcc: ['bcc@example.com'], subject: 'Review', body: 'Body', attachments: [{ att_id: 'a', filename: 'notes.pdf', size: 1024 }] };

describe('mail result presentation', () => {
  test('shows a localized notice when replaying a refresh error from an earlier session', () => {
    const text = LegacyDesktop.Mail.toUpperCase().replace('-', '_') + '_AUTH_EXPIRED';
    expect(getAsterMailPresentation({ toolName: AsterMailTool.GetProfile, text, isError: true }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailError.Unauthorized });
  });

  test.each([
    [AsterMailError.ConfirmationExpired, 'asterMailExpired'],
    [AsterMailError.AttachmentInvalid, 'asterMailAttachmentInvalid'],
    [AsterMailError.CursorInvalid, 'asterMailCursorInvalid'],
    [AsterMailError.CursorExpired, 'asterMailCursorExpired'],
    [AsterMailError.MessageNotFound, 'asterMailMessageNotFound'],
    [AsterMailError.PartNotFound, 'asterMailPartNotFound'],
    [AsterMailError.IdempotencyConflict, 'asterMailIdempotencyConflict'],
    [AsterMailError.OperationInProgress, 'asterMailInProgressHelp'],
    [AsterMailError.IdempotencyRecordExpired, 'asterMailIdempotencyRecordExpired'],
    [AsterMailError.OutcomeUnknown, 'asterMailOperationUnknownHelp'],
    [AsterMailError.AttachmentTooLarge, 'asterMailAttachmentLimit'],
    [AsterMailError.AttachmentSizeUnknown, 'asterMailAttachmentSizeUnknown'],
    [AsterMailError.MtaRejected, 'asterMailMtaRejected'],
  ] as const)('service error %s has a specific notice for native and confirmation tools', (code, key) => {
    for (const toolName of [AsterMailTool.UpdateMessageReadState, AsterMailTool.UpdateMessageFlagState, AsterMailTool.GetMessage, AsterMailTool.ReplyMessage]) {
      for (const details of [{ error: { code: String(code) } }, { structuredContent: { error: { code } } }]) {
        expect(getAsterMailPresentation({ toolName, details, isError: true })).toEqual({ kind: AsterMailView.Notice, code });
      }
    }
    expect(getAsterMailErrorKey(code)).toBe(key);
  });

  test.each([
    [AsterMailTool.GetMessage, AsterMailError.MessageNotFound],
    [AsterMailTool.DownloadAttachment, AsterMailError.PartNotFound],
  ])('renders the DSH native MCP error for %s', (toolName, code) => {
    const text = `Error: ${JSON.stringify({ error: { code: String(code), details: {} } })}`;
    expect(getAsterMailPresentation({ toolName, text, isError: true })).toEqual({ kind: AsterMailView.Notice, code });
    expect(getAsterMailPresentation({ toolName, text })).toBeNull();
    expect(getAsterMailPresentation({ toolName, text: `Diagnostic: ${text}`, isError: true })).toBeNull();
  });

  test('an executing receipt replaces streaming confirmation and remains distinct from unknown', () => {
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SendMessage, details: {
      code: AsterMailError.OperationInProgress, data: { confirmation_id: 'old', operation_summary: summary },
      status: AsterMailOperationStatus.InProgress, operation_summary: summary,
    } })).toMatchObject({ mode: AsterMailMessageMode.Result, status: AsterMailOperationStatus.InProgress });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.ReplyMessage, details: {
      code: AsterMailError.MessageNotFound, status: AsterMailOperationStatus.Failed, operation_summary: summary,
    } })).toEqual({ kind: AsterMailView.Notice, code: AsterMailError.MessageNotFound });
  });
  test('renders the real nested header schema and millisecond dates without inventing read status', () => {
    const date = Date.parse('2026-11-04T06:00:00Z');
    expect(getAsterMailPresentation({ toolName: AsterMailTool.GetMessage, details: {
      message_id: 'synthetic-id', header: { subject: '项目进展', from: ['sender@example.com'], to: ['to@example.com'], cc: ['cc@example.com'], sent_date: date },
      body: '<p>正文</p>', body_format: AsterMailBodyFormat.Html, content_trust: 'UNTRUSTED_EMAIL',
      attachments: [{ part_id: 'part-1', filename: 'notes.pdf', size: 100 }],
    } })).toMatchObject({ kind: AsterMailView.Message, message: {
      subject: '项目进展', from: [{ email: 'sender@example.com' }], cc: [{ email: 'cc@example.com' }],
      date: new Date(date).toISOString(), format: AsterMailBodyFormat.Html, unread: undefined,
      attachments: [{ id: 'part-1', name: 'notes.pdf' }],
    } });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SearchMessages, details: {
      messages: [{ subject: '项目进展', from: 'sender@example.com', received_date: date, flags: {} }],
      truncated: true, pagination_supported: false,
    } })).toMatchObject({ kind: AsterMailView.List, hasMore: false, truncated: true, messages: [{ date: new Date(date).toISOString(), unread: undefined }] });
  });
  test('recognizes actual MCP tool suffixes without treating arbitrary matching text as a tool', () => {
    expect(resolveAsterMailTool(`mcp__mail__${AsterMailTool.GetMessage}`)).toBe(AsterMailTool.GetMessage);
    expect(resolveAsterMailTool(`fake${AsterMailTool.GetMessage}`)).toBeUndefined();
    expect(getAsterMailPresentation({ toolName: 'exec', details: summary })).toBeNull();
  });

  test('projects all recipients and attachment metadata without forwarding a confirmation token', () => {
    const result = getAsterMailPresentation({ toolName: AsterMailTool.SendMessage, isError: true, details: { structuredContent: {
      code: AsterMailError.ConfirmationRequired, operation_summary: summary,
      expires_at: '2026-10-28T07:05:00Z', confirmation_token: 'private-confirmation-token',
    } } });
    expect(result).toMatchObject({ kind: AsterMailView.Message, mode: AsterMailMessageMode.Confirmation, expiresAt: Date.parse('2026-10-28T07:05:00Z'), message: {
      from: [{ name: 'Sender', email: 'sender@example.com' }], cc: [{ email: 'cc@example.com' }], bcc: [{ email: 'bcc@example.com' }],
      attachments: [{ id: 'a', name: 'notes.pdf', size: 1024 }],
    } });
    expect(JSON.stringify(result)).not.toContain('private-confirmation-token');
  });

  test('does not invent a deadline for a historical confirmation or invent a missing summary', () => {
    const result = getAsterMailPresentation({ toolName: AsterMailTool.SendMessage, details: { code: AsterMailError.ConfirmationRequired, operation_summary: summary } });
    expect(result).toMatchObject({ expiresAt: undefined });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SendMessage, details: { code: AsterMailError.ConfirmationRequired } }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailFailure.InvalidRequest });
  });

  test('supports a JSON tool result fallback and leaves unknown wire shapes untouched', () => {
    expect(getAsterMailPresentation({ toolName: AsterMailTool.GetMessage, text: JSON.stringify({ data: summary }) }))
      .toMatchObject({ kind: AsterMailView.Message, message: { subject: 'Review' } });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.GetMessage, text: 'upstream returned unexpected text' })).toBeNull();
    expect(getAsterMailPresentation({ toolName: AsterMailTool.GetMessage, details: { data: summary }, isError: true }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailFailure.Failed });
  });

  test('returns rate limits as notices and preserves list pagination', () => {
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SearchMessages, details: { code: String(AsterMailError.RateLimited) } }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailError.RateLimited });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.ListMessages, details: { data: { messages: [summary], next_cursor: 'next' } } }))
      .toMatchObject({ kind: AsterMailView.List, hasMore: true, messages: [{ subject: 'Review' }] });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.ListMessages, details: { messages: [summary, { unknown: true }] } })).toBeNull();
  });

  test('a successful draft receipt renders the submitted content without claiming a failed draft was saved', () => {
    const args = { to: ['self@example.com'], subject: 'Draft', body: 'Not sent', attachments: [{ file_name: 'note.txt', declared_size: 3 }] };
    expect(getAsterMailPresentation({ toolName: AsterMailTool.UpdateDraft, details: { draft_message_id: 'draft-id' }, args }))
      .toMatchObject({ mode: AsterMailMessageMode.Draft, message: { subject: 'Draft', body: 'Not sent', attachments: [{ name: 'note.txt', size: 3 }] } });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.CreateDraft, details: { structuredContent: { draft_id: 'draft-id', compose_id: 'compose-id', operation_id: 'operation-id' } }, args }))
      .toMatchObject({ mode: AsterMailMessageMode.Draft, message: { id: 'draft-id', subject: 'Draft', body: 'Not sent' } });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.CreateDraft, details: { code: AsterMailError.RateLimited }, args }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailError.RateLimited });
  });

  test('unknown write outcomes remain distinct from failures and successful submission', () => {
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SendMessage,
      details: { code: AsterMailError.ConfirmationRequired, data: { operation_summary: summary, confirmation_id: 'old' },
        status: AsterMailOperationStatus.Submitted, operation_summary: summary, saved_sent_mid: 'sent-copy-mid' } }))
      .toMatchObject({ mode: AsterMailMessageMode.Result, status: AsterMailOperationStatus.Submitted });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SendMessage, isError: true,
      details: { status: AsterMailOperationStatus.Unknown, operation_summary: summary } }))
      .toMatchObject({ mode: AsterMailMessageMode.Result, status: AsterMailOperationStatus.Unknown });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SendMessage,
      details: { code: AsterMailError.ConfirmationRequired, data: { operation_summary: summary, confirmation_id: 'old' },
        status: AsterMailOperationStatus.Unknown, operation_summary: summary } }))
      .toMatchObject({ mode: AsterMailMessageMode.Result, status: AsterMailOperationStatus.Unknown });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.SendMessage,
      details: { code: AsterMailError.ConfirmationRequired, data: { operation_summary: summary }, status: AsterMailOperationStatus.Failed } }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailFailure.Failed });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.CreateDraft, isError: true,
      details: { structuredContent: { error: { code: String(AsterMailError.OutcomeUnknown) } } } }))
      .toEqual({ kind: AsterMailView.Notice, code: AsterMailError.OutcomeUnknown });
  });

  test('forward confirmations use shallow source fields that survive gateway metadata limits', () => {
    expect(getAsterMailPresentation({ toolName: AsterMailTool.ForwardMessage, details: {
      code: AsterMailError.ConfirmationRequired, data: { operation_summary: { ...summary,
        forward_mode: AsterMailForwardMode.Attach, source_subject: 'Source', source_from: ['self@example.com'], source_body: 'Original body',
        source_body_format: AsterMailBodyFormat.Plain, source_attachment_names: ['notes.txt'],
      } },
    } })).toMatchObject({ mode: AsterMailMessageMode.Confirmation, forwardMode: AsterMailForwardMode.Attach,
      sourceMessage: { subject: 'Source', body: 'Original body', attachments: [{ name: 'notes.txt' }] } });
    expect(getAsterMailPresentation({ toolName: AsterMailTool.GetMessage, details: { ...summary, flags: { read: false } } }))
      .toMatchObject({ message: { unread: true } });
  });
});

test('mail limits accept exact boundaries and report excess without modifying the email', () => {
  const message: AsterMailMessage = {
    from: [], to: Array.from({ length: AsterMailLimits.Recipients }, (_, index) => ({ email: `${index}@example.com` })), cc: [], bcc: [],
    subject: '字'.repeat(AsterMailLimits.SubjectCharacters), body: '', format: AsterMailBodyFormat.Plain,
    attachments: Array.from({ length: AsterMailLimits.AttachmentCount }, (_, index) => ({ name: `${index}.pdf`, size: AsterMailLimits.AttachmentBytes })),
  };
  expect(getAsterMailLimitKeys(message)).toEqual([]);
  const excessive = { ...message, bcc: [{ email: 'extra@example.com' }], subject: `${message.subject}字`, attachments: [...message.attachments, { name: 'large.pdf', size: AsterMailLimits.AttachmentBytes + 1 }] };
  expect(getAsterMailLimitKeys(excessive)).toEqual(['asterMailRecipientLimit', 'asterMailSubjectLimit', 'asterMailAttachmentLimit']);
  expect(excessive.attachments).toHaveLength(4);
});
