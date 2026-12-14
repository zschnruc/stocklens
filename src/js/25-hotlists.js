/* ============================================================
   Home board lists — 成交热门榜 / 今日涨幅榜 / 涨停板
   前两榜走东方财富行情排行榜（失败降级新浪排行榜）；涨停板走东方财富涨停池（push2ex），
   非交易日向前回退最多 7 天并标注实际数据日期。失败/空数据独立降级。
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

/* 单请求失败不中断回退；返回实际取到数据的日期，供 UI 标注 */
async function fetchLimitUpWithFallback() {
  let lastErr = null;
  for (let i = 0; i < LIMITUP_FALLBACK_DAYS; i++) {
    const date = limitUpDateStr(i);
    try {
      const pool = await fetchLimitUpPool(date);
      const list = pool.map(normalizeLimitUpRow).filter(Boolean);
      if (list.length) return { list, date };
    } catch (e) {
      lastErr = e;
    }
  }
  if (lastErr) throw lastErr;
  return { list: [], date: limitUpDateStr(0) };
}

function getLimitUpBoard(size = HOTLIST_SIZE, force = false) {
  const n = clamp(Math.round(Number(size) || HOTLIST_SIZE), 5, 30);
  return cached(`limitup:board:${n}`, LIMITUP_TTL, async () => {
    const result = await fetchLimitUpWithFallback();
    return { list: rankLimitUpRows(result.list, n), date: result.date };
  }, force);
}
