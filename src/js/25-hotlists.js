/* ============================================================
   Home board lists — 成交热门榜 / 今日涨幅榜 / 涨停板 / 人气榜
   前两榜走新浪排行榜（破缓存后 CORS 稳定；失败降级东财 clist）；涨停板走东方财富涨停池（push2ex），
   失败降级同花顺涨停池（dataapi），非交易日向前回退最多 7 天并标注实际数据日期；
   人气榜走同花顺热榜（失败降级东财股吧人气榜）。各榜失败/空数据独立降级。
   ============================================================ */
'use strict';

const HOTLIST_SIZE = 10;
const HOTLIST_TTL = 90 * 1000; /* 榜单为盘中动态数据，短 TTL 避免长期陈旧 */

/* 纯函数：榜单行 → 带行情的 stock 对象
   复用 24-screener.js 的 normalizeScreenerRow（代码/前缀/ST 过滤），附加现价与涨跌与榜单指标 */
function normalizeHotlistRow(r) {
  const stock = normalizeScreenerRow(r);
  if (!stock) return null;
  return {
    ...stock,
    price: num(r.f2),
    changePct: num(r.f3),
    amount: num(r.f6),      /* 成交额（元） */
    netInflow: num(r.f62),  /* 主力净流入（元） */
  };
}

/* 通用榜单拉取：东财 clist 主源 → 新浪排行榜备援（v2.16）。
   sort 为排序口径（amount/changepercent）；现价/涨跌幅随榜单返回。 */
function fetchRankBoard(kind, sort, size = HOTLIST_SIZE, force = false) {
  const n = clamp(Math.round(Number(size) || HOTLIST_SIZE), 5, 30);
  return cached(`hotlist:${kind}:${n}`, HOTLIST_TTL, async () => {
    const result = await fetchBoardRows('a', 'hs_a', sort, n);
    return result.rows
      .map((r) => normalizeHotlistRow(r))
      .filter((s) => s && Number.isFinite(s.price))
      .slice(0, n);
  }, force);
}

/* 当下最热门：按成交额排序（force 用于首页手动刷新，绕过 TTL 缓存） */
function getHotBoard(size = HOTLIST_SIZE, force = false) {
  return fetchRankBoard('hot', 'amount', size, force);
}

/* 今日涨幅榜：新浪公开榜单无主力净流入字段，改用涨幅口径，避免臆造资金数据 */
function getInflowBoard(size = HOTLIST_SIZE, force = false) {
  return fetchRankBoard('gainers', 'changepercent', size, force);
}

/* ---------------- 涨停板（东方财富涨停池） ----------------
   接口需显式传 date=YYYYMMDD；周末/节假日返回空池，故向前回退。
   与已下线的 push2 clist 不同，push2ex 当前可用且返回 CORS *。 */
const LIMITUP_API = 'https://push2ex.eastmoney.com/getTopicZTPool';
const LIMITUP_UT = '7eea3edcaed734bea9cbfc24409ed989';
const LIMITUP_TTL = 90 * 1000;
const LIMITUP_FALLBACK_DAYS = 7;

/* 纯函数：本地日期 → YYYYMMDD，支持按天回退（避开时区依赖） */
function limitUpDateStr(offset = 0, base = new Date()) {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() - Math.max(0, Math.round(Number(offset) || 0)));
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/* 纯函数：涨停池行 → 榜单 stock 对象；保留 ST（ST 也有涨停），只校验代码与现价 */
function normalizeLimitUpRow(r) {
  const code = String((r && r.c) || '').replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(code)) return null;
  const name = stripTags(String((r && r.n) || ''));
  const priceRaw = num(r && r.p);
  if (!name || !Number.isFinite(priceRaw) || priceRaw <= 0) return null;
  const boards = clamp(Math.round(num(r && r.lbc) || 1), 1, 99);
  const days = clamp(Math.round(num(r && r.zttj && r.zttj.days) || boards), boards, 99);
  const ct = clamp(Math.round(num(r && r.zttj && r.zttj.ct) || boards), 1, 99);
  const pattern = `${days}天${ct}板`;
  const prefix = aSharePrefix(code);
  return {
    market: 'A',
    code,
    name,
    kind: 'stock',
    quoteKey: prefix + code,
    klineCode: prefix + code,
    rawCode: code,
    price: priceRaw / 1000, /* 涨停池 p 为价格 ×1000：9350 → 9.35 元（已与腾讯行情核对） */
    changePct: num(r && r.zdp),
    amount: num(r && r.amount),
    sealFund: num(r && r.fund),
    boards,
    pattern,
    codeLabel: `${code} · ${pattern}`,
    sealTime: String((r && r.fbt) || '').padStart(6, '0'),
    industry: String((r && r.hybk) || ''),
  };
}

/* 纯函数：连板数优先、封单额次之，与接口自带排序解耦 */
function rankLimitUpRows(rows, size = HOTLIST_SIZE) {
  const n = clamp(Math.round(Number(size) || HOTLIST_SIZE), 5, 30);
  return (Array.isArray(rows) ? rows : [])
    .filter(Boolean)
    .sort((a, b) => (b.boards || 0) - (a.boards || 0) || (b.sealFund || 0) - (a.sealFund || 0))
    .slice(0, n);
}

async function fetchLimitUpPool(dateStr) {
  const params = new URLSearchParams({
    ut: LIMITUP_UT,
    dpt: 'wz.ztzt',
    Pageindex: '0',
    pagesize: '100',
    sort: 'lbc:desc',
    date: dateStr,
  });
  const data = await fetchJSON(`${LIMITUP_API}?${params}`);
  if (!data || data.rc !== 0 || !data.data || !Array.isArray(data.data.pool)) return [];
  return data.data.pool;
}

/* ---------------- 涨停池备援（同花顺 dataapi） ----------------
   与东财 push2ex 同口径：date=YYYYMMDD、按封单额降序。
   字段更细（涨停原因、封板成功率、开板次数），但该接口对突发连续请求敏感
   —— 连打 5+ 次后会返回空 body 且丢失 CORS 头，需静默 20 秒左右恢复，
   因此只作为东财完全失败后的第二层，不参与常规刷新。 */
const THS_LIMITUP_API = 'https://data.10jqka.com.cn/dataapi/limit_up/limit_up_pool';
const THS_LIMITUP_FIELDS = '199112,10,9001,330323,330324,330325,9002,330329,133971,133970,1968584,3475914,9003,9004';

/* 纯函数：同花顺「N天M板 / 首板 / N板」→ 天数与板数；无法解析按 1 天 1 板 */
function thsBoardCount(text) {
  const s = String(text || '');
  const full = s.match(/(\d+)\s*天\s*(\d+)\s*板/);
  if (full) return { days: clamp(Number(full[1]), 1, 99), boards: clamp(Number(full[2]), 1, 99) };
  const only = s.match(/(\d+)\s*板/);
  if (only) return { days: clamp(Number(only[1]), 1, 99), boards: clamp(Number(only[1]), 1, 99) };
  return { days: 1, boards: 1 };
}

/* 纯函数：首次封板时间（unix 秒）→ 本地 HHMMSS，与东财 fbt 字段同格式 */
function thsSealTime(ts) {
  const n = num(ts);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/* 纯函数：同花顺涨停池行 → 榜单 stock 对象。
   与东财的差异：latest 已是元（不再 ÷1000）、封单额在 order_amount、
   板数只有 high_days 文案、涨停原因在 reason_type。 */
function normalizeThsLimitUpRow(r) {
  const code = String((r && r.code) || '').replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(code)) return null;
  const name = stripTags(String((r && r.name) || ''));
  const price = num(r && r.latest);
  if (!name || !Number.isFinite(price) || price <= 0) return null;
  const { days, boards } = thsBoardCount(r && r.high_days);
  const pattern = `${days}天${boards}板`;
  const prefix = aSharePrefix(code);
  return {
    market: 'A',
    code,
    name,
    kind: 'stock',
    quoteKey: prefix + code,
    klineCode: prefix + code,
    rawCode: code,
    price,
    changePct: num(r && r.change_rate),
    sealFund: num(r && r.order_amount),
    boards,
    pattern,
    codeLabel: `${code} · ${pattern}`,
    sealTime: thsSealTime(r && r.first_limit_up_time),
    industry: String((r && r.reason_type) || ''),
    limitType: String((r && r.limit_up_type) || ''),
  };
}

async function fetchThsLimitUpPool(dateStr) {
  const params = new URLSearchParams({
    page: '1',
    limit: '100',
    field: THS_LIMITUP_FIELDS,
    filter: 'HS,GEM2STAR',
    order_field: '330324', /* 封单额降序，与东财 lbc:desc 排序口径对齐后统一本地重排 */
    order_type: '0',
    date: dateStr,
  });
  const data = await fetchJSON(`${THS_LIMITUP_API}?${params}`, { timeout: 12000 });
  if (!data || data.status_code !== 0 || !data.data || !Array.isArray(data.data.info)) return [];
  return data.data.info;
}

/* 单层来源：按天向前回退，取到非空即返回；全部落空返回 null */
async function tryLimitUpSource(label, fetcher, normalizer) {
  let lastErr = null;
  for (let i = 0; i < LIMITUP_FALLBACK_DAYS; i++) {
    const date = limitUpDateStr(i);
    try {
      const pool = await fetcher(date);
      const list = (pool || []).map(normalizer).filter(Boolean);
      if (list.length) return { list, date, source: label };
    } catch (e) {
      lastErr = e;
    }
  }
  if (lastErr) throw lastErr;
  return null;
}

/* 涨停池两级降级：东财 push2ex → 同花顺 dataapi；返回实际来源供 UI 标注 */
async function fetchLimitUpWithFallback() {
  try {
    const em = await tryLimitUpSource('东方财富涨停池', fetchLimitUpPool, normalizeLimitUpRow);
    if (em) return em;
  } catch (e) {
    /* 东财整层不可用（接口异常/持续空池），继续降级同花顺 */
  }
  try {
    const ths = await tryLimitUpSource('同花顺涨停池', fetchThsLimitUpPool, normalizeThsLimitUpRow);
    if (ths) return ths;
  } catch (e) {
    /* 同花顺同样不可用，落到空列表由 UI 显示占位 */
  }
  return { list: [], date: limitUpDateStr(0), source: '' };
}

function getLimitUpBoard(size = HOTLIST_SIZE, force = false) {
  const n = clamp(Math.round(Number(size) || HOTLIST_SIZE), 5, 30);
  return cached(`limitup:board:${n}`, LIMITUP_TTL, async () => {
    const result = await fetchLimitUpWithFallback();
    if (result.source) rememberBoardSource('limit', result.source, 'pool');
    return { list: rankLimitUpRows(result.list, n), date: result.date, source: result.source };
  }, force);
}

/* ---------------- 人气榜（同花顺小时热榜 → 东财股吧人气榜） ----------------
   同花顺热榜自带名称、涨跌幅、人气值与概念标签，但无现价；
   东财股吧人气榜只有代码与排名变化，名称/现价需行情补全。
   两者均回显请求 Origin（含 null），本地 file:// 可直接请求。 */
const POPULARITY_API =
  'https://dq.10jqka.com.cn/fuyao/hot_list_data/out/hot_list/v1/stock?stock_type=a&type=hour&list_type=normal';
const EM_POPULARITY_API = 'https://emappdata.eastmoney.com/stockrank/getAllCurrentList';
const EM_POPULARITY_GLOBAL_ID = '786e4c21-70dc-435a-93bb-38';
const POPULARITY_TTL = 90 * 1000;

/* 纯函数：同花顺热榜行 → 统一榜单对象；price 由行情批量补全。
   rate 为热度值，rise_and_fall 为涨跌幅（百分数），tag.popularity_tag 为「连板 / 持续上榜」。 */
function normalizePopularityRow(r) {
  const code = String((r && r.code) || '').replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(code)) return null;
  const name = stripTags(String((r && r.name) || ''));
  if (!name) return null;
  const tag = stripTags(String((r && r.tag && r.tag.popularity_tag) || ''));
  const prefix = aSharePrefix(code);
  return {
    market: 'A',
    code,
    name,
    kind: 'stock',
    quoteKey: prefix + code,
    klineCode: prefix + code,
    rawCode: code,
    price: NaN,
    changePct: num(r && r.rise_and_fall),
    popularity: num(r && r.rate),
    rankChg: num(r && r.hot_rank_chg),
    tag,
    codeLabel: tag ? `${code} · ${tag}` : code,
  };
}

/* 纯函数：东财人气榜行（sc/rk/hisRc）→ 统一对象；名称与现价由行情补全。
   hisRc 为较上次的排名变化，正数表示名次上升。 */
function normalizeEmPopularityRow(r, fallbackRank = 0) {
  const sc = String((r && r.sc) || '');
  const code = sc.replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(code)) return null;
  const prefix = aSharePrefix(code);
  const rank = num(r && r.rk);
  return {
    market: 'A',
    code,
    name: '',
    kind: 'stock',
    quoteKey: prefix + code,
    klineCode: prefix + code,
    rawCode: code,
    price: NaN,
    changePct: NaN,
    popularity: null,
    rank: Number.isFinite(rank) ? rank : fallbackRank,
    rankChg: num(r && r.hisRc),
    tag: '',
    codeLabel: code,
  };
}

/* 行情补全：同花顺不返回现价，东财备援不返回名称与涨跌幅，统一走批量行情 */
async function attachPopularityQuotes(rows) {
  const list = (rows || []).filter(Boolean);
  if (!list.length) return list;
  try {
    const map = await getQuoteBatch(list.map((r) => r.quoteKey));
    list.forEach((r) => {
      const q = map.get(r.quoteKey);
      if (!q) return;
      if (!r.name) r.name = q.name || r.code;
      if (Number.isFinite(q.price)) r.price = q.price;
      if (!Number.isFinite(r.changePct) && Number.isFinite(q.changePct)) r.changePct = q.changePct;
      if (Number.isFinite(q.amount)) r.amount = q.amount;
    });
  } catch (e) {
    /* 行情失败保留榜单自带字段，现价显示 —，不影响榜单本身 */
  }
  return list;
}

async function fetchThsPopularity(size) {
  const data = await fetchJSON(POPULARITY_API, { timeout: 12000 });
  const raw = data && data.data && Array.isArray(data.data.stock_list) ? data.data.stock_list : [];
  if (!raw.length) throw new Error('同花顺热榜返回空');
  const rows = raw.map(normalizePopularityRow).filter(Boolean).slice(0, size);
  if (!rows.length) throw new Error('同花顺热榜解析为空');
  return { rows, source: '同花顺热榜' };
}

async function fetchEmPopularity(size) {
  const data = await fetchJSON(EM_POPULARITY_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      appId: 'appId01',
      globalId: EM_POPULARITY_GLOBAL_ID,
      marketType: '',
      pageNo: 1,
      pageSize: Math.max(size, 10),
    }),
    timeout: 12000,
  });
  const raw = data && Array.isArray(data.data) ? data.data : [];
  if (!raw.length) throw new Error('东财人气榜返回空');
  const rows = raw
    .map((r, i) => normalizeEmPopularityRow(r, i + 1))
    .filter(Boolean)
    .slice(0, size);
  if (!rows.length) throw new Error('东财人气榜解析为空');
  return { rows, source: '东方财富股吧人气榜' };
}

/* 首页人气榜：主源同花顺，失败降级东财股吧；返回实际来源供 UI 标注 */
function getPopularityBoard(size = HOTLIST_SIZE, force = false) {
  const n = clamp(Math.round(Number(size) || HOTLIST_SIZE), 5, 30);
  return cached(`popularity:board:${n}`, POPULARITY_TTL, async () => {
    let result;
    try {
      result = await fetchThsPopularity(n);
    } catch (thsErr) {
      result = await fetchEmPopularity(n);
    }
    const list = await attachPopularityQuotes(result.rows);
    if (!list.length) throw new Error('人气榜数据为空');
    rememberBoardSource('popularity', result.source, 'rank');
    return { list, source: result.source };
  }, force);
}
