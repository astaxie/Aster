import { ScheduleKind } from '../../scheduledTask/constants';

export const STOCK_NEWS_URL = /^https?:\/\/([a-z][a-z0-9-]{0,62}\.eastmoney\.com)\/a\/(\d{18})\.html$/;

export interface StockNewsItem {
  title: string;
  timestamp: number;
  source: string;
  url: string;
}

// The scheduler skips minutes with neither a trading session nor a news check.
export const STOCK_WATCH_SCHEDULE = {
  kind: ScheduleKind.Cron,
  expr: '* * * * *',
  tz: 'Asia/Shanghai',
} as const;

export function isStockSymbol(value: string): boolean {
  return typeof value === 'string' && /^(?:60[0135]|688|00[0123]|30[01])\d{3}$/.test(value);
}

export function isStockChangePercent(value: number): boolean {
  return Number.isFinite(value) && value >= 0.01 && value <= 100 && Math.round(value * 100) / 100 === value;
}
