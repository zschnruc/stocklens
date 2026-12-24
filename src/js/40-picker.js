/* ============================================================
   选股台（Picker）— 条件解析 + 全市场行情筛选 + 日线级条件
   一句话条件 → 结构化过滤器 → 新浪全市场分页（越界即停）
   → 腾讯批量补量比 → 需要的再逐只拉日线判「创 N 日新高 / 均线多头」
   ============================================================ */
'use strict';

const PICKER_PAGE_SIZE = 100;
/* 新浪单页上限 100：有条件下界时最多翻 30 页（3000 只），
   没有任何可早停的下界（例如只写「量比>3」）时收敛到 15 页，避免无谓轰炸 */
const PICKER_MAX_PAGES = 30;
const PICKER_CAPPED_PAGES = 15;
/* 需要历史数据的候选上限：再多就分批太慢，先按量比降序取前 N 只 */
const PICKER_HISTORY_LIMIT = 200;
const PICKER_HISTORY_CONCURRENCY = 6;

/* 只有这三个字段能当新浪排序键，才能「翻到边界就停」 */
const PICKER_SINA_SORT = { changePct: 'changepercent', turnover: 'turnoverratio', amount: 'amount' };

/* 比较符：长写法在前，避免「大于等于」被「大于」先吃掉 */
const PICKER_OP_PATTERN =
  '(>=|≥|=>|大于等于|大于|高于|超过|至少|不低于|<=|≤|=<|小于等于|小于|低于|不超过|至多|不高于|>|<)';

/* 数值条件字段。顺序即匹配优先级：「流通市值」必须先于「市值」，
   「涨跌幅」必须先于「涨幅」，否则会被短别名截胡。 */
const PICKER_FIELDS = [
  { key: 'floatCap', alias: '流通市值|流通盘', unit: '亿', scale: { 亿: 1, 万: 0.01 } },
  { key: 'marketCap', alias: '总市值|市值', unit: '亿', scale: { 亿: 1, 万: 0.01 } },
  { key: 'amount', alias: '成交额|成交金额', unit: '元', scale: { 亿: 1e8, 万: 1e4, 元: 1 } },
  { key: 'turnover', alias: '换手率|换手', unit: '%', scale: { '%': 1 } },
  { key: 'volumeRatio', alias: '量比', unit: '', scale: { '': 1 } },
  { key: 'changePct', alias: '涨跌幅|涨幅', unit: '%', scale: { '%': 1 } },
  { key: 'pe', alias: '市盈率|PE', unit: '倍', scale: { 倍: 1, '': 1 } },
  { key: 'price', alias: '股价|现价|价格', unit: '元', scale: { 元: 1 } },
];

const PICKER_FIELD_LABELS = {
  floatCap: '流通市值',
  marketCap: '总市值',
  amount: '成交额',
  turnover: '换手率',
  volumeRatio: '量比',
  changePct: '涨幅',
  pe: '市盈率',
  price: '股价',
};

/* 字段取值：所有比较都在同一套单位下做（金额元、市值亿、比率 %、价格元） */
const PICKER_VALUE = {
  floatCap: (r) => r.floatCap,
  marketCap: (r) => r.marketCap,
  amount: (r) => r.amount,
  turnover: (r) => r.turnover,
  volumeRatio: (r) => r.volumeRatio,
  changePct: (r) => r.changePct,
  pe: (r) => r.pe,
  price: (r) => r.price,
};

function pickerOp(raw) {
  const s = String(raw || '').trim();
  if (/^(>=|≥|=>|大于等于|至少|不低于)$/.test(s)) return 'gte';
  if (/^(<=|≤|=<|小于等于|至多|不高于)$/.test(s)) return 'lte';
  if (/^(>|大于|高于|超过)$/.test(s)) return 'gt';
  if (/^(<|小于|低于|不超过)$/.test(s)) return 'lt';
  return 'gte';
}

function pickerOpLabel(op) {
  return { gte: '≥', lte: '≤', gt: '>', lt: '<' }[op] || '≥';
}

function pickerFilterLabel(f) {
  const unit = f.key === 'amount' ? '亿' : f.unit || '';
  const value = f.key === 'amount' ? f.value / 1e8 : f.value;
  const num = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${PICKER_FIELD_LABELS[f.key] || f.key} ${pickerOpLabel(f.op)} ${num}${unit}`;
}

/* ------------------------------------------------------------
   条件解析：把「量比>3,非北交所,非ST,突破10日平台,涨幅大于3」
   拆成 filters / flags / history 三部分，未识别的片段原样报出。
   ------------------------------------------------------------ */
function parsePickerQuery(text) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  const filters = [];
  const flags = { noSt: true, noBse: true, noStar: false, noChiNext: false, mainOnly: false, allowSt: false, allowBse: false };
  const history = { newHighDays: null, maBull: false, bottomTurn: false };
  const unknown = [];
  if (!source) {
    return { source, filters, flags, history, unknown, empty: true };
  }
  let work = source;
  const blank = (m) => ' '.repeat(m.length);

  /* 数值条件 */
  PICKER_FIELDS.forEach((field) => {
    const re = new RegExp('(?:' + field.alias + ')\\s*' + PICKER_OP_PATTERN + '\\s*(\\d+(?:\\.\\d+)?)\\s*(亿|万|元|倍|%)?', 'gi');
    work = work.replace(re, (m, opRaw, valRaw, unitRaw) => {
      const unit = unitRaw || field.unit;
      const scale = Object.prototype.hasOwnProperty.call(field.scale, unit) ? field.scale[unit] : 1;
      filters.push({ key: field.key, op: pickerOp(opRaw), value: Number(valRaw) * scale, unit, raw: m.trim() });
      return blank(m);
    });
  });

  /* 排除类开关 */
  const NEG = '(?:非|排除|剔除|不要|去掉|不含|不看)';
  const flagRules = [
    ['noStar', new RegExp(NEG + '\\s*(?:科创板|科创|688)', 'gi')],
    ['noChiNext', new RegExp(NEG + '\\s*(?:创业板|创业|300)', 'gi')],
    ['noBse', new RegExp(NEG + '\\s*(?:北交所|北证|bj)', 'gi')],
    ['noSt', new RegExp(NEG + '\\s*\\*?ST', 'gi')],
    ['mainOnly', /(?:只看|只要|仅看|仅选|只选)\s*(?:沪深)?主板/g],
    ['allowSt', /(?:包含|保留|允许)\s*\*?ST/gi],
    ['allowBse', /(?:包含|保留|允许)\s*(?:北交所|北证)/g],
  ];
  flagRules.forEach(([key, re]) => {
    work = work.replace(re, (m) => {
      flags[key] = true;
      return blank(m);
    });
  });
  /* 「包含 ST」优先于默认剔除 */
  if (flags.allowSt) flags.noSt = false;
  if (flags.allowBse) flags.noBse = false;

  /* 历史条件：突破/创 N 日新高（「平台」按用户口径等同创新高） */
  work = work.replace(/(?:突破|创|站上)?\s*(\d{1,3})\s*日\s*(?:平台|新高)/g, (m, days) => {
    const n = Math.max(2, Math.min(250, Number(days) || 10));
    history.newHighDays = Math.max(history.newHighDays || 0, n);
    return blank(m);
  });
  work = work.replace(/(?:突破|创)\s*(?:平台|新高)/g, (m) => {
    history.newHighDays = history.newHighDays || 10;
    return blank(m);
  });
  work = work.replace(/(?:均线多头|多头排列|站上\s*MA\s*20|站上\s*20\s*日线|站上20日线)/gi, (m) => {
    history.maBull = true;
    return blank(m);
  });
  /* 底部转强：与个股技术面评分同一判定（bottomTurnSignal，23-technical.js） */
  work = work.replace(/(?:底部转强|底部启动|底部回升)/g, (m) => {
    history.bottomTurn = true;
    return blank(m);
  });

  work
    .split(/\s+/)
    .map((s) => s.replace(/^[,，;；、]+|[,，;；、]+$/g, '').trim())
    .filter(Boolean)
    .forEach((s) => unknown.push(s));

  return { source, filters, flags, history, unknown, empty: false };
}

/* 计划：解析结果 → 需要哪些数据阶段 */
function buildPickerPlan(parsed) {
  const filters = parsed.filters || [];
  const needsRatio = filters.some((f) => f.key === 'volumeRatio');
  const needsHistory = !!(parsed.history.newHighDays || parsed.history.maBull || parsed.history.bottomTurn);
  const sortKey = pickerSortKey(filters);
  return {
    source: parsed.source,
    filters,
    flags: parsed.flags,
    history: parsed.history,
    unknown: parsed.unknown,
    needsRatio,
    needsHistory,
    sortKey,
    bound: pickerLowerBound(filters, sortKey),
    empty: !parsed.source,
  };
}

/* 排序键：优先能早停的下界条件，其次涨幅（新浪默认支持且最常用） */
function pickerSortKey(filters) {
  const order = ['changePct', 'turnover', 'amount'];
  for (const key of order) {
    if ((filters || []).some((f) => f.key === key && (f.op === 'gte' || f.op === 'gt'))) return key;
  }
  return 'changePct';
}

/* 降序取数时，排序字段的下界即早停阈值；没有下界则不早停 */
function pickerLowerBound(filters, sortKey) {
  const hit = (filters || []).find((f) => f.key === sortKey && (f.op === 'gte' || f.op === 'gt'));
  return hit ? hit.value : null;
}

function pickerFieldValue(row, key) {
  const fn = PICKER_VALUE[key];
  if (!fn || !row) return null;
  const v = fn(row);
  return Number.isFinite(v) ? v : null;
}

function pickerCompare(value, filter) {
  if (!Number.isFinite(value)) return false;
  switch (filter.op) {
    case 'gte':
      return value >= filter.value;
    case 'lte':
      return value <= filter.value;
    case 'gt':
      return value > filter.value;
    case 'lt':
      return value < filter.value;
    default:
      return value >= filter.value;
  }
}

function pickerIsSt(name) {
  return /ST/i.test(String(name || ''));
}

function pickerIsBse(code) {
  return /^(92|43|83|87|88)/.test(String(code || ''));
}

function pickerIsStar(code) {
  return /^(688|689)/.test(String(code || ''));
}

function pickerIsChiNext(code) {
  return /^(300|301)/.test(String(code || ''));
}

function pickerIsMain(code) {
  return /^(60[0135]|00[0123])/.test(String(code || ''));
}

/* 第一阶段：只用行情字段（量比还没补，遇到量比条件跳过） */
function pickerPassBase(row, plan) {
  if (!row) return false;
  const code = String(row.code || '');
  if (!/^\d{6}$/.test(code)) return false;
  const flags = plan.flags || {};
  if (flags.noSt && pickerIsSt(row.name)) return false;
  if (flags.noBse && pickerIsBse(code)) return false;
  if (flags.noStar && pickerIsStar(code)) return false;
  if (flags.noChiNext && pickerIsChiNext(code)) return false;
  if (flags.mainOnly && !pickerIsMain(code)) return false;
  for (const f of plan.filters || []) {
    if (f.key === 'volumeRatio') continue;
    if (!pickerCompare(pickerFieldValue(row, f.key), f)) return false;
  }
  return true;
}

/* 第二阶段：量比补齐后再过一遍量比条件 */
function pickerPassRatio(row, plan) {
  for (const f of plan.filters || []) {
    if (f.key !== 'volumeRatio') continue;
    if (!pickerCompare(pickerFieldValue(row, f.key), f)) return false;
  }
  return true;
}

/* ------------------------------------------------------------
   日线条件：创 N 日新高（收盘价 > 前 N 日最高价）、均线多头
   纯函数，points 为 [{date, open, high, low, close, volume}]
   ------------------------------------------------------------ */
function pickerHistoryCheck(points, newHighDays, maBull, bottomTurn) {
  const list = (points || []).filter((p) => p && Number.isFinite(num(p.close)) && num(p.close) > 0);
  const need = Math.max(newHighDays ? newHighDays + 1 : 0, maBull ? 21 : 0, bottomTurn ? 61 : 0);
  if (list.length < need) return { ok: false, reason: '历史不足', newHigh: null, maBull: null, prevHigh: null, bottomTurn: null };
  const closes = list.map((p) => num(p.close));
  const highs = list.map((p) => (Number.isFinite(num(p.high)) ? num(p.high) : num(p.close)));
  const last = closes.length - 1;
  const out = { ok: true, reason: '', newHigh: null, maBull: null, prevHigh: null, bottomTurn: null };
  if (newHighDays) {
    /* 前 N 日不含当日，避免「今天涨了所以当然新高」的自我证明 */
    const prevHigh = Math.max.apply(null, highs.slice(last - newHighDays, last));
    out.prevHigh = prevHigh;
    out.newHigh = closes[last] > prevHigh;
    if (!out.newHigh) out.ok = false;
  }
  if (maBull) {
    const ma = (n) => closes.slice(-n).reduce((a, b) => a + b, 0) / n;
    const m5 = ma(5);
    const m10 = ma(10);
    const m20 = ma(20);
    out.maBull = m5 > m10 && m10 > m20 && closes[last] > m5;
    if (!out.maBull) out.ok = false;
  }
  if (bottomTurn) {
    /* 与个股评分共用判定：低位 + 站上 MA20 + MA5 > MA10 + 20 日涨幅 0~25% + 乖离 ≤ 12% + 效率 ≥ 0.4 */
    out.bottomTurn = bottomTurnSignal(list).hit;
    if (!out.bottomTurn) out.ok = false;
  }
  return out;
}

/* ------------------------------------------------------------
   取数：新浪全市场分页（GBK），按排序字段降序
   ------------------------------------------------------------ */
function sinaMarketRow(r) {
  if (!r) return null;
  const code = String(r.code || '');
  if (!/^\d{6}$/.test(code)) return null;
  const price = num(r.trade);
  if (!Number.isFinite(price) || price <= 0) return null;
  const nmc = num(r.nmc);
  const mktcap = num(r.mktcap);
  return {
    symbol: String(r.symbol || ''),
    code,
    name: String(r.name || code),
    price,
    changePct: num(r.changepercent, 0),
    turnover: num(r.turnoverratio),
    amount: num(r.amount, 0),
    /* 新浪 nmc / mktcap 单位是万元，换算成亿元便于展示与条件比较 */
    floatCap: Number.isFinite(nmc) && nmc > 0 ? nmc / 1e4 : null,
    marketCap: Number.isFinite(mktcap) && mktcap > 0 ? mktcap / 1e4 : null,
    pe: num(r.per),
    volumeRatio: null,
    newHigh: null,
    maBull: null,
    bottomTurn: null,
    prevHigh: null,
  };
}

async function fetchSinaMarketPage(page, sortField) {
  const params = new URLSearchParams({
    page: String(page),
    num: String(PICKER_PAGE_SIZE),
    sort: sortField || 'changepercent',
    asc: '0',
    node: 'hs_a',
  });
  /* 破 CDN 缓存：命中缓存的响应不带 CORS 头会被浏览器拦掉（v3.0.1 教训） */
  params.set('_t', `${Date.now()}${Math.random().toString(36).slice(2, 8)}`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${SINA_RANK}?${params}`, {
      signal: ctrl.signal,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) throw new Error(`榜单 HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    let text;
    try {
      text = new TextDecoder('gbk').decode(buf);
    } catch (e) {
      text = new TextDecoder('utf-8').decode(buf);
    }
    const arr = JSON.parse(text);
    if (!Array.isArray(arr)) return [];
    return arr.map(sinaMarketRow).filter(Boolean);
  } finally {
    clearTimeout(timer);
  }
}

function pickerSortRows(rows, plan) {
  const list = (rows || []).slice();
  const useRatio = plan && plan.needsRatio;
  list.sort((a, b) => {
    if (useRatio) {
      const av = Number.isFinite(a.volumeRatio) ? a.volumeRatio : -1;
      const bv = Number.isFinite(b.volumeRatio) ? b.volumeRatio : -1;
      if (bv !== av) return bv - av;
    }
    return (b.changePct || 0) - (a.changePct || 0);
  });
  return list;
}

/* ------------------------------------------------------------
   主管线：扫描 → 量比 → 日线 → 排序
   opts.onProgress({phase, scanned, hits, done, total, pages})
   opts.shouldStop() 返回 true 时中断并返回已有结果
   ------------------------------------------------------------ */
async function runPicker(plan, opts = {}) {
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
  const shouldStop = typeof opts.shouldStop === 'function' ? opts.shouldStop : () => false;
  const rows = [];
  let scanned = 0;
  let pages = 0;
  let stopped = false;
  let truncated = false;
  const sortField = PICKER_SINA_SORT[plan.sortKey] || 'changepercent';
  const bound = Number.isFinite(plan.bound) ? plan.bound : null;

  const pageCap = bound !== null ? PICKER_MAX_PAGES : PICKER_CAPPED_PAGES;
  for (let page = 1; page <= pageCap; page++) {
    if (shouldStop()) {
      stopped = true;
      break;
    }
    const list = await fetchSinaMarketPage(page, sortField);
    if (!list.length) break;
    pages = page;
    for (const row of list) {
      scanned += 1;
      if (pickerPassBase(row, plan)) rows.push(row);
    }
    onProgress({ phase: 'scan', scanned, hits: rows.length, pages });
    /* 降序取数：本页最后一条已经跌破下界，后面不可能再有满足的 */
    if (bound !== null) {
      const lastVal = pickerFieldValue(list[list.length - 1], plan.sortKey);
      if (Number.isFinite(lastVal) && lastVal < bound) break;
    }
    if (list.length < PICKER_PAGE_SIZE) break;
  }

  if (!stopped && plan.needsRatio && rows.length) {
    onProgress({ phase: 'ratio', scanned, hits: rows.length, pages });
    /* 一次 300 只：内部再按 60 一批并发，避免几百个请求同时打出去被限流 */
    const quotes = new Map();
    for (let i = 0; i < rows.length; i += 300) {
      const slice = rows.slice(i, i + 300);
      const part = await getQuoteBatch(slice.map((r) => r.symbol).filter(Boolean));
      part.forEach((v, k) => quotes.set(k, v));
    }
    const kept = [];
    for (const row of rows) {
      const q = quotes.get(row.symbol);
      row.volumeRatio = q && Number.isFinite(q.volumeRatio) ? q.volumeRatio : null;
      if (pickerPassRatio(row, plan)) kept.push(row);
    }
    rows.length = 0;
    Array.prototype.push.apply(rows, kept);
  }

  if (!stopped && plan.needsHistory && rows.length) {
    const ordered = pickerSortRows(rows, plan);
    const targets = ordered.slice(0, PICKER_HISTORY_LIMIT);
    truncated = ordered.length > PICKER_HISTORY_LIMIT;
    const kept = [];
    let done = 0;
    for (let i = 0; i < targets.length; i += PICKER_HISTORY_CONCURRENCY) {
      if (shouldStop()) {
        stopped = true;
        break;
      }
      const slice = targets.slice(i, i + PICKER_HISTORY_CONCURRENCY);
      const results = await Promise.all(
        slice.map(async (row) => {
          try {
            const stock = normalizeStock({
              market: 'A',
              code: row.code,
              name: row.name,
              quoteKey: row.symbol,
              klineCode: row.symbol,
              rawCode: row.code,
            });
            const k = await getKline(stock, null, 'day');
            const chk = pickerHistoryCheck(k.points, plan.history.newHighDays, plan.history.maBull, plan.history.bottomTurn);
            row.newHigh = chk.newHigh;
            row.maBull = chk.maBull;
            row.bottomTurn = chk.bottomTurn;
            row.prevHigh = chk.prevHigh;
            return chk.ok ? row : null;
          } catch (e) {
            return null;
          }
        })
      );
      results.forEach((r) => {
        if (r) kept.push(r);
      });
      done += slice.length;
      onProgress({ phase: 'history', scanned, hits: kept.length, done, total: targets.length, pages });
    }
    rows.length = 0;
    Array.prototype.push.apply(rows, kept);
  }

  return {
    rows: pickerSortRows(rows, plan),
    scanned,
    pages,
    stopped,
    truncated,
    /* 没有早停下界时按页数收敛，明说只看了涨幅/换手/成交额靠前的这批 */
    scanCapped: bound === null && pages >= pageCap,
    ranAt: Date.now(),
  };
}

/* 示例条件：点一下就填进输入框 */
const PICKER_PRESETS = [
  {
    label: '放量突破',
    query: '量比>3, 涨幅>3, 突破10日平台, 非北交所, 非ST',
  },
  {
    label: '小盘活跃',
    query: '涨幅>3, 量比>2, 换手率>5, 流通市值<100亿, 非ST',
  },
  {
    label: '温和放量',
    query: '量比>1.5, 涨幅>2, 成交额>3亿, 均线多头, 非ST',
  },
  {
    label: '低价启动',
    query: '价格<20, 涨幅>2, 换手率>3, 底部转强, 非ST',
  },
];
