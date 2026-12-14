/* ============================================================
   ETF 研判引擎 — 数据层 + 专属评分
   ETF 无个股研报/F10 财务，采用五维专属口径：
   技术动量 / 规模流动性 / 行业景气 / 资金量能 / 新闻舆情。
   全部基于公开接口现有字段，缺失维度降级不臆造；
   低数据覆盖时对总分施加惩罚，避免「两维缺失仍得满分」。
   ============================================================ */
'use strict';

const ETF_DIM_META = [
  {
    key: 'technical', name: '技术动量', short: '技术', weight: 28, icon: 'activity',
    plain: '看这只 ETF 跟踪的指数，最近趋势顺不顺、涨势有没有延续。',
    detail: '用跟踪指数的均线结构、MACD 与阶段涨幅打分；ETF 本身不做基本面判断。',
    terms: ['ma', 'macd', 'rangeReturn'],
  },
  {
    key: 'scale', name: '规模与流动性', short: '规模', weight: 22, icon: 'layers',
    plain: '规模大、成交活跃的 ETF 更好买卖，也不容易被少量资金打出折溢价。',
    detail: '规模看资产净值，流动性看日成交额，按 55:45 合成。规模过小有清盘风险，成交过少会抬高买卖冲击成本。',
    terms: ['etfScale', 'turnover'],
  },
  {
    key: 'industry', name: '行业景气度', short: '行业', weight: 20, icon: 'building',
    plain: '这只 ETF 代表的行业，最近生意好不好、机构预期怎么样。',
    detail: '以行业研报的数量与评级为代理指标，辅以行业指数阶段表现。这是行业层面的判断，不针对单只成分股。',
    terms: ['industryProsperity'],
  },
  {
    key: 'capital', name: '量能与换手', short: '量能', weight: 15, icon: 'pulse',
    plain: '看有没有资金在持续买：放量上涨比缩量上涨更可信。',
    detail: '量比 60% + 换手代理 40%；ETF 的资金净流入字段多数为空，因此不纳入评分。',
    terms: ['volumeRatio', 'turnover'],
  },
  {
    key: 'news', name: '新闻舆情', short: '舆情', weight: 15, icon: 'news',
    plain: '数一数最近新闻里好话多还是坏话多，反映短期市场情绪。',
    detail: '按标题与摘要命中正面/负面关键词计数，读不懂反讽与否定，只能当粗略的情绪温度计。',
    terms: ['sentimentKeyword'],
  },
];

const ETF_BOARD_SIZE = 10;
const ETF_BOARD_TTL = 90 * 1000;

/* ETF 高分榜：候选池与并发参数（口径与个股高分榜对称，阈值默认 80） */
const ETF_SCREENER_DEFAULT_SIZE = 30;
const ETF_SCREENER_DEFAULT_THRESHOLD = 80;
const ETF_SCREENER_CONCURRENCY = 3;

/* ETF 名称 → 行业关键词（用于映射东财行业研报，复用 10-api 的 findIndustryCode） */
const ETF_THEME_HINTS = [
  '半导体', '芯片', '集成电路', '科创芯片', '生物医药', '创新药', '医药', '医疗', '中药', '生物科技',
  '证券', '券商', '银行', '保险', '金融', '白酒', '食品饮料', '消费', '新能源', '电池', '光伏', '风电',
  '军工', '国防', '航空', '航天', '房地产', '地产', '煤炭', '有色', '工业金属', '黄金', '钢铁',
  '汽车', '新能源车', '智能汽车', '科技', '电子', '计算机', '软件', '通信', '5G', '人工智能', 'AI',
  '传媒', '游戏', '动漫', '教育', '旅游', '农业', '养殖', '化工', '机械', '电力', '基建', '建材',
  '恒生', '港股通', '海外', '纳斯达克', '标普', '中概', '央企', '国企', '红利', '价值', '成长',
];

/* 首页 ETF 榜行业归并规则（v2.2）：具体主题优先，宽基/风格兜底。
   同一 key 视为同一行业，榜单只保留当日成交额最大的一只。
   顺序有意义：越靠前越具体（如「新能源车」先归汽车，「科创芯片」先归半导体）。 */
const ETF_INDUSTRY_RULES = [
  ['半导体', ['半导体', '芯片', '集成电路']],
  ['医药生物', ['医药', '医疗', '创新药', '生物', '中药', '疫苗', 'CXO']],
  ['证券', ['证券', '券商']],
  ['银行', ['银行']],
  ['保险', ['保险']],
  ['金融', ['金融', '非银']],
  ['白酒', ['白酒', '酿酒', '酒ETF']],
  ['食品饮料', ['食品', '饮料', '乳业']],
  ['消费', ['消费', '家电', '零售', '商贸']],
  ['军工', ['军工', '国防', '航空', '航天']],
  ['汽车', ['汽车', '新能源车', '智能车', '车']],
  ['新能源', ['新能源', '光伏', '储能', '锂电', '电池', '风电', '氢能', '核电']],
  ['科技', ['科技', '电子', '计算机', '软件', '通信', '5G', '人工智能', 'AI', '云计算', '信创', '数字经济', '机器人', '互联网', '算力']],
  ['传媒', ['传媒', '游戏', '动漫', '影视', '文娱']],
  ['教育', ['教育']],
  ['旅游', ['旅游', '酒店', '免税']],
  ['农业', ['农业', '养殖', '畜牧', '种业', '饲料']],
  ['化工', ['化工', '化学']],
  ['机械', ['机械', '装备']],
  ['电力公用', ['电力', '公用', '水务', '燃气']],
  ['基建', ['基建', '建筑']],
  ['建材', ['建材', '水泥']],
  ['地产', ['房地产', '地产']],
  ['煤炭', ['煤炭', '煤']],
  ['有色', ['有色', '工业金属', '铜', '铝', '稀土']],
  ['黄金', ['黄金']],
  ['钢铁', ['钢铁', '钢']],
  ['石油', ['石油', '油气', '能源']],
  ['红利', ['红利', '股息']],
  ['央企国企', ['央企', '国企', '国资']],
  ['价值', ['价值']],
  ['成长', ['成长']],
  ['宽基-沪深300', ['沪深300']],
  ['宽基-中证500', ['中证500']],
  ['宽基-中证1000', ['中证1000']],
  ['宽基-中证2000', ['中证2000']],
  ['宽基-A500', ['A500']],
  ['宽基-上证50', ['上证50']],
  ['宽基-上证180', ['上证180']],
  ['宽基-上证指数', ['上证指数', '上证综指']],
  ['宽基-深证100', ['深证100']],
  ['宽基-创业板50', ['创业板50']],
  ['宽基-创业板', ['创业板']],
  ['宽基-科创50', ['科创50']],
  ['宽基-科创100', ['科创100']],
  ['宽基-双创', ['双创']],
  ['港股宽基', ['恒生', '港股', 'H股', '香港']],
  ['中概', ['中概']],
  ['美股宽基', ['纳斯达克', '纳指', '标普', '道琼斯']],
  ['宽基-中证', ['中证']],
];

/* 首页 ETF 榜候选池：先多取再按行业归并，避免去重后不足 10 只 */
const ETF_INDUSTRY_POOL = 60;

/* 纯函数：ETF 名称 → 行业归并 key；无法识别返回空串（按独立标的处理，不参与归并） */
function etfIndustryKey(name) {
  const src = String(name || '');
  if (!src) return '';
  for (const [key, words] of ETF_INDUSTRY_RULES) {
    if (words.some((w) => src.includes(w))) return key;
  }
  return '';
}

/* 纯函数：同一行业只保留成交额最大的一只，结果按成交额降序截断到 size */
function dedupeEtfByIndustry(rows, size = ETF_BOARD_SIZE) {
  const n = Math.max(0, Math.round(Number(size) || 0));
  const list = (Array.isArray(rows) ? rows : [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => (num(b.amount, 0) || 0) - (num(a.amount, 0) || 0));
  const seen = new Set();
  const out = [];
  for (const s of list) {
    if (out.length >= n) break;
    const key = etfIndustryKey(s.name);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(s);
  }
  return out;
}

/* ---------------- 数据层 ---------------- */

/* 纯函数：ETF 榜单行 → 带行情的 etf stock 对象
   复用 normalizeScreenerRow 的代码清洗与 ST 过滤，附加榜单指标并强制 kind='etf' */
function normalizeEtfRow(r) {
  const base = normalizeScreenerRow(r);
  if (!base) return null;
  /* f13=1 沪市 / 0 深市，以接口市场号为准，避免纯代码段误判 */
  const mk = r.f13 === 1 || r.f13 === '1' ? 'sh' : aSharePrefix(base.code);
  const quoteKey = mk + base.code;
  return {
    ...base,
    kind: 'etf',
    quoteKey,
    klineCode: quoteKey,
    marketCap: num(r.f20) != null ? num(r.f20) : base.marketCap, // 元，规模
    price: num(r.f2),
    changePct: num(r.f3),
    amount: num(r.f6), // 成交额（元）
  };
}

/* ETF 榜（场内基金），按成交额排序：新浪 etf_hq_fund 主源 → 东财 clist 备援（v3.0.1 对调）。
   两源均对齐为东财 f 字段后复用 normalizeEtfRow。
   scope 用于区分首页热门榜与高分榜候选池，避免不同 size 共用缓存键。 */
function getEtfBoard(size = ETF_BOARD_SIZE, scope = 'board', force = false) {
  const n = clamp(Math.round(Number(size) || ETF_BOARD_SIZE), 5, 100);
  return cached(`etf-${scope}:${n}`, ETF_BOARD_TTL, async () => {
    const result = await fetchBoardRows('etf', 'etf_hq_fund', 'amount', n);
    return result.rows
      .map((r) => normalizeEtfRow(r))
      .filter((s) => s && Number.isFinite(s.price))
      .slice(0, n);
  }, force);
}

/* 首页 ETF 榜候选池（60 只，单次请求）：去重前的大池子，同时供研判页快照匹配 */
function getEtfIndustryPool(force = false) {
  return getEtfBoard(ETF_INDUSTRY_POOL, 'industry-pool', force);
}

/* 首页 ETF 热门榜：候选池按行业归并，同一行业只保留成交额最大的一只 */
function getEtfIndustryBoard(size = ETF_BOARD_SIZE, force = false) {
  const n = clamp(Math.round(Number(size) || ETF_BOARD_SIZE), 5, 30);
  return cached(
    `etf-industry-board:${n}`,
    ETF_BOARD_TTL,
    async () => dedupeEtfByIndustry(await getEtfIndustryPool(force), n),
    force
  );
}

/* 从 ETF 名称推断行业主题词（供行业研报映射，纯函数） */
function etfThemeOf(name) {
  const src = String(name || '');
  const hit = ETF_THEME_HINTS.find((k) => src.includes(k));
  return hit || '';
}

/* 拉取 ETF 的行业研报（用于「行业景气度」维度）与新闻。
   行业映射：名称主题词 → findIndustryCode → getIndustryReports */
function getEtfFundamentals(stock, quote) {
  const theme = etfThemeOf(stock.name);
  const mapped = findIndustryCode(theme);
  const industryReports = mapped
    ? getIndustryReports(mapped.code, mapped.name, { months: 6, pageSize: 20 }).catch(() => ({
        supported: true,
        hits: 0,
        list: [],
        industryName: mapped.name,
      }))
    : Promise.resolve({ supported: false, hits: 0, list: [], industryName: theme });
  const news = getNews(stock).catch(() => []);
  return Promise.all([industryReports, news]).then(([reports, newsList]) => ({
    theme,
    mapped,
    reports,
    news: newsList,
  }));
}

/* ---------------- 专属评分（纯函数，可离线测试） ---------------- */

function scoreEtfTechnical(technical) {
  if (!technical || !technical.consensus || !technical.consensus.available || !Number.isFinite(technical.consensus.score)) {
    return { available: false, note: '日 K 数据不足，技术动量不计入', reasons: [] };
  }
  const c = technical.consensus;
  const score = clamp(Math.round(c.score), 0, 100);
  const availableDims = technical.dims.filter((d) => d.available);
  const bull = technical.dims.filter((d) => d.available && d.dir === 'bullish').length;
  const bear = technical.dims.filter((d) => d.available && d.dir === 'bearish').length;
  return {
    available: true,
    score,
    note: `${availableDims.length}/5 维可用 · 偏多 ${bull} / 偏空 ${bear}`,
    reasons: [
      `五维技术信号等权合成 ${score} 分（趋势/动量/随机/波动/量价）。`,
      `当前偏多 ${bull} 项、偏空 ${bear} 项，其余中性；方向一致性${bull >= 4 ? '较强' : bear >= 4 ? '偏空一致' : '一般'}。`,
      '基于前复权日 K 本地计算，存在滞后与钝化可能。',
    ],
  };
}

function scoreEtfScale(stock, quote, boardMeta) {
  const cap = num((boardMeta && boardMeta.marketCap) || (quote && quote.marketCap));
  const amount = num((boardMeta && boardMeta.amount) || (quote && quote.amount));
  const capYi = Number.isFinite(cap) ? cap / 1e8 : null; // 亿元
  const amountYi = Number.isFinite(amount) ? amount / 1e8 : null;
  if (capYi === null && amountYi === null) {
    return { available: false, note: '规模与成交额数据缺失', reasons: [] };
  }
  /* 规模分档：ETF 规模越大，流动性与跟踪稳定性通常越好 */
  const scaleScore = capYi === null ? null : band(capYi, [
    [200, 100], [100, 92], [50, 84], [20, 74], [10, 62], [5, 50], [2, 38], [1, 26],
  ], 16);
  /* 成交额分档：日成交额越高，买卖冲击成本越低 */
  const liqScore = amountYi === null ? null : band(amountYi, [
    [10, 100], [5, 90], [2, 80], [1, 70], [0.5, 58], [0.2, 46], [0.05, 34],
  ], 22);
  const parts = [];
  let w = 0;
  if (scaleScore !== null) { parts.push(scaleScore * 0.55); w += 0.55; }
  if (liqScore !== null) { parts.push(liqScore * 0.45); w += 0.45; }
  const score = Math.round(parts.reduce((a, b) => a + b, 0) / w);
  const reasons = [];
  if (capYi !== null) reasons.push(`最新规模约 ${capYi >= 1 ? capYi.toFixed(1) + ' 亿' : (capYi * 1e4).toFixed(0) + ' 万'}元，规模分 ${scaleScore}。`);
  if (amountYi !== null) reasons.push(`当日成交额约 ${amountYi >= 1 ? amountYi.toFixed(2) + ' 亿' : (amountYi * 1e4).toFixed(0) + ' 万'}元，流动性分 ${liqScore}。`);
  reasons.push('规模与流动性权重 55:45；数据来自东财 ETF 榜单。');
  return {
    available: true,
    score,
    note: `规模 ${capYi !== null ? capYi.toFixed(1) + '亿' : '—'} · 成交 ${amountYi !== null ? amountYi.toFixed(2) + '亿' : '—'}`,
    reasons,
  };
}

function scoreEtfIndustry(reports, mapped) {
  const list = (reports && reports.list) || [];
  if (!list.length || !mapped) {
    return {
      available: false,
      note: mapped ? '所属行业近 6 个月无研报覆盖' : '未能从 ETF 名称识别行业主题',
      reasons: [],
    };
  }
  const rated = list.filter((r) => Number.isFinite(r.ratingScore));
  const buys = rated.filter((r) => r.ratingScore >= 0.75).length;
  const score = Math.round(
    band(list.length, [[12, 96], [8, 88], [5, 78], [3, 68], [2, 56], [1, 42]], 42) * 0.5 +
      (rated.length ? (rated.reduce((a, r) => a + r.ratingScore * 100, 0) / rated.length) : 50) * 0.5
  );
  const note = `${mapped.name} · 近 6 月 ${list.length} 篇${rated.length ? ` · 买入/增持 ${buys} 篇` : ''}`;
  return {
    available: true,
    score: clamp(score, 0, 100),
    note,
    reasons: [
      `按 ETF 主题「${mapped.name}」映射至东财行业，检索近 6 个月行业研报 ${list.length} 篇。`,
      rated.length
        ? `已评级 ${rated.length} 篇，买入/增持 ${buys} 篇，评级均值 ${Math.round(rated.reduce((a, r) => a + r.ratingScore * 100, 0) / rated.length)}。`
        : '研报未提供可识别评级，评级子项按中性处理。',
      '行业景气度为研报文本的粗略代理，仅代表机构覆盖热度与评级倾向，不代表指数未来涨跌。',
    ],
  };
}

function scoreEtfCapital(quote, boardMeta) {
  const vr = num((quote && quote.volumeRatio) || (boardMeta && boardMeta.volumeRatio));
  const amount = num((boardMeta && boardMeta.amount) || (quote && quote.amount));
  const cap = num((boardMeta && boardMeta.marketCap) || (quote && quote.marketCap));
  const turnover = Number.isFinite(amount) && Number.isFinite(cap) && cap > 0 ? (amount / cap) * 100 : null;
  if (!Number.isFinite(vr) && turnover === null) {
    return { available: false, note: '量比与换手数据缺失', reasons: [] };
  }
  let sum = 0;
  let w = 0;
  const reasons = [];
  if (Number.isFinite(vr)) {
    const s = band(vr, [[3, 96], [2, 88], [1.5, 78], [1, 68], [0.7, 56], [0.4, 42]], 34);
    sum += s * 0.6;
    w += 0.6;
    reasons.push(`量比 ${vr.toFixed(2)}，量能分 ${s}。`);
  }
  if (turnover !== null) {
    const s = band(turnover, [[15, 94], [8, 86], [4, 76], [2, 66], [1, 54], [0.3, 40]], 28);
    sum += s * 0.4;
    w += 0.4;
    reasons.push(`成交额/规模 约 ${turnover.toFixed(2)}%，活跃度分 ${s}。`);
  }
  reasons.push('量比权重 60%、换手代理 40%；ETF 资金净流入字段多数为空，故不纳入评分。');
  return {
    available: true,
    score: Math.round(sum / w),
    note: `量比 ${Number.isFinite(vr) ? vr.toFixed(2) : '—'}${turnover !== null ? ` · 换手 ${turnover.toFixed(2)}%` : ''}`,
    reasons,
  };
}

function scoreEtfNews(news) {
  const s = analyzeSentiment(news);
  if (!s.total) return { available: false, note: '暂未获取到相关新闻', reasons: [] };
  const score = Math.round(s.score);
  return {
    available: true,
    score,
    note: `${s.total} 条 · 正 ${s.pos} / 中 ${s.neu} / 负 ${s.neg}`,
    reasons: [
      `共 ${s.total} 条相关新闻：正面 ${s.pos}、中性 ${s.neu}、负面 ${s.neg}。`,
      s.pos || s.neg ? `情绪净值 ${s.pos - s.neg}，换算得分 ${score}。` : '未命中明显正负面关键词，按中性处理。',
      '新闻情绪与 ETF 净值涨跌无必然因果关系。',
    ],
  };
}

/* 主入口：ETF 五维综合评分。低覆盖惩罚：coverage<100 时按 factor 折算 */
function computeEtfScore({ quote, kline, technical, fundamentals, boardMeta } = {}) {
  const reports = fundamentals && fundamentals.reports;
  const mapped = fundamentals && fundamentals.mapped;
  const news = fundamentals && fundamentals.news;
  const results = {
    technical: scoreEtfTechnical(technical),
    scale: scoreEtfScale(null, quote, boardMeta),
    industry: scoreEtfIndustry(reports, mapped),
    capital: scoreEtfCapital(quote, boardMeta),
    news: scoreEtfNews(news),
  };
  const dims = ETF_DIM_META.map((meta) => {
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
  const cov = coverageMeta(Math.round(weightSum)); // 权重合计即 100，覆盖度直接等于 weightSum
  const coverage = cov.coverage;
  let total = null;
  if (weightSum > 0) {
    const weighted = available.reduce((a, d) => a + d.score * d.weight, 0) / weightSum;
    /* FR-18.4：与个股 / 加密共用同一覆盖度折算 */
    total = Math.round(weighted * cov.factor);
  }
  const verdict = verdictFor(total === null ? 0 : total);
  const sorted = available.slice().sort((a, b) => b.score - a.score);
  let desc = total === null ? '有效数据不足，暂不给出综合分。' : verdict.desc + '。';  if (sorted.length >= 2) {
    desc += `最强项为${sorted[0].name}（${sorted[0].score}），最弱项为${sorted[sorted.length - 1].name}（${
      sorted[sorted.length - 1].score
    }）。`;
  }
  if (coverage < 100) {
    desc += `当前数据覆盖 ${coverage}%，缺失维度已按覆盖度折算。`;
  }
  return {
    total,
    verdict,
    dims,
    coverage,
    comparable: cov.comparable,
    desc,
    missing: dims.filter((d) => !d.available).map((d) => d.short),
    createdAt: new Date(),
    kind: 'etf',
  };
}

/* ---------------- ETF 高分榜（反向筛选，与个股高分榜对称） ---------------- */

/* 候选池：ETF 热门榜放大到指定规模，独立缓存命名空间，不与首页 10 只榜互相污染 */
function getEtfScreenerCandidates(size = ETF_SCREENER_DEFAULT_SIZE) {
  return getEtfBoard(size, 'screener');
}

/* 纯函数：对单只 ETF 复用与 ETF 研判页完全相同的五维评分引擎 */
function scoreEtfCandidate({ quote, kline, technical, fundamentals, boardMeta }) {
  return computeEtfScore({ quote, kline, technical, fundamentals, boardMeta });
}

/* 拉取单只 ETF 的五行数据；任一单项失败降级为 null，不阻断整轮扫描。
   规模/成交额直接复用候选行 boardMeta，不额外请求 */
async function fetchEtfCandidateData(stock, quote) {
  const [kline, fundamentals] = await Promise.all([
    getKline(stock, quote).catch(() => null),
    getEtfFundamentals(stock, quote).catch(() => null),
  ]);
  const technical = analyzeTechnical(kline && kline.points);
  return { kline, fundamentals, technical };
}

/* 主流程：ETF 候选池 → 批量行情 → 受控并发评分 → 排名。
   onProgress(done, total, row) 逐只回调；shouldStop() 返回 true 时中止。
   排名/阈值筛选复用 24-screener.js 的通用纯函数（仅依赖 score.total 与 stock.code）。 */
async function runEtfScreener({ size = ETF_SCREENER_DEFAULT_SIZE, onProgress, shouldStop } = {}) {
  const candidates = await getEtfScreenerCandidates(size);
  if (!candidates.length) throw new Error('ETF 热门榜单暂不可用，请稍后重试');

  if (shouldStop && shouldStop()) {
    return { rows: [], ranAt: new Date(), candidates: candidates.length, stopped: true };
  }

  const quoteMap = await getQuoteBatch(candidates.map((s) => s.quoteKey));
  const usable = candidates.filter((s) => quoteMap.has(s.quoteKey));
  if (!usable.length) throw new Error('ETF 行情接口暂不可用，请稍后重试');

  const rows = [];
  let cursor = 0;
  let done = 0;
  const worker = async () => {
    while (cursor < usable.length) {
      if (shouldStop && shouldStop()) return;
      const stock = usable[cursor++];
      const quote = quoteMap.get(stock.quoteKey);
      let row;
      try {
        const data = await fetchEtfCandidateData(stock, quote);
        row = {
          stock,
          quote,
          kline: data.kline,
          boardMeta: stock,
          score: scoreEtfCandidate({ quote, ...data, boardMeta: stock }),
        };
      } catch (e) {
        row = { stock, quote, boardMeta: stock, score: computeEtfScore({ quote, boardMeta: stock }) };
      }
      rows.push(row);
      done += 1;
      if (onProgress) onProgress(done, usable.length, row);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(ETF_SCREENER_CONCURRENCY, usable.length) }, () => worker())
  );

  const stopped = !!(shouldStop && shouldStop());
  return {
    rows: rankScreenerRows(rows),
    ranAt: new Date(),
    candidates: candidates.length,
    scanned: usable.length,
    failed: rows.filter((r) => !r.score || !Number.isFinite(r.score.total)).length,
    stopped,
  };
}
