/* ============================================================
   Home board lists — 成交热门榜 / 今日涨幅榜
   每个榜单仅 1 个新浪排行榜请求；现价与涨跌幅随榜单一起返回，
   无需额外行情请求。失败/空数据独立降级，不阻塞另一榜单。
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

/* 通用榜单拉取：sort 为新浪榜单排序字段；现价/涨跌幅随榜单返回 */
function fetchRankBoard(kind, sort, size = HOTLIST_SIZE, force = false) {
  const n = clamp(Math.round(Number(size) || HOTLIST_SIZE), 5, 30);
  return cached(`hotlist:${kind}:${n}`, HOTLIST_TTL, async () => {
    const rows = await fetchSinaRank('hs_a', sort, n);
    return rows
      .map((r) => normalizeHotlistRow(sinaRankToEm(r)))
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
