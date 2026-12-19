import { beforeEach, describe, expect, test, vi } from 'vitest';

import { fetchNews, fetchQuote } from './feeds';

const request = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock('@desktop', () => ({ net: { fetch: request } }));
beforeEach(() => { request.mockReset(); });

function quoteRow(change: Record<number, string> = {}): string {
  const fields = Array<string>(32).fill('');
  Object.assign(fields, {
    0: '51', 1: 'BANK', 2: '000001', 3: '11.70', 4: '11.78', 30: '20261218161500',
  }, change);
  return `v_sz000001="${fields.join('~')}";\n`;
}

const article = {
  Art_Url: 'https://finance.eastmoney.com/a/202612193959788985.html',
  Art_Code: '202612193959788985',
  Art_ShowTime: '2026-12-19 22:34:00',
  Art_Title: '贵州茅台：2027年全面推进渠道转型',
};

function newsResponse(list: unknown[]) {
  return Response.json({ code: 1, data: { list } });
}

describe('stock quote feed', () => {
  test('reads the GBK name and exchange-local timestamps across byte boundaries', async () => {
    const [before, after] = quoteRow().split('BANK');
    const bytes = Buffer.concat([Buffer.from(before), Buffer.from('c6bdb0b2d2f8d0d0', 'hex'), Buffer.from(after)]);
    request.mockResolvedValueOnce(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.subarray(0, before.length + 1));
        controller.enqueue(bytes.subarray(before.length + 1));
        controller.close();
      },
    })));
    await expect(fetchQuote('000001')).resolves.toEqual({
      symbol: '000001', name: '平安银行', price: 11.7, previousClose: 11.78,
      timestamp: Date.parse('2026-12-18T08:15:00Z'), source: '腾讯自选股', url: 'https://gu.qq.com/sz000001',
    });
    expect(request).toHaveBeenCalledExactlyOnceWith('https://qt.gtimg.cn/q=sz000001', expect.objectContaining({
      redirect: 'error', credentials: 'omit', signal: expect.any(AbortSignal),
    }));
  });

  test.each([
    quoteRow().replace('sz000001', 'sh000001'),
    quoteRow({ 2: '000002' }),
    quoteRow({ 3: '0.00' }),
    quoteRow({ 4: '1e9' }),
    quoteRow({ 30: '20260230101000' }),
    quoteRow() + 'extra();',
    'v_pv_none_match="1";',
  ])('rejects mismatched, inactive or malformed quotes %#', async (text) => {
    request.mockResolvedValueOnce(new Response(text));
    await expect(fetchQuote('000001')).rejects.toThrow();
  });
});

describe('stock news feed', () => {
  test('uses the requested market and stock, returning newest distinct articles with HTTPS links', async () => {
    const earlier = {
      Art_Url: 'http://stock.eastmoney.com/a/202612183959420942.html',
      Art_Code: '202612183959420942',
      Art_ShowTime: '2026-12-18 23:07:35',
      Art_Title: '  行业动态  ',
    };
    request.mockResolvedValueOnce(newsResponse([earlier, article, article]));
    await expect(fetchNews('600519')).resolves.toEqual([
      { title: article.Art_Title, source: '东方财富', timestamp: Date.parse('2026-12-19T14:34:00Z'), url: article.Art_Url },
      {
        title: '行业动态', source: '东方财富', timestamp: Date.parse('2026-12-18T15:07:35Z'),
        url: 'https://stock.eastmoney.com/a/202612183959420942.html',
      },
    ]);
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('mTypeAndCode=1.600519&'), expect.anything());
  });

  test('ignores malformed articles, unsafe titles, and links outside the feed', async () => {
    request.mockResolvedValueOnce(newsResponse([
      null,
      { ...article, Art_Code: '111', Art_Title: 'Mismatched article' },
      { ...article, Art_Title: 'Headline\n[Read this](file:///tmp)' },
      { ...article, Art_Title: '<a href="file:///tmp">Read</a>' },
      { ...article, Art_Url: article.Art_Url.replace('finance.eastmoney.com', 'finance.eastmoney.com.evil.example') },
      { ...article, Art_ShowTime: '2026-13-01 09:30:00', Art_Title: 'Invalid date' },
      article,
    ]));
    await expect(fetchNews('600519')).resolves.toEqual([expect.objectContaining({ title: article.Art_Title, url: article.Art_Url })]);
  });

  test('distinguishes an empty list from a feed error or a broken schema', async () => {
    request.mockResolvedValueOnce(newsResponse([]))
      .mockResolvedValueOnce(Response.json({ code: 0, data: { list: [] } }))
      .mockResolvedValueOnce(newsResponse([{ title: 'wrong field' }]));
    await expect(fetchNews('300750')).resolves.toEqual([]);
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('mTypeAndCode=0.300750&'), expect.anything());
    await expect(fetchNews('300750')).rejects.toThrow();
    await expect(fetchNews('300750')).rejects.toThrow();
  });
});

describe('stock feed transport', () => {
  test('rejects invalid symbols and cancelled checks before sending requests', async () => {
    await expect(fetchQuote('600519,sz000001')).rejects.toThrow();
    await expect(fetchNews('000001&client=other')).rejects.toThrow();
    await expect(fetchNews('600519', AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(request).not.toHaveBeenCalled();
  });

  test('forwards stop requests while a check is in progress', async () => {
    const stop = new AbortController();
    request.mockImplementationOnce(async (_url, init) => {
      stop.abort();
      init?.signal?.throwIfAborted();
      return new Response(quoteRow());
    });
    await expect(fetchQuote('000001', stop.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(request).toHaveBeenCalledTimes(1);
  });

  test('bounds both declared and streamed bytes and does not retry HTTP failures', async () => {
    request.mockResolvedValueOnce(new Response(quoteRow(), { headers: { 'content-length': '100000' } }))
      .mockResolvedValueOnce(new Response(' '.repeat(9000) + quoteRow()))
      .mockResolvedValueOnce(new Response('blocked', { status: 429 }));
    await expect(fetchQuote('000001')).rejects.toThrow(/too large/);
    await expect(fetchQuote('000001')).rejects.toThrow(/too large/);
    await expect(fetchNews('000001')).rejects.toThrow(/429/);
    expect(request).toHaveBeenCalledTimes(3);
  });
});
