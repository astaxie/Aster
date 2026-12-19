import { STOCK_NEWS_URL, STOCK_WATCH_SCHEDULE } from '@shared/stockWatch/constants';

import type { StockWatchState } from '../../../scheduledTask/types';
import { i18nService } from '../../services/i18n';
import { showShellFailureToast } from '../../utils/localFileActions';
import { isStockWatchPercentInput, type StockWatchDraft } from './stockWatchForm';
import TaskToggle from './TaskToggle';

interface StockWatchFieldsProps {
  draft: StockWatchDraft;
  errors: Record<string, string>;
  onChange: (draft: StockWatchDraft) => void;
}

const inputClass = 'w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-neutral-500/40';
const labelClass = 'mb-1 block text-[13px] font-medium leading-5 text-foreground/85';

export function StockWatchFields({ draft, errors, onChange }: StockWatchFieldsProps) {
  const percent = Number(draft.changePercent);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className={labelClass}>{i18nService.t('scheduledTasksStockWatchSymbol')}</span>
          <input
            required
            inputMode="numeric"
            value={draft.symbol}
            onChange={event => onChange({ ...draft, symbol: event.target.value.trim() })}
            aria-invalid={Boolean(errors.symbol)}
            className={inputClass}
            placeholder={i18nService.t('scheduledTasksStockWatchSymbolPlaceholder')}
          />
          {errors.symbol && <span className="mt-1 block text-xs text-red-500">{errors.symbol}</span>}
        </label>
        <label>
          <span className={labelClass}>{i18nService.t('scheduledTasksStockWatchChange')}</span>
          <span className="relative block">
            <input
              required
              inputMode="decimal"
              value={draft.changePercent}
              onChange={event => onChange({ ...draft, changePercent: event.target.value.trim() })}
              aria-invalid={Boolean(errors.changePercent)}
              className={`${inputClass} !px-8`}
            />
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-secondary">±</span>
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-secondary">%</span>
          </span>
          {errors.changePercent && <span className="mt-1 block text-xs text-red-500">{errors.changePercent}</span>}
        </label>
      </div>
      <div className="space-y-1 text-xs leading-5 text-secondary">
        <p>{i18nService.t('scheduledTasksStockWatchHours')}</p>
        {isStockWatchPercentInput(draft.changePercent) && (
          <p>{i18nService.t('scheduledTasksStockWatchRule').replace(/\{percent\}/g, String(percent))}</p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
        <div>
          <h3 className="text-sm font-medium text-foreground">{i18nService.t('scheduledTasksStockWatchNews')}</h3>
          <p className="mt-0.5 text-xs text-secondary">{i18nService.t('scheduledTasksStockWatchNewsHint')}</p>
        </div>
        <TaskToggle
          title={i18nService.t('scheduledTasksStockWatchNews')}
          enabled={draft.news}
          onToggle={() => onChange({ ...draft, news: !draft.news })}
        />
      </div>
    </div>
  );
}

function formatStockTime(time: number): string {
  return new Date(time).toLocaleString(i18nService.getLanguage(), {
    timeZone: STOCK_WATCH_SCHEDULE.tz,
    hourCycle: 'h23',
  });
}

async function openArticle(url: string): Promise<void> {
  try {
    const result = await window.aster.shell.openExternal(url);
    if (!result.success) showShellFailureToast(result, 'remoteOpenLinkFailed');
  } catch {
    showShellFailureToast(null, 'remoteOpenLinkFailed');
  }
}

export function StockWatchNews({ articles }: { articles: StockWatchState['latestNews'] }) {
  if (!articles?.length) return null;
  return (
    <ul className="mb-4 divide-y divide-border/50 border-y border-border/60">
      {articles.map(item => (
        <li key={item.url} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-sm">
          {item.url.startsWith('https://') && STOCK_NEWS_URL.test(item.url) ? (
            <a
              className="text-foreground hover:underline underline-offset-4"
              href={item.url}
              onClick={event => {
                event.preventDefault();
                void openArticle(item.url);
              }}
            >
              {item.title}
            </a>
          ) : item.title}
          <span className="text-xs tabular-nums text-secondary">{item.source} · {formatStockTime(item.timestamp)}</span>
        </li>
      ))}
    </ul>
  );
}

export function StockWatchQuote({ quote }: { quote: StockWatchState['latestQuote'] }) {
  if (!quote) return null;
  const change = (quote.price - quote.previousClose) / quote.previousClose * 100;
  const timestamp = formatStockTime(quote.timestamp);
  const color = change > 0 ? 'text-red-600 dark:text-red-400'
    : change < 0 ? 'text-green-600 dark:text-green-400' : 'text-secondary';

  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
        <span className="font-medium text-foreground">{quote.name}</span>
        <span className="text-xl font-semibold text-foreground">¥{quote.price.toFixed(2)}</span>
        <span className={color}>{change > 0 && '+'}{change.toFixed(2)}%</span>
        <span className="text-xs text-secondary">
          {i18nService.t('scheduledTasksStockWatchPreviousClose').replace('{price}', quote.previousClose.toFixed(2))}
        </span>
      </div>
      <span className="text-xs text-secondary">
        {i18nService.t('scheduledTasksStockWatchQuoteTime').replace('{time}', timestamp)}
      </span>
    </div>
  );
}
