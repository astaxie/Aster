import { EventEmitter } from 'node:events';

import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { DeliveryMode, PayloadKind, RunDeliveryStatus, TaskStatus } from '../../scheduledTask/constants';
import type { ScheduledTaskDelivery } from '../../scheduledTask/types';
import { RetainedImPlatform } from '../../shared/dshEngine/hostConstants';
import { STOCK_WATCH_SCHEDULE, type StockNewsItem } from '../../shared/stockWatch/constants';
import { t } from '../i18n';
import { AsterScheduleAction, executeAsterScheduleTool } from '../libs/dsh/dshHostBridgeWiring';
import { executeDshScheduledTask, type ExecuteDshScheduledTaskDeps } from '../libs/dsh/dshScheduledTurn';
import { AsterScheduler } from '../scheduledTask/asterScheduler';
import { fetchNews, fetchQuote, type StockQuote } from './feeds';
import { MINUTE_MS, nextStockWatchAt } from './schedule';

vi.mock('./feeds', () => ({ fetchQuote: vi.fn(), fetchNews: vi.fn() }));

const watch = { kind: PayloadKind.StockWatch, symbol: '000001', changePercent: 3, news: true };
const chat = { mode: DeliveryMode.Announce, channel: RetainedImPlatform.Feishu, to: 'my-private-chat' };
const open = Date.parse('2026-12-18T09:30:00+08:00');
const dbs: Database.Database[] = [];

function quote(price: number, timestamp = Date.now()): StockQuote {
  return { symbol: watch.symbol, name: '示例', price, previousClose: 10, timestamp, source: 'quote', url: 'https://example.org/quote' };
}

function article(id: string, timestamp = Date.now()): StockNewsItem {
  return { title: 'News ' + id, timestamp, source: 'news', url: 'https://example.org/' + id };
}

function fixture(delivery: ScheduledTaskDelivery = chat) {
  const db = new Database(':memory:');
  dbs.push(db);
  const send = vi.fn().mockResolvedValue({ messageId: 'received' });
  const startSession = vi.fn();
  const prepareHost = vi.fn();
  const deps: ExecuteDshScheduledTaskDeps = {
    prepareHost,
    runtimeAdapter: Object.assign(new EventEmitter(), { startSession, stopSession: vi.fn() }),
    hostManager: { isReady: () => true, start: vi.fn() },
    coworkStore: {}, getDefaultCwd: vi.fn(), channelsBundleDir: '/unused',
    channelsBridge: { sendProactiveMessage: send },
  };
  function scheduler() {
    return new AsterScheduler({ db, executor: (...args) => executeDshScheduledTask(deps, ...args) });
  }
  const first = scheduler();
  const task = executeAsterScheduleTool(first, {
    action: AsterScheduleAction.Create, name: 'test', prompt: '/stock-watch 000001 3 news',
  }, 'main').task!;
  first.updateTask(task.id, { delivery });
  return { first, restart: scheduler, id: task.id, send, startSession, prepareHost };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(open - MINUTE_MS);
  vi.mocked(fetchQuote).mockImplementation(async () => quote(10));
  vi.mocked(fetchNews).mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  while (dbs.length) dbs.pop()!.close();
});

describe('stock watch scheduling and delivery', () => {
  test('skips lunch, nights and weekends for quotes while news keeps its own cadence', () => {
    const priceOnly = { ...watch, news: false };
    const noon = Date.parse('2026-12-18T11:30:08+08:00');
    const close = Date.parse('2026-12-18T15:00:00+08:00');
    expect(nextStockWatchAt(priceOnly, noon)).toBe(Date.parse('2026-12-18T13:00:00+08:00'));
    expect(nextStockWatchAt(priceOnly, close)).toBe(Date.parse('2026-12-21T09:30:00+08:00'));
    expect(nextStockWatchAt(watch, close)).toBe(close + 5 * MINUTE_MS);
  });

  test('creates a typed task via the skill and rejects malformed or unsafe changes', () => {
    const { first, id } = fixture();
    expect(first.getTask(id)).toMatchObject({ payload: watch, schedule: STOCK_WATCH_SCHEDULE, state: { nextRunAtMs: open } });
    for (const prompt of ['/stock-watch 519 3 news', '/stock-watch 000001 0 news', '/stock-watch 000001 3 news extra', 'run as a model']) {
      expect(() => executeAsterScheduleTool(first, { action: AsterScheduleAction.Update, taskId: id, prompt }, 'main')).toThrow();
    }
    expect(() => first.updateTask(id, { payload: { ...watch, changePercent: 0.001 } })).toThrow();
    expect(first.getTask(id)?.payload).toEqual(watch);
  });

  test('only accepts a private alert recipient from the active chat resolver', () => {
    const { first } = fixture();
    const args = { action: AsterScheduleAction.Create, name: 'chat', prompt: '/stock-watch 600519 2.5 news here' };
    expect(() => executeAsterScheduleTool(first, args, 'main')).toThrow();
    const resolve = vi.fn(() => chat);
    const created = executeAsterScheduleTool(first, args, 'main', undefined, undefined, resolve);
    expect(first.getTask(created.task!.id)?.delivery).toEqual(chat);
    expect(created.text).toContain(t('stockWatchCurrentChat'));
    expect(JSON.stringify(created)).not.toContain(chat.to);
    const bad = { ...args, prompt: '/stock-watch 600519 2.5 news other-recipient' };
    expect(() => executeAsterScheduleTool(first, bad, 'main', undefined, undefined, resolve)).toThrow();
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(first.listTasks()).toHaveLength(2);
  });

  test('reuses only the matching private recipient, account and rule on creation retries', () => {
    const { first } = fixture({ mode: DeliveryMode.None });
    const args = { action: AsterScheduleAction.Create, name: 'chat', prompt: '/stock-watch 000001 3 news here' };
    const recipient = { ...chat, accountId: 'bot-one' };
    const create = (target: ScheduledTaskDelivery) => executeAsterScheduleTool(first, args, 'main', undefined, undefined, () => target);
    const created = create(recipient);
    expect(create(recipient)).toMatchObject({ mutated: false, task: { id: created.task!.id } });
    expect(create({ ...recipient, to: 'another-private-chat' }).mutated).toBe(true);
    expect(create({ ...recipient, accountId: 'bot-two' }).mutated).toBe(true);
    const list = executeAsterScheduleTool(first, { action: AsterScheduleAction.List }, 'main', undefined, undefined, () => recipient);
    expect(list.tasks).toHaveLength(4);
    expect(list.text.split('\n').filter(line => line.includes(t('stockWatchCurrentChat')))).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain(chat.to);
    expect(JSON.stringify(list)).not.toContain('bot-two');
  });

  test('a quiet tick never starts a turn or adds a run to history', async () => {
    const { first, id, send, prepareHost, startSession } = fixture();
    const events = vi.fn();
    first.on('runUpdate', events);
    vi.setSystemTime(open);
    await first.tick();
    vi.setSystemTime(open + MINUTE_MS);
    await first.tick();
    expect(fetchQuote).toHaveBeenCalledTimes(2);
    expect(fetchNews).toHaveBeenCalledTimes(1);
    expect(first.countRuns(id)).toBe(0);
    expect(first.getTask(id)?.state.stockWatch?.latestQuote?.price).toBe(10);
    expect(events).not.toHaveBeenCalled();
    expect(prepareHost).not.toHaveBeenCalled();
    expect(startSession).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  test('combines price and fresh headlines, persisting independent daily thresholds and article IDs across restart', async () => {
    const { first, id, send, restart, startSession } = fixture();
    vi.mocked(fetchQuote).mockImplementation(async () => quote(10.30));
    vi.mocked(fetchNews).mockResolvedValue([article('new', open), article('old', open - 2 * MINUTE_MS)]);
    vi.setSystemTime(open);
    await first.tick();
    expect(send).toHaveBeenCalledExactlyOnceWith({ platform: chat.channel, instanceId: undefined, chatId: chat.to, text: expect.stringContaining('+3.00%') });
    const report = send.mock.calls[0][0].text;
    expect(report).toContain('2026-12-18 09:30:00');
    expect(report).toContain('https://example.org/new');
    expect(report).not.toContain('News old');
    expect(first.getTask(id)?.state.stockWatch?.latestNews?.map(item => item.title)).toEqual(['News new', 'News old']);
    const resumed = restart();
    vi.setSystemTime(open + 5 * MINUTE_MS);
    await resumed.tick();
    expect(send).toHaveBeenCalledTimes(1);
    vi.mocked(fetchQuote).mockImplementationOnce(async () => quote(9.70));
    vi.setSystemTime(open + 6 * MINUTE_MS);
    await resumed.tick();
    expect(send.mock.calls[1][0].text).toContain('-3.00%');
    vi.setSystemTime(Date.parse('2026-12-21T09:30:00+08:00'));
    await resumed.tick();
    expect(resumed.listRuns(id)).toHaveLength(3);
    expect(startSession).not.toHaveBeenCalled();
  });

  test('a manual weekend snapshot shows the quote timestamp but never consumes an alert or sends', async () => {
    const { first, id, send } = fixture();
    const weekend = Date.parse('2026-12-19T10:00:00+08:00');
    vi.setSystemTime(weekend);
    vi.mocked(fetchQuote).mockResolvedValue(quote(12, open));
    vi.mocked(fetchNews).mockResolvedValue([article('weekend')]);
    const preview = await first.runNow(id);
    expect(preview.summary).toContain('2026-12-18 09:30:00');
    expect(preview.deliveryStatus).toBe(RunDeliveryStatus.NotRequested);
    expect(send).not.toHaveBeenCalled();
    vi.setSystemTime(weekend + 5 * MINUTE_MS);
    await first.tick();
    expect(fetchQuote).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].text).toContain('weekend');
    expect(send.mock.calls[0][0].text).not.toContain('12.00');
  });

  test('a manual preview overlapping the close preserves the pending automatic sample', async () => {
    const { first, id, send } = fixture();
    const close = Date.parse('2026-12-18T15:00:00+08:00');
    vi.setSystemTime(close - 1_000);
    first.reconcileMissedJobs();
    const preview = first.runNow(id);
    vi.setSystemTime(close + 1_000);
    await preview;
    expect(first.getTask(id)?.state.nextRunAtMs).toBe(close);
    vi.mocked(fetchQuote).mockResolvedValueOnce(quote(11));
    await first.tick();
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('disabling news does not repeat a price alert and the next trading day can alert again', async () => {
    const { first, id, send } = fixture();
    vi.mocked(fetchQuote).mockImplementation(async () => quote(10.40));
    vi.mocked(fetchNews).mockResolvedValue([article('earlier')]);
    vi.setSystemTime(open);
    await first.tick();
    first.updateTask(id, { payload: { ...watch, news: false } });
    expect(first.getTask(id)?.state.stockWatch?.latestNews).toBeUndefined();
    vi.setSystemTime(open + MINUTE_MS);
    await first.tick();
    expect(send).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.parse('2026-12-21T09:30:00+08:00'));
    await first.tick();
    expect(send).toHaveBeenCalledTimes(2);
    expect(fetchNews).toHaveBeenCalledTimes(1);
  });

  test('keeps a failed news feed visible between attempts without flooding history or suppressing quotes', async () => {
    const { first, id, send } = fixture();
    vi.mocked(fetchNews).mockRejectedValue(new Error('bad feed'));
    for (let minute = 0; minute <= 5; minute++) {
      vi.setSystemTime(open + minute * MINUTE_MS);
      await first.tick();
    }
    expect(first.countRuns(id)).toBe(1);
    expect(fetchNews).toHaveBeenCalledTimes(2);
    vi.setSystemTime(open + 6 * MINUTE_MS);
    vi.mocked(fetchQuote).mockResolvedValueOnce(quote(11));
    await first.tick();
    expect(send.mock.calls[0][0].text).toContain('+10.00%');
  });

  test('unavailable or stale quotes cannot trigger a price alert or block new reports', async () => {
    const { first, id, send } = fixture();
    vi.setSystemTime(open);
    vi.mocked(fetchQuote).mockResolvedValueOnce(quote(12, open - 60 * MINUTE_MS)).mockRejectedValueOnce(new Error('network'));
    vi.mocked(fetchNews).mockResolvedValue([article('only')]);
    await first.tick();
    expect(send.mock.calls[0][0].text).toContain('News only');
    expect(send.mock.calls[0][0].text).not.toContain('+20.00%');
    vi.setSystemTime(open + MINUTE_MS);
    await first.tick();
    expect(first.getTask(id)?.state.lastStatus).toBe(TaskStatus.Error);
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('failed pushes remain visible and retry on a subsequent valid observation', async () => {
    const { first, id, send } = fixture();
    send.mockRejectedValueOnce(new Error('unavailable'));
    vi.mocked(fetchQuote).mockImplementation(async () => quote(10.5));
    vi.setSystemTime(open);
    await first.tick();
    expect(first.listRuns(id)[0]).toMatchObject({ deliveryStatus: RunDeliveryStatus.NotDelivered, status: TaskStatus.Error });
    vi.setSystemTime(open + MINUTE_MS);
    await first.tick();
    expect(first.listRuns(id)[0].deliveryStatus).toBe(RunDeliveryStatus.Delivered);
    expect(send).toHaveBeenCalledTimes(2);
  });

  test('backs off a failing push across restarts but still alerts on an opposite move', async () => {
    const { first, restart, send, id } = fixture();
    send.mockRejectedValue(new Error('offline'));
    vi.mocked(fetchQuote).mockImplementation(async () => quote(11));
    vi.setSystemTime(open);
    await first.tick();
    vi.setSystemTime(open + MINUTE_MS);
    await first.tick();
    const resumed = restart();
    for (let minute = 2; minute < 6; minute++) {
      vi.setSystemTime(open + minute * MINUTE_MS);
      await resumed.tick();
    }
    expect(send).toHaveBeenCalledTimes(2);
    expect(resumed.countRuns(id)).toBe(2);
    vi.setSystemTime(open + 6 * MINUTE_MS);
    await resumed.tick();
    expect(send).toHaveBeenCalledTimes(3);
    vi.mocked(fetchQuote).mockResolvedValueOnce(quote(9, open + 7 * MINUTE_MS));
    vi.setSystemTime(open + 7 * MINUTE_MS);
    await resumed.tick();
    expect(send).toHaveBeenCalledTimes(4);
    expect(send.mock.calls[3][0].text).toContain('-10.00%');
  });

  test('preserves a report for manual WeChat recovery when the host cannot start', async () => {
    const { first, id, send, prepareHost } = fixture({ ...chat, channel: RetainedImPlatform.Weixin });
    prepareHost.mockRejectedValueOnce(new Error('offline'));
    vi.setSystemTime(open);
    vi.mocked(fetchQuote).mockResolvedValue(quote(11));
    await first.tick();
    expect(first.listRuns(id)[0]).toMatchObject({
      deliveryStatus: RunDeliveryStatus.NotDelivered, status: TaskStatus.Success, summary: expect.stringContaining('+10.00%'),
    });
    vi.setSystemTime(open + MINUTE_MS);
    await first.tick();
    expect(send).not.toHaveBeenCalled();
  });

  test('stopping a sample advances to the next minute instead of immediately retrying', async () => {
    const { first, id, send } = fixture();
    const status = vi.fn();
    first.on('statusUpdate', status);
    vi.setSystemTime(open);
    const pending = first.tick();
    first.stopTask(id);
    await pending;
    expect(first.getTask(id)?.state.nextRunAtMs).toBe(open + MINUTE_MS);
    expect(status).toHaveBeenCalledWith(expect.objectContaining({ taskId: id, state: first.getTask(id)?.state }));
    expect(await first.tick()).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  test('editing the stock while data loads cancels the previous route and resets its cursor', async () => {
    const { first, id, send } = fixture();
    const waiting = Promise.withResolvers<StockQuote>();
    const started = Promise.withResolvers<void>();
    vi.mocked(fetchQuote).mockImplementationOnce(() => {
      started.resolve();
      return waiting.promise;
    });
    vi.setSystemTime(open);
    const pending = first.tick();
    await started.promise;
    executeAsterScheduleTool(first, { action: AsterScheduleAction.Update, taskId: id, prompt: '/stock-watch 600519 1.5 price' }, 'main');
    waiting.resolve(quote(11));
    await pending;
    expect(send).not.toHaveBeenCalled();
    expect(first.countRuns(id)).toBe(0);
    expect(first.getTask(id)?.state.stockWatch).toEqual({ sinceMs: open });
    expect(first.getTask(id)?.payload).toMatchObject({ symbol: '600519', changePercent: 1.5, news: false });
  });
});
