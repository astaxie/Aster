import { AppleReadError, runJxa } from './runJxa';

interface MailSearch {
  query?: string;
  unreadOnly?: boolean;
  start?: string;
  end?: string;
  offset: number;
  limit: number;
}

const MAIL_INBOX = `
  const inbox = Application('com.apple.mail').inbox.messages;

  // A local mailbox can lack an account and optional headers can be missing.
  // Propagate permission and transport errors instead of returning partial data.
  function optional(get) {
    try {
      return get();
    } catch (error) {
      if (error.errorNumber === -1728) return null;
      throw error;
    }
  }

  function summary(message) {
    const date = message.dateReceived();
    return {
      id: message.id(),
      account: (optional(() => message.mailbox.account.name()) || '').slice(0, 128),
      sender: (message.sender() || '').slice(0, 512),
      subject: (message.subject() || '').slice(0, 512),
      receivedAt: Number.isFinite(date?.getTime()) ? date.toISOString() : null,
      unread: !message.readStatus(),
    };
  }
`;

const SEARCH_MAIL = MAIL_INBOX + `
  const filters = [];
  if (input.unreadOnly) filters.push({ readStatus: false });
  if (input.start) filters.push({ dateReceived: { _greaterThanEquals: new Date(input.start) } });
  if (input.end) filters.push({ dateReceived: { _lessThan: new Date(input.end) } });
  if (input.query) {
    filters.push({ _or: [{ subject: { _contains: input.query } }, { sender: { _contains: input.query } }] });
  }
  // Apple Events rejects an AND descriptor containing a single predicate.
  const predicate = filters.length === 1 ? filters[0] : { _and: filters };
  const matches = filters.length ? inbox.whose(predicate) : inbox;
  const ids = matches.id();
  const dates = matches.dateReceived();
  if (ids.length !== dates.length) throw Error('${AppleReadError.Failed}');
  const sorted = ids.map((id, index) => ({ id, time: dates[index]?.getTime() ?? -Infinity }))
    .sort((a, b) => b.time - a.time || b.id - a.id);
  const end = input.offset + input.limit;
  const messages = sorted.slice(input.offset, end).map(item => summary(inbox.byId(item.id)));
  return { messages, total: sorted.length, nextOffset: end < sorted.length ? end : null };
`;

const READ_MAIL = MAIL_INBOX + String.raw`
  const message = inbox.byId(input.id);
  try {
    if (message.id() !== input.id) throw Error('${AppleReadError.Missing}');
  } catch (error) {
    if (error.errorNumber === -1728) throw Error('${AppleReadError.Missing}');
    throw error;
  }
  function addresses(recipients) {
    const values = optional(() => recipients.address()) || [];
    return values.slice(0, 20).map(address => (address || '').slice(0, 320));
  }
  const body = message.content() || '';
  let end = Math.min(input.offset + 12000, body.length);
  // A UTF-16 page must not end halfway through a supplementary character.
  if (end < body.length && /[\uD800-\uDBFF]/.test(body.charAt(end - 1))) end--;
  return {
    ...summary(message),
    replyTo: (optional(() => message.replyTo()) || '').slice(0, 512),
    to: addresses(message.toRecipients),
    cc: addresses(message.ccRecipients),
    body: body.slice(input.offset, end),
    nextOffset: end < body.length ? end : null,
  };
`;

export function searchMail(input: MailSearch, signal: AbortSignal): Promise<unknown> {
  return runJxa(SEARCH_MAIL, input, signal);
}

export function readMail(input: { id: number; offset: number }, signal: AbortSignal): Promise<unknown> {
  return runJxa(READ_MAIL, input, signal);
}
