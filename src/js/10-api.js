/* ============================================================
   Data layer — Tencent quotes/kline, Eastmoney reports/F10/news
   ============================================================ */
'use strict';

const API = {
  quote: 'https://qt.gtimg.cn/q=',
  kline: 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get',
  usKline: 'https://web.ifzq.gtimg.cn/appstock/app/usfqkline/get',
  /* 不复权兜底：qfq 路径偶发被 WAF 拦截（返回空 block）时改走同一主机的普通 K 线 */
  klinePlain: 'https://web.ifzq.gtimg.cn/appstock/app/kline/kline',
  /* 腾讯分钟线在 ifzq.gtimg.cn（web. 域名会 301）；实测仅覆盖 A 股/ETF */
  mKline: 'https://ifzq.gtimg.cn/appstock/app/kline/mkline',
  smartbox: 'https://smartbox.gtimg.cn/s3/',
  report: 'https://reportapi.eastmoney.com/report/list',
  datacenter: 'https://datacenter-web.eastmoney.com/api/data/v1/get',
  news: 'https://search-api-web.eastmoney.com/search/jsonp',
  pdf: 'https://pdf.dfcfw.com/pdf/H3_',
};

const TTL = {
  quote: 60 * 1000,
  kline: 10 * 60 * 1000,
  report: 30 * 60 * 1000,
  financial: 6 * 60 * 60 * 1000,
  profile: 24 * 60 * 60 * 1000,
  news: 10 * 60 * 1000,
  peers: 30 * 60 * 1000,
  boards: 24 * 60 * 60 * 1000,
};

/* 分钟 K 线按周期收紧时效：5m 图最多滞后 1 根，15m/60m 相应放宽（FR-19.6） */
const KLINE_TTL = {
  day: 10 * 60 * 1000,
  week: 10 * 60 * 1000,
  month: 10 * 60 * 1000,
  '5m': 60 * 1000,
  '15m': 90 * 1000,
  '60m': 2 * 60 * 1000,
};
function klineTtl(period) {
  return KLINE_TTL[period] || TTL.kline;
}

/* ---------------- transport ---------------- */
async function fetchJSON(url, options = {}) {
  const { timeout = 15000, headers = {}, method = 'GET', body } = options;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      method,
      body,
      /* 部署到 https（如 GitHub Pages）后浏览器会自动带 Referer，
         东方财富 WAF 会拦截非东财来源的 Referer（HTTP 567）。
         数据接口不依赖 Referer，显式关闭即可两地通用。 */
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json,text/plain,*/*', ...headers },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/* 部分新浪接口以 `var <name>=(...);` 形式返回（非标准 JSONP 回调），
   用 script 标签加载后读取全局变量；变量名由调用方带随机后缀，避免并发冲突。 */
function fetchScriptVar(url, varName, timeout = 12000) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || !document.head) {
      reject(new Error('脚本变量接口需要浏览器环境'));
      return;
    }
    const script = document.createElement('script');
    let timer = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (script.parentNode) script.parentNode.removeChild(script);
    };
    timer = setTimeout(() => { cleanup(); reject(new Error('请求超时')); }, timeout);
    script.onload = () => {
      const value = typeof window !== 'undefined' ? window[varName] : undefined;
      cleanup();
      try { delete window[varName]; } catch (e) { window[varName] = undefined; }
      resolve(value);
    };
    script.onerror = () => { cleanup(); reject(new Error('脚本加载失败')); };
    script.src = url;
    document.head.appendChild(script);
  });
}

/* 新浪排行榜（沪深 A 股 / ETF）替代已不可用的 push2 clist；返回纯 JSON。
   字段与东财 push2 对齐后再交给既有 normalize 函数，避免改动下游结构。

   CORS 注意：该接口是否回 Access-Control-Allow-Origin 取决于 CDN 是否命中缓存，
   命中缓存边缘节点时该响应头会缺失，浏览器直接拦截。实测同一地址连续 10 次仅 2 次带
   该头，而每次换一个随机 query 参数（_t）后 20/20 全部带 —— 所以必须破缓存。
   破缓存只能用 query 参数：Cache-Control 属于 CORS 非简单头，显式设置会触发 OPTIONS
   预检，而新浪不支持预检，浏览器会直接判失败（Node 侧不做 CORS 检查，测不出来）。
   A 股口径需剔除北交所与 ST，故按 4 倍取数（上限 100）再截断到 size。 */
const SINA_RANK = 'https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData';
async function fetchSinaRank(node, sort, size) {
  const want = Math.max(1, Math.round(Number(size) || 10));
  const num = node === 'hs_a' ? Math.min(want * 4, 100) : want;
  const params = new URLSearchParams({ page: '1', num: String(num), sort, asc: '0', node });
  params.set('_t', `${Date.now()}${Math.random().toString(36).slice(2, 8)}`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${SINA_RANK}?${params}`, {
      signal: ctrl.signal,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    /* 新浪接口返回 GBK 编码 JSON，直接 res.json() 会让中文股票名乱码 */
    const buf = await res.arrayBuffer();
    let text;
    try {
      text = new TextDecoder('gbk').decode(buf);
    } catch (e) {
      text = new TextDecoder('utf-8').decode(buf);
    }
    const rows = JSON.parse(text);
    if (!Array.isArray(rows) || !rows.length) throw new Error('榜单数据为空');
    const usable = node === 'hs_a' ? rows.filter(isAshareTradable) : rows;
    if (!usable.length) throw new Error('榜单数据为空');
    return usable.slice(0, want);
  } finally {
    clearTimeout(timer);
  }
}

/* 纯函数：新浪榜单行是否属于沪深主板 / 创业板 / 科创板，且非 ST。
   北交所（920 / 43 / 83 / 87 / 88 开头）不在首页 A 股榜单口径内，与东财 fs 参数一致；
   ST / *ST 涨跌停规则不同，不属于常规选股范围。 */
function isAshareTradable(row) {
  const code = String((row && row.code) || '');
  const name = String((row && row.name) || '');
  if (!/^\d{6}$/.test(code)) return false;
  if (/^(92|43|83|87|88)/.test(code)) return false;
  if (/ST/i.test(name)) return false;
  return true;
}
function sinaRankToEm(r) {
  return {
    f12: r && r.code,
    f14: r && r.name,
    f2: r && r.trade,
    f3: r && r.changepercent,
    f6: r && r.amount,
    f20: num(r && r.mktcap) != null ? num(r.mktcap) * 1e4 : null,
    f9: r && r.per,
    f23: r && r.pb,
  };
}

/* ---------------- 榜单多源：新浪排行榜主源，东财 clist 备援（v3.0.1 对调） ----------------
   2026-12 起东财 push2 在部分网络被 TCP 层整体阻断（同 IP 段的 82.push2 / push2delay 一并不可达，
   而 push2ex / datacenter / quote 等子域正常），导致成交榜、涨幅榜与 ETF 榜同时空白。
   新浪在破缓存后 CORS 稳定（实测 20/20），故将新浪提为主源、东财降为备援。
   两类榜单仍统一对齐为东财 f 字段，下游 normalize 不变。
   scope='a' 沪深 A 股；scope='etf' 场内基金（东财板块 MK0021~24）。 */
const EM_CLIST = 'https://push2.eastmoney.com/api/qt/clist/get';
const EM_RANK_FS = {
  a: 'm:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23',
  etf: 'b:MK0021,b:MK0022,b:MK0023,b:MK0024',
};
/* sort 口径：amount→成交额 f6，changepercent→涨幅 f3 */
const EM_RANK_FID = { amount: 'f6', changepercent: 'f3' };
const EM_RANK_FIELDS = 'f12,f13,f14,f2,f3,f6,f20,f9,f23';

async function fetchEmRank(scope, sort, size) {
  const fs = EM_RANK_FS[scope];
  const fid = EM_RANK_FID[sort];
  if (!fs || !fid) throw new Error('未知的榜单口径');
  const params = new URLSearchParams({
    pn: '1', pz: String(size), po: '1', np: '1',
    fltt: '2', invt: '2', fid, fs, fields: EM_RANK_FIELDS,
  });
  const data = await fetchJSON(`${EM_CLIST}?${params}`, { timeout: 12000 });
  const diff = data && data.data && data.data.diff;
  if (!Array.isArray(diff) || !diff.length) throw new Error('东财榜单数据为空');
  return diff;
}

/* 榜单统一拉取：新浪优先 → 东财备援。返回原始 f 字段行数组，附带 source 供 UI 标注。
   最近一次成功来源同时写入本机会话缓存：来自磁盘缓存的榜单也能如实标注来源。 */
const BOARD_SOURCE_TTL = 10 * 60 * 1000;
const BOARD_SOURCE_KEYS = { a: 'board:source:a', etf: 'board:source:etf', popularity: 'board:source:popularity', limit: 'board:source:limit' };
function rememberBoardSource(scope, source, sort) {
  const key = BOARD_SOURCE_KEYS[scope];
  if (!key || !source) return;
  const prev = store.get(key) || {};
  const next = { ...prev, [sort]: { source, t: Date.now() } };
  store.set(key, next);
  memSet(key, { t: Date.now(), d: next });
}
function recallBoardSource(scope, sort) {
  const key = BOARD_SOURCE_KEYS[scope];
  if (!key) return '';
  const hit = store.get(key) || (memCache.get(key) || {}).d;
  const entry = hit && hit[sort];
  if (!entry || !entry.source || Date.now() - (entry.t || 0) > BOARD_SOURCE_TTL) return '';
  return entry.source;
}
async function fetchBoardRows(scope, sinaNode, sort, size) {
  try {
    const rows = await fetchSinaRank(sinaNode, sort, size);
    rememberBoardSource(scope, '新浪财经', sort);
    return { rows: rows.map(sinaRankToEm), source: '新浪财经', failed: null };
  } catch (sinaErr) {
    const rows = await fetchEmRank(scope, sort, size);
    rememberBoardSource(scope, '东方财富', sort);
    return { rows, source: '东方财富', failed: String(sinaErr && sinaErr.message || sinaErr) };
  }
}

function jsonp(url, options = {}) {
  const { timeout = 12000, callbackParam = 'cb' } = options;
  return new Promise((resolve, reject) => {
    const cbName = '__slcb_' + Math.random().toString(36).slice(2, 10);
    const script = document.createElement('script');
    let done = false;
    const cleanup = () => {
      clearTimeout(timer);
      script.remove();
      try {
        delete window[cbName];
      } catch (e) {}
    };
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      cleanup();
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('数据接口超时')), timeout);
    window[cbName] = (data) => finish(resolve, data);
    script.onerror = () => finish(reject, new Error('数据接口连接失败'));
    script.src = url + (url.includes('?') ? '&' : '?') + callbackParam + '=' + encodeURIComponent(cbName);
    script.charset = 'utf-8';
    script.referrerPolicy = 'no-referrer';
    document.head.appendChild(script);
  });
}

/* Eastmoney 接口串行 + 最小间隔，降低被限流概率 */
let emChain = Promise.resolve();
let emLast = 0;
function emQueue(fn, gap = 280) {
  const run = async () => {
    const wait = gap - (Date.now() - emLast);
    if (wait > 0) await sleep(wait);
    try {
      return await fn();
    } finally {
      emLast = Date.now();
    }
  };
  const p = emChain.then(run, run);
  emChain = p.catch(() => {});
  return p;
}
const emJsonp = (url) => emQueue(() => jsonp(url));
const emJSON = (url, opts) => emQueue(() => fetchJSON(url, opts));

/* ---------------- search ---------------- */
let searchChain = Promise.resolve();
const searchMemo = new Map();

function smartbox(query) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const prev = window.v_hint;
    let done = false;
    const cleanup = () => {
      clearTimeout(timer);
      script.remove();
      try {
        if (prev === undefined) delete window.v_hint;
        else window.v_hint = prev;
      } catch (e) {}
    };
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      cleanup();
      fn(v);
    };
    const timer = setTimeout(() => finish(reject, new Error('搜索超时')), 7000);
    script.onload = () => {
      const raw = window.v_hint || '';
      finish(resolve, raw);
    };
    script.onerror = () => finish(reject, new Error('搜索服务不可用'));
    script.charset = 'utf-8';
    script.src = `${API.smartbox}?q=${encodeURIComponent(query)}&t=all&r=${Date.now()}`;
    document.head.appendChild(script);
  });
}

function normalizeSearchItem(part) {
  const f = part.split('~');
  if (f.length < 5) return null;
  const mk = f[0];
  const rawCode = (f[1] || '').trim();
  const name = stripTags(f[2] || '');
  const pinyin = (f[3] || '').trim();
  const type = f[4] || '';
  /* 放行个股(GP)与场内基金/ETF(ETF/ET/JJ)，其余类型维持原样丢弃 */
  if (!/^(GP|ETF|ET|JJ)/i.test(type)) return null;
  if (!rawCode || !name) return null;
  const kind = /^(ETF|ET|JJ)/i.test(type) ? 'etf' : 'stock';

  if (mk === 'sh' || mk === 'sz' || mk === 'bj') {
    return { market: 'A', code: rawCode, name, pinyin, quoteKey: mk + rawCode, rawCode, klineCode: mk + rawCode, kind };
  }
  if (mk === 'hk') {
    const code = rawCode.replace(/\D/g, '').padStart(5, '0');
    return { market: 'HK', code, name, pinyin, quoteKey: 'hk' + code, rawCode: code, klineCode: 'hk' + code };
  }
  if (mk === 'us') {
    /* 腾讯搜索返回的 rawCode 带交易所后缀（AAPL.OQ / AMJB.AM / BRK.A.N），
       统一交给 usStockFields 生成 quoteKey 与 K 线键（FR-19.2） */
    return Object.assign(usStockFields(rawCode.toUpperCase(), name), { pinyin });
  }
  return null;
}

function parseSearchRaw(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set();
  const out = [];
  raw.split('^').forEach((part) => {
    const item = normalizeSearchItem(part);
    if (!item) return;
    const id = item.market + ':' + item.code;
    if (seen.has(id)) return;
    seen.add(id);
    out.push(item);
  });
  return out.slice(0, 8);
}

const SEARCH_MEMO_MAX = 50;

function searchStocks(query) {
  const q = String(query || '').trim();
  if (!q) return Promise.resolve([]);
  const memo = searchMemo.get(q);
  if (memo && Date.now() - memo.t < 5 * 60 * 1000) return Promise.resolve(memo.d);
  if (memo) searchMemo.delete(q); /* 过期条目随手清除，避免 Map 只增不减 */
  /* 股票联想、加密候选与商品别名并行；任一路失败都不影响其他路 */
  const run = async () => {
    const coinPromise = typeof searchCrypto === 'function' ? searchCrypto(q) : Promise.resolve([]);
    const commodity =
      typeof searchCommodities === 'function' ? searchCommodities(q) : [];
    const [stockRes, cryptoRes] = await Promise.allSettled([smartbox(q), coinPromise]);
    const crypto = cryptoRes.status === 'fulfilled' ? cryptoRes.value || [] : [];
    const stocks = stockRes.status === 'fulfilled' ? parseSearchRaw(stockRes.value) : [];
    const seen = new Set([...commodity, ...crypto].map((s) => s.market + ':' + s.code));
    return commodity
      .concat(crypto)
      .concat(stocks.filter((s) => !seen.has(s.market + ':' + s.code)))
      .slice(0, 10);
  };
  const p = searchChain.then(run, run);
  searchChain = p.catch(() => {});
  return p.then((d) => {
    if (searchMemo.size >= SEARCH_MEMO_MAX) {
      searchMemo.delete(searchMemo.keys().next().value); /* 超上限淘汰最早插入的条目 */
    }
    searchMemo.set(q, { t: Date.now(), d });
    return d;
  });
}

function parseSymbolInput(input) {
  const q = String(input || '').trim();
  if (!q) return null;
  let m = q.match(/^(sh|sz|bj)(\d{6})$/i);
  if (m) {
    const mk = m[1].toLowerCase();
    const code = m[2];
    return { market: 'A', code, name: code, quoteKey: mk + code, rawCode: code, klineCode: mk + code };
  }
  if (/^\d{6}$/.test(q)) {
    const mk = aSharePrefix(q);
    return { market: 'A', code: q, name: q, quoteKey: mk + q, rawCode: q, klineCode: mk + q, kind: isEtfCode(q) ? 'etf' : 'stock' };
  }
  m = q.match(/^hk(\d{1,5})$/i);
  if (m) {
    const code = m[1].padStart(5, '0');
    return { market: 'HK', code, name: code, quoteKey: 'hk' + code, rawCode: code, klineCode: 'hk' + code };
  }
  if (/^\d{1,5}$/.test(q)) {
    const code = q.padStart(5, '0');
    return { market: 'HK', code, name: code, quoteKey: 'hk' + code, rawCode: code, klineCode: 'hk' + code };
  }
  m = q.match(/^us([A-Za-z][A-Za-z0-9.\-]*)$/i);
  if (m) return usStockFields(m[1]);
  /* 商品显式前缀与中文/英文别名；两字母代码（CL/GC/SI）不在别名表，仍按美股解析 */
  m = q.match(/^(?:cmd|commodity):([a-z][a-z0-9_-]*)$/i);
  if (m) {
    const hit = typeof normalizeCommodityStock === 'function' ? normalizeCommodityStock({ key: m[1] }) : null;
    if (hit) return hit;
  }
  const commodity =
    typeof commodityResolveQuery === 'function' ? commodityResolveQuery(q) : null;
  if (commodity) return commodity;
  /* 加密货币别名优先于「字母即美股」的兜底：BTC / btc / 比特币 / 以太坊 */
  const coin = typeof cryptoResolveQuery === 'function' ? cryptoResolveQuery(q) : null;
  if (coin) return coin;
  if (/^[A-Za-z][A-Za-z0-9.\-]{0,11}$/.test(q)) return usStockFields(q);
  return null;
}

/* ---------------- Tencent quote ---------------- */
function decodeGBK(buffer) {
  try {
    return new TextDecoder('gbk').decode(buffer);
  } catch (e) {
    try {
      return new TextDecoder('utf-8').decode(buffer);
    } catch (e2) {
      return '';
    }
  }
}

function parseQuoteLine(key, raw) {
  if (!raw) throw new Error('行情数据为空');
  const f = raw.split('~');
  if (f.length < 38) throw new Error('行情数据格式异常');
  const market = marketFromKey(key);
  const price = num(f[3]);
  if (!Number.isFinite(price) || price <= 0) throw new Error('未找到该股票的行情');
  const quote = {
    key,
    market,
    name: stripTags(f[1] || ''),
    rawCode: f[2] || '',
    price,
    prevClose: num(f[4], 0),
    open: num(f[5], 0),
    volume: num(f[36], num(f[6], 0)),
    time: formatQuoteTime(f[30]),
    change: num(f[31], 0),
    changePct: num(f[32], 0),
    high: num(f[33], 0),
    low: num(f[34], 0),
    currency: currencyOf(market),
    source: '腾讯财经',
  };
  if (market === 'A') {
    quote.amount = num(f[37], 0) * 1e4;
    quote.turnover = num(f[38]);
    quote.pe = num(f[39]);
    quote.pb = num(f[46]);
    quote.floatCap = num(f[44]);
    quote.marketCap = num(f[45]);
    quote.high52 = num(f[67]);
    quote.low52 = num(f[68]);
    quote.volumeRatio = num(f[49]);
  } else if (market === 'HK') {
    quote.amount = num(f[37], 0);
    quote.turnover = null;
    quote.pe = num(f[39]);
    quote.pb = num(f[47]);
    quote.marketCap = num(f[45]);
    quote.high52 = num(f[48]);
    quote.low52 = num(f[49]);
  } else {
    quote.amount = num(f[37], 0);
    quote.turnover = num(f[38]);
    quote.pe = num(f[39]);
    quote.pb = num(f[47]);
    quote.marketCap = num(f[45]);
    quote.high52 = num(f[48]);
    quote.low52 = num(f[49]);
  }
  return quote;
}

/* ---------------- 行情多源降级：腾讯 → 东财 → 新浪 ----------------
   v2.16 起行情按优先级降级。腾讯为主源；失败走东财 stock/get（CORS 稳定、
   字段齐全）；东财再失败走新浪 hq.sinajs.cn（script 变量，需浏览器环境）。
   三者统一输出 parseQuoteLine 相同的 quote 结构，下游零改动。 */
function emKeyToSecids(key) {
  const k = String(key || '').trim();
  if (/^hk/i.test(k)) return ['116.' + k.replace(/\D/g, '').padStart(5, '0').slice(-5)];
  if (/^us/i.test(k)) {
    const code = usTencentCode(k);
    return ['105.' + code, '106.' + code, '107.' + code];
  }
  const c = k.replace(/\D/g, '');
  if (!c) return [];
  return [(aSharePrefix(c) === 'sh' ? '1.' : '0.') + c];
}

/* 纯函数：东财 stock/get data → quote（价格/涨跌幅均 ×100；时间戳秒） */
function parseEmQuote(key, data) {
  if (!data || !Number.isFinite(num(data.f43))) throw new Error('东财行情数据为空');
  const price = num(data.f43) / 100;
  if (!(price > 0)) throw new Error('东财行情无有效现价');
  const market = marketFromKey(key);
  const ts = num(data.f86);
  return {
    key,
    market,
    name: stripTags(String(data.f58 || '')),
    rawCode: String(data.f57 || ''),
    price,
    prevClose: num(data.f60, 0) / 100,
    open: num(data.f46, 0) / 100,
    volume: num(data.f47, 0) * 100,
    time: ts > 0 ? formatQuoteTime((() => {
      const dt = new Date(ts * 1000);
      const p = (n) => String(n).padStart(2, '0');
      return `${dt.getFullYear()}${p(dt.getMonth() + 1)}${p(dt.getDate())}${p(dt.getHours())}${p(dt.getMinutes())}${p(dt.getSeconds())}`;
    })()) : '—',
    change: num(data.f169, 0) / 100,
    changePct: num(data.f170, 0) / 100,
    high: num(data.f44, 0) / 100,
    low: num(data.f45, 0) / 100,
    currency: currencyOf(market),
    source: '东方财富',
    amount: num(data.f48, 0),
    turnover: num(data.f168) != null ? num(data.f168) / 100 : null,
    pe: num(data.f162) != null ? num(data.f162) / 100 : null,
    pb: num(data.f167) != null ? num(data.f167) / 100 : null,
    floatCap: num(data.f117),
    marketCap: num(data.f116),
  };
}

async function fetchEmQuoteKey(key) {
  const secids = emKeyToSecids(key);
  let lastErr = null;
  for (const secid of secids) {
    try {
      const params = new URLSearchParams({
        secid,
        fields: 'f43,f44,f45,f46,f47,f48,f57,f58,f60,f86,f116,f117,f162,f167,f168,f169,f170',
      });
      const data = await fetchJSON(`https://push2.eastmoney.com/api/qt/stock/get?${params}`, { timeout: 12000 });
      const quote = parseEmQuote(key, data && data.data);
      if (String(quote.rawCode || '').toUpperCase() === usTencentCode(key).toUpperCase() || !/^us/i.test(key)) return quote;
      lastErr = new Error('美股交易所前缀不匹配');
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('东财行情不可用');
}

/* 新浪行情最后兜底：hq.sinajs.cn/list=... 以 script 变量返回（需浏览器 DOM） */
async function fetchSinaQuoteKey(key) {
  const lines = await fetchScriptVar(`https://hq.sinajs.cn/list=${encodeURIComponent(key)}`, 'hq_str_' + key, 12000);
  const raw = typeof lines === 'string' ? lines : '';
  if (!raw) throw new Error('新浪行情为空');
  const f = raw.split(',');
  if (f.length < 32) throw new Error('新浪行情格式异常');
  const price = num(f[3]);
  if (!(price > 0)) throw new Error('新浪行情无有效现价');
  const market = marketFromKey(key);
  return {
    key, market, name: stripTags(f[0] || ''), rawCode: key.replace(/^(sh|sz|hk|us)/i, ''),
    price, prevClose: num(f[2], 0), open: num(f[1], 0), volume: num(f[8], 0),
    time: `${f[30] || ''} ${f[31] || ''}`.trim() || '—',
    change: num(f[3], 0) - num(f[2], 0), changePct: f[2] ? ((num(f[3]) - num(f[2])) / num(f[2])) * 100 : 0,
    high: num(f[4], 0), low: num(f[5], 0), currency: currencyOf(market), source: '新浪财经',
    amount: num(f[9], 0),
  };
}

async function fetchTencentQuoteKey(key) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(API.quote + encodeURIComponent(key), { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`行情 HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const text = decodeGBK(buf);
    const escKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let m = text.match(new RegExp('v_' + escKey + '="([^"]*)"'));
    if (!m) m = text.match(/v_[^=]+="([^"]*)"/);
    return parseQuoteLine(key, m ? m[1] : '');
  } finally {
    clearTimeout(timer);
  }
}

/* 单只行情降级入口：腾讯 → 东财 → 新浪 */
async function fetchQuoteKey(key) {
  let lastErr = null;
  for (const runner of [fetchTencentQuoteKey, fetchEmQuoteKey, fetchSinaQuoteKey]) {
    try {
      return await runner(key);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('行情不可用');
}

async function getQuote(stock) {
  /* 美股同一标的可能有多种写法（腾讯 raw / 东财 secucode / 手输），逐个候选键兜底（FR-19.2） */
  const keys = stock.market === 'US' ? usQuoteKeys(stock) : [stock.quoteKey || stock.klineCode];
  const list = keys.filter(Boolean);
  if (!list.length) throw new Error('缺少行情代码');
  let lastErr = null;
  for (const key of list) {
    try {
      return await cached('quote:' + key, TTL.quote, () => fetchQuoteKey(key));
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('未找到该股票的行情');
}

async function fetchTencentQuoteBatch(list) {
  const chunks = [];
  for (let i = 0; i < list.length; i += 60) chunks.push(list.slice(i, i + 60));
  const pages = await Promise.all(
    chunks.map(async (chunk) => {
      /* 与 getQuote 一致的超时控制，避免网络挂起时 Promise 长期悬空 */
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      try {
        const res = await fetch(API.quote + chunk.map(encodeURIComponent).join(','), {
          signal: ctrl.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`行情 HTTP ${res.status}`);
        const text = decodeGBK(await res.arrayBuffer());
        const out = [];
        const re = /v_([^=]+)="([^"]*)"/g;
        let m;
        while ((m = re.exec(text))) {
          try {
            out.push(parseQuoteLine(m[1], m[2]));
          } catch (e) {}
        }
        if (!out.length) throw new Error('腾讯行情返回为空');
        return out;
      } finally {
        clearTimeout(timer);
      }
    })
  );
  return pages.flat();
}

/* 批量降级：东财逐只（单只接口稳定，批量 ulist 偶发 schannel 错误不用），
   并发上限 6 避免瞬时请求过多；单只再失败交由 fetchSinaQuoteKey 兜底。 */
async function fetchBatchFallback(list) {
  const out = [];
  for (let i = 0; i < list.length; i += 6) {
    const slice = list.slice(i, i + 6);
    const results = await Promise.all(
      slice.map(async (key) => {
        try { return await fetchEmQuoteKey(key); } catch (e) {}
        try { return await fetchSinaQuoteKey(key); } catch (e) {}
        return null;
      })
    );
    results.forEach((q) => { if (q) out.push(q); });
  }
  return out;
}

async function getQuoteBatch(keys) {
  const list = [...new Set((keys || []).filter(Boolean))];
  if (!list.length) return new Map();
  let quotes = [];
  try {
    quotes = await fetchTencentQuoteBatch(list);
  } catch (e) {
    quotes = await fetchBatchFallback(list);
  }
  return new Map(quotes.map((q) => [q.key, q]));
}

/* ---------------- Tencent K-line ---------------- */
/* K 线周期：同一腾讯接口切换 period 参数（FR-3.2）；v2.3 增加分钟级周期 */
const KLINE_PERIODS = ['day', 'week', 'month', '60m', '15m', '5m'];
const INTRADAY_PERIODS = ['60m', '15m', '5m'];
const KLINE_PERIOD_LABELS = { day: '日K', week: '周K', month: '月K', '60m': '60分', '15m': '15分', '5m': '5分' };
const KLINE_PERIOD_META = { day: '日K', week: '周K', month: '月K', '60m': '60 分钟', '15m': '15 分钟', '5m': '5 分钟' };
const KLINE_WINDOW = { day: 240, week: 260, month: 140, '60m': 180, '15m': 180, '5m': 180 };
/* 分钟档根数按「每交易日根数」配足可读窗口：60 分 4 根/日、15 分 16 根/日、5 分 48 根/日 */
const KLINE_COUNT = { day: 320, week: 260, month: 140, '60m': 320, '15m': 320, '5m': 480 };
/* 腾讯 mkline 的周期写法是 m60/m15/m5（内部周期名），传 60m/15m/5m 会返回 param error */
const TENCENT_MIN_PERIOD = { '60m': 'm60', '15m': 'm15', '5m': 'm5' };
/* 东财周期参数：101 日 / 102 周 / 103 月 / 60、15、5 分钟 */
const EM_KLT = { day: 101, week: 102, month: 103, '60m': 60, '15m': 15, '5m': 5 };
/* 起始日期：早于所需根数即可，东财按 beg..end 返回区间，取尾部 KLINE_COUNT 根 */
const EM_BEG = { day: '20230101', week: '20180101', month: '20100101' };
/* 分钟线按回溯天数动态计算 beg（东财分钟线可用历史有限，取到由接口截断） */
const EM_BEG_DAYS = { '60m': 200, '15m': 60, '5m': 20 };
function isIntradayPeriod(period) {
  return INTRADAY_PERIODS.includes(period);
}
function emBegDate(period) {
  if (EM_BEG[period]) return EM_BEG[period];
  const days = EM_BEG_DAYS[period] || 30;
  const d = new Date();
  d.setDate(d.getDate() - days);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

function normalizeKlinePeriod(period) {
  return KLINE_PERIODS.includes(period) ? period : 'day';
}
/* 东财 secid：沪市 1. / 深市及北交所 0. / 港股 116.；美股不走东财（保留腾讯 usfqkline） */
function emSecid(stock) {
  if (stock.market === 'HK') return '116.' + String(stock.code || '').replace(/\D/g, '').padStart(5, '0').slice(-5);
  const c = String(stock.code || '').replace(/\D/g, '');
  return (aSharePrefix(c) === 'sh' ? '1.' : '0.') + c;
}
/* 解析东财 klines：f51日期 f52开 f53收 f54高 f55低 f56量（与腾讯列序一致） */
function parseEmKlines(lines) {
  return lines
    .map((line) => {
      const row = String(line).split(',');
      return {
        date: row[0],
        open: num(row[1]),
        close: num(row[2]),
        high: num(row[3]),
        low: num(row[4]),
        volume: num(row[5], 0),
      };
    })
    .filter((r) => Number.isFinite(r.close) && r.date);
}
/* 腾讯分钟线：行结构 [YYYYMMDDHHMM, 开, 收, 高, 低, 量, {}, 换手]，列序与日线一致。
   时间转成带空格的 `YYYY-MM-DD HH:MM`，图表横轴直接可读。 */
function parseTencentMinKlines(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const t = String(row[0] || '');
      const date = t.length >= 12
        ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)} ${t.slice(8, 10)}:${t.slice(10, 12)}`
        : t;
      return {
        date,
        open: num(row[1]),
        close: num(row[2]),
        high: num(row[3]),
        low: num(row[4]),
        volume: num(row[5], 0),
      };
    })
    .filter((r) => Number.isFinite(r.close) && r.date);
}

/* 腾讯日/周/月线：行结构 [日期, 开, 收, 高, 低, 量]，列序与分钟线一致 */
function parseTencentKlines(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      date: row[0],
      open: num(row[1]),
      close: num(row[2]),
      high: num(row[3]),
      low: num(row[4]),
      volume: num(row[5], 0),
    }))
    .filter((r) => Number.isFinite(r.close) && r.close > 0 && r.date);
}
/* 失败归因：把底层异常翻成用户看得懂的说明，供图表空态与维度备注复用。
   北交所（bj 开头）腾讯只有当日快照、没有历史序列，属数据源覆盖问题，需单独说明。 */
function klineFailureText(key, errors) {
  const list = (Array.isArray(errors) ? errors : []).map((e) => e && e.message).filter(Boolean);
  if (/^bj/i.test(String(key || ''))) {
    return '北交所标的暂无可用日线（腾讯接口未覆盖北交所历史行情）';
  }
  const last = list[list.length - 1] || '';
  if (/^HTTP 5\d\d$/.test(last)) return `行情接口暂不可用（${last}，多为服务端限流或风控拦截，可稍后重试或更换网络）`;
  if (/fetch failed|Failed to fetch|NetworkError|系统错误/i.test(last)) {
    return '行情接口连接失败（本机网络或代理无法访问腾讯行情域名）';
  }
  return last || '接口返回空数据';
}

/* 新浪日线兜底：腾讯 qfq 路径被 WAF 限流（HTTP 501 挑战页）时，A 股/ETF 仍有免费日线可用。
   该接口无 CORS 头，浏览器走 JSONP 变量形式；无脚本环境（Node 冒烟测试）走 fetch。
   港美股无对应的公开免费日线，明确不兜底，避免拿到错误标的的数据。 */
function parseSinaKlineRows(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((r) => ({
      date: String((r && r.day) || '').slice(0, 10),
      open: num(r && r.open),
      close: num(r && r.close),
      high: num(r && r.high),
      low: num(r && r.low),
      volume: num(r && r.volume, 0),
    }))
    .filter((r) => Number.isFinite(r.close) && r.close > 0 && r.date);
}

async function fetchSinaKline(key, count) {
  const varName = '__sl_k_' + Math.random().toString(36).slice(2, 9);
  const qs = `symbol=${encodeURIComponent(key)}&scale=240&ma=no&datalen=${count}`;
  const jsonUrl = `https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?${qs}`;
  const jsonpUrl = `https://money.finance.sina.com.cn/quotes_service/api/jsonp_v2.php/var%20${varName}=/CN_MarketData.getKLineData?${qs}`;
  let rows = null;
  try {
    const res = await fetch(jsonUrl, { cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (res.ok) rows = await res.json();
  } catch (e) {
    /* 浏览器跨域被拦：交给 JSONP 分支处理 */
  }
  if (!Array.isArray(rows)) {
    rows = await fetchScriptVar(jsonpUrl, varName, 15000);
  }
  const points = parseSinaKlineRows(rows);
  if (points.length < 5) throw new Error('新浪日线数据不足');
  return points;
}

function klineMetrics(points) {
  const closes = points.map((p) => num(p.close)).filter((n) => Number.isFinite(n) && n > 0);
  if (closes.length < 2) throw new Error('历史行情数据不足');
  const last = closes[closes.length - 1];
  const ret = (n) => (closes.length > n ? (last / closes[closes.length - 1 - n] - 1) * 100 : null);
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const ma = (n) => (closes.length >= n ? avg(closes.slice(-n)) : null);
  const daily = [];
  for (let i = 1; i < closes.length; i++) daily.push(closes[i] / closes[i - 1] - 1);
  const recent = daily.slice(-120);
  const mean = recent.length ? avg(recent) : 0;
  const variance = recent.length ? avg(recent.map((r) => (r - mean) ** 2)) : 0;
  const volatility = Math.sqrt(variance) * Math.sqrt(252) * 100;
  let peak = closes[0];
  let maxDrawdown = 0;
  closes.slice(-120).forEach((c) => {
    peak = Math.max(peak, c);
    maxDrawdown = Math.min(maxDrawdown, (c / peak - 1) * 100);
  });
  const ma20 = ma(20);
  const ma60 = ma(60);
  let trend = '震荡';
  if (ma20 && ma60) {
    if (last > ma20 && ma20 > ma60) trend = '多头排列';
    else if (last < ma20 && ma20 < ma60) trend = '空头排列';
  }
  return {
    last,
    r20: ret(20),
    r60: ret(60),
    r120: ret(120),
    ma20,
    ma60,
    volatility,
    maxDrawdown,
    trend,
    points: closes.length,
  };
}

async function getKline(stock, quote, period = 'day') {
  const p = normalizeKlinePeriod(period);
  /* 加密资产走 Binance 数据镜像，与 A/HK/US 的东财/腾讯链路完全隔离 */
  if (stock.market === 'CRYPTO' || stock.kind === 'coin') return getCryptoKline(stock, p);
  /* 大宗商品走东财商品 secid（101/102/112），与股票 K 线链路隔离 */
  if (stock.market === 'COMMODITY' || stock.kind === 'commodity') return getCommodityKline(stock, p);
  let key = stock.klineCode || stock.quoteKey;
  if (stock.market === 'US') {
    /* 腾讯 usfqkline 需要带交易所后缀的完整 raw：AAPL.OQ / BRK.A.N / BAC-B.N（FR-19.2） */
    const raw = String((quote && quote.rawCode) || stock.rawCode || '')
      .replace(/^us/i, '')
      .trim()
      .toUpperCase();
    if (raw) key = 'us' + raw;
  }
  if (!key) throw new Error('缺少 K 线代码');
  const isUS = stock.market === 'US';
  const intraday = isIntradayPeriod(p);
  const count = KLINE_COUNT[p] || 320;
  const build = (points, source) => {
    if (points.length < 5) throw new Error('K 线数据不足');
    /* 技术面指标仅在日线上有意义，周/月/分钟只返回原始点供图表使用 */
    return { key, period: p, points, metrics: p === 'day' ? klineMetrics(points) : null, source };
  };
  return cached(`kline:${p}:${key}`, klineTtl(p), async () => {
    /* 分钟线：腾讯 mkline 实测仅覆盖 A 股/ETF；港美股无免费分钟源，明确降级不臆造数据 */
    if (intraday) {
      if (isUS || stock.market === 'HK') {
        throw new Error('港美股分钟线暂不可用，请切换日/周/月');
      }
      if (/^bj/i.test(key)) {
        throw new Error('北交所暂无免费分钟线，请切换日/周/月');
      }
      /* 腾讯 mkline：param 为「代码,周期,,根数」四段，周期必须写成 m5/m15/m60；
         写成 5m/15m/60m 会返回 {"code":-1,"msg":"param error"}，即分钟档全线不可用 */
      const mp = TENCENT_MIN_PERIOD[p] || 'm5';
      const url = `${API.mKline}?param=${encodeURIComponent(key)},${mp},,${count}`;
      const data = await fetchJSON(url, { timeout: 15000 });
      const block = data && data.data && (data.data[key] || Object.values(data.data)[0]);
      const points = parseTencentMinKlines(block && block[mp]);
      if (points.length < 5) throw new Error('分时 K 线数据暂不可用');
      return build(points, '腾讯财经');
    }
    /* 日/周/月主源：腾讯 qfq（A/美股前复权，港股为原始序列 FR-3.7）；
       qfq 路径偶发被 WAF 拦截返回空 block，此时改走同主机的不复权接口兜底，
       避免「K 线取不到 → 技术面与风险调整维度同时不可用」。 */
    const base = isUS ? API.usKline : API.kline;
    const fetchPoints = async (url, useFq) => {
      const data = await fetchJSON(url, { timeout: 15000 });
      const block = data && data.data && (data.data[key] || Object.values(data.data)[0]);
      if (!block) throw new Error('K 线数据为空');
      const arr = (useFq ? block[`qfq${p}`] || block[p] : block[p]) || [];
      const points = parseTencentKlines(arr);
      if (points.length < 5) throw new Error('K 线数据不足');
      return points;
    };
    const errors = [];
    try {
      const points = await fetchPoints(`${base}?param=${encodeURIComponent(key)},${p},,,${count},qfq`, true);
      return build(points, '腾讯财经');
    } catch (e) {
      errors.push(e);
    }
    if (!intraday) {
      try {
        const points = await fetchPoints(
          `${API.klinePlain}?param=${encodeURIComponent(key)},${p},,,${count}`,
          false
        );
        return build(points, '腾讯财经（不复权兜底）');
      } catch (e) {
        errors.push(e);
      }
      /* 二级兜底：腾讯全链路被 WAF 限流时改走新浪日线（仅 A 股/ETF），周月本地聚合 */
      if (/^(sh|sz)/i.test(key)) {
        try {
          const need = p === 'month' ? count * 22 : p === 'week' ? count * 5 : count;
          const daily = await fetchSinaKline(key, Math.min(need, 3000));
          const points = (aggregateCommodityKlines(daily, p) || []).slice(-count);
          if (points.length >= 5) return build(points, '新浪财经（腾讯限流兜底，不复权）');
          errors.push(new Error('新浪日线数据不足'));
        } catch (e) {
          errors.push(e);
        }
      }
    }
    throw new Error(klineFailureText(key, errors));
  });
}

/* ---------------- Eastmoney reports ---------------- */
function aShareSecucode(code) {
  const c = String(code || '');
  const p = aSharePrefix(c);
  return c + (p === 'sh' ? '.SH' : p === 'bj' ? '.BJ' : '.SZ');
}

function normalizeReport(r) {
  const ratingRaw = r.emRatingName || r.sRatingName || '';
  const info = ratingInfo(ratingRaw);
  const target = num(r.indvAimPriceT) || num(r.indvAimPriceL) || null;
  const analyst =
    r.researcher ||
    (Array.isArray(r.author) ? r.author.map((a) => String(a).split('.').pop()).filter(Boolean).join('、') : '');
  return {
    title: stripTags(r.title),
    date: fmtDate(r.publishDate),
    rawDate: r.publishDate,
    org: stripTags(r.orgSName || r.orgName || ''),
    orgFull: stripTags(r.orgName || ''),
    rating: ratingRaw,
    ratingLabel: info.label,
    ratingScore: info.score,
    ratingCls: info.cls,
    analyst,
    eps: num(r.predictThisYearEps),
    epsNext: num(r.predictNextYearEps),
    epsNextTwo: num(r.predictNextTwoYearEps),
    pe: num(r.predictThisYearPe),
    /* 上次评级 vs 本次评级：用于识别上调 / 下调（emRatingValue 1=卖出 2=中性 3=买入） */
    ratingPrev: num(r.lastEmRatingValue),
    ratingCur: num(r.emRatingValue),
    target,
    pdf: r.infoCode ? API.pdf + r.infoCode + '_1.pdf' : '',
    pages: num(r.attachPages),
    industryName: r.indvInduName || r.industryName || '',
    industryCode: r.indvInduCode || r.industryCode || '',
    stockName: stripTags(r.stockName || ''),
    stockCode: r.stockCode || '',
  };
}

/* FR-18.5：港股 ADR → Finnhub symbol 映射（实测：这些 ADR 的 /recommendation 返回对应港股评级）。
   仅收录在美股有 ADR 且 Finnhub 免费层确实返回数据的港股；未收录的港股返回 unsupported。 */
const HK_ADR_SYMBOL = {
  '00700': 'TCEHY', // 腾讯控股
  '09988': 'BABA', // 阿里巴巴
  '09618': 'JD', // 京东集团
  '03690': 'MPNGY', // 美团
  '01810': 'XIACY', // 小米集团
  '02015': 'LI', // 理想汽车
  '09866': 'NIO', // 蔚来
  '09868': 'XPEV', // 小鹏汽车
  '00005': 'HSBC', // 汇丰控股
};

/* FR-18.5/18.6 第三方免费层凭据：优先用本机「设置」里填的覆盖值，否则用构建期内置的
   混淆凭据（keys.local.json → build.js 注入，仓库里没有明文）。未配置时港美股研报维度
   优雅降级（不臆造数据）。
   注意：混淆不等于加密，单文件产物公开可分发的，内置 Key 只能挡随手 grep 与爬虫扫描；
   请只内置可随时吊销的免费层 Key，高权限 Key 应走服务端代理。更换 key 会清理相关缓存。 */
const VENDOR_KEY_STORE = { fh: 'vendor:fh', fmp: 'vendor:fmp' };
/* 只读本机 localStorage 里的覆盖值，不回落到内置，供设置面板回填 */
function getLocalVendorKey(id) {
  const value = store.get(VENDOR_KEY_STORE[id], '');
  return typeof value === 'string' ? value.trim() : '';
}
/* 实际生效的 Key：本机填了就用本机，否则用构建期内置的混淆凭据 */
function getVendorKey(id) {
  return getLocalVendorKey(id) || (typeof embeddedVendorKey === 'function' ? embeddedVendorKey(id) : '');
}
/* 凭据来源，供设置面板与「未配置」提示区分文案 */
function vendorKeySource(id) {
  if (getLocalVendorKey(id)) return 'local';
  const built = typeof embeddedVendorKey === 'function' ? embeddedVendorKey(id) : '';
  return built ? 'builtin' : 'none';
}
function setVendorKey(id, raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (value) store.set(VENDOR_KEY_STORE[id], value);
  else store.remove(VENDOR_KEY_STORE[id]);
  /* 换 key 后清理本机缓存，避免旧凭据结果残留；内存缓存同样要清 */
  memCache.clear();
  try {
    Object.keys(localStorage)
      .filter((k) => /^sl:c:(finnhub-rec:|fmp-target:)/.test(k))
      .forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
}

/* 返回 Finnhub recommendation 可用的 symbol：美股直接用代码，港股走 ADR 映射。 */
function finnhubSymbol(stock) {
  if (stock.market === 'US') return String(stock.code || '').toUpperCase() || null;
  if (stock.market === 'HK') return HK_ADR_SYMBOL[String(stock.code || '').padStart(5, '0')] || null;
  return null;
}

/* Finnhub 分析师评级汇总（免费端点 /stock/recommendation，CORS 可直连）。
   返回统一结构挂到 reports.finnhub，供 scoreReports / 渲染层消费。 */
async function getFinnhubRecommendation(stock) {
  const symbol = finnhubSymbol(stock);
  if (!symbol) return { supported: false, reason: '该港股无可用 ADR 映射', symbol: null };
  const token = getVendorKey('fh');
  if (!token) return { supported: false, reason: '未配置 Finnhub API Key（顶栏「设置」中填写）', symbol };
  const cacheKey = `finnhub-rec:${symbol}`;
  return cached(cacheKey, 30 * 60 * 1000, async () => {
    try {
      const url = `https://finnhub.io/api/v1/stock/recommendation?symbol=${encodeURIComponent(
        symbol
      )}&token=${encodeURIComponent(token)}`;
      const data = await fetchJSON(url, { timeout: 10000 });
      if (!Array.isArray(data) || !data.length) return { supported: false, reason: 'Finnhub 无评级数据', symbol };
      const rows = data.slice(0, 12).map((r) => ({
        period: r.period,
        strongBuy: num(r.strongBuy, 0),
        buy: num(r.buy, 0),
        hold: num(r.hold, 0),
        sell: num(r.sell, 0),
        strongSell: num(r.strongSell, 0),
      }));
      const latest = rows[0];
      const total =
        latest.strongBuy + latest.buy + latest.hold + latest.sell + latest.strongSell;
      return {
        supported: true,
        symbol,
        displaySymbol: latest.symbol || symbol,
        source: 'Finnhub',
        latest: {
          period: latest.period,
          strongBuy: latest.strongBuy,
          buy: latest.buy,
          hold: latest.hold,
          sell: latest.sell,
          strongSell: latest.strongSell,
          total,
        },
        months: rows.length,
        list: rows,
      };
    } catch (e) {
      return { supported: false, reason: `Finnhub 请求失败: ${e && e.message ? e.message : ''}`, symbol };
    }
  });
}

/* FR-18.6：FMP 目标价仅用于美股 /stable/price-target-consensus（补 Finnhub 缺失的目标价），
   key 由用户在本机「设置」中填写。实测 FMP 目标价对港股（.HK / ADR）需付费，故仅美股调用。 */

async function getFMPPriceTarget(stock) {
  if (stock.market !== 'US') return { supported: false, reason: 'FMP 目标价仅覆盖美股', symbol: null };
  const symbol = String(stock.code || '').toUpperCase();
  if (!symbol) return { supported: false, reason: '缺少美股代码', symbol: null };
  const key = getVendorKey('fmp');
  if (!key) return { supported: false, reason: '未配置 FMP API Key（顶栏「设置」中填写）', symbol };
  const cacheKey = `fmp-target:${symbol}`;
  return cached(cacheKey, 30 * 60 * 1000, async () => {
    try {
      const url = `https://financialmodelingprep.com/stable/price-target-consensus?symbol=${encodeURIComponent(
        symbol
      )}&apikey=${encodeURIComponent(key)}`;
      const data = await fetchJSON(url, { timeout: 10000 });
      const r = Array.isArray(data) && data[0];
      const consensus = num(r && r.targetConsensus);
      if (!r || !Number.isFinite(consensus) || consensus <= 0) {
        return { supported: false, reason: 'FMP 无目标价数据', symbol };
      }
      return {
        supported: true,
        symbol,
        source: 'FMP',
        consensus,
        high: num(r.targetHigh, consensus),
        low: num(r.targetLow, consensus),
        median: num(r.targetMedian, consensus),
      };
    } catch (e) {
      return { supported: false, reason: `FMP 目标价请求失败: ${e && e.message ? e.message : ''}`, symbol };
    }
  });
}

async function getStockReports(stock, opts = {}) {
  if (stock.market !== 'A') {
    /* FR-18.5/18.6：港美股研报维度以 Finnhub 分析师评级替代；美股另取 FMP 目标价补齐目标价子项。
       两路互不阻塞，任一失败不影响其余维度。 */
    const [finnhub, fmpTarget] = await Promise.all([
      getFinnhubRecommendation(stock),
      getFMPPriceTarget(stock),
    ]);
    return {
      supported: true,
      hits: 0,
      list: [],
      industryCode: '',
      industryName: '',
      finnhub,
      fmpTarget,
    };
  }
  const pageSize = opts.pageSize || 20;
  const months = opts.months || 6;
  const code = stock.code;
  const cacheKey = `reports:${code}:${pageSize}:${months}`;
  return cached(cacheKey, TTL.report, async () => {
    const params = new URLSearchParams({
      industryCode: '*',
      pageSize: String(pageSize),
      industry: '*',
      rating: '',
      ratingChange: '',
      beginTime: monthsAgoISO(months),
      endTime: todayISO(),
      pageNo: '1',
      fields: '',
      qType: '0',
      orgCode: '',
      code,
      rcode: '',
      p: '1',
      pageNum: '1',
      pageNumber: '1',
      _: String(Date.now()),
    });
    const data = await emJSON(`${API.report}?${params}`);
    const rows = Array.isArray(data.data) ? data.data : [];
    let industryCode = '';
    let industryName = '';
    rows.forEach((r) => {
      if (!industryCode && r.indvInduCode) industryCode = r.indvInduCode;
      if (!industryName && r.indvInduName) industryName = r.indvInduName;
    });
    if (!rows.length) {
      try {
        const extra = await emJSON(
          `${API.report}?industryCode=*&pageSize=1&industry=*&rating=&ratingChange=&beginTime=2010-01-01&endTime=${todayISO()}&pageNo=1&fields=&qType=0&orgCode=&code=${code}&rcode=&p=1&pageNum=1&pageNumber=1&_=${Date.now()}`
        );
        const r = extra && extra.data && extra.data[0];
        if (r) {
          industryCode = r.indvInduCode || r.industryCode || '';
          industryName = r.indvInduName || r.industryName || '';
        }
      } catch (e) {}
    }
    return {
      supported: true,
      hits: num(data.hits, rows.length),
      list: rows.map(normalizeReport),
      industryCode,
      industryName,
    };
  });
}

async function getIndustryReports(industryCode, industryName, opts = {}) {
  if (!industryCode) return { supported: true, hits: 0, list: [], industryName: industryName || '' };
  const months = opts.months || 6;
  const pageSize = opts.pageSize || 20;
  return cached(`industry-reports:${industryCode}:${pageSize}`, TTL.report, async () => {
    const params = new URLSearchParams({
      industryCode: String(industryCode),
      pageSize: String(pageSize),
      industry: '*',
      rating: '',
      ratingChange: '',
      beginTime: monthsAgoISO(months),
      endTime: todayISO(),
      pageNo: '1',
      fields: '',
      qType: '1',
      orgCode: '',
      code: '',
      rcode: '',
      p: '1',
      pageNum: '1',
      pageNumber: '1',
      _: String(Date.now()),
    });
    const data = await emJSON(`${API.report}?${params}`);
    return {
      supported: true,
      hits: num(data.hits, (data.data || []).length),
      list: (data.data || []).map(normalizeReport),
      industryName: industryName || '',
    };
  });
}

/* ---------------- Eastmoney financials / profile ---------------- */
/* 美股交易所后缀映射（FR-19.2）：腾讯 raw 用 .OQ/.N/.AM/.PS，手输与东财 secucode 用
   .O/.N/.A/.NYSE/.AMEX。105 纳斯达克 / 106 纽交所 / 107 美交所，缺省按纳斯达克兜底。 */
const US_EXCHANGE = {
  OQ: { em: 'O', market: '105' },
  O: { em: 'O', market: '105' },
  PS: { em: 'O', market: '105' },
  N: { em: 'N', market: '106' },
  NYSE: { em: 'N', market: '106' },
  AM: { em: 'A', market: '107' },
  AMEX: { em: 'A', market: '107' },
  A: { em: 'A', market: '107' },
};
/* 去掉交易所后缀、保留类股段：AAPL.OQ → AAPL，BRK.A.N → BRK.A，JPM.NYSE → JPM，BRK.A → BRK */
function usStripExchange(raw) {
  const parts = String(raw || '')
    .replace(/^us/i, '')
    .trim()
    .toUpperCase()
    .split('.')
    .filter(Boolean);
  if (parts.length > 1 && US_EXCHANGE[parts[parts.length - 1]]) parts.pop();
  return parts.join('.');
}
/* 东财类股/优先股用下划线：BRK.A → BRK_A，BAC-B → BAC_B */
function usEmCode(raw) {
  return usStripExchange(raw).replace(/[.\-]/g, '_');
}
/* 腾讯只认「去交易所后缀」的代码：东财下划线转回点（BRK_A → BRK.A） */
function usTencentCode(raw) {
  return String(raw || '')
    .replace(/^us/i, '')
    .trim()
    .toUpperCase()
    .replace(/_([A-Z])$/, '.$1');
}
/* 腾讯 quote 候选键：类股形态优先、去后缀其次、仅首段兜底（手输 BRK.A / 东财 BRK_A 等） */
function usQuoteKeys(stock, quote) {
  const raw = String((quote && quote.rawCode) || (stock && stock.rawCode) || (stock && stock.code) || '')
    .replace(/^us/i, '')
    .trim()
    .toUpperCase();
  if (!raw) return [];
  const parts = raw.split('.').filter(Boolean);
  const keys = [];
  const push = (code) => {
    const c = usTencentCode(code);
    if (!c) return;
    const k = 'us' + c;
    if (!keys.includes(k)) keys.push(k);
  };
  const classLike = parts.length === 2 && parts[1].length === 1 && !/[._\-]/.test(parts[0]);
  if (classLike) push(parts.join('.')); /* 两段且末段单字母更像类股：BRK.A → usBRK.A */
  push(usStripExchange(raw)); /* BRK.A.N → BRK.A，BRK_A.N → BRK.A */
  if (parts.length > 1) push(parts[0]); /* 再退一步只留首段：BRK.A → BRK */
  return keys;
}
/* 标准美股字段：搜索 / 手输 / hash / 数据集统一走这里 */
function usStockFields(raw, name) {
  const upper = String(raw || '')
    .replace(/^us/i, '')
    .trim()
    .toUpperCase();
  const code = usTencentCode(usStripExchange(upper));
  return {
    market: 'US',
    code,
    name: name || code,
    quoteKey: 'us' + code,
    rawCode: upper,
    klineCode: 'us' + upper,
  };
}
const US_DEFAULT_EXCHANGE = { em: 'O', market: '105' };
/* 拆分美股代码：raw 末段命中映射表即视为交易所，其余段（类股/优先股）转下划线 */
function parseUsRaw(stock, quote) {
  const raw = String((quote && quote.rawCode) || (stock && stock.rawCode) || (stock && stock.code) || '')
    .replace(/^us/i, '')
    .trim()
    .toUpperCase();
  if (!raw) return null;
  const parts = raw.split('.').filter(Boolean);
  const last = parts[parts.length - 1];
  const exchange = (parts.length > 1 && US_EXCHANGE[last]) || US_DEFAULT_EXCHANGE;
  return { code: usEmCode(raw), exchange };
}

/* 美股 secucode：东财口径 = 代码（类股用下划线） + .O/.N/.A */
function usSecucode(stock, quote) {
  const p = parseUsRaw(stock, quote);
  return p ? `${p.code}.${p.exchange.em}` : '';
}

/* 美股东财 secid（分钟线用）：105 纳斯达克 / 106 纽交所 / 107 美交所 */
function emUsSecid(stock, quote) {
  const p = parseUsRaw(stock, quote);
  return p ? `${p.exchange.market}.${p.code}` : '';
}

/* 东财美股财报为长表：每行一个科目，按 REPORT（如 2026/FY）分组后透视 */
function usReportGroups(rows) {
  const map = new Map();
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    if (!r || !r.REPORT) return;
    const key = String(r.REPORT);
    let g = map.get(key);
    if (!g) {
      g = {
        report: key,
        date: String(r.REPORT_DATE || ''),
        type: String(r.REPORT_TYPE || ''),
        label: String(r.REPORT_TYPE_DETAILS || r.REPORT_TYPE || key),
        currency: r.CURRENCY_ABBR || r.CURRENCY || 'USD',
        items: new Map(),
      };
      map.set(key, g);
    }
    const name = String(r.ITEM_NAME || '').trim();
    if (name && !g.items.has(name)) g.items.set(name, r);
  });
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function usItem(group, names) {
  if (!group) return null;
  for (const name of names) {
    const row = group.items.get(name);
    if (row && Number.isFinite(num(row.AMOUNT))) return row;
  }
  return null;
}

const US_REVENUE_ITEMS = ['营业收入', '主营收入', '收入总额', '营业总收入', '总营业收入'];
const US_PROFIT_ITEMS = ['归属于母公司股东净利润', '归属于普通股股东净利润', '净利润'];
const US_EQUITY_ITEMS = ['股东权益合计', '归属于母公司股东权益', '总权益'];
const US_EPS_ITEMS = ['基本每股收益-普通股', '摊薄每股收益-普通股'];
const US_SHARES_ITEMS = ['基本加权平均股数-普通股', '摊薄加权平均股数-普通股'];

/* 纯函数：长表行 → 与 A 股/港股同字段口径的财务对象（可离线单测） */
function buildUSFinancials(incomeRows, balanceRows) {
  const groups = usReportGroups(incomeRows);
  if (!groups.length) return { supported: true, empty: true, history: [] };
  const balanceMap = new Map(usReportGroups(balanceRows).map((g) => [g.report, g]));
  const isAnnual = (g) => /年报|年度/.test(g.type || '') || /FY$/i.test(g.report || '');

  const readGroup = (g) => {
    const b = balanceMap.get(g.report) || null;
    const revenue = usItem(g, US_REVENUE_ITEMS);
    const profit = usItem(g, US_PROFIT_ITEMS);
    const gross = usItem(g, ['毛利']);
    const eps = usItem(g, US_EPS_ITEMS);
    const shares = usItem(g, US_SHARES_ITEMS);
    const equity = usItem(b, US_EQUITY_ITEMS);
    const assets = usItem(b, ['总资产']);
    const liabilities = usItem(b, ['总负债']);
    return {
      revenue: revenue ? num(revenue.AMOUNT) : null,
      revenueYoY: revenue ? num(revenue.YOY_RATIO) : null,
      profit: profit ? num(profit.AMOUNT) : null,
      profitYoY: profit ? num(profit.YOY_RATIO) : null,
      gross: gross ? num(gross.AMOUNT) : null,
      eps: eps ? num(eps.AMOUNT) : null,
      shares: shares ? num(shares.AMOUNT) : null,
      equity: equity ? num(equity.AMOUNT) : null,
      assets: assets ? num(assets.AMOUNT) : null,
      liabilities: liabilities ? num(liabilities.AMOUNT) : null,
    };
  };

  const latest = groups[0];
  const cur = readGroup(latest);
  const prev = groups[1] ? readGroup(groups[1]) : null;
  const avgEquity =
    Number.isFinite(cur.equity) && prev && Number.isFinite(prev.equity) && prev.equity > 0
      ? (cur.equity + prev.equity) / 2
      : cur.equity;
  /* 单季/中报利润不能直接当年度回报，ROE 仅在年报口径下计算 */
  const roe = isAnnual(latest) && cur.profit > 0 && avgEquity > 0 ? (cur.profit / avgEquity) * 100 : null;
  const grossMargin = cur.gross > 0 && cur.revenue > 0 ? (cur.gross / cur.revenue) * 100 : null;
  const debtRatio = cur.liabilities > 0 && cur.assets > 0 ? (cur.liabilities / cur.assets) * 100 : null;
  const bps = cur.equity > 0 && cur.shares > 0 ? cur.equity / cur.shares : null;

  const history = groups.slice(0, 4).map((g, i) => {
    const row = readGroup(g);
    const prior = groups[i + 1] ? readGroup(groups[i + 1]) : null;
    const eqAvg =
      Number.isFinite(row.equity) && prior && Number.isFinite(prior.equity) && prior.equity > 0
        ? (row.equity + prior.equity) / 2
        : row.equity;
    return {
      period: g.label,
      revenueYoY: row.revenueYoY,
      profitYoY: row.profitYoY,
      roe: isAnnual(g) && row.profit > 0 && eqAvg > 0 ? (row.profit / eqAvg) * 100 : null,
    };
  });

  return {
    supported: true,
    period: latest.label,
    reportDate: fmtDate(latest.date),
    revenue: cur.revenue,
    revenueYoY: cur.revenueYoY,
    profit: cur.profit,
    profitYoY: cur.profitYoY,
    grossMargin,
    roe,
    eps: cur.eps,
    bps,
    debtRatio,
    pe: null,
    pb: null,
    currency: latest.currency || 'USD',
    history,
    source: '东方财富 F10 · 美股年报',
  };
}

async function fetchUSReport(reportName, secucode, filterExtra = '', pageSize = 200) {
  const params = new URLSearchParams({
    reportName,
    columns: 'ALL',
    filter: `(SECUCODE="${secucode}")${filterExtra}`,
    pageNumber: '1',
    pageSize: String(pageSize),
    sortTypes: '-1',
    sortColumns: 'REPORT_DATE',
    source: 'HSF10',
    client: 'PC',
  });
  const data = await emJSON(`${API.datacenter}?${params}`);
  return (data && data.result && data.result.data) || [];
}

async function getFinancials(stock) {
  if (stock.market === 'US') {
    const secucode = usSecucode(stock);
    if (!secucode) return { supported: false, reason: '缺少美股代码，无法获取财务数据' };
    return cached('financial:' + secucode, TTL.financial, async () => {
      const [annualIncome, annualBalance] = await Promise.all([
        fetchUSReport('RPT_USF10_FN_INCOME', secucode, '(REPORT_TYPE="年报")'),
        fetchUSReport('RPT_USF10_FN_BALANCE', secucode, '(REPORT_TYPE="年报")'),
      ]);
      if (!annualIncome.length) {
        /* 无年报（部分外国私人发行人）时回退最近报告期，ROE 自动留空 */
        const [income, balance] = await Promise.all([
          fetchUSReport('RPT_USF10_FN_INCOME', secucode),
          fetchUSReport('RPT_USF10_FN_BALANCE', secucode),
        ]);
        return buildUSFinancials(income, balance);
      }
      return buildUSFinancials(annualIncome, annualBalance);
    });
  }
  const code = stock.code;
  const isHK = stock.market === 'HK';
  const secucode = isHK ? `${code}.HK` : aShareSecucode(code);
  return cached('financial:' + secucode, TTL.financial, async () => {
    let reportName;
    let columns;
    if (isHK) {
      reportName = 'RPT_HKF10_FN_MAININDICATOR';
      columns =
        'SECUCODE,SECURITY_NAME_ABBR,REPORT_DATE,REPORT_TYPE,OPERATE_INCOME,OPERATE_INCOME_YOY,GROSS_PROFIT,GROSS_PROFIT_YOY,HOLDER_PROFIT,HOLDER_PROFIT_YOY,GROSS_PROFIT_RATIO,ROE_YEARLY,ROE_AVG,ROIC_YEARLY,BASIC_EPS,BPS,DEBT_ASSET_RATIO,DIVIDEND_RATE,PE_TTM,PB_TTM,TOTAL_MARKET_CAP,CURRENCY';
    } else {
      reportName = 'RPT_F10_FINANCE_MAINFINADATA';
      columns = 'SECUCODE,SECURITY_NAME_ABBR,REPORT_DATE,REPORT_DATE_NAME,EPSJB,BPS,TOTALOPERATEREVE,PARENTNETPROFIT,TOTALOPERATEREVETZ,PARENTNETPROFITTZ,XSMLL,ROEJQ,ZCFZL';
    }
    const params = new URLSearchParams({
      reportName,
      columns,
      filter: `(SECUCODE="${secucode}")`,
      pageNumber: '1',
      pageSize: '4',
      sortTypes: '-1',
      sortColumns: 'REPORT_DATE',
      source: 'HSF10',
      client: 'PC',
    });
    const data = await emJSON(`${API.datacenter}?${params}`);
    const rows = (data && data.result && data.result.data) || [];
    if (!rows.length) return { supported: true, empty: true, history: [] };
    const latest = rows[0];
    const normalized = isHK
      ? {
          period: latest.REPORT_TYPE || fmtDate(latest.REPORT_DATE),
          revenue: num(latest.OPERATE_INCOME),
          revenueYoY: num(latest.OPERATE_INCOME_YOY),
          profit: num(latest.HOLDER_PROFIT),
          profitYoY: num(latest.HOLDER_PROFIT_YOY),
          grossMargin: num(latest.GROSS_PROFIT_RATIO),
          roe: num(latest.ROE_YEARLY, num(latest.ROE_AVG)),
          roic: num(latest.ROIC_YEARLY),
          pe: num(latest.PE_TTM),
          pb: num(latest.PB_TTM),
          eps: num(latest.BASIC_EPS),
          bps: num(latest.BPS),
          debtRatio: num(latest.DEBT_ASSET_RATIO),
          dividendRate: num(latest.DIVIDEND_RATE),
          currency: latest.CURRENCY || 'HKD',
          reportDate: fmtDate(latest.REPORT_DATE),
          history: rows.map((r) => ({
            period: r.REPORT_TYPE || fmtDate(r.REPORT_DATE),
            revenueYoY: num(r.OPERATE_INCOME_YOY),
            profitYoY: num(r.HOLDER_PROFIT_YOY),
            roe: num(r.ROE_YEARLY, num(r.ROE_AVG)),
          })),
        }
      : {
          period: latest.REPORT_DATE_NAME || fmtDate(latest.REPORT_DATE),
          revenue: num(latest.TOTALOPERATEREVE),
          revenueYoY: num(latest.TOTALOPERATEREVETZ),
          profit: num(latest.PARENTNETPROFIT),
          profitYoY: num(latest.PARENTNETPROFITTZ),
          grossMargin: num(latest.XSMLL),
          roe: num(latest.ROEJQ),
          pe: null,
          pb: null,
          eps: num(latest.EPSJB),
          bps: num(latest.BPS),
          debtRatio: num(latest.ZCFZL),
          currency: 'CNY',
          reportDate: fmtDate(latest.REPORT_DATE),
          history: rows.map((r) => ({
            period: r.REPORT_DATE_NAME || fmtDate(r.REPORT_DATE),
            revenueYoY: num(r.TOTALOPERATEREVETZ),
            profitYoY: num(r.PARENTNETPROFITTZ),
            roe: num(r.ROEJQ),
          })),
        };
    /* 深度体检（三表 + 估值）由调用方单独补齐：不阻塞核心财务卡，
       也避免高分榜批量扫描时对每只股票多打 4 个请求 */
    return { supported: true, ...normalized, source: '东方财富 F10' };
  });
}

/* ---------------- 基本面深度：三表序列 + 估值日频（仅 A 股） ----------------
   东财数据中心 RPT_DMSK_FN_* 覆盖全行业（含银行/保险，实测 57/46/48 列），
   而 RPT_F10_FINANCE_GBALANCE 只覆盖一般工商业，故统一用 DMSK 系列。
   估值用 RPT_VALUEANALYSIS_DET 日频，一次取 1300 个交易日（约 5.3 年）算历史分位。
   港美股无对应数据集，返回 null 由上层降级，不臆造。 */
const DEEP_PERIODS = 8;
const DEEP_REPORTS = {
  balance: {
    report: 'RPT_DMSK_FN_BALANCE',
    columns: 'SECUCODE,REPORT_DATE,DATE_TYPE_CODE,ACCOUNTS_RECE,INVENTORY,TOTAL_ASSETS,TOTAL_LIABILITIES,TOTAL_EQUITY,MONETARYFUNDS',
  },
  income: {
    report: 'RPT_DMSK_FN_INCOME',
    columns: 'SECUCODE,REPORT_DATE,DATE_TYPE_CODE,PARENT_NETPROFIT,TOTAL_OPERATE_INCOME,OPERATE_PROFIT,FINANCE_EXPENSE',
  },
  cash: {
    report: 'RPT_DMSK_FN_CASHFLOW',
    columns: 'SECUCODE,REPORT_DATE,DATE_TYPE_CODE,NETCASH_OPERATE,CONSTRUCT_LONG_ASSET,NETCASH_INVEST',
  },
  /* 仅用于 Altman Z''：DMSK 系列没有流动资产/负债与留存收益科目，
     GBALANCE 有完整科目但又只覆盖一般工商业——正好与「只做非金融版」的口径一致，
     金融股返回空数组，由 altmanZCheck 自然降级。 */
  gbalance: {
    report: 'RPT_F10_FINANCE_GBALANCE',
    /* 注意：GBALANCE 没有 DATE_TYPE_CODE 字段（带上会整体返回 9501 错误），
       年报/季报类型改为按 REPORT_DATE 与利润表对齐后取，见 altmanZCheck。 */
    columns:
      'SECUCODE,REPORT_DATE,TOTAL_ASSETS,TOTAL_CURRENT_ASSETS,TOTAL_CURRENT_LIAB,TOTAL_LIABILITIES,TOTAL_EQUITY,TOTAL_PARENT_EQUITY,SURPLUS_RESERVE,UNASSIGN_RPOFIT',
  },
};

async function fetchDmskSeries(secucode, def, size = DEEP_PERIODS) {
  const params = new URLSearchParams({
    reportName: def.report,
    columns: def.columns,
    filter: `(SECUCODE="${secucode}")`,
    sortColumns: 'REPORT_DATE',
    sortTypes: '-1',
    pageNumber: '1',
    pageSize: String(size),
  });
  const data = await emJSON(`${API.datacenter}?${params}`);
  const rows = (data && data.result && data.result.data) || [];
  /* 统一成升序，便于「同期对去年同期」取数 */
  return rows.slice().reverse();
}

async function fetchValuationSeries(secucode, size = 1300) {
  const params = new URLSearchParams({
    reportName: 'RPT_VALUEANALYSIS_DET',
    columns: 'TRADE_DATE,PE_TTM,PB_MRQ,PEG_CAR',
    filter: `(SECUCODE="${secucode}")`,
    sortColumns: 'TRADE_DATE',
    sortTypes: '-1',
    pageNumber: '1',
    pageSize: String(size),
  });
  const data = await emJSON(`${API.datacenter}?${params}`);
  const rows = (data && data.result && data.result.data) || [];
  return rows.slice().reverse();
}

/* 深度数据独立缓存：任一分项失败只丢该项，不影响核心财务卡 */
async function getFundamentalDeep(stock) {
  if (!stock || stock.market !== 'A') return null;
  const secucode = aShareSecucode(stock.code);
  if (!secucode) return null;
  return cached('deep:' + secucode, TTL.financial, async () => {
    const [balance, income, cash, valuation, gbalance] = await Promise.all([
      fetchDmskSeries(secucode, DEEP_REPORTS.balance).catch(() => []),
      fetchDmskSeries(secucode, DEEP_REPORTS.income).catch(() => []),
      fetchDmskSeries(secucode, DEEP_REPORTS.cash).catch(() => []),
      fetchValuationSeries(secucode).catch(() => []),
      fetchDmskSeries(secucode, DEEP_REPORTS.gbalance).catch(() => []),
    ]);
    if (!balance.length && !income.length && !cash.length && !valuation.length) return null;
    return { balance, income, cash, valuation, gbalance, fetchedAt: Date.now() };
  });
}

async function getOrgProfile(stock, quote) {
  const code = stock.code;
  const market = stock.market;
  const cacheKey = `profile:${market}:${code}`;
  return cached(cacheKey, TTL.profile, async () => {
    let reportName;
    let secucode;
    if (market === 'A') {
      reportName = 'RPT_F10_BASIC_ORGINFO';
      secucode = aShareSecucode(code);
    } else if (market === 'HK') {
      reportName = 'RPT_HKF10_INFO_ORGPROFILE';
      secucode = `${code}.HK`;
    } else {
      reportName = 'RPT_USF10_INFO_ORGPROFILE';
      secucode = usSecucode(stock, quote);
    }
    const params = new URLSearchParams({
      reportName,
      columns: 'ALL',
      filter: `(SECUCODE="${secucode}")`,
      pageNumber: '1',
      pageSize: '1',
      source: 'HSF10',
      client: 'PC',
    });
    const data = await emJSON(`${API.datacenter}?${params}`);
    const row = data && data.result && data.result.data && data.result.data[0];
    if (!row) return { industryName: '', companyName: '' };
    let industryName = '';
    if (market === 'A') {
      const em = row.EM2016 || '';
      industryName = em.split('-').filter(Boolean).pop() || '';
      if (!industryName) industryName = (row.INDUSTRYCSRC1 || '').split('-').filter(Boolean).pop() || '';
    } else {
      industryName = row.BELONG_INDUSTRY || '';
    }
    return {
      industryName,
      industryRaw: row.EM2016 || row.BELONG_INDUSTRY || '',
      companyName: row.ORG_NAME || row.SECURITY_NAME_ABBR || '',
      /* 品种简介：同一 F10 请求内附带，零新增网络调用（v2.16） */
      orgProfile: row.ORG_PROFILE || '',
      mainBusiness: row.MAIN_BUSINESS || '',
      businessScope: row.BUSINESS_SCOPE || '',
      website: row.ORG_WEB || '',
      foundDate: row.FOUND_DATE || '',
      listingDate: row.LISTING_DATE || '',
      employees: row.EMP_NUM || null,
      board: row.BOARD_NAME_LEVEL || '',
      source: '东方财富 F10',
    };
  });
}

/* ---------------- Eastmoney news ---------------- */
async function getNews(stock) {
  const keyword = stock.name || stock.code;
  const cacheKey = `news:${stock.market}:${stock.code}`;
  return cached(cacheKey, TTL.news, async () => {
    const payload = {
      uid: '',
      keyword,
      type: ['cmsArticleWebOld'],
      client: 'web',
      clientType: 'web',
      clientVersion: 'curr',
      param: {
        cmsArticleWebOld: {
          searchScope: 'default',
          sort: 'default',
          pageIndex: 1,
          pageSize: 15,
          preTag: '',
          postTag: '',
        },
      },
    };
    const url = `${API.news}?param=${encodeURIComponent(JSON.stringify(payload))}`;
    /* 与其他东财接口一致走 emQueue 串行限流（NFR-3），避免高频触发对方限流 */
    const data = await emJsonp(url);
    const rows = (data && data.result && data.result.cmsArticleWebOld) || [];
    const name = String(stock.name || '').toLowerCase();
    const code = String(stock.code || '').toLowerCase();
    const normalized = rows.map((r) => ({
      title: stripTags(r.title),
      content: stripTags(r.content),
      date: r.date || '',
      source: stripTags(r.mediaName || '东方财富资讯'),
      url: safeUrl(r.url),
    }));
    let filtered = normalized.filter((n) => {
      const text = (n.title + ' ' + n.content).toLowerCase();
      return (name && text.includes(name)) || (code && text.includes(code));
    });
    if (filtered.length < 5) filtered = normalized;
    return filtered
      .filter((n) => n.title)
      .sort((a, b) => (parseDateValue(b.date)?.getTime() || 0) - (parseDateValue(a.date)?.getTime() || 0))
      .slice(0, 15);
  });
}

/* ---------------- Industry mapping / peers ---------------- */
const INDUSTRY_CODES = {
  光伏设备: '1031', 风电设备: '1032', 电池: '1033', 其他电源设备Ⅱ: '1034', 半导体: '1036',
  消费电子: '1037', 光学光电子: '1038', 中药Ⅱ: '1040', 医药商业: '1042', 生物制品: '1044',
  房地产服务: '1045', 游戏Ⅱ: '1046', 服装家纺: '1225', 航空装备Ⅱ: '1231', 航天装备Ⅱ: '1232',
  IT服务Ⅱ: '1238', 白色家电: '1239', 黑色家电: '1241', 煤炭开采: '1250', 化妆品: '1252',
  医疗美容: '1253', 农业综合Ⅱ: '1257', 饲料: '1258', 养殖业: '1259', 摩托车及其他: '1263',
  造纸: '1267', 酒店餐饮: '1271', 白酒Ⅱ: '1277', 食品加工: '1280', 休闲食品: '1281',
  饮料乳品: '1282', 工业金属: '1287', 物流: '422', 电力: '428', 通信设备: '448',
  房地产开发: '451', 电网设备: '457', 元件: '459', 化学制药: '465', 证券Ⅱ: '473',
  保险Ⅱ: '474', 银行Ⅱ: '475', 汽车零部件: '481', 一般零售: '482', 化学制品: '538',
  通用设备: '545', 医疗服务: '727', 通信服务: '736', 软件开发: '737', 多元金融: '738', 专用设备: '910',
};

const INDUSTRY_ALIASES = {
  软件服务: ['软件开发', 'IT服务Ⅱ'],
  半导体产品: ['半导体'],
  银行: ['银行Ⅱ'],
  保险: ['保险Ⅱ'],
  证券: ['证券Ⅱ'],
  汽车: ['汽车零部件'],
  媒体: ['游戏Ⅱ'],
  娱乐: ['游戏Ⅱ'],
  互联网: ['软件开发', 'IT服务Ⅱ'],
  医药: ['化学制药', '生物制品'],
  生物科技: ['生物制品'],
  食品饮料: ['食品加工', '饮料乳品'],
  消费: ['一般零售'],
  新能源: ['电池', '光伏设备'],
  通信: ['通信服务', '通信设备'],
  地产: ['房地产开发'],
  房地产: ['房地产开发'],
  家电: ['白色家电'],
  餐饮: ['酒店餐饮'],
  旅游: ['酒店餐饮'],
  服装: ['服装家纺'],
  化工: ['化学制品'],
  机械: ['通用设备', '专用设备'],
};

function normIndustry(s) {
  return String(s || '')
    .replace(/[（(].*?[）)]/g, '')
    .replace(/(Ⅱ|Ⅲ|II|III|行业|板块|产品|服务|制造|设备|其他)/gi, '')
    .replace(/[\s·\-—]/g, '')
    .toLowerCase();
}
function sameIndustry(a, b) {
  if (!a || !b) return false;
  if (String(a) === String(b)) return true;
  const na = normIndustry(a);
  const nb = normIndustry(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}
function findIndustryCode(industryName) {
  if (!industryName) return null;
  const direct = Object.entries(INDUSTRY_CODES).find(([name]) => name === industryName);
  if (direct) return { code: direct[1], name: direct[0], reference: false };
  const norm = normIndustry(industryName);
  const candidates = Object.entries(INDUSTRY_CODES).filter(([name]) => {
    const n = normIndustry(name);
    return n === norm || n.includes(norm) || norm.includes(n);
  });
  if (candidates.length) return { code: candidates[0][1], name: candidates[0][0], reference: true };
  for (const [key, aliases] of Object.entries(INDUSTRY_ALIASES)) {
    if (normIndustry(key) === norm) {
      for (const alias of aliases) {
        if (INDUSTRY_CODES[alias]) return { code: INDUSTRY_CODES[alias], name: alias, reference: true };
      }
    }
  }
  return null;
}

function normalizeASharePeer(row, extras = {}) {
  if (!row || !row.SECURITY_CODE) return null;
  const code = String(row.SECURITY_CODE);
  if (/^(200|900)/.test(code)) return null;
  const mk = /^(6|9)/.test(code) ? 'sh' : /^(4|8)/.test(code) ? 'bj' : 'sz';
  return {
    market: 'A',
    code,
    name: stripTags(row.SECURITY_NAME_ABBR || code),
    marketCap: Number.isFinite(extras.marketCap) ? extras.marketCap : null,
    profit: Number.isFinite(extras.profit) ? extras.profit : null,
    pe: num(row.PE_RATIO),
    pb: num(row.PB_RATIO),
    quoteKey: mk + code,
    klineCode: mk + code,
    rawCode: code,
  };
}

async function dcQuery(reportName, columns, filter, sortColumns, sortTypes = '-1', pageSize = 20) {
  const params = new URLSearchParams({
    reportName,
    columns,
    filter,
    pageNumber: '1',
    pageSize: String(pageSize),
    sortTypes,
    sortColumns,
    source: 'WEB',
    client: 'WEB',
  });
  const data = await emJSON(`${API.datacenter}?${params}`);
  return (data && data.result && data.result.data) || [];
}

async function getAShareIndustryCode(stock) {
  const rows = await dcQuery(
    'RPT_STOCK_INDUSTRY_STA',
    'SECURITY_CODE,SECURITY_NAME_ABBR,INDUSTRY_NAME,INDUSTRY_CODE,TOTAL_MARKET_CAP,PE_RATIO,PB_RATIO,TMC_RANK',
    `(SECURITY_CODE="${stock.code}")`,
    'TRADE_DATE',
    '-1',
    1
  );
  const row = rows[0];
  if (!row || !row.INDUSTRY_CODE) return null;
  return { code: String(row.INDUSTRY_CODE), name: row.INDUSTRY_NAME || '' };
}

async function getASharePeersFromDataCenter(stock, industryName, industryCode) {
  let info =
    industryCode && /^\d+$/.test(String(industryCode))
      ? { code: String(industryCode), name: industryName || '' }
      : await getAShareIndustryCode(stock);
  if (!info || !info.code) throw new Error('数据中心未返回行业代码');
  const code = info.code;

  const capColumns =
    'SECURITY_CODE,SECURITY_NAME_ABBR,INDUSTRY_NAME,INDUSTRY_CODE,TOTAL_MARKET_CAP,PE_RATIO,PB_RATIO,TMC_RANK';
  const profitColumns =
    'SECURITY_CODE,SECURITY_NAME_ABBR,PARENT_NETPROFIT,REPORTDATE,BOARD_NAME,ORI_BOARD_CODE';

  const [capRows, latestRows] = await Promise.all([
    dcQuery(
      'RPT_STOCK_INDUSTRY_STA',
      capColumns,
      `(INDUSTRY_CODE="${code}")`,
      'TOTAL_MARKET_CAP',
      '-1',
      30
    ),
    dcQuery(
      'RPT_LICO_FN_CPD',
      profitColumns,
      `(ORI_BOARD_CODE="${code}")`,
      'REPORTDATE',
      '-1',
      1
    ),
  ]);

  const cap = capRows
    .map((r) => normalizeASharePeer(r, { marketCap: num(r.TOTAL_MARKET_CAP) != null ? num(r.TOTAL_MARKET_CAP) / 1e8 : null }))
    .filter((p) => p && p.code !== stock.code && Number.isFinite(p.marketCap))
    .sort((a, b) => b.marketCap - a.marketCap)
    .slice(0, 3);

  let profit = [];
  let profitPeriod = '';
  const latest = latestRows[0];
  if (latest && latest.REPORTDATE) {
    profitPeriod = fmtDate(latest.REPORTDATE);
    const profitRows = await dcQuery(
      'RPT_LICO_FN_CPD',
      profitColumns,
      `(REPORTDATE='${latest.REPORTDATE.slice(0, 10)}')(ORI_BOARD_CODE="${code}")`,
      'PARENT_NETPROFIT',
      '-1',
      30
    );
    profit = profitRows
      .map((r) => normalizeASharePeer(r, { profit: num(r.PARENT_NETPROFIT) != null ? num(r.PARENT_NETPROFIT) / 1e8 : null }))
      .filter((p) => p && p.code !== stock.code && Number.isFinite(p.profit) && p.profit > 0)
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 3);
  }

  if (!cap.length && !profit.length) throw new Error('数据中心行业榜暂无可用数据');

  return {
    supported: true,
    boardCode: code,
    boardName: info.name || industryName || '',
    cap,
    profit,
    profitPeriod,
    source: '东方财富数据中心',
    note: '行业板块接口不可用，已回退到东方财富数据中心行业榜',
  };
}

async function getASharePeers(stock, industryName, industryCode) {
  if (!industryName && !industryCode) throw new Error('未识别到所属行业');
  /* push2 行业板块接口已移除，同业榜统一走东方财富数据中心（datacenter-web） */
  return getASharePeersFromDataCenter(stock, industryName, industryCode);
}

function dcQuoteString(s) {
  return String(s || '').replace(/["\\]/g, '');
}
function dcCodeInFilter(codes) {
  const unique = [...new Set((codes || []).map((c) => dcQuoteString(c)).filter(Boolean))];
  if (!unique.length) return '';
  return `(SECURITY_CODE in (${unique.map((c) => `"${c}"`).join(',')}))`;
}
function usBaseCode(raw) {
  return usStockFields(raw).code;
}
function peerCurrencyLabel(currency) {
  const c = String(currency || '').toUpperCase();
  if (c === 'HKD') return '港元';
  if (c === 'USD') return '美元';
  if (c === 'TWD') return '新台币';
  if (c === 'CNY' || c === 'RMB') return '元';
  return c || '元';
}
function peerMoney(yi, currency) {
  if (!Number.isFinite(yi)) return '—';
  const label = peerCurrencyLabel(currency);
  if (Math.abs(yi) >= 10000) return `${(yi / 10000).toFixed(2)}万亿${label}`;
  return `${fmtBig(yi)}${label}`;
}

async function getHKUSPeersFromDataCenter(stock, industryName) {
  if (!industryName) throw new Error('未识别到所属行业');
  const isHK = stock.market === 'HK';
  const profileReport = isHK ? 'RPT_HKF10_INFO_ORGPROFILE' : 'RPT_USF10_INFO_ORGPROFILE';
  const profiles = await dcQuery(
    profileReport,
    'SECURITY_CODE,SECURITY_NAME_ABBR,ORG_CODE,BELONG_INDUSTRY',
    `(BELONG_INDUSTRY="${dcQuoteString(industryName)}")`,
    'SECURITY_CODE',
    '1',
    500
  );
  const rows = (profiles || []).filter((r) => r && r.SECURITY_CODE);
  if (!rows.length) throw new Error(`未找到「${industryName}」行业成分股`);

  const orgMap = new Map();
  rows.forEach((r) => {
    const org = r.ORG_CODE || String(r.SECURITY_CODE);
    if (!orgMap.has(org)) {
      orgMap.set(org, {
        org,
        code: String(r.SECURITY_CODE),
        name: stripTags(r.SECURITY_NAME_ABBR || r.SECURITY_CODE),
      });
    }
  });
  const filter = dcCodeInFilter(rows.map((r) => r.SECURITY_CODE));

  if (isHK) {
    const finRows = await dcQuery(
      'RPT_HKF10_FN_MAININDICATOR',
      'SECURITY_CODE,SECURITY_NAME_ABBR,ORG_CODE,TOTAL_MARKET_CAP,HOLDER_PROFIT,REPORT_DATE,CURRENCY',
      filter,
      'REPORT_DATE',
      '-1',
      500
    );
    const latest = new Map();
    finRows.forEach((r) => {
      const org = r.ORG_CODE || String(r.SECURITY_CODE);
      if (!latest.has(org)) latest.set(org, r);
    });
    const peers = [...latest.entries()].map(([org, r]) => {
      const pref = orgMap.get(org) || { code: String(r.SECURITY_CODE), name: r.SECURITY_NAME_ABBR };
      const marketCap = num(r.TOTAL_MARKET_CAP);
      const profit = num(r.HOLDER_PROFIT);
      return {
        market: 'HK',
        code: pref.code,
        name: stripTags(pref.name || r.SECURITY_NAME_ABBR || pref.code),
        marketCap: marketCap != null ? marketCap / 1e8 : null,
        profit: profit != null ? profit / 1e8 : null,
        pe: null,
        pb: null,
        currency: 'HKD',
        reportDate: r.REPORT_DATE,
        quoteKey: 'hk' + pref.code,
        klineCode: 'hk' + pref.code,
      };
    });
    const cap = peers
      .filter((p) => p.code !== stock.code && Number.isFinite(p.marketCap) && p.marketCap > 0)
      .sort((a, b) => b.marketCap - a.marketCap)
      .slice(0, 3);
    const profit = peers
      .filter((p) => p.code !== stock.code && Number.isFinite(p.profit) && p.profit > 0)
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 3);
    if (!cap.length && !profit.length) throw new Error('港股 F10 暂无行业排行数据');
    const dates = [...new Set(profit.map((p) => String(p.reportDate || '').slice(0, 10)).filter(Boolean))];
    return {
      supported: true,
      boardCode: '',
      boardName: industryName,
      cap,
      profit,
      profitPeriod: dates.length === 1 ? dates[0] : '',
      source: '东方财富港股 F10',
      note: `按「${industryName}」行业分类匹配，报告期以各公司最新可得数据为准`,
    };
  }

  const quoteMap = await getQuoteBatch([...orgMap.values()].map((p) => 'us' + p.code));
  const peerFromQuote = (org) => {
    const pref = orgMap.get(org);
    if (!pref) return null;
    const q = quoteMap.get('us' + pref.code);
    const rawCode = (q && q.rawCode) || pref.code;
    const code = usBaseCode(rawCode || pref.code);
    return {
      market: 'US',
      code,
      name: stripTags((q && q.name) || pref.name || code),
      rawCode: String(rawCode).toUpperCase(),
      marketCap: q && Number.isFinite(q.marketCap) ? q.marketCap : null,
      profit: null,
      pe: q ? q.pe : null,
      pb: q ? q.pb : null,
      currency: 'USD',
      quoteKey: 'us' + code,
      klineCode: 'us' + String(rawCode).toUpperCase(),
    };
  };

  const cap = [...orgMap.keys()]
    .map(peerFromQuote)
    .filter((p) => p && p.code !== stock.code && Number.isFinite(p.marketCap) && p.marketCap > 0)
    .sort((a, b) => b.marketCap - a.marketCap)
    .slice(0, 3);

  const incomeRows = await dcQuery(
    'RPT_USF10_FN_INCOME',
    'SECURITY_CODE,SECURITY_NAME_ABBR,ORG_CODE,REPORT_DATE,REPORT_TYPE,AMOUNT,CURRENCY,CURRENCY_ABBR',
    `${filter}(REPORT_TYPE in ("累计季报","年报"))(ITEM_NAME="归属于母公司股东净利润")`,
    'REPORT_DATE',
    '-1',
    500
  );
  const latestProfit = new Map();
  incomeRows.forEach((r) => {
    const org = r.ORG_CODE || String(r.SECURITY_CODE);
    if (!latestProfit.has(org)) latestProfit.set(org, r);
  });
  const profit = [...latestProfit.entries()]
    .map(([org, r]) => {
      const p = peerFromQuote(org);
      if (!p) return null;
      return {
        ...p,
        profit: num(r.AMOUNT) != null ? num(r.AMOUNT) / 1e8 : null,
        currency: r.CURRENCY_ABBR || r.CURRENCY || 'USD',
        reportDate: r.REPORT_DATE,
      };
    })
    .filter(
      (p) =>
        p &&
        p.code !== stock.code &&
        Number.isFinite(p.profit) &&
        p.profit > 0 &&
        String(p.currency).toUpperCase() === 'USD'
    )
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 3);

  if (!cap.length && !profit.length) throw new Error('美股 F10 暂无行业排行数据');
  const dates = [...new Set(profit.map((p) => String(p.reportDate || '').slice(0, 10)).filter(Boolean))];
  return {
    supported: true,
    boardCode: '',
    boardName: industryName,
    cap,
    profit,
    profitPeriod: dates.length === 1 ? dates[0] : '',
    source: '东方财富美股 F10 / 腾讯财经',
    note: `按「${industryName}」行业分类匹配；利润榜仅统计美元口径，报告期以各公司最新累计数据为准`,
  };
}

async function getHKUSPeers(stock, industryName) {
  if (!industryName) throw new Error('未识别到所属行业');
  /* push2 市场列表已移除，港美股同业统一走东方财富数据中心 F10 */
  return getHKUSPeersFromDataCenter(stock, industryName);
}

async function getPeers(stock, industryName, opts = {}) {
  const cacheKey = `peers:${stock.market}:${stock.code}:${industryName}:${opts.industryCode || ''}`;
  return cached(cacheKey, TTL.peers, async () => {
    if (stock.market === 'A') return getASharePeers(stock, industryName, opts.industryCode);
    return getHKUSPeers(stock, industryName);
  });
}

async function getPeerReports(peer) {
  if (peer.market !== 'A') return [];
  try {
    const data = await getStockReports(peer, { pageSize: 3, months: 6 });
    return data.list.slice(0, 3);
  } catch (e) {
    return [];
  }
}
