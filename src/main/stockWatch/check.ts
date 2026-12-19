import { createHash } from 'node:crypto';

import { DeliveryMode, PayloadKind, RunDeliveryStatus } from '../../scheduledTask/constants';
import { isWeixinReportDelivery } from '../../scheduledTask/runDelivery';
import type { ScheduledTask, StockWatchState } from '../../scheduledTask/types';
import type { StockNewsItem } from '../../shared/stockWatch/constants';
import { t } from '../i18n';
import type { AsterSchedulerRunResult } from '../scheduledTask/asterScheduler';
import { fetchNews, fetchQuote, type StockQuote } from './feeds';
import { DAY_MS, inQuoteSession, MINUTE_MS, NEWS_INTERVAL_MS, shanghaiDate, shanghaiTime, validateStockWatch } from './schedule';

const MAX_QUOTE_AGE = 2 * MINUTE_MS;
const PRICE_RETRY_DELAY = 5 * MINUTE_MS;
const MAX_NEWS_PER_REPORT = 3;
const MAX_NEWS_IDS = 40;

function formatQuote(quote: StockQuote): string {
  const change = (quote.price - quote.previousClose) / quote.previousClose * 100;
  const prices = t('stockWatchQuote', {
    name: quote.name, price: quote.price.toFixed(2), previous: quote.previousClose.toFixed(2),
    change: (change > 0 ? '+' : '') + change.toFixed(2),
  });
  return [prices, shanghaiTime(quote.timestamp) + ' · ' + quote.source, quote.url].join('\n');
}

function priceAlert(quote: StockQuote, percent: number, cursor: StockWatchState, now: number): string | undefined {
  // Compare decimal prices and basis points before rounding the displayed move.
  const price = Math.round(quote.price * 10_000);
  const previous = Math.round(quote.previousClose * 10_000);
  if (Math.abs(price - previous) * 10_000 < Math.round(percent * 100) * previous) return;
  const rising = price > previous;
  if (cursor.priceRetry?.rising === rising && now < cursor.priceRetry.afterMs) return;
  const last = rising ? cursor.lastRiseAt : cursor.lastFallAt;
  if (last && shanghaiDate(last) === shanghaiDate(quote.timestamp)) return;
  delete cursor.priceRetry;
  if (rising) cursor.lastRiseAt = quote.timestamp;
  else cursor.lastFallAt = quote.timestamp;
  const threshold = t('stockWatchThreshold', { direction: t(rising ? 'stockWatchRise' : 'stockWatchFall'), percent });
  return threshold + '\n' + formatQuote(quote);
}

function newsKey(item: StockNewsItem): string {
  return createHash('sha256').update(item.url).digest('base64url').slice(0, 16);
}

function newsReport(articles: StockNewsItem[], cursor: StockWatchState, now: number, manual: boolean): string | undefined {
  const seen = new Set(cursor.seenNews);
  const since = Math.max(cursor.sinceMs, now - DAY_MS);
  const available = articles.filter(item => item.timestamp <= now);
  cursor.latestNews = available.slice(0, MAX_NEWS_PER_REPORT);
  const items = manual ? cursor.latestNews : available
    .filter(item => item.timestamp > since && !seen.has(newsKey(item))).slice(0, MAX_NEWS_PER_REPORT);
  if (!items.length) return manual ? t('stockWatchNoNews') : undefined;
  if (!manual) cursor.seenNews = [...seen, ...items.map(newsKey)].slice(-MAX_NEWS_IDS);
  const lines = items.map(item => [item.title, shanghaiTime(item.timestamp) + ' · ' + item.source, item.url].join('\n'));
  return [t('stockWatchNews'), ...lines].join('\n');
}

/** Manual runs are local previews. Only scheduled checks advance alert cursors. */
export async function checkStockWatch(
  task: ScheduledTask,
  signal: AbortSignal,
  manual: boolean,
  deliver: (report: string) => Promise<AsterSchedulerRunResult>,
): Promise<AsterSchedulerRunResult> {
  const { payload } = task;
  if (payload.kind !== PayloadKind.StockWatch) throw new Error(t('stockWatchInvalid'));
  validateStockWatch(payload);
  const now = Date.now();
  const cursor: StockWatchState = { sinceMs: Date.parse(task.createdAt), ...task.state.stockWatch };
  const checkPrice = manual || inQuoteSession(now);
  const newsSlot = Math.floor(now / NEWS_INTERVAL_MS) * NEWS_INTERVAL_MS;
  const checkNews = payload.news && (manual || (cursor.lastNewsCheckAt ?? 0) < newsSlot);
  const [quoteResult, newsResult] = await Promise.allSettled([
    checkPrice ? fetchQuote(payload.symbol, signal) : undefined,
    checkNews ? fetchNews(payload.symbol, signal) : undefined,
  ]);
  signal.throwIfAborted();

  const issues: string[] = [];
  const sections: string[] = [];
  if (quoteResult.status === 'rejected') {
    issues.push(t('stockWatchQuoteUnavailable'));
  } else if (quoteResult.value) {
    const quote = quoteResult.value;
    const { name, price, previousClose, timestamp } = quote;
    const receivedAt = Date.now();
    const current = timestamp <= receivedAt && receivedAt - timestamp <= MAX_QUOTE_AGE
      && inQuoteSession(timestamp) && timestamp >= (cursor.latestQuote?.timestamp ?? 0);
    if (manual || current) {
      if (timestamp <= receivedAt && timestamp >= (cursor.latestQuote?.timestamp ?? 0)) {
        cursor.latestQuote = { name, price, previousClose, timestamp };
      }
      const text = manual ? formatQuote(quote) : priceAlert(quote, payload.changePercent, cursor, now);
      if (text) sections.push(text);
    } else {
      issues.push(t('stockWatchStale'));
    }
  }
  if (checkNews && !manual) {
    cursor.lastNewsCheckAt = now;
    cursor.newsUnavailable = newsResult.status === 'rejected';
  }
  if (newsResult.status === 'rejected' || (!checkNews && cursor.newsUnavailable)) {
    issues.push(t('stockWatchNewsUnavailable'));
  } else if (newsResult.value) {
    const text = newsReport(newsResult.value, cursor, now, manual);
    if (text) sections.push(text);
  }

  const result: AsterSchedulerRunResult = { stockWatch: cursor, deliveryStatus: RunDeliveryStatus.NotRequested };
  if (issues.length) result.error = issues.join(' ');
  if (!sections.length) return result;
  const heading = t(manual ? 'stockWatchPreview' : 'stockWatchAlert', { symbol: payload.symbol });
  result.summary = [heading, ...sections, ...issues].join('\n\n');
  if (manual || task.delivery.mode === DeliveryMode.None) return result;

  let receipt: AsterSchedulerRunResult;
  try {
    receipt = await deliver(result.summary);
  } catch (error) {
    receipt = { deliveryStatus: RunDeliveryStatus.NotDelivered, deliveryError: error instanceof Error ? error.message : String(error) };
  }
  signal.throwIfAborted();
  if (receipt.stopped) return receipt;
  if (receipt.deliveryStatus === RunDeliveryStatus.Delivered) {
    result.deliveryStatus = RunDeliveryStatus.Delivered;
    return result;
  }

  result.deliveryStatus = RunDeliveryStatus.NotDelivered;
  result.deliveryError = receipt.deliveryError || t('stockWatchDeliveryFailed');
  // WeChat has a dedicated manual resend path for saved, successfully prepared
  // reports. For other channels retry only on fresh, still-qualifying samples.
  if (isWeixinReportDelivery(task.delivery)) {
    result.error = null;
  } else {
    result.error = t('stockWatchDeliveryFailed');
    const previous = task.state.stockWatch;
    const rising = cursor.lastRiseAt !== previous?.lastRiseAt;
    if (rising || cursor.lastFallAt !== previous?.lastFallAt) {
      // One prompt retry, then at most once every five minutes during an outage.
      const repeated = previous?.priceRetry?.rising === rising && shanghaiDate(previous.priceRetry.afterMs) === shanghaiDate(now);
      cursor.priceRetry = { rising, afterMs: now + (repeated ? PRICE_RETRY_DELAY : MINUTE_MS) };
      cursor.lastRiseAt = previous?.lastRiseAt;
      cursor.lastFallAt = previous?.lastFallAt;
    }
    cursor.seenNews = previous?.seenNews;
  }
  return result;
}
