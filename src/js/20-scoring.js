/* ============================================================
   Scoring engine — explainable, missing data never invented
   ============================================================ */
'use strict';

/* v2.13：每个维度带 plain（一句话白话）/ detail（怎么算）/ terms（对应指标，查 METRIC_GLOSS）
   渲染层直接用，个股 / ETF / 加密三套维度共用同一套「说明」组件，文案集中维护。 */
const DIM_META = [
  {
    key: 'reports', name: '研报与机构评级', short: '研报', weight: 26, icon: 'book',
    plain: '券商给这只股票的评级和目标价，用来看机构是变乐观还是变谨慎。',
    detail: '统计近 90 天研报的目标价相对现价的空间、买入/增持占比、评级上调与下调家数，以及今年/明年的预期 EPS。覆盖机构越多，信号越可靠。',
    terms: ['targetPrice', 'rating', 'ratingRevision', 'consensusEps'],
  },
  {
    key: 'financial', name: '盈利与成长', short: '盈利', weight: 22, icon: 'trendUp',
    plain: '公司赚不赚钱、是不是越赚越多、利润里有多少变成了真现金。',
    detail: '营收与净利同比、ROE、净现比、应收存货增速、Altman Z\'\'（仅非金融）按权重合成；银行、保险不计算 Z\'\'，权重自动归一化。',
    terms: ['revYoY', 'profitYoY', 'roe', 'cashRatio', 'assetQuality', 'altmanZ'],
  },
  {
    key: 'technical', name: '技术面趋势', short: '技术', weight: 20, icon: 'activity',
    plain: '不只看涨了多少，更看走得顺不顺：趋势方向明不明确、是不是单边走出来的、有没有涨过头。',
    detail: '四个子项合成：趋势方向 35%（均线排列五档 + 相对 MA60 位置；现价偏离 MA20 超过 15% 时方向分按偏离打折）、走势效率 25%（近 20 日净涨跌 ÷ 每日涨跌绝对值之和）、适度动量 20%（20/60 日涨幅分段饱和，涨过头不再加分并回落）、过热检查 20%（乖离率 + RSI6，与技术研判的超买口径一致）。长期下跌后刚启动的「底部转强」形态（低位站上 MA20、20 日涨幅 ≤ 25%、乖离 ≤ 12%）按启动初期给分，整体封顶 72 分，不高于趋势确认。不含估值与基本面，也不含回撤（回撤归「风险调整收益」维度）。',
    terms: ['bottomTurn', 'efficiencyRatio', 'bias', 'rangeReturn', 'ma', 'rsi'],
  },
  {
    key: 'news', name: '新闻舆情', short: '舆情', weight: 17, icon: 'news',
    plain: '数一数最近新闻里好话多还是坏话多，反映短期市场情绪。',
    detail: '按标题与摘要命中正面/负面关键词计数，再结合条数折算；读不懂反讽、否定与语境，只能当粗略的情绪温度计。',
    terms: ['sentimentKeyword'],
  },
  /* FR-22：风险调整收益独立成维，与技术面动量正交；回撤扣分已从技术面剥离，避免重复计价 */
  {
    key: 'risk', name: '风险调整收益', short: '风险', weight: 15, icon: 'shield',
    plain: '看涨得稳不稳：同样涨 20%，中间上蹿下跳越少、回撤越浅，得分越高。',
    detail: '用近一年日线计算年化波动、下行波动、最大回撤与卡玛比率，再按 30%/30%/40% 合成；与技术面分开计分。',
    terms: ['volatility', 'downside', 'maxDrawdown', 'calmar', 'sharpe'],
  },
];

const SENTIMENT_POS = [
  '增长', '上涨', '大涨', '涨停', '新高', '突破', '增持', '回购', '中标', '签约', '合作', '获批',
  '利好', '超预期', '盈利', '扭亏', '提价', '扩产', '上调', '买入', '推荐', '创新高', '订单',
  '分红', '收购', '落地', '放量', '领先', '强劲', '改善',
];
const SENTIMENT_NEG = [
  '下跌', '大跌', '跌停', '新低', '亏损', '下滑', '减持', '处罚', '立案', '调查', '风险', '暴跌',
  '裁员', '下调', '终止', '退市', '诉讼', '违约', '造假', '爆雷', '警示', '冻结', '承压', '放缓',
  '低于预期', '计提', '商誉', '停牌', '负面', '召回',
];

function band(value, rows, fallback = 50) {
  if (!Number.isFinite(value)) return null;
  for (const [min, score] of rows) {
    if (value >= min) return score;
  }
  return fallback;
}

/* 覆盖度统一口径（FR-18.4）：缺失维度越多，折算系数越低。
   个股 / ETF / 加密共用，保证跨市场标签含义一致；仅覆盖 100% 时视为可比。 */
function coverageFactor(coverage) {
  const c = clamp(Number(coverage) || 0, 0, 100);
  return 0.6 + 0.4 * (c / 100);
}
function coverageMeta(coverage) {
  const c = Math.round(clamp(Number(coverage) || 0, 0, 100));
  return { coverage: c, comparable: c >= 100, factor: coverageFactor(c) };
}

function growthScore(v) {
  return band(v, [
    [50, 100], [30, 94], [20, 86], [10, 76], [5, 68], [0, 56], [-10, 38], [-25, 24],
  ], 12);
}
function roeScore(v) {
  return band(v, [
    [25, 100], [20, 94], [15, 84], [10, 72], [6, 60], [3, 48], [0, 34],
  ], 20);
}
function returnScore(r, scale) {
  if (!Number.isFinite(r)) return null;
  return clamp(50 + (r / scale) * 50, 0, 100);
}

function analyzeSentiment(news) {
  const rows = Array.isArray(news) ? news.filter((n) => n && n.title) : [];
  let pos = 0;
  let neg = 0;
  const details = [];
  rows.forEach((n) => {
    const text = `${n.title || ''} ${n.content || ''}`;
    let p = 0;
    let q = 0;
    SENTIMENT_POS.forEach((w) => {
      if (text.includes(w)) p += 1;
    });
    SENTIMENT_NEG.forEach((w) => {
      if (text.includes(w)) q += 1;
    });
    const cls = p > q ? 'pos' : q > p ? 'neg' : 'neu';
    if (cls === 'pos') pos += 1;
    else if (cls === 'neg') neg += 1;
    details.push({ ...n, senti: cls });
  });
  const total = rows.length;
  const neu = total - pos - neg;
  const score = total ? clamp(50 + ((pos - neg) / total) * 50, 0, 100) : null;
  return { total, pos, neu, neg, score, details };
}

/* FR-18.5/18.6：港美股以 Finnhub 分析师评级替代中文研报打分。
   有目标价（美股 FMP）时恢复三段式「覆盖度 30% + 评级倾向 45% + 目标价 25%」；
   无目标价（港股 / FMP 失败）时退化为「覆盖度 30% + 评级倾向 70%」按剩余权重归一，
   与 A 股研报「有值才计权」的口径保持一致。 */
function scoreFinnhubReports(finnhub, fmpTarget, quote) {
  if (!finnhub || !finnhub.supported || !finnhub.latest) {
    return {
      available: false,
      note: finnhub && finnhub.reason ? `Finnhub 评级不可用：${finnhub.reason}` : '暂无可用的海外分析师评级',
      reasons: [],
    };
  }
  const latest = finnhub.latest;
  const { strongBuy = 0, buy = 0, hold = 0, sell = 0, strongSell = 0, total = 0 } = latest;
  const reasons = [];
  if (!(total > 0)) {
    return { available: false, note: 'Finnhub 评级家数为 0', reasons: [] };
  }
  /* 评级倾向：强买 +1、买入 +0.6、中性 0、卖出 -0.6、强卖 -1，映射到 0–100 */
  const weighted = strongBuy * 1 + buy * 0.6 + hold * 0 - sell * 0.6 - strongSell * 1;
  const rating = clamp(50 + (weighted / total) * 50, 0, 100);
  const bullish = strongBuy + buy;
  const bearish = sell + strongSell;
  reasons.push(
    `Finnhub 近月 ${total} 位分析师：买入/增持 ${bullish} 位、中性 ${hold} 位、减持/卖出 ${bearish} 位；评级倾向 ${Math.round(rating)}。`
  );

  const monthsCoverage = band(finnhub.months, [
    [12, 100], [9, 90], [6, 78], [3, 62], [1, 45],
  ], 35);
  const analystCoverage = band(total, [
    [40, 100], [25, 90], [15, 78], [8, 62], [3, 45], [1, 32],
  ], 30);
  const coverage = Math.round(monthsCoverage * 0.4 + analystCoverage * 0.6);
  reasons.push(`覆盖度：${finnhub.months} 个月评级记录、当月 ${total} 位分析师，覆盖度打分 ${coverage}。`);

  /* FR-18.6：目标价子项（仅美股 FMP） */
  let targetScore = null;
  let targetUpside = null;
  if (fmpTarget && fmpTarget.supported && Number.isFinite(fmpTarget.consensus) && quote && quote.price > 0) {
    targetUpside = (fmpTarget.consensus / quote.price - 1) * 100;
    targetScore = band(targetUpside, [
      [25, 100], [15, 92], [8, 82], [2, 70], [-5, 52], [-15, 34],
    ], 22);
    reasons.push(`FMP 目标价一致预期 ${fmtPrice(fmpTarget.consensus)}，较现价 ${fmtPct(targetUpside)}，目标价打分 ${targetScore}。`);
  } else {
    reasons.push('无可用目标价（港股免费源不覆盖 / FMP 未返回），目标价子项不计入并按剩余权重折算。');
  }

  let score;
  if (targetScore !== null) {
    score = Math.round(coverage * 0.3 + rating * 0.45 + targetScore * 0.25);
  } else {
    score = Math.round(coverage * 0.3 + rating * 0.7);
  }
  const note = `Finnhub 评级 · ${total} 位分析师 · 买入 ${bullish} / 中性 ${hold} / 卖出 ${bearish}${
    targetUpside !== null ? ` · 目标空间 ${fmtPct(targetUpside)}` : ''
  }`;
  return { available: true, score, note, reasons };
}

function scoreReports(data, quote) {
  const { market, reports } = data;
  if (market !== 'A') {
    return scoreFinnhubReports(reports && reports.finnhub, reports && reports.fmpTarget, quote);
  }
  const list = (reports && reports.list) || [];
  if (!list.length) {
    return { available: false, note: '近 6 个月未检索到个股研报', reasons: [] };
  }
  const rated = list.filter((r) => Number.isFinite(r.ratingScore));
  const buys = rated.filter((r) => r.ratingScore >= 0.75).length;
  const neutrals = rated.filter((r) => r.ratingScore > 0.25 && r.ratingScore < 0.75).length;
  const sells = rated.filter((r) => r.ratingScore <= 0.25).length;
  const coverage = band(list.length, [
    [16, 100], [12, 92], [9, 84], [6, 74], [4, 62], [2, 48], [1, 34],
  ], 35);

  let rating = null;
  if (rated.length) {
    const now = Date.now();
    let weighted = 0;
    let weights = 0;
    rated.forEach((r) => {
      const days = daysSince(r.rawDate);
      const w = days !== null && days <= 30 ? 1.5 : 1;
      weighted += r.ratingScore * w;
      weights += w;
    });
    rating = (weighted / weights) * 100;
  }

  const targets = list
    .map((r) => r.target)
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 8);
  let targetScore = null;
  let targetUpside = null;
  if (targets.length && quote && quote.price > 0) {
    const avg = targets.reduce((a, b) => a + b, 0) / targets.length;
    targetUpside = (avg / quote.price - 1) * 100;
    targetScore = band(targetUpside, [
      [25, 100], [15, 92], [8, 82], [2, 70], [-5, 52], [-15, 34],
    ], 22);
  }

  /* FR-23 预期修正子项：同一批研报里评级被上调 / 下调的家数，识别卖方态度转向。
     仅在存在「上次评级」时才计入，避免只有首次覆盖时误判为一致。 */
  const consensus = consensusCheck(list);
  const revisionScore = consensus && Number.isFinite(consensus.score) ? consensus.score : null;

  /* FR-18.1：有值才计入权重，避免评级缺失时把已得分子按 0.75 分母稀释 */
  let sum = 0;
  let weight = 0;
  if (Number.isFinite(coverage)) {
    sum += coverage * 0.3;
    weight += 0.3;
  }
  if (rating !== null) {
    sum += rating * 0.45;
    weight += 0.45;
  }
  if (targetScore !== null) {
    sum += targetScore * 0.25;
    weight += 0.25;
  }
  if (revisionScore !== null) {
    sum += revisionScore * 0.15;
    weight += 0.15;
  }
  const score = weight > 0 ? Math.round(sum / weight) : null;
  const reasons = [`近 6 个月共 ${list.length} 篇研报，覆盖度打分 ${coverage}。`];
  if (revisionScore !== null) {
    reasons.push(
      `可比较评级的 ${consensus.total} 篇中，上调 ${consensus.up} 篇、下调 ${consensus.down} 篇，预期修正子项 ${revisionScore}。`
    );
  } else {
    reasons.push('缺少上次评级记录，预期修正子项不计入。');
  }
  if (consensus && Number.isFinite(consensus.epsNow)) {
    reasons.push(
      `卖方一致预期 EPS：今年 ${consensus.epsNow.toFixed(2)}${
        Number.isFinite(consensus.epsNext) ? `，明年 ${consensus.epsNext.toFixed(2)}` : ''
      }（${rated.length} 篇取中位数）。`
    );
  }
  if (rated.length) {
    reasons.push(`已评级 ${rated.length} 篇：买入/增持 ${buys} 篇，中性 ${neutrals} 篇，减持/卖出 ${sells} 篇；按近 30 天加权，评级均值 ${Math.round(rating)}。`);
  } else {
    reasons.push('研报未给出可识别评级，评级子项不计入。');
  }
  if (targetUpside !== null) {
    reasons.push(`目标价均值 ${fmtPrice(targets.reduce((a, b) => a + b, 0) / targets.length)}，较现价 ${fmtPct(targetUpside)}。`);
  } else {
    reasons.push('研报未提供目标价，目标价子项不计入并按剩余权重折算。');
  }
  const note = `近 6 个月 ${list.length} 篇 · 买入/增持 ${buys} 篇${targetUpside !== null ? ` · 目标空间 ${fmtPct(targetUpside)}` : ''}`;
  return { available: true, score, note, reasons };
}

/* FR-23 基本面体检：三表序列 → 现金流含金量 / 资产质量 / 杜邦拆解 / 估值分位。
   输入是 10-api 拉回的升序报表序列，全部纯函数；缺数据返回 null，由上层降级不臆造。
   设计原则：只打「别的维度没覆盖到」的信息——杜邦只解释 ROE 来源、不单独计分，
   避免与盈利维度的 ROE 子项重复计价。 */

function deepPeriodDate(row) {
  return String((row && row.REPORT_DATE) || '').slice(0, 10);
}

/* 报表日期减一年：2026-09-30 → 2025-09-30，用于「同期对同期」同比 */
function deepPrevYear(date) {
  const s = String(date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  return String(Number(s.slice(0, 4)) - 1) + s.slice(4);
}

function deepSeriesMap(rows) {
  const map = new Map();
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    const d = deepPeriodDate(r);
    if (d && !map.has(d)) map.set(d, r);
  });
  return map;
}

function deepLatest(rows) {
  const arr = Array.isArray(rows) ? rows : [];
  return arr.length ? arr[arr.length - 1] : null;
}

function deepMedian(values) {
  const arr = (Array.isArray(values) ? values : []).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!arr.length) return null;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
}

/* 分位：历史样本中不高于当前值的比例（0=历史最低，100=历史最高） */
function deepPercentile(values, current) {
  const arr = (Array.isArray(values) ? values : []).filter((n) => Number.isFinite(n));
  if (!arr.length || !Number.isFinite(current)) return null;
  let below = 0;
  arr.forEach((v) => {
    if (v <= current) below += 1;
  });
  return Math.round((below / arr.length) * 100);
}

/* 现金流含金量：净现比（经营现金流 ÷ 归母净利）+ 自由现金流 + 连续达标期数。
   利润是观点，现金是事实——净现比长期 < 1 说明利润没变成钱。 */
function cashQualityCheck(deep) {
  if (!deep || !Array.isArray(deep.cash) || !Array.isArray(deep.income)) return null;
  const incomeMap = deepSeriesMap(deep.income);
  const rows = [];
  deep.cash.forEach((c) => {
    const date = deepPeriodDate(c);
    const inc = incomeMap.get(date);
    const ocf = num(c.NETCASH_OPERATE);
    const profit = num(inc && inc.PARENT_NETPROFIT);
    if (!Number.isFinite(ocf) || !Number.isFinite(profit) || profit <= 0) return;
    rows.push({
      date,
      ocf,
      profit,
      ratio: ocf / profit,
      capex: num(c.CONSTRUCT_LONG_ASSET),
      type: String(c.DATE_TYPE_CODE || ''),
    });
  });
  if (!rows.length) return null;
  const annual = rows.filter((r) => r.type === '001');
  const base = annual.length ? annual[annual.length - 1] : rows[rows.length - 1];
  const latest = rows[rows.length - 1];
  let streak = 0;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i].ratio >= 0.8) streak += 1;
    else break;
  }
  const fcf = Number.isFinite(base.capex) ? base.ocf - base.capex : null;
  const raw = band(base.ratio, [
    [1.5, 100], [1.2, 95], [1.0, 88], [0.8, 76], [0.6, 58], [0.3, 34],
  ], 14);
  const score = Math.round(clamp(raw + (streak >= 4 ? 4 : 0), 0, 100));
  const reasons = [
    `${base.date} 经营现金流 ${fmtMoneyCNY(base.ocf)}，归母净利 ${fmtMoneyCNY(base.profit)}，净现比 ${base.ratio.toFixed(2)}。`,
    fcf !== null
      ? `自由现金流（经营现金流 − 购建长期资产）${fmtMoneyCNY(fcf)}。`
      : '未披露购建长期资产，自由现金流不计算。',
    `连续 ${streak} 个报告期净现比 ≥ 0.8。`,
  ];
  return {
    score,
    ratio: base.ratio,
    latestRatio: latest.ratio,
    streak,
    fcf,
    date: base.date,
    level: base.ratio >= 1 ? 'good' : base.ratio >= 0.7 ? 'ok' : 'weak',
    reasons,
  };
}

/* 资产质量：应收 / 存货增速是否显著快于营收（「增收不增现金」的早期信号）。
   小基数会放大百分比噪音，故先做重要性门槛（应收占营收 3%、存货占营收 5%）。 */
function assetQualityCheck(deep) {
  if (!deep || !Array.isArray(deep.balance) || !Array.isArray(deep.income)) return null;
  const balanceMap = deepSeriesMap(deep.balance);
  const incomeMap = deepSeriesMap(deep.income);
  const latest = deepLatest(deep.balance);
  if (!latest) return null;
  const date = deepPeriodDate(latest);
  const prevDate = deepPrevYear(date);
  const bPrev = balanceMap.get(prevDate);
  const inc = incomeMap.get(date);
  const incPrev = incomeMap.get(prevDate);
  if (!bPrev || !inc || !incPrev) return null;
  const rev = num(inc.TOTAL_OPERATE_INCOME);
  const revPrev = num(incPrev.TOTAL_OPERATE_INCOME);
  if (!Number.isFinite(rev) || !Number.isFinite(revPrev) || rev <= 0 || revPrev <= 0) return null;
  const revGrowth = (rev / revPrev - 1) * 100;
  const ar = num(latest.ACCOUNTS_RECE);
  const arPrev = num(bPrev.ACCOUNTS_RECE);
  const inv = num(latest.INVENTORY);
  const invPrev = num(bPrev.INVENTORY);
  const arGrowth = ar > 0 && arPrev > 0 ? (ar / arPrev - 1) * 100 : null;
  const invGrowth = inv > 0 && invPrev > 0 ? (inv / invPrev - 1) * 100 : null;
  const arWeight = ar > 0 ? (ar / rev) * 100 : 0;
  const invWeight = inv > 0 ? (inv / rev) * 100 : 0;
  /* 保险/银行等无应收存货科目，或缺少去年同期：判定为「无数据」而不是「正常」 */
  if (arGrowth === null && invGrowth === null) return null;
  const warnings = [];
  let level = 'ok';
  if (arGrowth !== null && arWeight >= 3 && revGrowth > -5 && arGrowth - revGrowth > 20) {
    warnings.push(`应收账款同比 ${fmtPct(arGrowth)}（占营收 ${arWeight.toFixed(1)}%），快于营收 ${fmtPct(revGrowth)}`);
    level = arGrowth - revGrowth > 50 ? 'risk' : 'watch';
  }
  if (invGrowth !== null && invWeight >= 5 && revGrowth > -5 && invGrowth - revGrowth > 20) {
    warnings.push(`存货同比 ${fmtPct(invGrowth)}（占营收 ${invWeight.toFixed(1)}%），快于营收 ${fmtPct(revGrowth)}`);
    level = invGrowth - revGrowth > 50 ? 'risk' : level === 'risk' ? 'risk' : 'watch';
  }
  const score = clamp(100 - (level === 'risk' ? 45 : level === 'watch' ? 22 : 0), 20, 100);
  const reasons = [
    `${date} 营收同比 ${fmtPct(revGrowth)}。`,
    arGrowth !== null
      ? `应收账款同比 ${fmtPct(arGrowth)}（占营收 ${arWeight.toFixed(1)}%），存货同比 ${invGrowth !== null ? fmtPct(invGrowth) : '—'}。`
      : '应收 / 存货未披露或缺少去年同期，资产质量子项不计入。',
  ];
  if (warnings.length) reasons.push(`预警：${warnings.join('；')}。`);
  return { score, level, revGrowth, arGrowth, invGrowth, arWeight, invWeight, warnings, date, reasons };
}

/* 杜邦拆解：ROE = 净利率 × 资产周转率 × 权益乘数。只解释来源，不参与计分。 */
function dupontCheck(deep) {
  if (!deep || !Array.isArray(deep.balance) || !Array.isArray(deep.income)) return null;
  const b = deepLatest(deep.balance);
  const i = deepLatest(deep.income);
  if (!b || !i) return null;
  const assets = num(b.TOTAL_ASSETS);
  const equity = num(b.TOTAL_EQUITY);
  const liabilities = num(b.TOTAL_LIABILITIES);
  const profit = num(i.PARENT_NETPROFIT);
  const rev = num(i.TOTAL_OPERATE_INCOME);
  if (!(assets > 0) || !(rev > 0)) return null;
  const type = String(i.DATE_TYPE_CODE || '');
  const annualize = type === '001' ? 1 : type === '002' ? 2 : type === '003' ? 4 : type === '004' ? 4 / 3 : 1;
  const netMargin = Number.isFinite(profit) ? (profit / rev) * 100 : null;
  const turnover = (rev * annualize) / assets;
  const leverage = equity > 0 ? assets / equity : null;
  const roe = netMargin !== null && leverage ? netMargin * turnover * leverage : null;
  let driver = '均衡驱动';
  if (leverage !== null && leverage >= 4) driver = '杠杆驱动';
  else if (netMargin !== null && netMargin >= 15) driver = '利润率驱动';
  else if (turnover >= 1) driver = '周转驱动';
  return {
    date: deepPeriodDate(i),
    netMargin,
    turnover,
    leverage,
    roe,
    debtRatio: assets > 0 && Number.isFinite(liabilities) ? (liabilities / assets) * 100 : null,
    driver,
  };
}

/* Altman Z''（新兴市场 / 非制造业修正版，只适用于非金融企业）
   Z'' = 6.56·X1 + 3.26·X2 + 6.72·X3 + 1.05·X4
     X1 营运资本 / 总资产      —— 短期偿债缓冲
     X2 留存收益 / 总资产      —— 累积盈利能力（未分配利润 + 盈余公积）
     X3 EBIT / 总资产          —— 资产创造经营利润的能力
     X4 账面股东权益 / 总负债  —— 杠杆安全垫（此处用账面值，不引入市值口径）
   不用原始制造业版：A 股服务业占比高，第 5 项「营收/总资产」会让轻资产公司虚高；
   Z'' 去掉该项并重估系数，是 Altman 针对新兴市场与非制造业的公开修正版。
   金融企业（银行/保险/证券）没有流动/非流动划分，东财 GBALANCE 对金融股返回空，
   此处自然跳过——不产出「看起来有分」的伪结果，这与「只做非金融版」的约定一致。 */
function altmanZCheck(deep) {
  if (!deep || !Array.isArray(deep.gbalance) || !deep.gbalance.length) return null;
  const incomeMap = deepSeriesMap(deep.income);
  /* GBALANCE 无 DATE_TYPE_CODE：用 REPORT_DATE 对齐利润表，取最近一个年报期。
     利润表为年内累计口径，只有年报才能与期末总资产匹配，否则 X3 会系统性偏低。 */
  let b = null;
  for (let i = deep.gbalance.length - 1; i >= 0; i -= 1) {
    const inc = incomeMap.get(deepPeriodDate(deep.gbalance[i]));
    if (inc && String(inc.DATE_TYPE_CODE || '') === '001') {
      b = deep.gbalance[i];
      break;
    }
  }
  if (!b) b = deep.gbalance[deep.gbalance.length - 1];
  const date = deepPeriodDate(b);
  const inc = incomeMap.get(date);
  if (!inc) return null;
  const assets = num(b.TOTAL_ASSETS);
  const ca = num(b.TOTAL_CURRENT_ASSETS);
  const cl = num(b.TOTAL_CURRENT_LIAB);
  const liab = num(b.TOTAL_LIABILITIES);
  const parentEquity = num(b.TOTAL_PARENT_EQUITY);
  const equity = Number.isFinite(parentEquity) ? parentEquity : num(b.TOTAL_EQUITY);
  const surplus = num(b.SURPLUS_RESERVE);
  const unassign = num(b.UNASSIGN_RPOFIT);
  const operateProfit = num(inc.OPERATE_PROFIT);
  const financeExp = num(inc.FINANCE_EXPENSE);
  if (!(assets > 0) || !(liab > 0)) return null;
  if (![ca, cl, equity, operateProfit].every(Number.isFinite)) return null;
  if (!Number.isFinite(surplus) && !Number.isFinite(unassign)) return null;
  const retained = (Number.isFinite(surplus) ? surplus : 0) + (Number.isFinite(unassign) ? unassign : 0);
  /* 营业利润已扣过财务费用，加回后近似 EBIT；财务费用含利息收入，会略微低估 EBIT */
  const type = String(inc.DATE_TYPE_CODE || '');
  const annualize = type === '001' ? 1 : type === '002' ? 2 : type === '003' ? 4 : type === '004' ? 4 / 3 : 1;
  const ebit = (operateProfit + (Number.isFinite(financeExp) ? financeExp : 0)) * annualize;
  const x1 = (ca - cl) / assets;
  const x2 = retained / assets;
  const x3 = ebit / assets;
  const x4 = equity / liab;
  const z = 6.56 * x1 + 3.26 * x2 + 6.72 * x3 + 1.05 * x4;
  const zone = z >= 2.6 ? 'safe' : z >= 1.1 ? 'grey' : 'distress';
  const score = Math.round(
    clamp(band(z, [[3.2, 96], [2.6, 88], [2, 74], [1.6, 60], [1.1, 42], [0.5, 22]], 10), 0, 100)
  );
  const reasons = [
    `${date} 年报口径：Z'' = 6.56×${x1.toFixed(3)} + 3.26×${x2.toFixed(3)} + 6.72×${x3.toFixed(3)} + 1.05×${x4.toFixed(2)} = ${z.toFixed(2)}。`,
    `营运资本 ${fmtMoneyCNY(ca - cl)}（流动资产 ${fmtMoneyCNY(ca)} − 流动负债 ${fmtMoneyCNY(cl)}），留存收益 ${fmtMoneyCNY(retained)}，EBIT 约 ${fmtMoneyCNY(ebit)}。`,
    `分区：Z'' ≥ 2.6 安全区、1.1 ~ 2.6 灰色区、< 1.1 财务困境区，当前 ${
      zone === 'safe' ? '安全区' : zone === 'grey' ? '灰色区' : '困境区'
    }，子项 ${score} 分。`,
    '仅适用于非金融企业；Z 值随行业与报表口径波动，不能替代审计意见与现金流尽调。',
    '重资产 / 高杠杆行业（汽车、航空、地产、建筑）受供应链占款与租赁负债影响，Z 值天然偏低，应与同业对照而非跨行业横比。',
  ];
  return { z, x1, x2, x3, x4, zone, score, date, assets, retained, ebit, reasons };
}

/* 估值分位：PE/PB 在过去约 5 年日频样本中的位置，配合 PEG 判断「贵不贵」。
   绝对 PE 高低没有意义，分位才有；PEG 自算（PE ÷ 净利增速）而非用厂商字段，口径可解释。 */
function valuationCheck(deep, financials) {
  const rows = (deep && deep.valuation) || [];
  if (!Array.isArray(rows) || !rows.length) return null;
  const pes = rows.map((r) => num(r.PE_TTM)).filter((n) => Number.isFinite(n) && n > 0);
  const pbs = rows.map((r) => num(r.PB_MRQ)).filter((n) => Number.isFinite(n) && n > 0);
  const last = rows[rows.length - 1];
  const pe = num(last && last.PE_TTM);
  const pb = num(last && last.PB_MRQ);
  if (!(pe > 0) && !(pb > 0)) return null;
  const growth = financials ? financials.profitYoY : null;
  const peg = pe > 0 && Number.isFinite(growth) && growth > 0 ? pe / growth : null;
  const pePct = pe > 0 ? deepPercentile(pes, pe) : null;
  const pbPct = pb > 0 ? deepPercentile(pbs, pb) : null;
  return {
    date: String((last && last.TRADE_DATE) || '').slice(0, 10),
    pe: pe > 0 ? pe : null,
    pb: pb > 0 ? pb : null,
    pePercentile: pePct,
    pbPercentile: pbPct,
    peg,
    samples: pes.length,
    note:
      pePct === null
        ? ''
        : pePct <= 20
          ? '估值处于近 5 年偏低区间'
          : pePct >= 80
            ? '估值处于近 5 年偏高区间'
            : '估值处于近 5 年中枢附近',
  };
}

/* 一致预期修正：同一批研报里，评级相比上次被上调/下调的家数。
   这是「预期差」最直接的代理——比静态评级均值更早反映卖方态度转向。 */
function consensusCheck(list) {
  const rows = (Array.isArray(list) ? list : []).filter((r) => r && Number.isFinite(r.ratingCur));
  const withPrev = rows.filter((r) => Number.isFinite(r.ratingPrev));
  const epsNow = deepMedian(rows.map((r) => r.eps));
  const epsNext = deepMedian(rows.map((r) => r.epsNext));
  if (!withPrev.length) return epsNow !== null ? { epsNow, epsNext, up: null, down: null, score: null } : null;
  const up = withPrev.filter((r) => r.ratingCur > r.ratingPrev).length;
  const down = withPrev.filter((r) => r.ratingCur < r.ratingPrev).length;
  const net = (up - down) / withPrev.length;
  const score = Math.round(clamp(55 + net * 45, 10, 100));
  return { epsNow, epsNext, up, down, total: withPrev.length, score };
}

function scoreFinancial(data) {
  const f = data.financials;
  if (!f || !f.supported) {
    return {
      available: false,
      note: (f && f.reason) || '盈利与成长数据暂不可用',
      reasons: [],
    };
  }
  if (f.empty || (!Number.isFinite(f.revenueYoY) && !Number.isFinite(f.profitYoY) && !Number.isFinite(f.roe))) {
    return { available: false, note: '财务接口未返回有效指标', reasons: [] };
  }
  const rev = growthScore(f.revenueYoY);
  const profit = growthScore(f.profitYoY);
  const roe = roeScore(f.roe);
  const cash = cashQualityCheck(f.deep);
  const asset = assetQualityCheck(f.deep);
  const altman = altmanZCheck(f.deep);
  const parts = [];
  if (rev !== null) parts.push([rev, 0.28, '营收增速']);
  if (profit !== null) parts.push([profit, 0.28, '净利增速']);
  if (roe !== null) parts.push([roe, 0.18, 'ROE']);
  if (cash) parts.push([cash.score, 0.11, '现金流含金量']);
  if (asset) parts.push([asset.score, 0.07, '资产质量']);
  /* 防雷子项：Z'' 只对非金融企业可得；缺失时按权重归一化，不拉低覆盖度 */
  if (altman) parts.push([altman.score, 0.08, '财务困境风险']);
  const totalW = parts.reduce((a, p) => a + p[1], 0);
  if (!totalW) return { available: false, note: '财务接口未返回有效指标', reasons: [] };
  const score = Math.round(parts.reduce((a, p) => a + p[0] * p[1], 0) / totalW);
  const reasons = [`报告期 ${f.period || f.reportDate || '—'}。`];
  if (Number.isFinite(f.revenueYoY)) reasons.push(`营收同比 ${fmtPct(f.revenueYoY)}，增速子项 ${rev}。`);
  else reasons.push('营收增速缺失，子项不计入。');
  if (Number.isFinite(f.profitYoY)) reasons.push(`归母净利同比 ${fmtPct(f.profitYoY)}，增速子项 ${profit}。`);
  else reasons.push('净利增速缺失，子项不计入。');
  if (Number.isFinite(f.roe)) reasons.push(`ROE ${ratioText(f.roe)}，盈利质量子项 ${roe}。`);
  else reasons.push('ROE 缺失，子项不计入。');
  if (cash) reasons.push(`现金流含金量 ${cash.score} 分：净现比 ${cash.ratio.toFixed(2)}，连续 ${cash.streak} 期 ≥ 0.8。`);
  else reasons.push('三表序列不可用，现金流子项不计入。');
  if (asset) {
    reasons.push(
      asset.warnings.length
        ? `资产质量 ${asset.score} 分：${asset.warnings.join('；')}。`
        : `资产质量 ${asset.score} 分：应收 / 存货增速未显著快于营收。`
    );
  } else reasons.push('应收 / 存货同期数据不足，资产质量子项不计入。');
  if (altman) {
    reasons.push(
      `财务困境风险（Altman Z''）${altman.z.toFixed(2)}，${
        altman.zone === 'safe' ? '安全区' : altman.zone === 'grey' ? '灰色区' : '困境区'
      }，子项 ${altman.score} 分。`
    );
  } else reasons.push('非工商企业模板或科目缺失，Altman Z\'\' 不适用（仅覆盖非金融企业）。');
  if (Number.isFinite(f.grossMargin)) reasons.push(`毛利率 ${ratioText(f.grossMargin)}，仅作参考，不直接计分。`);
  const noteParts = [];
  if (Number.isFinite(f.revenueYoY)) noteParts.push(`营收 ${fmtPct(f.revenueYoY)}`);
  if (Number.isFinite(f.profitYoY)) noteParts.push(`净利 ${fmtPct(f.profitYoY)}`);
  if (Number.isFinite(f.roe)) noteParts.push(`ROE ${ratioText(f.roe)}`);
  if (cash) noteParts.push(`净现比 ${cash.ratio.toFixed(2)}`);
  return { available: true, score, note: noteParts.join(' · ') || f.period || '财务指标已获取', reasons };
}

/* 走势效率（Kaufman Efficiency Ratio）：区间净涨跌 ÷ 每日涨跌绝对值之和，取值 0~1。
   接近 1 = 这一段是单边顺畅走出来的；接近 0 = 来回拉锯、涨跌互相抵消。 */
function efficiencyRatio(closes, len) {
  if (!Array.isArray(closes) || closes.length < len + 1) return null;
  const seg = closes.slice(-(len + 1));
  let path = 0;
  for (let i = 1; i < seg.length; i += 1) {
    if (!Number.isFinite(seg[i]) || !Number.isFinite(seg[i - 1])) return null;
    path += Math.abs(seg[i] - seg[i - 1]);
  }
  if (!(path > 0)) return null;
  return Math.abs(seg[seg.length - 1] - seg[0]) / path;
}

/* 分段饱和的涨幅分：0 → 50，涨到 cap 给 92，之后不再加分并逐级回落。
   旧口径是线性外推（+20% 与 +200% 同为满分），这一条让「适度上涨」明显高于「透支暴涨」。 */
function momentumBandScore(r, cap) {
  if (!Number.isFinite(r)) return null;
  if (r <= -cap * 1.5) return 10;
  if (r < 0) return 10 + ((r + cap * 1.5) / (cap * 1.5)) * 40;
  if (r <= cap) return 50 + (r / cap) * 42;
  if (r <= cap * 2) return 92 - ((r - cap) / cap) * 14;
  if (r <= cap * 4) return 78 - ((r - cap * 2) / (cap * 2)) * 20;
  return Math.max(45, 58 - (r - cap * 4) * 0.05);
}

/* 技术面趋势（v2.16）：方向 35% + 走势效率 30% + 适度动量 20% + 过热检查 15%。
   旧口径 90% 权重是 20/60 日涨幅的线性映射（涨得越快分越高、不封顶），会把短期暴涨的
   透支股打成满分，且与技术研判里「RSI≥80 超买扣分」自相矛盾。新口径奖励「方向明确、
   走得顺、涨得适度」，对急拉透支与来回拉锯都不给高分；回撤/波动仍归「风险调整收益」。 */
function scoreTechnical(data) {
  const kline = data && data.kline;
  const k = kline && kline.metrics;
  if (!k) return { available: false, note: '历史 K 线数据不足', reasons: [] };
  const closes = Array.isArray(kline.points)
    ? kline.points.map((p) => num(p && p.close)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const n = closes.length;
  const last = n ? closes[n - 1] : num(k.last);
  const meanOf = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const maOf = (len) => (n >= len ? meanOf(closes.slice(-len)) : null);
  const ma5 = maOf(5);
  const ma10 = maOf(10);
  const ma20 = Number.isFinite(k.ma20) ? k.ma20 : maOf(20);
  const ma60 = Number.isFinite(k.ma60) ? k.ma60 : maOf(60);
  const r20 = Number.isFinite(k.r20) ? k.r20 : n > 20 ? (closes[n - 1] / closes[n - 21] - 1) * 100 : null;
  const r60 = Number.isFinite(k.r60) ? k.r60 : n > 60 ? (closes[n - 1] / closes[n - 61] - 1) * 100 : null;
  const bias = ma20 && Number.isFinite(last) ? (last / ma20 - 1) * 100 : null;

  /* 1) 趋势方向：均线排列（五档）+ 现价相对 MA60 的位置 */
  let alignLabel = '';
  let alignScore = null;
  if (Number.isFinite(last) && ma20 && ma60) {
    if (ma5 && ma10 && last > ma5 && ma5 > ma10 && ma10 > ma20 && ma20 > ma60) {
      alignLabel = '多头排列'; alignScore = 92;
    } else if (ma5 && ma10 && last < ma5 && ma5 < ma10 && ma10 < ma20 && ma20 < ma60) {
      alignLabel = '空头排列'; alignScore = 8;
    } else if (last > ma20 && ma20 > ma60) {
      alignLabel = '偏多排列'; alignScore = 72;
    } else if (last < ma20 && ma20 < ma60) {
      alignLabel = '偏空排列'; alignScore = 28;
    } else {
      alignLabel = '均线纠缠'; alignScore = 50;
    }
  }
  const pos60 = ma60 && Number.isFinite(last) ? (last / ma60 - 1) * 100 : null;
  const posScore = pos60 === null ? null : clamp(50 + pos60 * 2.5, 8, 92);
  /* 高位追高折价：现价偏离 MA20 超过 15% 时方向分打折（最多 ×0.75）——
     趋势确实强，但这个位置进去的性价比已经明显下降 */
  const dirPenalty = bias !== null && bias > 15 ? 1 - clamp((bias - 15) * 0.02, 0, 0.25) : 1;
  let dirScore = alignScore === null ? null : posScore === null ? alignScore : alignScore * 0.65 + posScore * 0.35;
  if (dirScore !== null) dirScore *= dirPenalty;

  /* 0) 底部转强（v3.4）：长期下跌后的启动初期——均线尚未多头、仍在 120 日区间下部，
     但已站上 MA20、MA5 > MA10、20 日走势顺畅且涨幅/乖离不大。
     趋势方向不再按「均线纠缠 / 偏空」压分，给 60~66；整体封顶 72，低于趋势确认（多头排列 75+）。
     已走成多头（alignScore ≥ 72）时交给正常档位，不重复计入。 */
  const bt = bottomTurnSignal(kline.points, k);
  const btActive = !!(bt.hit && !(alignScore !== null && alignScore >= 72));

  /* 2) 走势效率：20 日净涨跌 ÷ 每日涨跌绝对值之和，带方向（顺畅下跌同样是差走势）；
     r20 在 ±3% 以内时按 |r20|/3 缩小偏离，避免 1% 微涨把分数一下抬到 90+ */
  const er = efficiencyRatio(closes, 20);
  let effScore = null;
  if (er !== null && Number.isFinite(r20)) {
    const signed = r20 >= 0 ? er : -er;
    const strength = clamp(Math.abs(r20) / 3, 0, 1);
    effScore = 50 + signed * 45 * strength;
  }

  /* 3) 适度动量：60 日（上限 25%）与 20 日（上限 12%）分别分段饱和 */
  const mom60 = momentumBandScore(r60, 25);
  const mom20 = momentumBandScore(r20, 12);
  let momScore = mom60 !== null && mom20 !== null ? mom60 * 0.6 + mom20 * 0.4 : mom60 !== null ? mom60 : mom20;
  /* 启动初期以 20 日涨幅为主（+12% 约 76 分，封顶 78），不被 60 日负涨幅拖回 50 附近 */
  if (btActive && Number.isFinite(r20)) {
    momScore = Math.max(momScore === null ? 50 : momScore, clamp(50 + r20 * 2.2, 50, 78));
  }

  /* 4) 过热检查：乖离率（现价偏离 MA20）+ RSI6，与技术研判的超买口径一致 */
  const rsi = n >= 15 ? rsiCalc(closes, 6, 12) : null;
  const rsi6 = rsi && Number.isFinite(rsi.fast[rsi.fast.length - 1]) ? rsi.fast[rsi.fast.length - 1] : null;
  let heatScore = null;
  if (bias !== null) {
    let s = 60;
    if (bias > 8) s -= Math.min(50, (bias - 8) * 3.5);
    else if (bias < -8) s -= Math.min(20, (-bias - 8) * 1.5);
    if (rsi6 !== null) {
      if (rsi6 >= 88) s -= 25;
      else if (rsi6 >= 80) s -= 15;
      else if (rsi6 <= 20) s += 8;
    }
    heatScore = clamp(s, 10, 72);
  }

  if (btActive) {
    const bottomDir = 60 + (ma60 && last > ma60 ? 3 : 0) + (er !== null && er >= 0.6 ? 3 : 0);
    dirScore = Math.max(dirScore === null ? 0 : dirScore, bottomDir);
  }

  const parts = [];
  if (dirScore !== null) parts.push([dirScore, 0.35]);
  if (effScore !== null) parts.push([effScore, 0.25]);
  if (momScore !== null) parts.push([momScore, 0.2]);
  if (heatScore !== null) parts.push([heatScore, 0.2]);
  if (!parts.length) return { available: false, note: '历史 K 线数据不足', reasons: [] };
  const totalW = parts.reduce((a, p) => a + p[1], 0);
  let score = Math.round(clamp(parts.reduce((a, p) => a + p[0] * p[1], 0) / totalW, 0, 100));
  if (btActive) score = Math.min(score, 72);

  const momLabel = !Number.isFinite(r60)
    ? '涨跌数据不足'
    : r60 > 100 || r20 > 50
      ? '涨幅过大，透支风险高'
      : r60 > 50 || r20 > 25
        ? '已有较大涨幅，性价比下降'
        : r60 >= 0
          ? '处于温和上涨区间'
          : '处于下跌区间';
  const heatLabel =
    heatScore === null
      ? ''
      : heatScore <= 25
        ? '短线明显过热'
        : bias > 8 || (rsi6 !== null && rsi6 >= 80)
          ? '短线偏热'
          : bias < -8
            ? '位于均线下方，走势偏弱'
            : '未见过热';
  const reasons = [];
  if (dirScore !== null) {
    reasons.push(
      btActive
        ? `趋势方向：底部转强（位于近 120 日区间下 ${(bt.pos120 * 100).toFixed(0)}%，站上 MA20 且 MA5 > MA10，但均线尚未多头排列）→ 方向分 ${Math.round(dirScore)}（权重 35%）。`
        : `趋势方向：${alignLabel}，现价相对 MA60 ${fmtPct(pos60)}${dirPenalty < 1 ? `；偏离 MA20 过大，方向分 ×${dirPenalty.toFixed(2)}` : ''} → 方向分 ${Math.round(dirScore)}（权重 35%）。`
    );
  }
  if (effScore !== null) {
    const erWord = er >= 0.5 ? '单边顺畅' : er >= 0.3 ? '略有反复' : '来回拉锯';
    reasons.push(`走势效率：近 20 日效率比率 ${er.toFixed(2)}（${erWord}）→ ${Math.round(effScore)} 分（权重 25%）。`);
  }
  if (momScore !== null) {
    reasons.push(
      btActive
        ? `适度动量：启动初期以近 20 日涨幅为主（${fmtPct(r20)}），近 60 日 ${fmtPct(r60)} 仍为负不重复惩罚 → ${Math.round(momScore)} 分（权重 20%）。`
        : `适度动量：近 20 日 ${fmtPct(r20)}、近 60 日 ${fmtPct(r60)}，${momLabel} → ${Math.round(momScore)} 分（权重 20%）。`
    );
  }
  if (heatScore !== null) {
    reasons.push(
      `过热检查：现价偏离 MA20 ${fmtPct(bias)}${rsi6 !== null ? `、RSI6 ${fmtPrice(rsi6, 1)}` : ''}，${heatLabel} → ${Math.round(heatScore)} 分（权重 20%）。`
    );
  }
  if (btActive) {
    reasons.push('底部转强只适用于启动初期（低位、站上 MA20、20 日涨幅 ≤ 25%、乖离 ≤ 12%），本维度封顶 72 分，不高于趋势确认；涨幅或乖离超限即退出该档、回到常规与过热检查。');
  }
  reasons.push('本维度只看方向、走势质量与是否过热，不含估值与基本面；近 120 日最大回撤与年化波动已移交「风险调整收益」维度计分。');
  const note = `${btActive ? '底部转强' : alignLabel || '趋势待定'} · 效率 ${er !== null ? er.toFixed(2) : '—'} · 20日 ${fmtPct(r20)} · 60日 ${fmtPct(r60)}`;
  return { available: true, score, note, reasons };
}

/* FR-22 风险调整收益：全部指标由已有日线本地计算，零新增请求。
   与技术面动量正交——本维度只打「单位风险换来的回报」，动量归技术面。
   close 数不足 30 根时返回 null，由 scoreRiskAdjusted 标记为不可用，不臆造数据。 */
function riskAdjustMetrics(points, metrics) {
  const closes = Array.isArray(points)
    ? points.map((p) => num(p && p.close)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  if (closes.length < 30) return null;
  const recent = closes.slice(-120);
  const daily = [];
  for (let i = 1; i < recent.length; i += 1) daily.push(recent[i] / recent[i - 1] - 1);
  const n = daily.length;
  if (n < 20) return null;
  const mean = daily.reduce((a, b) => a + b, 0) / n;
  const variance = daily.reduce((a, r) => a + (r - mean) ** 2, 0) / n;
  const volatility = Math.sqrt(variance) * Math.sqrt(252) * 100;
  /* 下行半方差：只惩罚下跌波动，避免上行大涨被误判为「风险」 */
  const downside = Math.sqrt(daily.reduce((a, r) => a + Math.min(r, 0) ** 2, 0) / n) * Math.sqrt(252) * 100;
  let peak = recent[0];
  let maxDrawdown = 0;
  recent.forEach((c) => {
    peak = Math.max(peak, c);
    maxDrawdown = Math.min(maxDrawdown, (c / peak - 1) * 100);
  });
  /* 年化收益用复利外推；r120 缺失（不足 120 根）时留空，卡玛比率按有值项折算 */
  const r120 = metrics && Number.isFinite(metrics.r120) ? metrics.r120 : null;
  const annualReturn = r120 !== null ? ((1 + r120 / 100) ** (252 / n) - 1) * 100 : null;
  const calmar = annualReturn !== null
    ? annualReturn / Math.max(Math.abs(maxDrawdown), 1)
    : null;
  const sharpe = volatility > 0 && annualReturn !== null ? annualReturn / volatility : null;
  return {
    volatility,
    downside,
    maxDrawdown,
    annualReturn,
    calmar,
    sharpe,
    days: closes.length,
  };
}

function scoreRiskAdjusted(data) {
  const k = data.kline;
  const m = riskAdjustMetrics(k && k.points, k && k.metrics);
  if (!m) return { available: false, note: '有效日线不足 30 根，风险指标无法计算', reasons: [] };
  const parts = [];
  const reasons = [];
  /* band 传负值实现「越低越好」：波动 15%→95，20%→85，依此类推 */
  const volScore = band(-m.volatility, [
    [-15, 95], [-25, 85], [-40, 70], [-60, 52], [-90, 32],
  ], 18);
  const ddScore = band(m.maxDrawdown, [
    [-5, 96], [-10, 86], [-18, 72], [-30, 52], [-45, 32],
  ], 16);
  const calmarScore = band(m.calmar, [
    [1.5, 96], [1.0, 86], [0.6, 72], [0.3, 56], [0, 44],
  ], 26);
  if (volScore !== null) parts.push([volScore, 0.3]);
  if (ddScore !== null) parts.push([ddScore, 0.3]);
  if (calmarScore !== null) parts.push([calmarScore, 0.4]);
  if (!parts.length) return { available: false, note: '风险指标无有效值', reasons: [] };
  const totalW = parts.reduce((a, p) => a + p[1], 0);
  const score = Math.round(parts.reduce((a, p) => a + p[0] * p[1], 0) / totalW);
  reasons.push(`近 ${m.days} 根日线本地计算：年化波动 ${ratioText(m.volatility)}，波动子项 ${volScore}。`);
  reasons.push(`下行波动 ${ratioText(m.downside)}（只统计下跌日，上行大涨不算风险）；近 120 日最大回撤 ${fmtPct(m.maxDrawdown)}，回撤子项 ${ddScore}。`);
  reasons.push(
    m.annualReturn !== null
      ? `年化收益近似 ${fmtPct(m.annualReturn)}，卡玛比率（收益/最大回撤）${m.calmar.toFixed(2)}、夏普近似 ${m.sharpe.toFixed(2)}，风险调整子项 ${calmarScore}。`
      : '有效日线不足 120 根，年化收益与卡玛比率不计入，按波动+回撤折算。'
  );
  reasons.push('子项权重：波动 30% / 回撤 30% / 风险调整收益 40%；历史波动与回撤在极端行情下会失效，低波动不等于低风险。');
  const bits = [`波动 ${ratioText(m.volatility)}`, `回撤 ${fmtPct(m.maxDrawdown)}`];
  if (m.calmar !== null) bits.push(`卡玛 ${m.calmar.toFixed(2)}`);
  return { available: true, score, note: bits.join(' · '), reasons };
}

function scoreNews(data) {
  const s = analyzeSentiment(data.news);
  if (!s.total) return { available: false, note: '暂未获取到相关新闻', reasons: [] };
  const score = Math.round(s.score);
  const reasons = [
    `共 ${s.total} 条相关新闻：正面 ${s.pos} 条、中性 ${s.neu} 条、负面 ${s.neg} 条。`,
    '按标题与摘要中的正负面关键词计数，标题与正文同权，属于粗略情绪指标。',
    s.pos || s.neg
      ? `情绪净值 ${s.pos - s.neg}，换算得分 ${score}。`
      : '未命中明显正负面关键词，按中性处理。',
  ];
  return {
    available: true,
    score,
    note: `${s.total} 条 · 正 ${s.pos} / 中 ${s.neu} / 负 ${s.neg}`,
    reasons,
  };
}

function computeScore({ market, quote, kline, reports, financials, news }) {
  const data = { market, quote, kline, reports, financials, news };
  const results = {
    reports: scoreReports(data, quote),
    financial: scoreFinancial(data),
    technical: scoreTechnical(data),
    news: scoreNews(data),
    risk: scoreRiskAdjusted(data),
  };
  const dims = DIM_META.map((meta) => {
    const r = results[meta.key];
    return {
      ...meta,
      available: !!r.available && Number.isFinite(r.score),
      score: r.available && Number.isFinite(r.score) ? r.score : null,
      note: r.note,
      reasons: r.reasons || [],
    };
  });
  const available = dims.filter((d) => d.available);
  const weightSum = available.reduce((a, d) => a + d.weight, 0);
  const cov = coverageMeta(Math.round((weightSum / 100) * 100));
  const coverage = cov.coverage;
  let total = null;
  if (weightSum > 0) {
    const weighted = available.reduce((a, d) => a + d.score * d.weight, 0) / weightSum;
    /* FR-18.4：与 ETF / 加密共用同一覆盖度折算，覆盖不足不再与满覆盖同分同标签 */
    total = Math.round(weighted * cov.factor);
  }
  const availableCount = available.length;
  const dimCount = dims.length;
  const verdict = verdictFor(total === null ? 0 : total);
  const sorted = available.slice().sort((a, b) => b.score - a.score);
  let desc = total === null ? '有效数据不足，暂不给出综合分。' : verdict.desc + '。';
  if (sorted.length >= 2) {
    desc += `最强项为${sorted[0].name}（${sorted[0].score}），最弱项为${sorted[sorted.length - 1].name}（${
      sorted[sorted.length - 1].score
    }）。`;
  }
  if (coverage < 100) {
    desc += `当前可用 ${availableCount}/${dimCount} 个维度、权重覆盖 ${coverage}%，缺失维度已从权重中剔除并按覆盖度折算。`;
    if (market !== 'A') {
      desc += '港美股评分口径与 A 股不同（研报维度以海外分析师评级替代），分数仅在可用维度内可比，请勿与 A 股直接比较高低。';
    }
  }
  return {
    total,
    verdict,
    dims,
    coverage,
    comparable: cov.comparable,
    availableCount,
    dimCount,
    market,
    desc,
    missing: dims.filter((d) => !d.available).map((d) => d.short),
    createdAt: new Date(),
  };
}

/* ---------------- shared presentation helpers ---------------- */
function dimByKey(score, key) {
  return score && score.dims ? score.dims.find((d) => d.key === key) : null;
}
function scoreColorClass(score) {
  if (!Number.isFinite(score)) return 'muted';
  if (score >= 65) return 'teal';
  if (score >= 50) return 'blue';
  if (score >= 35) return 'orange';
  return 'red';
}
function sentimentLabel(score) {
  if (!Number.isFinite(score)) return '暂无数据';
  if (score >= 65) return '偏正面';
  if (score >= 55) return '略偏正面';
  if (score > 45) return '中性';
  if (score > 35) return '略偏负面';
  return '偏负面';
}
