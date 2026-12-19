import { DeliveryMode, PayloadKind } from '../../scheduledTask/constants';
import type { ScheduledTask, ScheduledTaskDelivery, StockWatchPayload, StockWatchState } from '../../scheduledTask/types';
import { isStockChangePercent, isStockSymbol } from '../../shared/stockWatch/constants';
import { t } from '../i18n';

export const MINUTE_MS = 60_000;
export const DAY_MS = 1_440 * MINUTE_MS;
export const NEWS_INTERVAL_MS = 5 * MINUTE_MS;
const SHANGHAI_OFFSET_MS = 8 * 60 * MINUTE_MS;
const MORNING_START = 9 * 60 + 30;
const MORNING_END = 11 * 60 + 30;
const AFTERNOON_START = 13 * 60;
const AFTERNOON_END = 15 * 60;

export function validateStockWatch(payload: StockWatchPayload): void {
  if (!isStockSymbol(payload.symbol) || !isStockChangePercent(payload.changePercent) || typeof payload.news !== 'boolean') {
    throw new Error(t('stockWatchInvalid'));
  }
}

export function updatedWatchState(task: ScheduledTask, rule: StockWatchPayload, enabled: boolean, now: number): StockWatchState {
  const previous = task.payload;
  if (previous.kind !== PayloadKind.StockWatch || previous.symbol !== rule.symbol) return { sinceMs: now };
  const state = { sinceMs: now, ...task.state.stockWatch };
  if (previous.changePercent !== rule.changePercent) {
    delete state.lastRiseAt;
    delete state.lastFallAt;
    delete state.priceRetry;
  }
  if (previous.news !== rule.news || (!task.enabled && enabled)) {
    state.sinceMs = now;
    delete state.seenNews;
    delete state.latestNews;
    delete state.lastNewsCheckAt;
    delete state.newsUnavailable;
  }
  return state;
}

// Only the schedule tool interprets this reserved command. Saved tasks carry typed
// data, so previously created prompts and arbitrary text never become monitors.
const COMMAND = '/stock-watch';
const NewsMode = { Include: 'news', Exclude: 'price' } as const;

const CURRENT_CHAT = 'here';

export function parseStockWatchCommand(prompt: string): { payload: StockWatchPayload; currentChat: boolean } | undefined {
  const [command, symbol, percent, mode, recipient, extra] = prompt.split(/\s+/);
  if (command !== COMMAND) return undefined;
  if (extra || (recipient && recipient !== CURRENT_CHAT) || !/^\d{1,3}(?:\.\d{1,2})?$/.test(percent)
    || (mode !== NewsMode.Include && mode !== NewsMode.Exclude)) {
    throw new Error(t('stockWatchInvalid'));
  }
  const payload = { kind: PayloadKind.StockWatch, symbol, changePercent: Number(percent), news: mode === NewsMode.Include };
  validateStockWatch(payload);
  return { payload, currentChat: recipient === CURRENT_CHAT };
}

export function stockWatchCommand(payload: StockWatchPayload): string {
  return [COMMAND, payload.symbol, payload.changePercent, payload.news ? NewsMode.Include : NewsMode.Exclude].join(' ');
}

export function matchesStockWatchChat(delivery: ScheduledTaskDelivery, chat?: ScheduledTaskDelivery): boolean {
  return chat?.mode === DeliveryMode.Announce && delivery.mode === DeliveryMode.Announce
    && Boolean(chat.to && chat.channel) && delivery.channel === chat.channel
    && delivery.accountId === chat.accountId && delivery.to === chat.to;
}

// The model needs the route label and latest quote, not IM addresses or the article deduplication cache.
export function stockWatchToolView(task: ScheduledTask): ScheduledTask {
  if (task.payload.kind !== PayloadKind.StockWatch) return task;
  const { mode, channel } = task.delivery;
  const { stockWatch, ...state } = task.state;
  return {
    ...task,
    delivery: { mode, channel },
    state: { ...state, stockWatch: stockWatch && { sinceMs: stockWatch.sinceMs, latestQuote: stockWatch.latestQuote } },
  };
}

export function shanghaiDate(timestamp: number): number {
  return Math.floor((timestamp + SHANGHAI_OFFSET_MS) / DAY_MS);
}

export function shanghaiTime(timestamp: number): string {
  return new Date(timestamp + SHANGHAI_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
}

// A-share sessions use UTC+8 year-round. Skip the lunch break and weekends
// directly, without scanning thousands of individual cron minutes.
function nextQuoteSlot(timestamp: number): number {
  const day = shanghaiDate(timestamp);
  const midnight = day * DAY_MS - SHANGHAI_OFFSET_MS;
  const weekday = new Date(day * DAY_MS).getUTCDay();
  const minute = Math.floor((timestamp - midnight) / MINUTE_MS);
  if (weekday === 0 || weekday === 6 || minute > AFTERNOON_END) {
    const daysToNext = weekday === 5 ? 3 : weekday === 6 ? 2 : 1;
    return midnight + daysToNext * DAY_MS + MORNING_START * MINUTE_MS;
  }
  if (minute < MORNING_START) return midnight + MORNING_START * MINUTE_MS;
  if (minute > MORNING_END && minute < AFTERNOON_START) return midnight + AFTERNOON_START * MINUTE_MS;
  return midnight + minute * MINUTE_MS;
}

export function inQuoteSession(timestamp: number): boolean {
  return nextQuoteSlot(timestamp) <= timestamp;
}

export function nextStockWatchAt(payload: StockWatchPayload, now: number): number {
  const quote = nextQuoteSlot(now + MINUTE_MS);
  if (!payload.news) return quote;
  const news = (Math.floor(now / NEWS_INTERVAL_MS) + 1) * NEWS_INTERVAL_MS;
  return Math.min(quote, news);
}
