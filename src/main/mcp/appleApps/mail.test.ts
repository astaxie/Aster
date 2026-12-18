import { runInNewContext } from 'node:vm';

import { expect, test, vi } from 'vitest';

import { readMail, searchMail } from './mail';
import { AppleReadError, runJxa } from './runJxa';

vi.mock('./runJxa', async importOriginal => ({
  ...await importOriginal<typeof import('./runJxa')>(),
  runJxa: vi.fn(),
}));

const signal = new AbortController().signal;

function mockInbox(inbox: object) {
  vi.mocked(runJxa).mockImplementation(async (script, input) => runInNewContext(
    `(function execute(input) { ${script} })(input)`,
    { input, Application: () => ({ inbox: { messages: inbox } }) },
  ));
}

function message(id: number, content: () => string) {
  return {
    id: () => id,
    mailbox: { account: { name: () => 'Inbox' } },
    sender: () => 'Sender',
    subject: () => 'Subject',
    dateReceived: () => new Date(id),
    readStatus: () => false,
    replyTo: () => '',
    toRecipients: { address: () => [] },
    ccRecipients: { address: () => [] },
    content,
  };
}

test('search pages across accounts by date without fetching message bodies', async () => {
  const content = vi.fn(() => 'private');
  const whose = vi.fn(() => ({ id: () => [5, 17, 12], dateReceived: () => [5, 17, 12].map(ms => new Date(ms)) }));
  mockInbox({ whose, byId: (id: number) => message(id, content) });
  const page = await searchMail({ unreadOnly: true, limit: 1, offset: 1 }, signal);
  expect(whose).toHaveBeenCalledWith({ readStatus: false });
  expect(page).toMatchObject({ messages: [{ id: 12, unread: true }], total: 3, nextOffset: 2 });
  expect(content).not.toHaveBeenCalled();
});

test('reading by library ID pages through long replies without splitting emoji', async () => {
  const text = 'A'.repeat(11999) + '🌍你好';
  mockInbox({ byId: (id: number) => message(id, () => text) });
  const page = await readMail({ id: 94, offset: 0 }, signal) as { body: string; nextOffset: number };
  expect(page.nextOffset).toBe(11999);
  expect(page.body).toBe('A'.repeat(11999));
  expect(await readMail({ id: 94, offset: page.nextOffset }, signal)).toMatchObject({
    id: 94, body: '🌍你好', nextOffset: null,
  });
});

test('a stale Mail ID cannot select another message', async () => {
  mockInbox({ byId: () => ({ id() { throw { errorNumber: -1728 }; } }) });
  await expect(readMail({ id: 5, offset: 0 }, signal)).rejects.toThrow(AppleReadError.Missing);
});

test('missing optional headers and account do not block reading a local message', async () => {
  function missing() { throw { errorNumber: -1728 }; }
  const local = {
    ...message(3, () => 'Hello'),
    dateReceived: () => null,
    mailbox: { account: { name: missing } },
    replyTo: missing,
    ccRecipients: { address: () => null },
  };
  mockInbox({
    id: () => [3, 4],
    dateReceived: () => [null, new Date(4)],
    byId: (id: number) => id === 3 ? local : message(id, () => ''),
  });
  await expect(searchMail({ limit: 2, offset: 0 }, signal)).resolves.toMatchObject({
    messages: [{ id: 4 }, { id: 3, account: '', receivedAt: null }],
  });
  await expect(readMail({ id: 3, offset: 0 }, signal)).resolves.toMatchObject({
    body: 'Hello', replyTo: '', cc: [], unread: true,
  });
});
