import { isStockChangePercent, isStockSymbol } from '@shared/stockWatch/constants';

import { i18nService } from '../../services/i18n';

export interface StockWatchDraft {
  symbol: string;
  changePercent: string;
  news: boolean;
}

export function stockWatchTitle(symbol: string): string {
  const title = i18nService.t('scheduledTasksTemplateStockWatchTitle');
  return isStockSymbol(symbol) ? `${title} · ${symbol}` : title;
}

export function isStockWatchPercentInput(value: string): boolean {
  return /^(?:[0-9]+|[0-9]*[.][0-9]{1,2})$/.test(value) && isStockChangePercent(Number(value));
}

export function validateStockWatch(draft: StockWatchDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!isStockSymbol(draft.symbol)) {
    errors.symbol = i18nService.t('scheduledTasksStockWatchSymbolInvalid');
  }
  if (!isStockWatchPercentInput(draft.changePercent)) {
    errors.changePercent = i18nService.t('scheduledTasksStockWatchChangeInvalid');
  }
  return errors;
}
