import { isStockSymbol, STOCK_NEWS_URL, type StockNewsItem } from '../../shared/stockWatch/constants';

export interface StockQuote {
  symbol: string;
  name: string;
  price: number;
  previousClose: number;
  timestamp: number;
  source: string;
  url: string;
}

const Feed = {
  Quote: { source: '腾讯自选股', encoding: 'gb18030', maxBytes: 8 * 1024 },
  News: { source: '东方财富', encoding: 'utf-8', maxBytes: 64 * 1024 },
} as const;
const NEWS_SIZE = 20;
const NEWS_SUCCESS = 1;
const TIMEOUT_MS = 8_000;
const QUOTE_TIME = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/;
const NEWS_TIME = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

function isShanghai(symbol: string): boolean {
  if (!isStockSymbol(symbol)) throw new Error('[StockWatch] Invalid A-share symbol');
  return symbol.startsWith('6');
}

async function readFeed(
  url: string, feed: typeof Feed[keyof typeof Feed], signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted();
  const { net } = await import('@desktop');
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await net.fetch(url, {
    cache: 'no-store', credentials: 'omit', redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`[StockWatch] Feed HTTP ${response.status}`);
  }
  if (Number(response.headers.get('content-length')) > feed.maxBytes) {
    await response.body.cancel();
    throw new Error('[StockWatch] Feed too large');
  }
  const decoder = new TextDecoder(feed.encoding, { fatal: true });
  let size = 0;
  let text = '';
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > feed.maxBytes) throw new Error('[StockWatch] Feed too large');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

// Both feeds publish mainland local time. Reject invalid dates instead of rolling into the next month.
function shanghaiTime(value: unknown, format: RegExp): number | null {
  const parts = typeof value === 'string' ? format.exec(value) : null;
  if (!parts) return null;
  const [, year, month, day, hours, minutes, seconds] = parts;
  const local = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
  const utc = Date.parse(`${local}Z`);
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 19) !== local) return null;
  return utc - 8 * 60 * 60 * 1000;
}

function positivePrice(value: string): number {
  if (!/^\d{1,8}(?:\.\d{1,4})?$/.test(value) || Number(value) <= 0) {
    throw new Error('[StockWatch] Unavailable quote price');
  }
  return Number(value);
}

export async function fetchQuote(symbol: string, signal?: AbortSignal): Promise<StockQuote> {
  const ticker = isShanghai(symbol) ? `sh${symbol}` : `sz${symbol}`;
  const text = await readFeed(`https://qt.gtimg.cn/q=${ticker}`, Feed.Quote, signal);
  // The endpoint wraps one tilde-delimited row in a JS assignment. Parse it strictly as data.
  const match = /^v_([a-z]{2}\d{6})="([^"\r\n]+)";$/.exec(text.trim());
  if (!match || match[1] !== ticker) throw new Error('[StockWatch] Unexpected quote ticker');
  const fields = match[2].split('~');
  const name = fields[1]?.trim();
  const timestamp = shanghaiTime(fields[30], QUOTE_TIME);
  if (fields[2] !== symbol || !name || !/^[\p{L}\p{N} *.\-]{1,32}$/u.test(name) || timestamp === null) {
    throw new Error('[StockWatch] Invalid quote');
  }
  return {
    symbol, name, price: positivePrice(fields[3]), previousClose: positivePrice(fields[4]),
    timestamp, source: Feed.Quote.source, url: `https://gu.qq.com/${ticker}`,
  };
}

export async function fetchNews(symbol: string, signal?: AbortSignal): Promise<StockNewsItem[]> {
  const marketCode = isShanghai(symbol) ? 1 : 0;
  const url = `https://np-listapi.eastmoney.com/comm/web/getListInfo?client=web&mTypeAndCode=${marketCode}.${symbol}&type=1&pageSize=${NEWS_SIZE}&pageIndex=1`;
  const payload = JSON.parse(await readFeed(url, Feed.News, signal));
  const rows = payload?.data?.list;
  if (payload?.code !== NEWS_SUCCESS || !Array.isArray(rows)) throw new Error('[StockWatch] Invalid news feed');

  const articles = new Map<string, StockNewsItem>();
  for (const row of rows) {
    if (typeof row?.Art_Title !== 'string' || typeof row.Art_Url !== 'string') continue;
    const timestamp = shanghaiTime(row.Art_ShowTime, NEWS_TIME);
    const title = row.Art_Title.trim();
    const link = STOCK_NEWS_URL.exec(row.Art_Url);
    if (!link || row.Art_Code !== link[2] || timestamp === null) continue;
    if (!title || title.length > 200 || /[\p{C}\p{Zl}\p{Zp}<>`]|\]\s*[\[(]|https?:\/\//iu.test(title)) continue;
    const [, host, articleId] = link;
    if (articles.has(articleId)) continue;
    // Older rows can contain HTTP links. Only expose HTTPS for the validated article path.
    articles.set(articleId, {
      title, timestamp, source: Feed.News.source, url: `https://${host}/a/${articleId}.html`,
    });
  }
  if (rows.length && !articles.size) throw new Error('[StockWatch] No valid news items');
  return [...articles.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, NEWS_SIZE);
}
