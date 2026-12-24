#!/usr/bin/env node
/**
 * K 线组件冒烟测试：拉取真实接口数据 → renderCandlestick → 校验输出。
 * 运行：node scripts/test-candle.js（需要联网）
 * 任一断言失败则以退出码 1 结束，可作构建前回归门禁。
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.resolve(__dirname, '..');

/* 最小 DOM 桩：渲染函数本身不依赖 DOM，交互挂载（hydrateCandles）才依赖 */
global.document = {
  querySelectorAll: () => [],
  querySelector: () => null,
  createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
  head: { appendChild() {} },
};

const src = path.join(root, 'src', 'js');
vm.runInThisContext(fs.readFileSync(path.join(src, '00-utils.js'), 'utf8'), { filename: '00-utils.js' });
/* 图标与渲染层：emptyState 转义属可离线验证的纯函数（v2.5） */
vm.runInThisContext(fs.readFileSync(path.join(src, '01-icons.js'), 'utf8'), { filename: '01-icons.js' });
/* 指标词典：文案与渲染 helper 属纯函数，可离线校验（v2.13） */
vm.runInThisContext(fs.readFileSync(path.join(src, '05-glossary.js'), 'utf8'), { filename: '05-glossary.js' });
/* 品种简介层：纯函数可离线校验（DOM 挂载不在测试中调用） */
vm.runInThisContext(fs.readFileSync(path.join(src, '07-profile.js'), 'utf8'), { filename: '07-profile.js' });
vm.runInThisContext(fs.readFileSync(path.join(src, '31-render-analysis.js'), 'utf8'), { filename: '31-render-analysis.js' });
/* 内置凭据层：用测试夹具替换构建期注入的密文，避免测试依赖本机 keys.local.json（v2.14） */
const demoPlain = 'P2-test-key-123';
const demoSalt = Buffer.from([7, 19, 33, 47, 61, 75, 89, 103]);
const demoData = Buffer.from(demoPlain, 'utf8').map((b, i) => b ^ demoSalt[i % demoSalt.length]);
const demoBlobs = JSON.stringify([{ id: 'demo', s: demoSalt.toString('base64'), d: demoData.toString('base64') }]);
const embSrc = fs
  .readFileSync(path.join(src, '06-embedded-keys.js'), 'utf8')
  .replace("'__SL_EMBEDDED_KEYS__'", () => JSON.stringify(demoBlobs));
vm.runInThisContext(embSrc, { filename: '06-embedded-keys.js' });
/* 数据层：emSecid / EM_KLT / parseEmKlines 等纯函数可离线验证（网络函数不在测试中调用） */
vm.runInThisContext(fs.readFileSync(path.join(src, '10-api.js'), 'utf8'), { filename: '10-api.js' });
vm.runInThisContext(fs.readFileSync(path.join(src, '22-indicators.js'), 'utf8'), { filename: '22-indicators.js' });
vm.runInThisContext(fs.readFileSync(path.join(src, '21-charts.js'), 'utf8'), { filename: '21-charts.js' });
vm.runInThisContext(fs.readFileSync(path.join(src, '23-technical.js'), 'utf8'), { filename: '23-technical.js' });
vm.runInThisContext(fs.readFileSync(path.join(src, '20-scoring.js'), 'utf8'), { filename: '20-scoring.js' });
/* 高分榜引擎：纯函数部分（normalize / rank / filter）可离线验证；网络函数不在测试中调用 */
vm.runInThisContext(fs.readFileSync(path.join(src, '24-screener.js'), 'utf8'), { filename: '24-screener.js' });
/* 首页双榜单：normalizeHotlistRow 为纯函数，可离线验证 */
vm.runInThisContext(fs.readFileSync(path.join(src, '25-hotlists.js'), 'utf8'), { filename: '25-hotlists.js' });
/* ETF 研判：数据层与评分纯函数可离线验证（网络函数不在测试中调用） */
vm.runInThisContext(fs.readFileSync(path.join(src, '26-etf.js'), 'utf8'), { filename: '26-etf.js' });
/* 加密研判：数据解析、别名与五维评分纯函数可离线验证（网络函数不在测试中调用） */
vm.runInThisContext(fs.readFileSync(path.join(src, '27-crypto.js'), 'utf8'), { filename: '27-crypto.js' });
/* 大宗商品：品种映射、别名、行情解析与商品 K 线周期可离线验证（网络函数不在测试中调用） */
vm.runInThisContext(fs.readFileSync(path.join(src, '28-commodity.js'), 'utf8'), { filename: '28-commodity.js' });
/* 首页渲染层：数据源标注为纯字符串函数，可离线校验；榜单请求不在测试中触发 */
vm.runInThisContext(fs.readFileSync(path.join(src, '30-render-home.js'), 'utf8'), { filename: '30-render-home.js' });
/* 择时信号层：事件检测、阶段判定、多周期共振与覆盖度折算均为纯函数（零请求/零 DOM） */
vm.runInThisContext(fs.readFileSync(path.join(src, '29-timing.js'), 'utf8'), { filename: '29-timing.js' });
/* 技术研判渲染层：择时状态卡为纯字符串渲染，可离线校验 HTML 结构 */
vm.runInThisContext(fs.readFileSync(path.join(src, '32-render-technical.js'), 'utf8'), { filename: '32-render-technical.js' });
/* 择时工作台渲染层：页面 / 表格 / 事件流为纯字符串渲染，可离线校验（50-main.js 因 init() 副作用不加载） */
vm.runInThisContext(fs.readFileSync(path.join(src, '38-render-timing-workbench.js'), 'utf8'), { filename: '38-render-timing-workbench.js' });

/* 选股台：条件解析、过滤与日线判定均为纯函数；页面渲染依赖 state 桩（v3.2） */
global.state = { picker: { query: '', plan: null, result: null, running: false } };
vm.runInThisContext(fs.readFileSync(path.join(src, '40-picker.js'), 'utf8'), { filename: '40-picker.js' });
vm.runInThisContext(fs.readFileSync(path.join(src, '41-render-picker.js'), 'utf8'), { filename: '41-render-picker.js' });

const enc = encodeURIComponent;
let failures = 0;

function check(label, ok, detail = '') {
  if (ok) {
    console.log(`  ✓ ${label}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${label}${detail ? ' — ' + detail : ''}`);
  }
}

/* 冒烟测例直接走应用真实取数链路（腾讯 qfq → 不复权 → 新浪日线兜底），
   不再自建 push2his 请求：push2his 已下线，自建请求会让测例长期假失败，
   也测不到用户实际使用的降级路径。 */
async function fetchKline(key, period) {
  const market = /^hk/i.test(key) ? 'HK' : /^us/i.test(key) ? 'US' : 'A';
  const code = key.replace(/^(sh|hk|sz|bj|us)/i, '');
  const kline = await getKline({ market, code, klineCode: key, rawCode: key }, { rawCode: key }, period);
  return kline.points;
}

function auditCandlestick(html, expectBars) {
  const problems = [];
  const bars = (html.match(/class="candle /g) || []).length;
  const vols = (html.match(/class="vol-bar/g) || []).length;
  if (!html) problems.push('渲染结果为空');
  if (/NaN|Infinity|undefined/.test(html)) problems.push('输出含 NaN/Infinity/undefined');
  if (bars !== vols) problems.push(`蜡烛 ${bars} 与量柱 ${vols} 数量不一致`);
  if (expectBars && bars !== expectBars) problems.push(`蜡烛数 ${bars} ≠ 预期 ${expectBars}`);
  if (!(html.includes('candle-ma ma20') && html.includes('candle-ma ma60'))) problems.push('缺少 MA20/MA60 均线路径');
  if (!html.includes('candle-cross-v') || !html.includes('candle-cross-h')) problems.push('缺少十字光标元素');
  if (!html.includes('candle-hover-layer')) problems.push('缺少悬浮交互层');
  if (!html.includes('candle-tip')) problems.push('缺少详情浮层');
  if (!html.includes('aria-label=')) problems.push('缺少 aria-label');
  return { problems, bars };
}

(async () => {
  console.log('K 线组件冒烟测试（真实接口）');
  const cases = [
    ['A股 日K', 'sh600519', 'day', false, 240],
    ['A股 周K', 'sh600519', 'week', false, 260],
    ['A股 月K', 'sh600519', 'month', false, 140],
    ['港股 日K', 'hk00700', 'day', false, 240],
    ['美股 日K', 'usAAPL.OQ', 'day', true, 240],
    ['美股 周K', 'usAAPL.OQ', 'week', true, 260],
    /* 分钟档：v2.15 修掉腾讯 mkline 的周期写法错误（60m→m60），此前这三档全线 param error */
    ['A股 60分', 'sh600519', '60m', false, 180],
    ['A股 15分', 'sh600519', '15m', false, 180],
    ['A股 5分', 'sh600519', '5m', false, 180],
    ['ETF 5分', 'sh510300', '5m', false, 180],
  ];
  for (const [label, key, period, isUS, win] of cases) {
    try {
      const pts = await fetchKline(key, period);
      const html = renderCandlestick(pts, { window: win });
      /* 窗口是上限：真实接口返回不足 win 根时（如月线只回溯到上市初期），蜡烛数应等于实际根数 */
      const { problems, bars } = auditCandlestick(html, Math.min(win, pts.length));
      if (pts.length < 60) problems.push(`有效数据仅 ${pts.length} 根，不足以验证蜡烛图`);
      check(`${label}（数据 ${pts.length} 根 → 蜡烛 ${bars} 根）`, !problems.length, problems.join('; '));
    } catch (err) {
      failures += 1;
      console.error(`  ✗ ${label} — 接口失败: ${err.message}`);
    }
  }

  console.log('边界与降级');
  /* 分钟线日期必须带时分，否则横轴与浮层会退化成纯日期、看不出 5/15/60 分差别 */
  try {
    const m5 = await fetchKline('sh600519', '5m');
    const shaped = m5.every((p) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(p.date));
    check(`分钟线日期带时分（${m5.length} 根，首根 ${m5[0] && m5[0].date}）`, shaped);
    check('分钟刻度为 5 的倍数', m5.every((p) => Number(p.date.slice(14, 16)) % 5 === 0));
  } catch (err) {
    failures += 1;
    console.error(`  ✗ 分钟线日期格式 — 接口失败: ${err.message}`);
  }
  /* 北交所与港美股明确置灰：分时接口不覆盖，必须报错而不是返回空图 */
  try {
    await fetchKline('bj430047', '5m');
    check('北交所分钟线明确报错', false, '应抛错但返回了数据');
  } catch (err) {
    check('北交所分钟线明确报错', /北交所暂无免费分钟线/.test(err.message), err.message);
  }
  const one = renderCandlestick([{ date: '2026-01-01', open: 1, close: 1, high: 1, low: 1, volume: 1 }], {});
  check('单根数据返回空（触发 sparkline 降级）', one === '');
  check('null 数据返回空', renderCandlestick(null, {}) === '');
  const dirty = Array.from({ length: 40 }, (_, i) => ({ date: `d${i}`, open: NaN, close: i, high: 'x', low: null, volume: undefined }));
  check('脏数据被过滤不产生非法输出', renderCandlestick(dirty, { window: 40 }) === '');
  const okRows = Array.from({ length: 60 }, (_, i) => ({
    date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
    open: 10 + i * 0.1,
    close: 10.05 + i * 0.1,
    high: 10.2 + i * 0.1,
    low: 9.9 + i * 0.1,
    volume: 1000 + i,
  }));
  const small = renderCandlestick(okRows, { window: 60 });
  check('60 根合成数据渲染 60 根蜡烛', auditCandlestick(small, 60).bars === 60);

  console.log('技术指标引擎（FR-4）');
  const closes = okRows.map((p) => p.close);
  const highs = okRows.map((p) => p.high);
  const lows = okRows.map((p) => p.low);
  const macd = macdCalc(closes);
  check('MACD 三序列等长且有限', macd.dif.length === closes.length && macd.dif.every(Number.isFinite) && macd.hist.every(Number.isFinite));
  check('MACD 零轴以上为正柱（单调上涨序列）', macd.hist[macd.hist.length - 1] > 0);
  const kdj = kdjCalc(highs, lows, closes);
  check('KDJ 的 K/D/J ∈ [0,100] 附近且有限', kdj.k.every((v) => Number.isFinite(v) && v >= -1e-6 && v <= 100 + 1e-6));
  const rsi = rsiCalc(closes);
  check('RSI 单调上涨序列末值接近 100', rsi.fast[rsi.fast.length - 1] > 95);
  const boll = bollCalc(closes);
  const lastOk = closes.length - 1;
  check('BOLL 上轨 > 中轨 > 下轨', boll.up[lastOk] > boll.mid[lastOk] && boll.mid[lastOk] > boll.low[lastOk]);
  const shortRows = okRows.slice(0, 10);
  check('MACD 数据不足 34 根时档位不可用', !subAvailable('macd', shortRows.length) && subAvailable('macd', 34));
  check('KDJ 数据不足 9 根时档位不可用', !subAvailable('kdj', 8) && subAvailable('kdj', 9));

  console.log('副图/BOLL 渲染（FR-4.1 ~ FR-4.5）');
  for (const sub of ['volume', 'macd', 'kdj', 'rsi']) {
    const html = renderCandlestick(okRows, { window: 60, sub, boll: sub === 'macd' });
    const hasPanel = sub === 'volume' ? html.includes('vol-bar') : html.includes('sub-line');
    const hasBoll = sub === 'macd' ? html.includes('candle-boll') : !html.includes('candle-boll');
    check(`副图 ${sub.toUpperCase()} 渲染${sub === 'macd' ? ' + BOLL 叠加' : ''}`, hasPanel && hasBoll && !/NaN|undefined/.test(html));
  }
  const tooShort = renderCandlestick(shortRows, { window: 10, sub: 'macd' });
  check('数据不足时副图档位安全降级为量', tooShort.includes('vol-bar') && !tooShort.includes('sub-line'));

  console.log('目标价锚点（FR-5）');
  const baseTargets = { high: 12.5, mid: 11.8, low: 11.2, count: 5 };
  const withTargets = renderCandlestick(okRows, { window: 60, targets: baseTargets });
  const anchorLines = (withTargets.match(/class="target-line"/g) || []).length;
  check('常规目标价绘制 3 条锚线', anchorLines === 3 && withTargets.includes('目标高 12.50'));
  const crazy = renderCandlestick(okRows, { window: 60, targets: { high: 900, mid: 500, low: 400, count: 3 } });
  check('离谱目标价（超 60% 跨度）不绘制锚线', !(crazy.match(/class="target-line"/g) || []).length);
  check('无目标价时不渲染锚点', !(renderCandlestick(okRows, { window: 60 }).match(/target-line/g) || []).length);
  const half = renderCandlestick(okRows, { window: 60, targets: { high: 12.5, mid: 11.8, low: 300, count: 3 } });
  check('混合目标价只绘制区间内的锚线', (half.match(/class="target-line"/g) || []).length === 2);

  console.log('技术研判引擎（FR-7，离线合成数据）');
  /* 合成 90 根温和上涨、量能配合的行情，验证五维度全部可用且方向合理 */
  const techRows = Array.from({ length: 90 }, (_, i) => ({
    date: `2026-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
    open: 10 + i * 0.08,
    close: 10.05 + i * 0.08,
    high: 10.2 + i * 0.08,
    low: 9.9 + i * 0.08,
    volume: 1000 + i * 12,
  }));
  const tech = analyzeTechnical(techRows);
  check('技术模块输出 5 个维度', tech.dims.length === 5 && tech.dims.every((d) => d.key));
  check('充足数据下各维度均可用', tech.dims.every((d) => d.available), tech.dims.filter((d) => !d.available).map((d) => d.key).join(','));
  check('各维度得分在 0-100 且无 NaN', tech.dims.every((d) => Number.isFinite(d.score) && d.score >= 0 && d.score <= 100));
  check('各维度信号方向合法', tech.dims.every((d) => ['bullish', 'bearish', 'neutral'].includes(d.dir)));
  check('综合研判可用且分数合法', tech.consensus.available && Number.isFinite(tech.consensus.score) && tech.consensus.score >= 0 && tech.consensus.score <= 100);
  check('上涨行情趋势维度偏多', tech.dims.find((d) => d.key === 'trend').dir === 'bullish');
  check('每个可用维度均含可解释依据', tech.dims.every((d) => d.details.length >= 2));
  check('JSON 序列化无 NaN/Infinity', !/NaN|Infinity/.test(JSON.stringify(tech)));
  const techShort = analyzeTechnical(okRows.slice(0, 8));
  check('数据不足时五维度降级为不可用', techShort.dims.every((d) => !d.available) && !techShort.consensus.available);
  const techNull = analyzeTechnical(null);
  check('null 输入安全降级', techNull.rows === 0 && techNull.dims.length === 5);
  /* 外盘期货日线整列为 0 成交量：量价维度必须带 dir='unavailable'，否则渲染层报错并清空 K 线图 */
  const noVolRows = techRows.map((r) => ({ ...r, volume: 0 }));
  const techNoVol = analyzeTechnical(noVolRows);
  const volDim = techNoVol.dims.find((d) => d.key === 'volume');
  check('无量数据：量价维度不可用且带合法 dir', volDim && !volDim.available && volDim.dir === 'unavailable' && volDim.score === null);
  check('无量数据：全部维度 dir 均可渲染', techNoVol.dims.every((d) => !!SIGNAL_META[d.dir]));
  check('无量数据：综合研判仍可用（4/5 维）', techNoVol.consensus.available && techNoVol.dims.filter((d) => d.available).length === 4);
  check('无量原因文案指明数据源缺失', /不提供成交量/.test(volDim.reason));
  check('无量数据：技术章节可渲染且标注量价不可用', (() => {
    global.state = { stock: { market: 'COMMODITY', kind: 'commodity', code: 'SI' }, periodKlines: {}, subChart: null, bollOn: false };
    const html = renderTechnicalSectionInner(techNoVol);
    return /量价/.test(html) && /不提供成交量/.test(html) && !/tech-dim-card-\$\{/.test(html);
  })());
  check('无量数据：副图默认退到 MACD、成交量档置灰', (() => {
    global.state = { stock: { market: 'COMMODITY', kind: 'commodity' }, periodKlines: {}, subChart: null, bollOn: false };
    const html = chartSubControls(240, false);
    return /data-sub="macd">MACD/.test(html) && /disabled title="该数据源不提供成交量"[^>]*data-sub="volume"/.test(html);
  })());
  check('外盘期货分钟档位置灰、日周月可用', (() => {
    global.state = { stock: { market: 'COMMODITY', kind: 'commodity' }, klinePeriod: 'day', periodKlines: {}, subChart: null, bollOn: false };
    const html = chartPeriodTabs();
    return /disabled title="外盘期货日线免费源不提供分钟线"/.test(html) && /data-period="week"/.test(html) && !/data-period="week"[^>]*disabled/.test(html);
  })());

  console.log('高分榜 / 反向选股（FR-8，离线纯函数）');
  /* push2 榜单行 → 股票对象 */
  const cand = normalizeScreenerRow({ f12: '600519', f13: '1', f14: '贵州茅台', f6: '123456', f20: '2.1e12' });
  check('候选池正股解析代码与前缀', cand && cand.code === '600519' && cand.quoteKey === 'sh600519');
  check('候选池剔除 ST 标的', normalizeScreenerRow({ f12: '000001', f14: '*ST某某' }) === null);
  check('候选池剔除退市标的', normalizeScreenerRow({ f12: '000002', f14: '某某退' }) === null);
  check('候选池拒绝非法代码', normalizeScreenerRow({ f12: '', f14: '空' }) === null);
  const szCand = normalizeScreenerRow({ f12: '300750', f14: '宁德时代' });
  check('创业板使用 sz 前缀', szCand && szCand.quoteKey === 'sz300750');

  /* 排名：高分优先，无分置末，rank 连续 */
  const mkRow = (code, total) => ({
    stock: { code },
    score: total === null ? { total: null } : computeScore({ market: 'A', quote: { price: 10 } }) && { total },
  });
  const ranked = rankScreenerRows([mkRow('a', 70), mkRow('b', 92), mkRow('c', null), mkRow('d', 81)]);
  check('排名按综合分降序', ranked.map((r) => r.score.total).slice(0, 3).join(',') === '92,81,70');
  check('无分标的排在最末', ranked[ranked.length - 1].score.total === null);
  check('rank 从 1 连续编号', ranked.every((r, i) => r.rank === i + 1));

  /* 阈值筛选：边界包含、过滤无分 */
  const pool = [mkRow('a', 79), mkRow('b', 80), mkRow('c', 95), mkRow('d', null)];
  check('阈值筛选含边界 80 分', filterScreenerRows(pool, 80).length === 2);
  check('阈值 90 仅保留最高分', filterScreenerRows(pool, 90).length === 1);
  check('阈值筛选剔除无分', filterScreenerRows(pool, 60).length === 3);
  check('阈值非数字回退默认 80', filterScreenerRows(pool, 'x').length === 2);
  check('空数组筛选安全', filterScreenerRows(null, 80).length === 0);

  console.log('首页双榜单（FR-9，离线纯函数）');
  const hotRow = normalizeHotlistRow({ f12: '600519', f14: '贵州茅台', f2: '1688.00', f3: '1.23', f6: '5200000000', f62: '320000000' });
  check('热门榜解析现价与涨跌', hotRow && hotRow.price === 1688 && hotRow.changePct === 1.23);
  check('热门榜携带成交额与净流入', hotRow.amount === 5.2e9 && hotRow.netInflow === 3.2e8);
  check('热门榜复用市场前缀', hotRow.quoteKey === 'sh600519');
  const inflowRow = normalizeHotlistRow({ f12: '300750', f14: '宁德时代', f2: '200.50', f3: '-0.50', f6: '1000000000', f62: '-50000000' });
  check('资金榜解析负净流入', inflowRow && inflowRow.netInflow === -5e7 && inflowRow.quoteKey === 'sz300750');
  check('榜单剔除 ST 与非法代码', normalizeHotlistRow({ f12: '000001', f14: 'ST某某', f2: '10' }) === null && normalizeHotlistRow({ f12: '', f2: '10' }) === null);
  check('榜单无现价行被过滤条件识别', !Number.isFinite(normalizeHotlistRow({ f12: '600000', f14: '某股' }).price));

  console.log('数据源多源降级（v2.16，离线纯函数与 mock）');
  check('东财 secid：沪深 A 股市场号正确', emKeyToSecids('sh600519')[0] === '1.600519' && emKeyToSecids('sz300750')[0] === '0.300750' && emKeyToSecids('sz159915')[0] === '0.159915');
  check('东财 secid：港股 116 前缀与美股三候选', emKeyToSecids('hk00700')[0] === '116.00700' && emKeyToSecids('usAAPL').length === 3 && emKeyToSecids('usAAPL')[0] === '105.AAPL');
  const emQuote = parseEmQuote('sz300750', { f43: 20782, f44: 21055, f45: 20576, f46: 20699, f47: 366643, f48: 7560979484, f57: '300750', f58: '宁德时代', f60: 20634, f86: 1797231600, f116: 961635029744, f117: 885441442189, f162: 1118, f167: 249, f168: 85, f169: 148, f170: 72 });
  check('东财行情解析价格涨跌与成交额', emQuote && emQuote.price === 207.82 && emQuote.changePct === 0.72 && emQuote.amount === 7560979484 && emQuote.source === '东方财富' && emQuote.rawCode === '300750');
  check('东财行情时间戳格式化为本地日期时间', /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(emQuote.time) && !emQuote.time.includes('T'));
  check('东财行情缺现价时抛错', (() => { try { parseEmQuote('sz300750', {}); return false; } catch (e) { return true; } })());
  check('榜单排序口径映射成交额与涨幅', EM_RANK_FID.amount === 'f6' && EM_RANK_FID.changepercent === 'f3' && /MK0021/.test(EM_RANK_FS.etf));
  check('新浪榜单剔除北交所与 ST、保留沪深主板创业板科创板', (() => {
    const ok = ['600519', '000001', '300750', '688311', '301287', '002304'].every((c) => isAshareTradable({ code: c, name: 'X' }));
    const bad = ['920222', '430047', '830799', '870204', '880001', '60051'].some((c) => isAshareTradable({ code: c, name: 'X' }));
    return ok && !bad && !isAshareTradable({ code: '600519', name: 'ST茅台' }) && !isAshareTradable({ code: '300750', name: '*ST宁德' }) && !isAshareTradable(null);
  })());
  /* 新浪请求必须破缓存：CDN 命中时响应不带 CORS 头，浏览器会直接拦截。
     只能用 query 参数破缓存——设置 Cache-Control 等非简单头会触发 OPTIONS 预检，新浪不支持。 */
  await (async () => {
    const realFetch = global.fetch;
    let seenUrl = '', seenHeaders = null;
    global.fetch = async (url, opts) => {
      seenUrl = String(url);
      seenHeaders = (opts && opts.headers) || null;
      const body = JSON.stringify([{ code: '600519', name: 'AAA', trade: '1688', changepercent: '1.2', amount: '5e9' }]);
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(body, 'utf8') };
    };
    try {
      const rows = await fetchSinaRank('hs_a', 'changepercent', 10);
      check('新浪榜单请求带破缓存参数并按 4 倍取数', /_t=\d+/.test(seenUrl) && /num=40/.test(seenUrl) && rows.length === 1);
      check('新浪请求不设非简单头（避免触发 CORS 预检）', !seenHeaders || !('Cache-Control' in seenHeaders));
    } finally {
      global.fetch = realFetch;
    }
  })();
  /* mock：新浪成功时不触达东财；新浪失败时降级东财并标注来源 */
  const realFetchJSON = global.fetchJSON;
  const realFetchSina = global.fetchSinaRank;
  try {
    let emCalled = 0;
    global.fetchJSON = async () => { emCalled++; return { data: { diff: [{ f12: '600519', f14: '贵州茅台', f2: '1688', f3: '1.2', f6: '5e9' }] } }; };
    global.fetchSinaRank = async () => [{ code: '000001', name: '平安银行', trade: '12.3', changepercent: '0.5', amount: '1e9' }];
    const ok = await fetchBoardRows('a', 'hs_a', 'amount', 10);
    check('榜单新浪成功时优先返回新浪且不调用东财', ok.source === '新浪财经' && ok.rows[0].f12 === '000001' && ok.rows[0].f2 === '12.3' && emCalled === 0);
    global.fetchSinaRank = async () => { throw new Error('sina down'); };
    global.fetchJSON = async () => ({ data: { diff: [{ f12: '600519', f14: '贵州茅台', f2: '1688', f3: '1.2', f6: '5e9' }] } });
    const fb = await fetchBoardRows('a', 'hs_a', 'amount', 10);
    check('榜单新浪失败时降级东财', fb.source === '东方财富' && /sina down/.test(fb.failed) && fb.rows[0].f12 === '600519');
  } finally {
    global.fetchJSON = realFetchJSON;
    global.fetchSinaRank = realFetchSina;
  }

  console.log('数据源标注（v2.16，离线纯函数）');
  const srcBadge = sourceBadgeHTML('行情', '新浪财经', ['腾讯财经', '东方财富', '新浪财经']);
  check('来源标签同时展示实际来源与降级链', /行情：/.test(srcBadge) && /新浪财经/.test(srcBadge) && /备选 腾讯财经 → 东方财富 → 新浪财经/.test(srcBadge) && /title="数据来源：新浪财经｜取数优先级：腾讯财经 → 东方财富 → 新浪财经"/.test(srcBadge));
  check('来源标签对输入做 HTML 转义', !/<script/i.test(sourceBadgeHTML('行情', '<script>alert(1)</script>')) && /&lt;script&gt;/i.test(sourceBadgeHTML('行情', '<script>alert(1)</script>')));
  check('榜单来源标签按固定/降级来源生成', /东方财富涨停池/.test(boardSourceHTML('limit')) && /Binance/.test(boardSourceHTML('crypto')) && /腾讯财经/.test(boardSourceHTML('commodity')));
  const sourceDir = homeSourceDirectoryHTML();
  check('首页数据源面板覆盖各业务模块', /每个数字来自哪里/.test(sourceDir) && ['腾讯财经', '东方财富', '新浪财经', 'Binance', 'Gate', 'alternative.me', 'DefiLlama', '本地计算'].every((s) => sourceDir.includes(s)));
  const homeSource = fs.readFileSync(path.join(src, '30-render-home.js'), 'utf8');
  check('首页热词行标注实际行情源', /hot-source/.test(homeSource) && /sourceBadgeHTML\('行情', '腾讯财经'/.test(homeSource) && /sourceBadgeHTML\('行情', 'Binance'/.test(homeSource));

  console.log('涨停板（v2.16，离线纯函数）');
  const baseDay = new Date(2026, 11, 10, 10, 0);
  check('涨停池日期按本地日历回退', limitUpDateStr(0, baseDay) === '20261210' && limitUpDateStr(2, baseDay) === '20261208' && limitUpDateStr(1, new Date(2026, 11, 1, 10, 0)) === '20261130');
  const luRow = normalizeLimitUpRow({ c: '000721', n: '西安饮食', p: 8310, zdp: 10.066, amount: 545340368, fund: 234212538, lbc: 4, fbt: 93112, hybk: '酒店餐饮', zttj: { days: 7, ct: 4 } });
  check('涨停池解析现价涨幅封单与板数', luRow && luRow.price === 8.31 && luRow.changePct === 10.066 && luRow.sealFund === 234212538 && luRow.boards === 4);
  check('涨停池生成几天几板与跳转键', luRow.pattern === '7天4板' && luRow.codeLabel === '000721 · 7天4板' && luRow.quoteKey === 'sz000721');
  check('涨停池保留 ST 并过滤非法代码', !!normalizeLimitUpRow({ c: '600123', n: 'ST测试', p: '1000' }) && normalizeLimitUpRow({ c: '', p: '1000' }) === null && normalizeLimitUpRow({ c: '000001', p: '0' }) === null);
  check('涨停池缺统计字段按 1 天 1 板降级', normalizeLimitUpRow({ c: '300750', n: '宁德时代', p: '20000' }).pattern === '1天1板');
  const luRanked = rankLimitUpRows([
    { code: 'a', boards: 1, sealFund: 9e8 },
    { code: 'b', boards: 3, sealFund: 1e8 },
    { code: 'c', boards: 3, sealFund: 3e8 },
    { code: 'd', boards: 2, sealFund: 5e8 },
    { code: 'e', boards: 4, sealFund: 0 },
    { code: 'f', boards: 1, sealFund: 1e7 },
  ], 5);
  check('涨停榜按连板与封单额排序并截断', luRanked.map((r) => r.code).join(',') === 'e,c,b,d,a' && rankLimitUpRows(null).length === 0);

  console.log('涨停池第二备援（v3.0，同花顺 dataapi，离线纯函数与 mock）');
  check('同花顺板数文案解析几天几板', JSON.stringify(thsBoardCount('9天7板')) === JSON.stringify({ days: 9, boards: 7 }) && JSON.stringify(thsBoardCount('5天4板')) === JSON.stringify({ days: 5, boards: 4 }));
  check('同花顺首板与无文案按 1 天 1 板降级', thsBoardCount('首板').boards === 1 && thsBoardCount('').days === 1 && thsBoardCount('').boards === 1 && thsBoardCount('3板').boards === 3 && thsBoardCount(null).days === 1);
  const thsRow = normalizeThsLimitUpRow({ code: '000721', name: '西安饮食', latest: 10.05, change_rate: 9.9562, order_amount: 56072186, high_days: '9天7板', first_limit_up_time: 1797211500, reason_type: '餐饮+资产出售+中华老字号', limit_up_type: '换手板' });
  check('同花顺涨停行价格不再除 1000', thsRow && thsRow.price === 10.05 && thsRow.changePct === 9.9562 && thsRow.sealFund === 56072186);
  check('同花顺涨停行板数与跳转键对齐东财', thsRow.boards === 7 && thsRow.pattern === '9天7板' && thsRow.codeLabel === '000721 · 9天7板' && thsRow.quoteKey === 'sz000721');
  check('同花顺封板时间转本地 HHMMSS 且保留涨停原因', /^\d{6}$/.test(thsRow.sealTime) && /餐饮/.test(thsRow.industry) && thsRow.limitType === '换手板');
  check('同花顺涨停行过滤非法代码与零价', normalizeThsLimitUpRow({ code: '', latest: 10 }) === null && normalizeThsLimitUpRow({ code: '600000', latest: 0 }) === null && normalizeThsLimitUpRow({ code: '600000', name: '', latest: 9.9 }) === null);
  /* mock：东财可用时不触达同花顺；东财整层失败才降级同花顺并标注来源 */
  const realEmPool = global.fetchLimitUpPool;
  const realThsPool = global.fetchThsLimitUpPool;
  try {
    let thsCalls = 0;
    global.fetchLimitUpPool = async () => [{ c: '000721', n: '西安饮食', p: 10050, zdp: 9.95, fund: 1e8, lbc: 3, zttj: { days: 3, ct: 3 } }];
    global.fetchThsLimitUpPool = async () => { thsCalls++; return []; };
    const emOnly = await fetchLimitUpWithFallback();
    check('东财涨停池可用时不触达同花顺', emOnly.source === '东方财富涨停池' && thsCalls === 0 && emOnly.list.length === 1);
    global.fetchLimitUpPool = async () => { throw new Error('push2ex down'); };
    global.fetchThsLimitUpPool = async () => { thsCalls++; return [{ code: '605179', name: '一鸣食品', latest: 26.08, change_rate: 9.9958, order_amount: 11425648, high_days: '5天4板', first_limit_up_time: 1797212372 }]; };
    thsCalls = 0;
    const thsOnly = await fetchLimitUpWithFallback();
    check('东财涨停池失败时降级同花顺并标注来源', thsOnly.source === '同花顺涨停池' && thsCalls === 1 && thsOnly.list[0].code === '605179');
    global.fetchLimitUpPool = async () => [];
    global.fetchThsLimitUpPool = async () => [];
    const none = await fetchLimitUpWithFallback();
    check('两级涨停池都为空时返回空列表不抛错', none.list.length === 0 && none.source === '');
  } finally {
    global.fetchLimitUpPool = realEmPool;
    global.fetchThsLimitUpPool = realThsPool;
  }

  console.log('人气榜（v3.0，离线纯函数）');
  const popRow = normalizePopularityRow({
    code: '000158',
    name: '常山北明',
    rate: '812984.0',
    rise_and_fall: 5.7095,
    hot_rank_chg: 2,
    tag: { popularity_tag: '持续上榜' },
  });
  check('同花顺热榜解析名称涨跌幅与热度', popRow && popRow.name === '常山北明' && popRow.changePct === 5.7095 && popRow.popularity === 812984);
  check('同花顺热榜生成行情键与标签', popRow.quoteKey === 'sz000158' && popRow.codeLabel === '000158 · 持续上榜');
  check('人气榜过滤非法代码与空名称', normalizePopularityRow({ code: 'abc', name: 'x' }) === null && normalizePopularityRow({ code: '600519', name: '' }) === null);
  const emPop = normalizeEmPopularityRow({ sc: 'SH600519', rk: 3, hisRc: -2 }, 9);
  check('东财人气榜解析代码排名与名次变化', emPop && emPop.quoteKey === 'sh600519' && emPop.rank === 3 && emPop.rankChg === -2);
  check('东财人气榜缺排名时用序位兜底', normalizeEmPopularityRow({ sc: 'SZ000001' }, 7).rank === 7);
  check('人气榜来源标签含主源与备援', /同花顺热榜/.test(boardSourceHTML('popularity')) && /东方财富股吧人气榜/.test(boardSourceHTML('popularity')));
  const homeSrc = fs.readFileSync(path.join(src, '30-render-home.js'), 'utf8');
  check(
    '首页含人气榜卡片与刷新入口',
    /人气榜 TOP 10/.test(homeSrc) &&
      /data-board="popularity"/.test(homeSrc) &&
      /popularityBoardSource/.test(homeSrc) &&
      /loadPopularityBoard/.test(homeSrc)
  );
  check('首页数据源面板标注人气榜', /人气榜/.test(homeSourceDirectoryHTML()) && /同花顺小时热榜/.test(homeSourceDirectoryHTML()));

  /* 降级链：同花顺成功不走东财；同花顺失败切东财并用批量行情补名称/现价 */
  const realFetchJSONPop = global.fetchJSON;
  const realQuoteBatchPop = global.getQuoteBatch;
  try {
    let emCalled = 0;
    global.fetchJSON = async (url, opt) => {
      if (/emappdata/.test(url)) { emCalled++; return { data: [] }; }
      return { data: { stock_list: [{ code: '000158', name: '常山北明', rate: '812984', rise_and_fall: 5.71 }] } };
    };
    global.getQuoteBatch = async () => new Map([['sz000158', { key: 'sz000158', name: '常山北明', price: 12.3, changePct: 5.71 }]]);
    const popOk = await getPopularityBoard(10, true);
    check('人气榜同花顺成功时不请求东财', popOk.source === '同花顺热榜' && popOk.list[0].price === 12.3 && emCalled === 0);
    let emMethod = '';
    global.fetchJSON = async (url, opt) => {
      if (/10jqka/.test(url)) throw new Error('ths down');
      emMethod = (opt && opt.method) || '';
      return { data: [{ sc: 'SH600519', rk: 1, hisRc: 3 }] };
    };
    global.getQuoteBatch = async () => new Map([['sh600519', { key: 'sh600519', name: '贵州茅台', price: 1688, changePct: 1.2 }]]);
    const popFb = await getPopularityBoard(10, true);
    check('人气榜同花顺失败降级东财并补行情', popFb.source === '东方财富股吧人气榜' && popFb.list[0].name === '贵州茅台' && popFb.list[0].price === 1688 && emMethod === 'POST');
  } finally {
    global.fetchJSON = realFetchJSONPop;
    global.getQuoteBatch = realQuoteBatchPop;
  }

  console.log('ETF 研判（v1.6，离线纯函数）');
  /* 市场前缀：沪市 ETF 段 51/56/58 → sh，深市 15/16 → sz，个股口径不变 */
  check('沪市 ETF 51 段判为 sh', aSharePrefix('510050') === 'sh');
  check('沪市 ETF 56/58 段判为 sh', aSharePrefix('588000') === 'sh' && aSharePrefix('511010') === 'sh');
  check('深市 ETF 15/16 段判为 sz', aSharePrefix('159915') === 'sz' && aSharePrefix('161725') === 'sz');
  check('个股前缀口径不变 6→sh 0→sz 8→bj', aSharePrefix('600519') === 'sh' && aSharePrefix('000001') === 'sz' && aSharePrefix('830001') === 'bj');
  check('isEtfCode 识别 ETF 与排除个股', isEtfCode('510050') && isEtfCode('159915') && !isEtfCode('600519') && !isEtfCode('300750'));
  /* 榜单行解析：f13 市场号为准，规模/现价/涨跌/成交额带出，强制 kind=etf */
  const etfRow = normalizeEtfRow({ f12: '512480', f13: 1, f14: '半导体ETF国联安', f2: '0.779', f3: '4.01', f6: '908719940', f20: '21290007200' });
  check('ETF 行解析强制 kind 与沪市前缀', etfRow && etfRow.kind === 'etf' && etfRow.quoteKey === 'sh512480');
  check('ETF 行携带现价/涨跌/规模/成交额', etfRow.price === 0.779 && etfRow.changePct === 4.01 && etfRow.marketCap === 2.12900072e10 && etfRow.amount === 908719940);
  const etfSz = normalizeEtfRow({ f12: '159915', f13: 0, f14: '创业板ETF', f2: '2.354', f3: '0.86', f6: '6046426540', f20: '108760579164' });
  check('ETF 深市 f13=0 判为 sz', etfSz && etfSz.quoteKey === 'sz159915');
  check('ETF 行剔除无效代码与非数字现价', normalizeEtfRow({ f12: '', f14: 'x', f2: '1' }) === null);
  /* 行业主题词提取 */
  check('行业主题识别半导体', etfThemeOf('科创半导体ETF华夏') === '半导体');
  check('行业主题识别券商', etfThemeOf('证券ETF国泰') === '证券');
  check('宽基 ETF 无主题返回空', etfThemeOf('沪深300ETF') === '');
  /* 评分纯函数：规模流动性 / 行业 / 低覆盖惩罚 */
  const scaleHi = scoreEtfScale(null, { marketCap: 1e10, amount: 2e9 }, null);
  const scaleLo = scoreEtfScale(null, { marketCap: 1e8, amount: 2e7 }, null);
  check('规模流动性高规模得分高于低规模', scaleHi.available && scaleLo.available && scaleHi.score > scaleLo.score);
  check('规模流动性缺数据时降级', !scoreEtfScale(null, {}, null).available);
  const indHi = scoreEtfIndustry({ list: Array.from({ length: 12 }, () => ({ ratingScore: 0.9 })) }, { name: '半导体' });
  const indNa = scoreEtfIndustry({ list: [] }, { name: '半导体' });
  check('行业景气有研报可用且高分', indHi.available && indHi.score > 80);
  check('行业景气无研报降级', !indNa.available);
  const capOk = scoreEtfCapital({ volumeRatio: 2.5, amount: 5e9 }, { marketCap: 5e10, amount: 5e9 });
  check('量能换手可用', capOk.available && Number.isFinite(capOk.score));
  /* 综合评分：五维齐全不惩罚，缺失维度施加覆盖惩罚 */
  const fullEtf = computeEtfScore({
    quote: { marketCap: 1e10, amount: 2e9, volumeRatio: 1.8, high: 11, low: 10, prevClose: 10, price: 10.5 },
    technical: { consensus: { available: true, score: 80 }, dims: [{ available: true, dir: 'bullish' }, { available: true, dir: 'bullish' }] },
    fundamentals: { mapped: { name: '半导体' }, reports: { list: [{ ratingScore: 0.9 }] }, news: [{ title: '增长 超预期', content: '' }] },
    boardMeta: null,
  });
  check('ETF 五维齐全覆盖 100 且分数有效', fullEtf.coverage === 100 && fullEtf.total > 0 && fullEtf.total <= 100);
  check('ETF 评分返回 kind=etf 与五维', fullEtf.kind === 'etf' && fullEtf.dims.length === 5);
  const thinEtf = computeEtfScore({
    quote: {},
    technical: null,
    fundamentals: { mapped: null, reports: { list: [] }, news: [] },
    boardMeta: null,
  });
  check('ETF 低覆盖施加惩罚（总分显著低于满分）', thinEtf.total === null || thinEtf.total <= 85);
  check('ETF 缺数据标记覆盖不足与缺失维度', thinEtf.coverage < 100 && thinEtf.missing.length > 0);

  console.log('首页 ETF 榜行业去重（v2.2，离线纯函数）');
  check('半导体与芯片归为同一行业', etfIndustryKey('半导体ETF国联安') === '半导体' && etfIndustryKey('芯片ETF') === '半导体');
  check('科创芯片优先归半导体', etfIndustryKey('科创芯片ETF') === '半导体');
  check('新能源车归汽车、新能源归新能源', etfIndustryKey('新能源车ETF') === '汽车' && etfIndustryKey('新能源ETF') === '新能源');
  check('宽基与风格按指数/风格归并', etfIndustryKey('沪深300ETF') === '宽基-沪深300' && etfIndustryKey('红利ETF') === '红利');
  check('主题优先于宽基（创业板算力/创业板50）', etfIndustryKey('创业板算力ETF') === '科技' && etfIndustryKey('创业板50ETF') === '宽基-创业板50' && etfIndustryKey('创业板ETF') === '宽基-创业板');
  check('上证指数与上证50分开归并', etfIndustryKey('上证指数ETF') === '宽基-上证指数' && etfIndustryKey('上证50ETF') === '宽基-上证50');
  check('无法识别主题返回空 key', etfIndustryKey('某主题ETF') === '');
  const dupEtfRows = [
    { code: '512480', name: '半导体ETF', amount: 9e8 },
    { code: '159995', name: '芯片ETF', amount: 1.2e9 },
    { code: '510300', name: '沪深300ETF', amount: 5e9 },
    { code: '510050', name: '上证50ETF', amount: 4e9 },
    { code: '512690', name: '酒ETF', amount: 3e8 },
    { code: '600001', name: '某主题ETF', amount: 1e8 },
    { code: '600002', name: '另一主题ETF', amount: 2e8 },
  ];
  const dedupedEtf = dedupeEtfByIndustry(dupEtfRows, 10);
  check('同行业只保留成交额最大者', dedupedEtf.some((s) => s.code === '159995') && !dedupedEtf.some((s) => s.code === '512480'));
  check('行业去重后保持成交额降序', dedupedEtf.every((s, i) => i === 0 || dedupedEtf[i - 1].amount >= s.amount));
  check('无法识别行业按独立标的保留', dedupedEtf.some((s) => s.code === '600001') && dedupedEtf.some((s) => s.code === '600002'));
  check('行业去重结果按 size 截断', dedupeEtfByIndustry(dupEtfRows, 3).length === 3);

  console.log('ETF 高分榜（v1.7，离线纯函数）');
  /* 候选用同一 ETF 榜单解析，强制 kind=etf 以便 stockDataset 路由到 /etf */
  const screenCand = normalizeEtfRow({ f12: '512480', f13: 1, f14: '半导体ETF', f2: '0.9', f6: '9e8', f20: '2e10' });
  check('高分榜候选为 ETF 类型且带规模', screenCand.kind === 'etf' && screenCand.marketCap === 2e10);
  /* scoreEtfCandidate 与研判页 computeEtfScore 同口径：kind=etf、五维、覆盖 */
  const screenScore = scoreEtfCandidate({
    quote: { marketCap: 1e10, amount: 2e9, volumeRatio: 1.8, high: 11, low: 10, prevClose: 10, price: 10.5 },
    kline: null,
    technical: { consensus: { available: true, score: 80 }, dims: [{ available: true, dir: 'bullish' }] },
    fundamentals: { mapped: { name: '半导体' }, reports: { list: [{ ratingScore: 0.9 }] }, news: [{ title: '增长 超预期', content: '' }] },
    boardMeta: { marketCap: 2e10, amount: 9e8 },
  });
  check('高分榜评分与研判页同口径（kind=etf + 五维）', screenScore.kind === 'etf' && screenScore.dims.length === 5 && Number.isFinite(screenScore.total));
  /* 排名与阈值筛选复用通用纯函数：ETF 行无分置末、边界 80 达标 */
  const mkEtfRow = (code, total) => ({ stock: { code, kind: 'etf' }, score: { total } });
  const etfRanked = rankScreenerRows([mkEtfRow('512480', 88), mkEtfRow('159915', null), mkEtfRow('510050', 81)]);
  check('ETF 高分榜按分数降序且无分置末', etfRanked[0].stock.code === '512480' && etfRanked[etfRanked.length - 1].score.total === null);
  check('ETF 高分榜阈值含边界 80', filterScreenerRows(etfRanked, 80).length === 2);
  check('ETF 高分榜默认阈值常量为 80', ETF_SCREENER_DEFAULT_THRESHOLD === 80);
  check('ETF 高分榜默认候选池为正数', ETF_SCREENER_DEFAULT_SIZE > 0 && ETF_SCREENER_CONCURRENCY > 0);

  console.log('加密货币数据与五维评分（v2.0，离线纯函数）');
  const coin = normalizeCoinStock({ symbol: 'btc' });
  check('币种对象强制 CRYPTO / coin 与独立标识', coin.market === 'CRYPTO' && coin.kind === 'coin' && coin.code === 'BTC' && coin.quoteKey === 'crypto:BTC');
  check('币种中文名自动映射', coin.name === '比特币' && normalizeCoinStock({ symbol: 'ETH' }).name === '以太坊');
  check('别名解析：小写代码', cryptoResolveQuery('btc') && cryptoResolveQuery('btc').code === 'BTC');
  check('别名解析：中文名', cryptoResolveQuery('比特币').code === 'BTC' && cryptoResolveQuery('以太坊').code === 'ETH');
  check('别名解析：普通美股不误判', cryptoResolveQuery('AAPL') === null);
  const boardRows = cryptoBoardRows(
    [
      { symbol: 'USDT', rank: 1, price: 1, volume24: 9e9, change24h: 0 },
      { symbol: 'ETH', rank: 2, price: 1800, volume24: 2.2e9, change24h: 1.2 },
      { symbol: 'BTC', rank: 1, price: 64000, volume24: 8e9, change24h: -0.3 },
    ],
    10
  );
  check('加密榜单排除稳定币并按成交额排名', boardRows.length === 2 && boardRows[0].code === 'BTC' && boardRows[1].code === 'ETH');
  const btcTicker = normalizeBinanceTicker({ symbol: 'BTCUSDT', lastPrice: '64000', priceChangePercent: '-0.3', quoteVolume: '8000000000' }, 1);
  const badTickers = [
    normalizeBinanceTicker({ symbol: 'BTCUPUSDT', lastPrice: '5', quoteVolume: '1e9' }),
    normalizeBinanceTicker({ symbol: 'USDTUSDT', lastPrice: '1', quoteVolume: '2e9' }),
    normalizeBinanceTicker({ symbol: 'ETHUSDT', lastPrice: '0', quoteVolume: '3e9' }),
  ];
  check('Binance ticker 解析现价涨跌与成交额并标记成交额排名', btcTicker && btcTicker.symbol === 'BTC' && btcTicker.price === 64000 && btcTicker.change24h === -0.3 && btcTicker.volume24 === 8e9 && btcTicker.rank === 1 && btcTicker.marketCap === null);
  check('Binance ticker 排除杠杆币/稳定币/零价', badTickers.every((r) => r === null));
  const coinCandles = parseCryptoKlines([
    [1794873600000, '64000', '65000', '63000', '64500', '100', 1794960000000, '6500000'],
    [1794960000000, '64500', '66000', '64000', '65500', '120', 1795046400000, '7800000'],
  ]);
  check('Binance K 线按 UTC 日期与 OHLCV 解析', coinCandles.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(coinCandles[0].date) && coinCandles[1].close === 65500 && coinCandles[0].amount === 6500000);
  const coinMetrics = cryptoKlineMetrics(
    Array.from({ length: 120 }, (_, i) => ({
      date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
      open: 100 + i,
      high: 103 + i,
      low: 98 + i,
      close: 101 + i,
      volume: 1000 + i,
    }))
  );
  check('加密指标补充 7/30/90 日收益与 ATR/30 日波动', Number.isFinite(coinMetrics.r7) && Number.isFinite(coinMetrics.r30) && Number.isFinite(coinMetrics.r90) && Number.isFinite(coinMetrics.maxDrawdown90) && Number.isFinite(coinMetrics.atrPct) && Number.isFinite(coinMetrics.vol30));
  check('波动健康度：40%–80% 高于极端区间', cryptoVolScore(60) > cryptoVolScore(10) && cryptoVolScore(60) > cryptoVolScore(160));
  check('换手率：8% 高于 80% 投机换手', cryptoTurnoverScore(8) > cryptoTurnoverScore(80));
  check('资金费率：负费率（空头拥挤）高于极端正费率', cryptoFundingScore(-0.0002) > cryptoFundingScore(0.001));
  const coinKline = {
    points: [],
    metrics: {
      last: 100, r7: 6, r20: 12, r30: 25, r60: 40, r90: 55, r120: 70,
      ma20: 92, ma60: 85, trend: '多头排列', volatility: 60, vol30: 60,
      maxDrawdown: -12, maxDrawdown90: 15, atr14: 3, atrPct: 3,
    },
  };
  const btcKline = { metrics: { last: 1, r30: 5, r60: 10, r90: 20, ma20: 1, ma60: 1, trend: '震荡' } };
  check('趋势维度：强于 BTC 时可用且得分 > 60', scoreCryptoTrend(coinKline, btcKline).available && scoreCryptoTrend(coinKline, btcKline).score > 60);
  check('趋势维度：无 K 线时降级不可用', !scoreCryptoTrend(null, null).available);
  const liqHi = scoreCryptoLiquidity({ amount: 5e9 }, { rank: 1 });
  const liqLo = scoreCryptoLiquidity({ amount: 2e6 }, null);
  check('流动性维度：大成交额高分且缺失排名仍可用', liqHi.available && liqLo.available && liqHi.score > liqLo.score);
  check('流动性维度：纯成交额口径不含市值文案', !/市值|换手/.test(liqHi.reasons.join('')) && /成交额排名/.test(liqHi.reasons.join('')));
  const derOk = scoreCryptoDerivatives({ funding: -0.0001, oiUsd: 2e10, basisPct: 0.1, mark: 100, index: 99.9 }, null, { amount: 5e10 });
  check('合约维度：有合约数据时可用且给出得分', derOk.available && derOk.score > 40);
  check('合约维度：以 24h 成交额为分母且不出现市值文案', /24h 成交额/.test(derOk.reasons.join('')) && !/占市值/.test(derOk.reasons.join('')));
  check('合约维度：无合约时降级不可用', !scoreCryptoDerivatives(null, null, { amount: 5e10 }).available);
  const sentFear = scoreCryptoSentiment({ current: 12, classification: 'Extreme Fear' }, { change30d: 20, current: 1e11, chain: 'Ethereum' });
  const sentGreed = scoreCryptoSentiment({ current: 88, classification: 'Extreme Greed' }, null);
  check('情绪维度：极度恐慌得分高于极度贪婪', sentFear.available && sentGreed.available && sentFear.score > sentGreed.score);
  const fullCoin = computeCryptoScore({
    quote: { amount: 5e9 },
    kline: coinKline,
    btcKline,
    meta: { rank: 1 },
    derivatives: { funding: -0.0001, oiUsd: 2e10, basisPct: 0.1, mark: 100, index: 99.9 },
    fng: { current: 20, classification: 'Fear' },
    chainTvl: { change30d: 20, current: 1e11, chain: 'Ethereum' },
  });
  check('加密五维齐全时覆盖率 100 且总分有效', fullCoin.coverage === 100 && fullCoin.availableCount === 5 && fullCoin.total > 0 && fullCoin.total <= 100 && fullCoin.comparable === true);
  const thinCoin = computeCryptoScore({ quote: { amount: 1e7 }, kline: coinKline, meta: null });
  const thinWeighted = thinCoin.dims.filter((d) => d.available).reduce((a, d) => a + d.score * d.weight, 0) / thinCoin.coverage;
  check('加密低覆盖时施加统一 0.6+0.4×覆盖率折算', thinCoin.coverage === 65 && thinCoin.total === Math.round(thinWeighted * 0.86) && thinCoin.comparable === false);
  check('加密缺失维度被标记且不出现 NaN', thinCoin.coverage < 100 && thinCoin.missing.length === 2 && Number.isFinite(thinCoin.total));
  check('USD 大数缩写格式', fmtUsdCompact(1.28e12) === '$1.28T' && fmtUsdCompact(2.5e9) === '$2.50B');
  check('加密榜默认取前 10', CRYPTO_BOARD_SIZE === 10);
  check('小额币价保留 8 位精度', fmtCryptoPrice(0.00000379) === '0.00000379' && fmtCryptoPrice(0.0123) === '0.0123');

  console.log('首页榜单更新时间与手动刷新（v2.1，离线纯函数）');
  const fixedTs = new Date(2026, 10, 18, 9, 5, 7).getTime();
  check('更新时间格式化为本地 HH:MM:SS', fmtClock(fixedTs) === '09:05:07');
  check('更新时间可附带完整日期', fmtClock(fixedTs, true) === '2026-11-18 09:05:07');
  check('非法时间戳安全降级', fmtClock(NaN) === '—' && fmtClock(undefined) === '—');
  const forceKey = 'test:force:' + uid();
  let cacheCalls = 0;
  await cached(forceKey, 60 * 1000, async () => ++cacheCalls);
  await cached(forceKey, 60 * 1000, async () => ++cacheCalls);
  check('榜单缓存命中时不重复请求', cacheCalls === 1);
  await cached(forceKey, 60 * 1000, async () => ++cacheCalls, true);
  check('手动刷新 force 绕过 TTL 缓存', cacheCalls === 2);

  console.log('K 线数据源映射（离线纯函数）');
  check('东财 secid：沪市个股 1. 前缀', emSecid({ market: 'A', code: '600519' }) === '1.600519');
  check('东财 secid：深市个股 0. 前缀', emSecid({ market: 'A', code: '000001' }) === '0.000001');
  check('东财 secid：港股 116. 前缀', emSecid({ market: 'HK', code: '00700' }) === '116.00700');
  check('东财周期映射 日/周/月 = 101/102/103', EM_KLT.day === 101 && EM_KLT.week === 102 && EM_KLT.month === 103);
  const emParsed = parseEmKlines(['2026-11-17,10,12,13,9,500', '2026-11-18,12,11,13,10,400']);
  check('东财 klines 解析列序正确（开收高低量）', emParsed.length === 2 && emParsed[0].open === 10 && emParsed[0].close === 12 && emParsed[0].high === 13 && emParsed[0].low === 9 && emParsed[0].volume === 500);
  check('东财 klines 脏行被过滤', parseEmKlines(['bad,row', '2026-11-17,10,12,13,9,500']).length === 1);
  const tMin = parseTencentMinKlines([['202612031325', '55.31', '55.23', '55.31', '55.19', '15194', {}, '1.43']]);
  check('腾讯分钟线列序与时间格式化', tMin.length === 1 && tMin[0].date === '2026-12-03 13:25' && tMin[0].open === 55.31 && tMin[0].close === 55.23 && tMin[0].high === 55.31 && tMin[0].low === 55.19);
  check('腾讯分钟线脏行被过滤', parseTencentMinKlines([['bad'], ['202612031325', '55.31', '55.23', '55.31', '55.19', '15194']]).length === 1);

  console.log('美股财务长表透视（v1.8，离线纯函数）');
  const usRow = (report, date, type, label, name, amount, yoy = null) => ({
    REPORT: report,
    REPORT_DATE: date,
    REPORT_TYPE: type,
    REPORT_TYPE_DETAILS: label,
    ITEM_NAME: name,
    AMOUNT: amount,
    YOY_RATIO: yoy,
    CURRENCY_ABBR: 'USD',
  });
  const usIncome = [
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '营业收入', 100e9, 20),
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '归属于母公司股东净利润', 20e9, 25),
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '毛利', 40e9),
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '基本每股收益-普通股', 5),
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '基本加权平均股数-普通股', 10e9),
    usRow('2025/FY', '2025-09-27', '年报', '2025年 年报', '营业收入', 80e9),
    usRow('2025/FY', '2025-09-27', '年报', '2025年 年报', '归属于母公司股东净利润', 16e9),
  ];
  const usBalance = [
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '总资产', 200e9),
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '总负债', 120e9),
    usRow('2026/FY', '2026-09-26', '年报', '2026年 年报', '股东权益合计', 80e9),
    usRow('2025/FY', '2025-09-27', '年报', '2025年 年报', '股东权益合计', 60e9),
  ];
  const usFin = buildUSFinancials(usIncome, usBalance);
  check('美股长表按报告期透视取营收与净利', usFin.revenue === 100e9 && usFin.profit === 20e9);
  check('美股同比取接口 YOY_RATIO', usFin.revenueYoY === 20 && usFin.profitYoY === 25);
  check('美股毛利率 = 毛利 ÷ 营收', Math.round(usFin.grossMargin) === 40);
  check('美股 ROE = 归母净利 ÷ 平均股东权益', Math.abs(usFin.roe - 28.5714) < 0.01);
  check('美股负债率 = 总负债 ÷ 总资产', Math.round(usFin.debtRatio) === 60);
  check('美股 BPS = 股东权益 ÷ 加权股数', usFin.bps === 8);
  check('美股历史含最近两期且标注报告期', usFin.history.length === 2 && usFin.history[0].period === '2026年 年报');
  check('美股期间标注为年报口径', /年报/.test(usFin.period) && usFin.currency === 'USD');

  const bankFin = buildUSFinancials(
    [
      usRow('2026/FY', '2026-12-31', '年报', '2026年 年报', '收入总额', 90e9, 3),
      usRow('2026/FY', '2026-12-31', '年报', '2026年 年报', '归属于母公司股东净利润', 18e9, -2),
    ],
    [usRow('2026/FY', '2026-12-31', '年报', '2026年 年报', '股东权益合计', 100e9)]
  );
  check('金融股缺毛利时毛利率留空', bankFin.revenue === 90e9 && bankFin.grossMargin === null);
  check('收入总额可作为营业收入兜底', bankFin.revenueYoY === 3 && bankFin.profitYoY === -2);

  const quarterFin = buildUSFinancials(
    [
      usRow('2026/Q2', '2026-06-30', '单季报', '2026年 第二季报', '营业收入', 30e9, 10),
      usRow('2026/Q2', '2026-06-30', '单季报', '2026年 第二季报', '归属于母公司股东净利润', 6e9, 8),
    ],
    [usRow('2026/Q2', '2026-06-30', '单季报', '2026年 第二季报', '股东权益合计', 50e9)]
  );
  check('非年报口径 ROE 留空（不冒充年度回报）', quarterFin.roe === null && quarterFin.revenueYoY === 10);
  check('美股财务空数据返回 empty', buildUSFinancials([], []).empty === true);
  check('美股 secucode：.OQ → .O', usSecucode({ code: 'AAPL', rawCode: 'AAPL.OQ' }) === 'AAPL.O');
  check('美股 secucode：.N 保持', usSecucode({ code: 'JPM', rawCode: 'JPM.N' }) === 'JPM.N');
  check('美股 secucode：无后缀补 .O', usSecucode({ code: 'NVDA' }) === 'NVDA.O');

  const riskRows = Array.from({ length: 140 }, (_, i) => ({ close: 100 + i * 0.1 + Math.sin(i / 3) * 2 }));
  const usScore = computeScore({
    market: 'US',
    quote: { price: 100 },
    kline: { points: riskRows, metrics: { r20: 5, r60: 10, r120: 15, trend: '多头排列', maxDrawdown: -5, ma20: 10, ma60: 9, volatility: 0.3 } },
    reports: null,
    financials: { supported: true, revenueYoY: 10, profitYoY: 12, roe: 8, period: '2026年 年报' },
    news: [{ title: '公司增长强劲', content: '' }],
  });
  check('评分返回可用维度数与总维度数', usScore.availableCount === 4 && usScore.dimCount === 5 && usScore.coverage === 74);
  check('非 A 股评分附带跨市场不可直接比较提示', /请勿与 A 股直接比较高低/.test(usScore.desc));

  console.log('风险调整收益维度（FR-22，离线纯函数）');
  const smoothUp = Array.from({ length: 160 }, (_, i) => ({ close: 100 + i * 0.2 }));
  const volatileDown = Array.from({ length: 160 }, (_, i) => ({
    close: 100 + (i % 2 ? -6 : 5) - (i > 120 ? i - 120 : 0),
  }));
  const rmSmooth = riskAdjustMetrics(smoothUp, { r120: 20 });
  const rmVolatile = riskAdjustMetrics(volatileDown, { r120: -10 });
  check('低波动单调上涨：下行波动为 0、卡玛为正', rmSmooth && rmSmooth.downside === 0 && rmSmooth.calmar > 0 && rmSmooth.maxDrawdown === 0);
  check('剧烈震荡下跌：下行波动显著、回撤更深', rmVolatile && rmVolatile.downside > rmSmooth.downside && rmVolatile.maxDrawdown < rmSmooth.maxDrawdown);
  check('低波动标的的风险调整分高于高波动标的', scoreRiskAdjusted({ kline: { points: smoothUp, metrics: { r120: 20 } } }).score > scoreRiskAdjusted({ kline: { points: volatileDown, metrics: { r120: -10 } } }).score);
  check('日线不足 30 根时风险维度降级不可用', riskAdjustMetrics([{ close: 10 }, { close: 11 }], { r120: 5 }) === null && scoreRiskAdjusted({ kline: { points: [{ close: 10 }] } }).available === false);
  check('无 kline 时风险维度不可用且不臆造', scoreRiskAdjusted({}).available === false && scoreRiskAdjusted({ kline: null }).available === false);
  check('技术面不再因回撤扣分（与技术维度正交）', scoreTechnical({ kline: { metrics: { r20: 5, r60: 10, r120: 15, trend: '多头排列', maxDrawdown: -30, ma20: 10, ma60: 9, volatility: 0.3 } } }).score === scoreTechnical({ kline: { metrics: { r20: 5, r60: 10, r120: 15, trend: '多头排列', maxDrawdown: -3, ma20: 10, ma60: 9, volatility: 0.3 } } }).score);
  /* v2.16 技术面趋势口径：奖励「方向明确、走得顺、涨得适度」，不再线性奖励涨幅 */
  const mkCloses = (fn, n = 140) => Array.from({ length: n }, (_, i) => fn(i));
  const techDays = (closes) => closes.map((c) => ({ date: '2026-01-01', open: c, close: c, high: c * 1.01, low: c * 0.99, volume: 1000 }));
  const techScoreOf = (closes) => {
    const points = techDays(closes);
    return scoreTechnical({ kline: { points, metrics: klineMetrics(points) } });
  };
  const steadyUp = mkCloses((i) => 100 * Math.pow(1.0025, i));
  const spikeUp = mkCloses((i) => (i < 120 ? 100 : 100 * Math.pow(1.03, i - 119)));
  const choppyUp = mkCloses((i) => 100 + i * 0.05 + (i % 2 ? 6 : -6));
  const steadyDown = mkCloses((i) => 100 * Math.pow(0.996, i));
  const sSteady = techScoreOf(steadyUp);
  const sSpike = techScoreOf(spikeUp);
  const sChoppy = techScoreOf(choppyUp);
  const sDown = techScoreOf(steadyDown);
  check('平稳上涨的技术面分高于急拉透支', sSteady.score > sSpike.score && sSteady.score >= 70);
  check('急拉透支不再拿满分（涨幅饱和 + 过热扣分）', sSpike.score < 70);
  check('来回拉锯的走势效率低于单边上涨', efficiencyRatio(choppyUp, 20) < 0.2 && efficiencyRatio(steadyUp, 20) > 0.9 && sChoppy.score < sSteady.score);
  check('下跌趋势技术面给低分', sDown.score < 40);
  check('涨幅分段饱和：+100% 不高于 +12%', momentumBandScore(100, 12) < momentumBandScore(12, 12));
  /* v3.4 底部转强：长期下跌后刚启动的优质股不再被「均线纠缠 / 60 日仍为负」压成中性 */
  const bottomDecline = mkCloses((i) => (i < 120 ? 20 - (12 * i) / 119 : 8 * Math.pow(1.008, i - 119)));
  const sBottom = techScoreOf(bottomDecline);
  const btSignal = bottomTurnSignal(techDays(bottomDecline));
  check('底部转强识别：低位、站上 MA20、MA5>MA10、20 日涨幅与乖离不过热', btSignal.hit === true && btSignal.pos120 !== null && btSignal.pos120 <= 0.35 && btSignal.r20 > 0 && btSignal.r20 <= 25);
  check('底部转强样本技术面落到 62~72 且标注底部转强', /底部转强/.test(sBottom.note) && sBottom.score >= 62 && sBottom.score <= 72);
  check('底部转强封顶 72，低于趋势确认（稳步多头 75）', sBottom.score <= 72 && sSteady.score >= 75 && sBottom.score < sSteady.score);
  check('底部转强依据写明启动初期与封顶规则', sBottom.reasons.some((r) => /底部转强（位于近 120 日区间下/.test(r)) && sBottom.reasons.some((r) => /封顶 72/.test(r)));
  const bottomHot = mkCloses((i) => (i < 120 ? 20 - (12 * i) / 119 : 8 * Math.pow(1.03, i - 119)));
  check('底部急拉透支（乖离/20 日涨幅超限）不再算底部转强', bottomTurnSignal(techDays(bottomHot)).hit === false && !/底部转强/.test(techScoreOf(bottomHot).note));
  const bottomDown = mkCloses((i) => (i < 120 ? 20 - (12 * i) / 119 : 8 * Math.pow(0.995, i - 119)));
  check('仍在下跌的样本不触发底部转强（20 日涨幅须为正）', bottomTurnSignal(techDays(bottomDown)).hit === false && /均线纠缠|偏空|空头/.test(techScoreOf(bottomDown).note));
  check('底部转强识别需要至少 60 根日线', bottomTurnSignal(techDays(steadyUp.slice(0, 40))).hit === false);
  const bottomTrend = techTrend(techDays(bottomDecline));
  check('技术研判趋势结构同步识别底部转强并给到偏多门槛', bottomTrend.metrics.bottomTurn === true && bottomTrend.score >= 62 && /底部转强/.test(bottomTrend.details.join('')) && /启动初期/.test(bottomTrend.details.join('')));
  check('已走成多头排列的样本不被标成底部转强（避免重复计入）', techTrend(techDays(steadyUp)).metrics.bottomTurn === false);
  const synthTrend = techTrend(techDays(spikeUp));
  check('趋势维度不再因偏离过大给满分', synthTrend.score < 90 && /透支|回归/.test(synthTrend.details.join('')));
  const fiveDim = computeScore({
    market: 'A',
    quote: { price: 100 },
    kline: { points: smoothUp, metrics: { r20: 5, r60: 10, r120: 20, trend: '多头排列', maxDrawdown: -2, ma20: 10, ma60: 9, volatility: 12 } },
    reports: { list: [{ title: '买入', ratingScore: 0.9, rawDate: '2026-11-01' }] },
    financials: { supported: true, revenueYoY: 20, profitYoY: 25, roe: 18, period: '2026年 年报' },
    news: [{ title: '公司增长强劲', content: '' }],
  });
  check('A 股五维齐全时覆盖 100 且风险维度可用', fiveDim.dimCount === 5 && fiveDim.availableCount === 5 && fiveDim.coverage === 100 && fiveDim.comparable === true);
  check('A 股五维齐全时风险维度携带可解释依据', (() => {
    const r = fiveDim.dims.find((d) => d.key === 'risk');
    return r && r.available && r.reasons.length >= 3 && /波动|回撤|卡玛/.test(r.note);
  })());

  console.log('K 线取数兜底与失败归因（v2.11，离线纯函数）');
  const txRows = parseTencentKlines([
    ['2026-12-01', '10', '12', '13', '9', '500'],
    ['bad,row'],
    ['2026-12-02', '12', '0', '13', '11', '600'],
  ]);
  check('腾讯 K 线按 日期/开/收/高/低/量 解析且脏行被过滤', txRows.length === 1 && txRows[0].close === 12 && txRows[0].open === 10 && txRows[0].volume === 500);
  check('非数组入参返回空数组（不抛错）', parseTencentKlines(null).length === 0 && parseTencentKlines(undefined).length === 0);
  check('北交所失败归因说明数据源未覆盖', /北交所/.test(klineFailureText('bj830799', [])));
  check('普通标的失败归因取最近一次异常', klineFailureText('sh600519', [new Error('K 线数据为空'), new Error('K 线数据不足')]) === 'K 线数据不足');
  check('HTTP 5xx 失败归因提示限流并给出处置建议', /限流|风控/.test(klineFailureText('sh600519', [new Error('HTTP 501')])));
  check('网络连不上时归因指向本机网络/代理', /网络或代理/.test(klineFailureText('sh600519', [new Error('fetch failed')])));
  const sinaKlineRows = parseSinaKlineRows([
    { day: '2026-12-02', open: '10', close: '12', high: '13', low: '9', volume: '500' },
    { day: '2026-12-03', open: '12', close: '0', high: '13', low: '11', volume: '600' },
  ]);
  check('新浪日线按 日期/开/收/高/低/量 解析并过滤零价', sinaKlineRows.length === 1 && sinaKlineRows[0].close === 12 && sinaKlineRows[0].date === '2026-12-02');
  check('无异常时失败归因兜底为接口空数据', klineFailureText('sh600519', []) === '接口返回空数据');
  const emptyWithError = klineEmptyDesc('K 线接口无响应', '兜底文案');
  check('空态展示真实失败原因并提示可重试', /K 线获取失败：K 线接口无响应/.test(emptyWithError) && /刷新重试/.test(emptyWithError));
  check('无失败原因时空态回退默认文案', klineEmptyDesc('', '兜底文案') === '兜底文案');

  console.log('K 线分钟级周期（v2.3，离线纯函数）');
  check('周期归一化支持分钟线', normalizeKlinePeriod('5m') === '5m' && normalizeKlinePeriod('15m') === '15m' && normalizeKlinePeriod('60m') === '60m');
  check('非法周期回退日线', normalizeKlinePeriod('30m') === 'day');
  check('isIntradayPeriod 识别分钟线', isIntradayPeriod('5m') && isIntradayPeriod('60m') && !isIntradayPeriod('day'));
  check('东财分钟参数与默认窗口', EM_KLT['60m'] === 60 && EM_KLT['5m'] === 5 && KLINE_COUNT['5m'] === 480 && KLINE_WINDOW['15m'] === 180);
  check('腾讯分钟周期映射为 m5/m15/m60', TENCENT_MIN_PERIOD['5m'] === 'm5' && TENCENT_MIN_PERIOD['15m'] === 'm15' && TENCENT_MIN_PERIOD['60m'] === 'm60');
  check('分钟档根数按交易日密度递增', KLINE_COUNT['5m'] > KLINE_COUNT['15m'] && KLINE_COUNT['15m'] >= KLINE_COUNT['60m']);
  check('分钟线 beg 为 8 位日期', /^\d{8}$/.test(emBegDate('5m')) && /^\d{8}$/.test(emBegDate('day')));
  check('美股东财 secid 映射市场号', emUsSecid({ rawCode: 'AAPL.OQ' }) === '105.AAPL' && emUsSecid({ rawCode: 'BABA.N' }) === '106.BABA' && emUsSecid({ code: 'NVDA' }) === '105.NVDA');
  check('分钟刻度显示月日与时间', candleDateLabel('2026-11-19 09:35', '5m') === '11-19 09:35' && candleDateLabel('2026-11-19', 'day') === '11-19');
  check('区间时间格式化为完整日期时间', fmtDate('2026-11-19 09:35', true) === '2026-11-19 09:35');
  const cryptoMin = parseCryptoKlines([[Date.UTC(2026, 10, 19, 9, 35), '1', '1.1', '0.9', '1.05', '10']], true);
  check('加密分钟线日期带 UTC 时间', cryptoMin[0] && cryptoMin[0].date === '2026-11-19 09:35');
  const cryptoDay = parseCryptoKlines([[Date.UTC(2026, 10, 19, 9, 35), '1', '1.1', '0.9', '1.05', '10']]);
  check('加密日线日期保持纯日期', cryptoDay[0] && cryptoDay[0].date === '2026-11-19');
  const intraRows = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-11-19 ${String(9 + Math.floor(i / 12)).padStart(2, '0')}:${String((i % 12) * 5).padStart(2, '0')}`,
    open: 10,
    close: 10.1,
    high: 10.2,
    low: 9.9,
    volume: 100 + i,
  }));
  const intraHtml = renderCandlestick(intraRows, { period: '5m', width: 660, window: 30 });
  check('分钟线渲染带时间刻度与完整区间', intraHtml.includes('11-19 09:00') && /K 线图：[^"]*2026-11-19 09:00/.test(intraHtml));

  console.log('评分数学口径（v2.4，离线纯函数）');
  const unratedReports = scoreReports(
    { market: 'A', reports: { list: Array.from({ length: 16 }, (_, i) => ({ title: 't' + i, rawDate: '2026-11-01', ratingScore: null, target: null })) } },
    { price: 100 }
  );
  check('研报无评级时按有值项归一分母（不再腰斩到 40）', unratedReports.score === 100 && unratedReports.reasons.join('').includes('评级子项不计入'));
  const ratedReports = scoreReports(
    { market: 'A', reports: { list: Array.from({ length: 16 }, (_, i) => ({ title: 't' + i, rawDate: '2026-11-01', ratingScore: 0.8, target: null })) } },
    { price: 100 }
  );
  check('研报有评级无目标价按 0.75 分母归一', ratedReports.score === 88);

  /* FR-18.5 港美股 Finnhub 分析师评级维度（离线纯函数） */
  const fhBase = (latest, months = 12) => ({
    supported: true, symbol: 'AAPL', displaySymbol: 'AAPL', source: 'Finnhub', months,
    latest: { period: '2026-11-01', total: 100, strongBuy: 0, buy: 0, hold: 0, sell: 0, strongSell: 0, ...latest },
    list: [],
  });
  const fhStrongBuy = scoreReports({ market: 'US', reports: { finnhub: fhBase({ strongBuy: 100 }) } }, { price: 100 });
  const fhAllSell = scoreReports({ market: 'US', reports: { finnhub: fhBase({ strongSell: 100 }) } }, { price: 100 });
  const fhAllHold = scoreReports({ market: 'US', reports: { finnhub: fhBase({ hold: 100 }) } }, { price: 100 });
  check('Finnhub 强买评级得满分且维度可用', fhStrongBuy.available && fhStrongBuy.score === 100);
  check('Finnhub 全卖出评级低于中性', fhAllSell.score < fhAllHold.score && fhAllHold.score < fhStrongBuy.score);
  check('Finnhub 全中性评级落在中位', fhAllHold.score === 65);
  const fhUnsupported = scoreReports({ market: 'US', reports: { finnhub: { supported: false, reason: '无 ADR 映射' } } }, { price: 100 });
  check('Finnhub 评级不可用时维度缺席而非伪造', !fhUnsupported.available && fhUnsupported.note.includes('无 ADR 映射'));
  const fhThin = scoreReports({ market: 'HK', reports: { finnhub: fhBase({ strongBuy: 100 }, 1) } }, { price: 100 });
  check('Finnhub 覆盖月数少则覆盖度折算更低', fhThin.score < fhStrongBuy.score);

  /* FR-18.6 美股 FMP 目标价子项（离线纯函数） */
  const fmpHi = { supported: true, symbol: 'AAPL', source: 'FMP', consensus: 130, high: 150, low: 110, median: 128 };
  const fmpLo = { supported: true, symbol: 'AAPL', source: 'FMP', consensus: 80, high: 90, low: 70, median: 82 };
  const fhWithHi = scoreReports(
    { market: 'US', reports: { finnhub: fhBase({ strongSell: 100 }), fmpTarget: fmpHi } },
    { price: 100 }
  );
  const fhWithLo = scoreReports(
    { market: 'US', reports: { finnhub: fhBase({ strongSell: 100 }), fmpTarget: fmpLo } },
    { price: 100 }
  );
  check('美股目标价高则评分高于目标价低', fhWithHi.score > fhWithLo.score && fhWithHi.score === 55);
  check('目标价上行达 30% 拿到满分子项', fhWithHi.reasons.join('').includes('目标价打分 100'));
  const fhNoTarget = scoreReports(
    { market: 'US', reports: { finnhub: fhBase({ strongSell: 100 }), fmpTarget: { supported: false } } },
    { price: 100 }
  );
  check('无目标价时退化为两段式（强卖得 30）', fhNoTarget.score === 30);
  const fmpHK = await getFMPPriceTarget({ market: 'HK', code: '00700' });
  check('港股 FMP 目标价不覆盖', !fmpHK.supported && fmpHK.reason.includes('仅覆盖美股'));
  check('港股 ADR 映射命中腾讯/京东', finnhubSymbol({ market: 'HK', code: '00700' }) === 'TCEHY' && finnhubSymbol({ market: 'HK', code: '09618' }) === 'JD');
  check('无 ADR 的港股返回空映射', finnhubSymbol({ market: 'HK', code: '02318' }) === null);
  check('美股 symbol 直接透传大写', finnhubSymbol({ market: 'US', code: 'aapl' }) === 'AAPL');
  const mddLow = scoreCryptoVolatility({ metrics: { vol30: 60, maxDrawdown90: 10, atrPct: 5 } }).score;
  const mddMid = scoreCryptoVolatility({ metrics: { vol30: 60, maxDrawdown90: 30, atrPct: 5 } }).score;
  const mddTiny = scoreCryptoVolatility({ metrics: { vol30: 60, maxDrawdown90: 5, atrPct: 5 } }).score;
  const mddHigh = scoreCryptoVolatility({ metrics: { vol30: 60, maxDrawdown90: 80, atrPct: 5 } }).score;
  check('加密回撤越深得分越低', mddLow > mddMid && mddMid > mddHigh && mddHigh < 70);
  check('极浅回撤不再落入 12 分低分兜底', mddTiny >= mddLow);
  const slopeCloses = Array.from({ length: 100 }, (_, i) => 100 + i);
  const slopeRows = slopeCloses.map((c) => ({ date: '2026-01-01', open: c, close: c, high: c, low: c, volume: 1 }));
  const slopeTrend = techTrend(slopeRows);
  const meanOf = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const expSlope20 = (meanOf(slopeCloses.slice(-20)) / meanOf(slopeCloses.slice(-40, -20)) - 1) * 100;
  const expSlope60 = (meanOf(slopeCloses.slice(-60)) / meanOf(slopeCloses.slice(-80, -20)) - 1) * 100;
  check('MA20 斜率使用完整 20 日窗口', Math.abs(slopeTrend.metrics.slope20 - expSlope20) < 1e-9);
  check('MA60 斜率使用完整 60 日窗口', Math.abs(slopeTrend.metrics.slope60 - expSlope60) < 1e-9);
  const shortTrend = techTrend(slopeRows.slice(-70));
  check('60–79 根数据时斜率护栏生效', shortTrend.available === true && shortTrend.metrics.slope60 === 0);
  check('覆盖度折算三套评分共用同一系数', coverageFactor(100) === 1 && coverageFactor(45) === 0.78 && coverageMeta(75).comparable === false && coverageMeta(100).comparable === true);
  const partialScore = computeScore({
    market: 'US',
    quote: { price: 100 },
    kline: { points: riskRows, metrics: { r20: 8, r60: 20, r120: 40, trend: '多头排列', maxDrawdown: -6, ma20: 95, ma60: 90, volatility: 0.3 } },
    reports: { list: [] },
    financials: { supported: false },
    news: Array.from({ length: 8 }, () => ({ title: '公司业绩增长超预期 创新高', date: '2026-11-01' })),
  });
  check('个股覆盖不足时标记不可比', partialScore.coverage === 52 && partialScore.comparable === false);
  const partialEtf = computeEtfScore({
    quote: { price: 1 },
    kline: {},
    technical: { consensus: { available: true, score: 80 }, dims: [{ available: true, dir: 'bullish' }] },
    fundamentals: null,
    boardMeta: null,
  });
  check('ETF 评分返回 comparable 且覆盖不足为 false', partialEtf.comparable === false && partialEtf.coverage < 100);
  const partialCrypto = computeCryptoScore({
    quote: { price: 1, volume: 5e8 },
    kline: { metrics: { vol30: 60, maxDrawdown90: 20, atrPct: 5, r7: 1, r30: 2, r90: 3 } },
    btcKline: { metrics: { r7: 1, r30: 2, r90: 3 } },
    meta: { marketCap: 1e9, rank: 50 },
    derivatives: null,
    fng: null,
    chainTvl: null,
  });
  check('加密评分返回 comparable 且覆盖不足为 false', partialCrypto.comparable === false && partialCrypto.total !== null);

  console.log('健壮性与工程化加固（v2.5，离线纯函数）');
  const flatRsi = rsiSeries(Array.from({ length: 40 }, () => 10), 6);
  check('完全横盘时 RSI 记 50（不再误判 100）', flatRsi.slice(6).every((v) => v === 50));
  const upRsi = rsiSeries(Array.from({ length: 40 }, (_, i) => 10 + i), 6);
  check('单边上涨时 RSI 仍接近 100', upRsi[upRsi.length - 1] > 99);
  check('美股 secucode：类股 .A.N → BRK_A.N', usSecucode({ rawCode: 'BRK.A.N' }) === 'BRK_A.N');
  check('美股 secucode：美交所 .AM → .A', usSecucode({ rawCode: 'AMJB.AM' }) === 'AMJB.A');
  check('美股 secucode：手输 .AMEX 归一为 .A', usSecucode({ rawCode: 'IMO.AMEX' }) === 'IMO.A');
  check('美股 secucode：手输 .NYSE 不再拼成 .NYSE.O', usSecucode({ rawCode: 'JPM.NYSE' }) === 'JPM.N');
  check('美股东财 secid：BRK.A.N → 106.BRK_A', emUsSecid({ rawCode: 'BRK.A.N' }) === '106.BRK_A');
  check('美股东财 secid：AMJB.AM → 107.AMJB', emUsSecid({ rawCode: 'AMJB.AM' }) === '107.AMJB');
  check('美股东财 secid：IMO.AMEX → 107.IMO', emUsSecid({ rawCode: 'IMO.AMEX' }) === '107.IMO');
  check('腾讯 quote 键：AAPL.OQ → usAAPL', usQuoteKeys({ rawCode: 'AAPL.OQ' })[0] === 'usAAPL');
  check('腾讯 quote 键：AMJB.AM → usAMJB（不再带 .AM）', usQuoteKeys({ rawCode: 'AMJB.AM' })[0] === 'usAMJB');
  check('腾讯 quote 键：BRK.A.N → usBRK.A（保留类股段）', usQuoteKeys({ rawCode: 'BRK.A.N' })[0] === 'usBRK.A');
  check('腾讯 quote 键：手输 BRK.A 有保留类股段的兜底候选', usQuoteKeys({ rawCode: 'BRK.A' }).includes('usBRK.A'));
  check('腾讯 quote 键：东财 BRK_A.N 反推 usBRK.A', usQuoteKeys({ rawCode: 'BRK_A.N' })[0] === 'usBRK.A');
  check('交易所标签识别美交所 .AM', exchangeLabel({ market: 'US', rawCode: 'AMJB.AM' }) === 'NYSE American');
  const usFields = usStockFields('BAC-B.N', '美国银行');
  check('美股字段：优先股 BAC-B 保留连字符', usFields.code === 'BAC-B' && usFields.quoteKey === 'usBAC-B');
  check('美股字段：K 线键保留完整交易所后缀', usFields.klineCode === 'usBAC-B.N');
  const typedBrk = parseSymbolInput('BRK.A');
  check(
    '手输 BRK.A 首个候选为类股键且保留原始 K 线键',
    typedBrk.market === 'US' && usQuoteKeys(typedBrk)[0] === 'usBRK.A' && typedBrk.klineCode === 'usBRK.A'
  );
  const typedAmex = parseSymbolInput('IMO.AMEX');
  check('手输 IMO.AMEX 的 quote 键去掉交易所后缀', typedAmex.quoteKey === 'usIMO' && typedAmex.klineCode === 'usIMO.AMEX');
  check('加密链映射：BCH 使用 Bitcoincash', CRYPTO_CHAINS.BCH === 'Bitcoincash' && !('XRP' in CRYPTO_CHAINS));
  check('加密分钟 K 线时效收紧', cryptoKlineTtl('5m') === 60000 && cryptoKlineTtl('15m') === 90000 && cryptoKlineTtl('day') === CRYPTO_TTL.kline);
  check('候选池时效收紧到 5 分钟', SCREENER_POOL_TTL === 5 * 60 * 1000);
  check('内存缓存有上限', MEM_CACHE_MAX === 120);
  for (let i = 0; i < MEM_CACHE_MAX + 5; i++) memSet('v25-' + i, { t: Date.now(), d: i });
  check(
    '内存缓存按插入顺序淘汰最旧条目',
    memCache.size === MEM_CACHE_MAX && !memCache.has('v25-0') && memCache.has('v25-' + (MEM_CACHE_MAX + 4))
  );
  for (let i = 0; i < MEM_CACHE_MAX + 5; i++) memCache.delete('v25-' + i);
  let forceRuns = 0;
  let releaseForce;
  const forceGate = new Promise((resolve) => (releaseForce = resolve));
  const forceLoader = () => {
    forceRuns += 1;
    return forceGate.then(() => forceRuns);
  };
  const inflightA = cached('v25-force', 60 * 60 * 1000, forceLoader);
  const inflightB = cached('v25-force', 60 * 60 * 1000, forceLoader, true);
  releaseForce();
  await Promise.all([inflightA, inflightB]);
  check('force 刷新不复用 inflight 请求', forceRuns === 2);
  const escapedEmpty = emptyState({ title: '测试', desc: '<img src=x onerror=alert(1)>' });
  check('空状态描述做 HTML 转义', !/<img/i.test(escapedEmpty) && /&lt;img/.test(escapedEmpty));
  /* 配额溢出：先淘汰最旧的 sl:c: 条目再重试一次写入 */
  const quotaMap = new Map();
  let quotaThrown = false;
  const quotaStub = {
    get length() {
      return quotaMap.size;
    },
    key: (i) => [...quotaMap.keys()][i] || null,
    getItem: (k) => (quotaMap.has(k) ? quotaMap.get(k) : null),
    setItem: (k, v) => {
      if (!quotaThrown) {
        quotaThrown = true;
        throw new Error('QuotaExceededError');
      }
      quotaMap.set(k, v);
    },
    removeItem: (k) => quotaMap.delete(k),
  };
  for (let i = 0; i < 6; i++) quotaMap.set('sl:c:old' + i, JSON.stringify({ t: i, d: i }));
  const localDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: quotaStub, configurable: true });
  const quotaWritten = writeLocal('sl:c:new', { t: 99, d: 'x' });
  if (localDesc) Object.defineProperty(globalThis, 'localStorage', localDesc);
  else delete globalThis.localStorage;
  check(
    'localStorage 写满时淘汰最旧缓存并重试成功',
    quotaWritten === true && !quotaMap.has('sl:c:old0') && quotaMap.has('sl:c:new')
  );

  console.log('大宗商品轻量研判（v2.6，离线纯函数）');
  check('商品目录包含 6 个核心品种', COMMODITY_LIST.length === 6);
  const cKeys = COMMODITY_LIST.map((c) => c.key).join(',');
  check('品种顺序为 黄金/白银/WTI/布伦特/铜/天然气', cKeys === 'gold,silver,wti,brent,copper,gas');
  check(
    '商品 secid 映射固定且完整',
    COMMODITY_LIST.every((c) => /^(101|102|112)\./.test(c.secid)) &&
      COMMODITY_BY_KEY.get('gold').secid === '101.GC00Y' &&
      COMMODITY_BY_KEY.get('brent').secid === '112.B00Y'
  );
  const goldStock = normalizeCommodityStock({ key: 'gold' });
  check(
    '商品标的字段归一：market/kind/quoteKey',
    goldStock.market === 'COMMODITY' &&
      goldStock.kind === 'commodity' &&
      goldStock.code === 'gold' &&
      goldStock.quoteKey === 'commodity:gold'
  );
  check('中文别名：黄金 → gold', (commodityResolveQuery('黄金') || {}).code === 'gold');
  check('中文别名：原油 → WTI', (commodityResolveQuery('原油') || {}).code === 'wti');
  check('英文别名：Brent → 布伦特', (commodityResolveQuery('Brent') || {}).code === 'brent');
  check('商品搜索按中文前缀命中（原 → 原油两种）', searchCommodities('原').length >= 1);
  check('商品搜索不返回重复品种', new Set(searchCommodities('黄金').map((s) => s.code)).size === searchCommodities('黄金').length);
  const typedCl = parseSymbolInput('CL');
  const typedGold = parseSymbolInput('黄金');
  check('两字母代码 CL 仍按美股解析，不被商品占用', typedCl.market === 'US');
  check('手输「黄金」进入商品路由', typedGold && typedGold.market === 'COMMODITY' && typedGold.code === 'gold');
  check('手输 wti 进入商品路由', (parseSymbolInput('wti') || {}).code === 'wti');
  check('商品显式前缀 commodity:copper 可用', (parseSymbolInput('commodity:copper') || {}).code === 'copper');
  const goldFields = [3567.23, -3.21, 3566.9, 3567.2, 3638.1, 3562.6, '09:44:09', 3685.5, 3633.8, 0, 1, 2, '2026-11-20', '纽约黄金'];
  const goldQuote = parseCommodityQuoteFields(COMMODITY_BY_KEY.get('gold'), goldFields);
  check(
    '商品行情解析：现价/涨跌/昨收/开高低',
    goldQuote.price === 3567.23 &&
      Math.abs(goldQuote.change + 118.27) < 0.01 &&
      goldQuote.changePct === -3.21 &&
      goldQuote.prevClose === 3685.5 &&
      goldQuote.open === 3633.8 &&
      goldQuote.high === 3638.1 &&
      goldQuote.low === 3562.6
  );
  check('商品行情解析：单位与合约口径', goldQuote.unit === '美元/盎司' && /COMEX/.test(goldQuote.contract));
  check('商品行情空值返回 null', parseCommodityQuoteFields(COMMODITY_BY_KEY.get('gold'), ['-', '-']) === null);
  const spot = parseCommoditySpot(COMMODITY_BY_KEY.get('gold'), [3565.85, -1.63, 0, 0, 3636.63, 3562.23, '09:44', 3625.01, 3628.88, 0, 1, 1, '2026-11-20', '伦敦金']);
  check('黄金现货参考解析正常', spot && spot.code === 'hf_XAU' && spot.price === 3565.85);
  const boardMap = new Map([['hf_GC', goldFields]]);
  const commBoardRows = commodityBoardRows(boardMap);
  check(
    '商品板块部分失败时逐项降级（黄金有价、其余为 —）',
    commBoardRows.length === 6 && commBoardRows[0].price === 3567.23 && commBoardRows[1].price === null
  );
  check('铜按 4 位小数展示', fmtCommodityPrice(5.5015, COMMODITY_BY_KEY.get('copper')) === '5.5015');
  check('商品市场标签与币种', marketLabel('COMMODITY') === '商品' && currencyOf('COMMODITY') === 'USD');
  check('商品 K 线已切新浪日线（含布伦特 OIL 映射）', ['GC', 'SI', 'CL', 'OIL', 'HG', 'NG'].every((s) => COMMODITY_LIST.some((c) => c.sina === s)));
  const sinaRows = [
    { date: '2026-11-17', open: '10', high: '13', low: '9', close: '12', volume: '500' },
    { date: '2026-11-18', open: '12', high: '14', low: '11', close: '11', volume: '400' },
  ];
  const sinaParsed = parseSinaFuturesDaily(sinaRows);
  check('新浪期货日线解析列序正确（开高低收量）', sinaParsed[0].open === 10 && sinaParsed[0].high === 13 && sinaParsed[0].low === 9 && sinaParsed[0].close === 12 && sinaParsed[0].volume === 500);
  check('新浪期货脏行被过滤', parseSinaFuturesDaily([{ date: 'bad' }].concat(sinaRows)).length === 2);
  const commWeekly = aggregateCommodityKlines(sinaParsed, 'week');
  check('商品周线本地聚合：首开末收、区间高低、累计量', commWeekly.length === 1 && commWeekly[0].open === 10 && commWeekly[0].close === 11 && commWeekly[0].high === 14 && commWeekly[0].low === 9 && commWeekly[0].volume === 900);
  let commMinErr = '';
  try { await getCommodityKline({ code: 'gold' }, '5m'); } catch (e) { commMinErr = e.message || ''; }
  check('商品分钟线不再明确拒绝（改为走腾讯 mkline 获取）', !/暂不可用/.test(commMinErr));

  console.log('K 线视图窗口（v1.9，离线纯函数）');
  const vz = candleClampView({ count: 500, endOffset: -3 }, 240, 120);
  check('视图窗口 count 夹取到数据长度', vz.count === 240 && vz.endOffset === 0);
  const vz2 = candleClampView({ count: 5, endOffset: 999 }, 240, 120);
  check('视图窗口 count 下限 20 且 endOffset 不越界', vz2.count === 20 && vz2.endOffset === 220);
  const zoomed = candleZoomView({ count: 100, endOffset: 0 }, 300, 0.5, 0.25);
  check('缩放后根数减半', zoomed.count === 50);
  const anchorBefore = 300 - 0 - 100 + 0.25 * 99;
  const anchorAfter = 300 - zoomed.endOffset - zoomed.count + 0.25 * (zoomed.count - 1);
  check('缩放锚点保持光标所在根位置', Math.abs(anchorAfter - anchorBefore) <= 1);
  check('向右拖拽超界夹到最新一根', candlePanView({ count: 60, endOffset: 0 }, 200, -999).endOffset === 0);
  check('向左拖拽超界夹到最早一根', candlePanView({ count: 60, endOffset: 0 }, 200, 999).endOffset === 140);
  check('平移按整根位移且不改变根数', candlePanView({ count: 60, endOffset: 10 }, 200, 5).endOffset === 15);
  const viewRows = Array.from({ length: 120 }, (_, i) => ({
    date: `2026-02-${String((i % 28) + 1).padStart(2, '0')}`,
    open: 10,
    close: 10.1,
    high: 10.2,
    low: 9.9,
    volume: 100 + i,
  }));
  CANDLE_VIEW.set('unit_view', { count: 40, endOffset: 0 });
  const zoomHtml = renderCandlestick(viewRows, { key: 'unit_view', window: 240, width: 500 });
  check('显式 key 复用已保存的视图窗口（40 根）', auditCandlestick(zoomHtml, 40).bars === 40);
  CANDLE_VIEW.delete('unit_view');
  const defHtml = renderCandlestick(viewRows, { key: 'unit_default', window: 240, width: 500 });
  check('默认视图显示最近全部可用数据', auditCandlestick(defHtml, 120).bars === 120);
  check('无 key 的渲染使用独立视图（30 根）', auditCandlestick(renderCandlestick(viewRows, { window: 30, width: 500 }), 30).bars === 30);
  check('响应式宽度写入 viewBox', /viewBox="0 0 500 \d+/.test(defHtml));
  check('图表包含缩放/平移提示与最新价标签', /candle-hint/.test(defHtml) && /candle-last-tag/.test(defHtml));

  const fakeHost = { clientWidth: 800, querySelector: () => null, closest: () => null };
  const rendered = renderCandlestick(viewRows, { key: 'redraw_key', window: 240 });
  const fakeId = (rendered.match(/data-candle-id="([^"]+)"/) || [])[1];
  const fakeSvg = { dataset: { candleId: fakeId }, style: {}, innerHTML: '', setAttribute() {}, closest: () => fakeHost };
  redrawCandle(fakeSvg, { count: 30, endOffset: 0 });
  const redrawn = CANDLE_STORE.get(fakeSvg.dataset.candleId);
  check('就地重绘保留 SVG 节点并更新可见根数', !!redrawn && redrawn.geom.n === 30 && /candle-hover-layer/.test(fakeSvg.innerHTML));
  check('就地重绘按容器宽度重算 viewBox', redrawn.width === 800 && fakeSvg.innerHTML.includes('x2="742"'));

  console.log('择时信号层（方案 A，离线纯函数）');
  /* 合成 K 线：v 型反转 / 下跌反转 / 震荡，仅用于确定性断言，不发起任何请求 */
  function timingKlines(n, mode) {
    const out = [];
    let price = 100;
    for (let i = 0; i < n; i++) {
      const half = Math.floor(n / 2);
      const delta = mode === 'v' ? (i < half ? -0.6 : 1.4)
        : mode === 'vdown' ? (i < half ? 0.6 : -1.4)
        : (i % 2 ? 0.35 : -0.35);
      price = Math.max(20, price + delta);
      const open = price - delta * 0.3;
      const high = Math.max(open, price) + Math.abs(delta) * 0.4 + 0.3;
      const low = Math.min(open, price) - Math.abs(delta) * 0.4 - 0.3;
      const d = new Date(2026, 0, 1 + i);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push({ date, open, close: price, high, low, volume: 1000 + i * 8 });
    }
    return out;
  }
  const tUp = timingKlines(140, 'v');
  const tDown = timingKlines(140, 'vdown');
  const tFlat = timingKlines(140, 'flat');

  const tEvents = detectEvents(tUp);
  check(
    '择时事件类型、日期、方向、强度字段完整',
    tEvents.length > 0 && tEvents.every((e) =>
      ['macdCross', 'kdjCross', 'bollBreak'].includes(e.type) &&
      /^\d{4}-\d{2}-\d{2}$/.test(e.at) && Number.isInteger(e.index) &&
      Number.isInteger(e.barsAgo) && ['bullish', 'bearish'].includes(e.dir) &&
      Number.isFinite(e.strength) && e.strength >= 0 && e.strength <= 100)
  );
  check('择时事件按时间正序且 barsAgo 单调递减', tEvents.every((e, i) => i === 0 || (e.index >= tEvents[i - 1].index && e.barsAgo <= tEvents[i - 1].barsAgo)));
  check('V 型反转后段出现偏多事件、下跌段出现偏空事件', tEvents.some((e) => e.dir === 'bullish' && e.index > 70) && tEvents.some((e) => e.dir === 'bearish' && e.index < 70));
  check('MACD 交叉与 BOLL 突破均被检测', tEvents.some((e) => e.type === 'macdCross') && tEvents.some((e) => e.type === 'bollBreak'));
  check('无有效 K 线时事件列表为空', detectEvents([]).length === 0 && detectEvents(null).length === 0);
  check('事件标签按方向细分且无语义冲突', tEvents.length > 0 && tEvents.every((e) =>
    ['MACD 金叉', 'MACD 死叉', 'KDJ 金叉', 'KDJ 死叉', 'BOLL 突破上轨', 'BOLL 跌破下轨'].includes(e.label)) &&
    !tEvents.some((e) => /（偏多|偏空）/.test(e.label)));
  check('事件标签映射：三类事件双向标签正确', eventLabel('macdCross', 'bullish') === 'MACD 金叉' && eventLabel('macdCross', 'bearish') === 'MACD 死叉' &&
    eventLabel('kdjCross', 'bullish') === 'KDJ 金叉' && eventLabel('kdjCross', 'bearish') === 'KDJ 死叉' &&
    eventLabel('bollBreak', 'bullish') === 'BOLL 突破上轨' && eventLabel('bollBreak', 'bearish') === 'BOLL 跌破下轨');

  const fakeC = (dir, div) => ({ available: true, dir, label: dir === 'bullish' ? '偏多' : '偏空', divergence: div });
  const fakeE = (dir, barsAgo) => ({ type: 'macdCross', label: eventLabel('macdCross', dir), dir, barsAgo, index: 0, at: '2026-01-01', strength: 70 });
  check('阶段判定：维度一致 → 趋势延续', timingPhase(fakeC('bullish', 0), [fakeE('bullish', 20)]).phase === 'trend');
  check('阶段判定：近期方向切换 → 动能转换', timingPhase(fakeC('bullish', 2), [fakeE('bullish', 8), fakeE('bearish', 1)]).phase === 'turn');
  check('阶段判定：高频反复 → 震荡噪音', timingPhase(fakeC('bullish', 2), Array.from({ length: 8 }, (_, i) => fakeE(i % 2 ? 'bullish' : 'bearish', i))).phase === 'range');
  check('阶段判定：中性且分歧 → 震荡整理', timingPhase(fakeC('neutral', 3), []).phase === 'range');
  check('阶段文案不再以括号重复方向', !/（偏多|偏空）/.test(timingPhase(fakeC('bullish', 2), [fakeE('bullish', 8), fakeE('bearish', 1)]).text));

  const tState = timingState(tUp);
  check('择时状态：完整数据可用且方向偏多', tState.available && tState.consensus.dir === 'bullish' && tState.consensus.score > 50 && tState.divergence >= 0);
  check('择时状态：震荡行情不误标为转折', timingState(tFlat).phase === 'range');
  const tShort = timingState([{ date: '2026-01-01', open: 1, close: 1, high: 1, low: 1, volume: 1 }]);
  check('择时状态：数据不足时降级且不臆造', !tShort.available && tShort.phase === 'unavailable' && tShort.events.length === 0 && tShort.consensus.score === null);
  check('择时状态：输出无 NaN / Infinity', !/NaN|Infinity/.test(JSON.stringify(tState)));

  const tAlign = multiPeriodAlignment({ day: tUp, week: tDown, month: tFlat, '60m': [{ bad: true }], '15m': null, '5m': 'oops' });
  const tCleanAlign = multiPeriodAlignment({ day: tUp, week: tDown, month: tFlat });
  check('多周期共振：仅识别日/周/月三个周期', tAlign.available && tAlign.periods.length === 3 && tAlign.periods.every((p) => ['day', 'week', 'month'].includes(p.key)));
  check('多周期共振：分钟线按 FR-17.4 排除，垃圾数据不污染结果', JSON.stringify(tAlign.periods) === JSON.stringify(tCleanAlign.periods));
  check('多周期共振：方向一致度在 0-100 且分数有效', tAlign.agreement >= 0 && tAlign.agreement <= 100 && Number.isFinite(tAlign.score));
  check('多周期共振：单周期或空输入降级', !multiPeriodAlignment({ day: tUp }).available && !multiPeriodAlignment(null).available);

  const tFull = timingScore(tState, tAlign);
  const tSingle = timingScore(tState, null);
  const tEmpty = timingScore(null, null);
  check('综合状态分：全覆盖可比且分数有效', tFull.available && tFull.coverage === 100 && tFull.comparable && Number.isFinite(tFull.total));
  check('综合状态分：缺维按覆盖度折算且不可比', tSingle.available && tSingle.coverage === 40 && !tSingle.comparable && tSingle.total === Math.round(tState.consensus.score * 0.76));
  check('综合状态分：无数据降级', !tEmpty.available && tEmpty.total === null && tEmpty.coverage === 0);

  const tText = [tState.note, ...tState.reasons, tAlign.note, ...tAlign.reasons, tFull.note, ...tFull.reasons].join(' ');
  check('择时状态描述无收益承诺类词（目标价/收益率/胜率/回测）', !/目标价|收益率|胜率|回测/.test(tText));

  console.log('操作观点（自用放宽：FR-14.7 例外）');
  const advFull = timingAdvice(tFull, tState);
  const advPartial = timingAdvice(tSingle, tState);
  const advEmpty = timingAdvice(tEmpty, null);
  check('操作观点：满覆盖给出明确分档', advFull.comparable && advFull.available && ['strongBuy', 'buy', 'hold', 'reduce', 'sell'].includes(advFull.action) && TIMING_ADVICE_META[advFull.action]);
  check('操作观点：低覆盖一律观望待确认，不用折算分包装', advPartial.action === 'watch' && !advPartial.comparable && advPartial.total === tSingle.total);
  check('操作观点：无数据降级不臆造', advEmpty.action === 'watch' && !advEmpty.available && advEmpty.total === null);
  check('操作观点：五档阈值边界正确', (() => {
    const mk = (total, dir) => ({ available: true, total, dir, coverage: 100, comparable: true });
    return timingAdvice(mk(85, 'bullish')).action === 'strongBuy'
      && timingAdvice(mk(70, 'bullish')).action === 'buy'
      && timingAdvice(mk(50, 'neutral')).action === 'hold'
      && timingAdvice(mk(30, 'bearish')).action === 'reduce'
      && timingAdvice(mk(15, 'bearish')).action === 'sell';
  })());
  check('操作观点：无收益承诺、目标价与仓位比例', !/目标价|收益率|胜率|回测|仓位|%收益|倍/.test(advFull.note + advFull.reasons.join('') + advFull.label));

  console.log('择时状态卡（方案 A，渲染层）');
  const tPeriods = { day: { points: tUp }, week: { points: tDown }, month: { points: tFlat }, '60m': { points: [{ bad: true }] } };
  const tCard = timingStatusCard(tPeriods);
  check('状态卡渲染：结构完整且含三格指标', /class="card timing-card"/.test(tCard) && /择时状态/.test(tCard) && (tCard.match(/class="timing-metric"/g) || []).length === 3);
  check('状态卡渲染：展示阶段、方向与事件日期', /趋势延续|动能转换|震荡整理/.test(tCard) && /偏多|偏空|中性/.test(tCard) && /\d{4}-\d{2}-\d{2}/.test(tCard));
  check('状态卡事件段无方向重复且标签含方向语义', !/（偏多|偏空）/.test(tCard) && /金叉|死叉|突破上轨|跌破下轨|暂无事件/.test(tCard));
  check('阶段徽章配色：仅趋势延续用方向色，动能转换/震荡整理用中性金色',
    timingPhaseClass('trend', 'bullish') === 'bullish' && timingPhaseClass('trend', 'bearish') === 'bearish' &&
    timingPhaseClass('turn', 'bearish') === 'neutral' && timingPhaseClass('range', 'bullish') === 'neutral');
  const tAdviceSeg = (tCard.match(/<div class="timing-advice[\s\S]*?<\/div>/) || [''])[0];
  check('状态卡渲染：含操作观点且建议段无收益承诺与 NaN/undefined',
    /timing-advice/.test(tCard) && /买入|增持|持有|减持|卖出|观望待确认/.test(tAdviceSeg) &&
    !/目标价|收益率|胜率|回测|NaN|Infinity|undefined/.test(tAdviceSeg) && !/NaN|Infinity|undefined/.test(tCard));
  const tCardNoAlign = timingStatusCard({ day: { points: tUp } });
  check('状态卡渲染：缺周/月线时提示共振不可用', /周线 \/ 月线尚未加载/.test(tCardNoAlign) && /cross|跨周期共振/.test(tCardNoAlign));
  const tCardEmpty = timingStatusCard({ day: null });
  check('状态卡渲染：无日线时降级且不臆造', /timing-empty/.test(tCardEmpty) && /有效技术数据不足/.test(tCardEmpty));
  check('状态卡渲染：分钟线数据被忽略', timingStatusCard(tPeriods) === tCard);
  check('状态卡挂载：技术研判章节包含择时卡', /timingStatusCard\(state\.periodKlines\)/.test(fs.readFileSync(path.join(src, '32-render-technical.js'), 'utf8')));

  console.log('共振预取（方案 A，日线到位后补齐周/月）');
  check('预取计划：空缓存返回周/月两期', JSON.stringify(timingPrefetchPlan({})) === JSON.stringify(['week', 'month']));
  check('预取计划：已缓存周期不重复请求', JSON.stringify(timingPrefetchPlan({ week: { points: [1] } })) === JSON.stringify(['month']));
  check('预取计划：三周期齐全返回空数组', timingPrefetchPlan(tPeriods).length === 0);
  check('预取计划：分钟线不进入计划且脏缓存视为缺失',
    JSON.stringify(timingPrefetchPlan({ '60m': { points: [1] } })) === JSON.stringify(['week', 'month']) &&
    JSON.stringify(timingPrefetchPlan({ week: { points: [] }, month: null })) === JSON.stringify(['week', 'month']));
  check('预取计划：null / 非对象输入安全降级', JSON.stringify(timingPrefetchPlan(null)) === JSON.stringify(['week', 'month']) && JSON.stringify(timingPrefetchPlan([])) === JSON.stringify(['week', 'month']));
  check('预取挂载：四个研判入口均并发补齐周/月并重绘状态卡', (() => {
    const main = fs.readFileSync(path.join(src, '50-main.js'), 'utf8');
    const calls = (main.match(/prefetchTimingPeriods\(token, \(p\) =>/g) || []).length;
    return calls === 4 && /function prefetchTimingPeriods\(token, klineLoader\)/.test(main) &&
      /Promise\.all\(\s*pending\.map/.test(main) && /timingPrefetchPlan\(state\.periodKlines\)/.test(main) &&
      /state\.technical\) updateTechnicalSection\(state\.technical\)/.test(main);
  })());
  check('预取挂载：切周期成功后重绘状态卡', /手动切换补齐的周\/月数据同样参与择时共振/.test(fs.readFileSync(path.join(src, '50-main.js'), 'utf8')));
  check('预取降级：单周期失败静默且不阻断', /catch\(\(\) => \{[\s\S]{0,120}周\/月降级/.test(fs.readFileSync(path.join(src, '50-main.js'), 'utf8')));

  console.log('择时工作台（方案 C，离线纯函数与渲染）');
  const twKlines = { day: { points: tUp }, week: { points: tDown }, month: { points: tFlat }, '60m': { points: [{ bad: true }] } };
  const twStockA = { market: 'A', code: '000001', name: '测试A' };
  const twStockB = { market: 'HK', code: '00700', name: '测试B' };
  const twFull = buildTimingRow(twStockA, twKlines);
  const twPartial = buildTimingRow(twStockB, { day: { points: tUp } });
  const twEmpty = buildTimingRow(null, null);
  check('工作台行：三周期齐全为满覆盖可比', twFull.available && twFull.comparable && twFull.coverage === 100 && Number.isFinite(twFull.total));
  check('工作台行：仅日线降级为 40% 覆盖且不可比', twPartial.available && !twPartial.comparable && twPartial.coverage === 40);
  check('工作台行：无数据降级不臆造', !twEmpty.available && twEmpty.total === null && twEmpty.coverage === 0);
  check('工作台行：分钟线不参与共振', JSON.stringify(buildTimingRow(twStockA, twKlines)) === JSON.stringify(twFull));

  const twRanked = rankTimingRows([twPartial, twEmpty, twFull]);
  check('工作台排名：满覆盖优先、无分置末且 rank 连续', twRanked[0] === twFull && twRanked[2] === twEmpty && twRanked.every((r, i) => r.rank === i + 1));
  check('工作台排名：不改变传入数组顺序', [twPartial, twEmpty, twFull][0] === twPartial);

  const twEvents = collectTimingEvents([twFull, twPartial], 5);
  check('工作台事件流：按距今根数升序且限量', twEvents.length > 0 && twEvents.length <= 5 && twEvents.every((e, i) => i === 0 || e.barsAgo >= twEvents[i - 1].barsAgo));
  check('工作台事件流：携带标的与方向标签', twEvents.every((e) => e.code && /金叉|死叉|突破上轨|跌破下轨/.test(e.label) && ['bullish', 'bearish'].includes(e.dir)));
  check('工作台汇总：仅满覆盖参与均分与方向统计', (() => {
    const s = timingSummary([twFull, twPartial, twEmpty]);
    return s.total === 2 && s.comparable === 1 && s.avg === twFull.total;
  })());
  check('工作台汇总：无可比标的时不臆造均分', timingSummary([twPartial]).avg === null && /暂无满覆盖/.test(timingSummary([twPartial]).note));

  /* 渲染层断言：需要临时构造 state.timingWorkbench（全局 state 由 50-main.js 定义，测试中手工注入） */
  const twStateBackup = global.state;
  global.state = { timingWorkbench: { pool: [twStockA, twStockB], rows: [twFull, twPartial, twEmpty], running: false, progressPct: 0, progressText: '准备中…' } };
  const twPage = timingWorkbenchPageHTML();
  const twTable = timingWorkbenchResultsHTML([twFull, twPartial, twEmpty]);
  const twEventsHTML = timingWorkbenchEventsHTML(twEvents);
  check('工作台页面：含三区块与固定免责声明', /tw-hero/.test(twPage) && /tw-result/.test(twPage) && /tw-events/.test(twPage) && /不构成投资建议/.test(twPage));
  check('工作台表格：三行齐备且低覆盖行标记', (twTable.match(/<tr class=/g) || []).length === 3 && /tw-row-muted/.test(twTable));
  check('工作台事件流：标签含方向语义且无矛盾括号', /tw-event-tag/.test(twEventsHTML) && !/（偏多|偏空）/.test(twEventsHTML));
  const twAdviceCells = (twTable.match(/<td class="tw-advice-cell[^>]*>[\s\S]*?<\/td>/g) || []).join('');
  check('工作台渲染：含操作观点列与自用提示，建议单元格无收益承诺与 NaN/undefined',
    /操作观点/.test(twPage + twTable) && /自用/.test(twPage) && /tw-advice-cell/.test(twAdviceCells) &&
    !/目标价|收益率|胜率|回测/.test(twAdviceCells) && !/NaN|Infinity|undefined/.test(twPage + twTable + twEventsHTML));
  global.state = twStateBackup;

  check('工作台挂载：50-main.js 含路由、入口与编排函数', (() => {
    const main = fs.readFileSync(path.join(src, '50-main.js'), 'utf8');
    return /startsWith\('#\/timing'\)/.test(main) && /goTimingWorkbench/.test(main) && /runTimingWorkbenchFlow/.test(main) && /action === 'timing-workbench'/.test(main);
  })());
  check('工作台挂载：模板含顶栏入口', /data-action="timing-workbench"/.test(fs.readFileSync(path.join(root, 'src', 'template.html'), 'utf8')));

  console.log('第三方凭据本机存储（v2.9，离线纯函数）');
  {
    const savedStorage = global.localStorage;
    const data = new Map();
    global.localStorage = {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => { data.set(k, String(v)); },
      removeItem: (k) => { data.delete(k); },
      key: (i) => Array.from(data.keys())[i] || null,
      get length() { return data.size; },
    };
    const noFh = await getFinnhubRecommendation({ market: 'US', code: 'AAPL' });
    check('未配置 Finnhub Key 时评级维度降级且不发请求', noFh.supported === false && /未配置/.test(noFh.reason || ''));
    const noFmp = await getFMPPriceTarget({ market: 'US', code: 'AAPL' });
    check('未配置 FMP Key 时目标价维度降级且不发请求', noFmp.supported === false && /未配置/.test(noFmp.reason || ''));
    setVendorKey('fh', '  test-fh-key  ');
    setVendorKey('fmp', 'test-fmp-key');
    check('凭据去空白后仅写入本机 localStorage', getVendorKey('fh') === 'test-fh-key' && getVendorKey('fmp') === 'test-fmp-key' && data.has('sl:vendor:fh') && data.has('sl:vendor:fmp'));
    setVendorKey('fh', '');
    check('清空凭据后恢复未配置状态', getVendorKey('fh') === '' && !data.has('sl:vendor:fh'));
    if (savedStorage === undefined) delete global.localStorage;
    else global.localStorage = savedStorage;
  }
  check('凭据不随产物分发：源码与产物均无硬编码 Key 编码', (() => {
    const api = fs.readFileSync(path.join(src, '10-api.js'), 'utf8');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    return !/SL_VENDOR_CFG|slVendorValue|vendor-keys/.test(api + html) && !/TERMINAL_PROMPT/.test(html);
  })());
  console.log('内置凭据混淆注入（v2.14，离线）');
  check('XOR+Base64 密文可还原明文', embeddedVendorKey('demo') === demoPlain);
  check('未知 id 返回空串', embeddedVendorKey('nope') === '');
  check('损坏密文安全返回空串', decodeKeyBlob({ s: '!!!', d: '???' }) === '' && decodeKeyBlob(null) === '' && decodeKeyBlob({}) === '');
  check('内置 Key 与来源判定', vendorKeySource('demo') === 'builtin' && vendorKeySource('fh') === 'none');
  check('本机覆盖优先于内置', (() => {
    const saved = global.localStorage;
    const data = new Map();
    global.localStorage = {
      getItem: (k) => (data.has(k) ? data.get(k) : null),
      setItem: (k, v) => { data.set(k, String(v)); },
      removeItem: (k) => { data.delete(k); },
      key: (i) => Array.from(data.keys())[i] || null,
      get length() { return data.size; },
    };
    setVendorKey('demo', 'local-override');
    const ok = getVendorKey('demo') === 'local-override' && vendorKeySource('demo') === 'local';
    setVendorKey('demo', '');
    const back = getVendorKey('demo') === demoPlain && vendorKeySource('demo') === 'builtin';
    if (saved === undefined) delete global.localStorage;
    else global.localStorage = saved;
    return ok && back;
  })());
  check('产物不含内置凭据占位符', (() => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    return !html.includes('__SL_EMBEDDED_KEYS__');
  })());
  check('产物内联站点图标且不依赖外部文件', (() => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const svg = html.match(/<link rel="icon" type="image\/svg\+xml" href="(data:image\/svg\+xml,[^"]+)">/);
    const png = html.match(/<link rel="icon" type="image\/png" sizes="32x32" href="(data:image\/png;base64,[^"]+)">/);
    if (!svg || !png) return false;
    const decoded = decodeURIComponent(svg[1].replace('data:image/svg+xml,', ''));
    const buf = Buffer.from(png[1].split('base64,')[1], 'base64');
    const isPng = buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    return decoded.startsWith('<svg') && decoded.endsWith('</svg>') && isPng && buf.readUInt32BE(16) === 32 && buf.readUInt32BE(20) === 32 && !/__FAVICON_/.test(html);
  })());
  check('产物不含 keys.local.json 明文', (() => {
    const keyFile = path.join(root, 'keys.local.json');
    if (!fs.existsSync(keyFile)) return true; /* 未配置密钥的机器上跳过 */
    const plain = Object.values(JSON.parse(fs.readFileSync(keyFile, 'utf8'))).filter((v) => typeof v === 'string' && v.trim());
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    return plain.length > 0 && plain.every((v) => !html.includes(v.trim()));
  })());
  check('构建注入的密文可被运行时还原（端到端）', (() => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const m = html.match(/JSON\.parse\("((?:[^"\\]|\\.)*)"\)/);
    if (!m) return false;
    let blobs;
    try { blobs = JSON.parse(JSON.parse('"' + m[1] + '"')); } catch (e) { return false; }
    if (!Array.isArray(blobs)) return false;
    const keyFile = path.join(root, 'keys.local.json');
    if (!fs.existsSync(keyFile)) return true; /* 无本机密钥的机器上跳过端到端比对 */
    const plain = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
    return blobs.every((b) => {
      if (!b || !b.s || !b.d) return false;
      const salt = Buffer.from(b.s, 'base64');
      const data = Buffer.from(b.d, 'base64');
      const dec = Buffer.from(data.map((x, i) => x ^ salt[i % salt.length])).toString('utf8');
      return dec === String(plain[b.id] || '').trim();
    }) && Object.keys(plain).every((id) => blobs.some((b) => b.id === id));
  })());
  /* v2.16：push2 实时接口（clist/stock-get）作为东财降级源重新引入；已下线的 push2his 仍禁用 */
  check('不使用已下线的 push2his 历史行情接口', (() => {
    const all = ['10-api.js', '25-hotlists.js', '26-etf.js', '27-crypto.js', '30-render-home.js']
      .map((f) => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
    return !/push2his\.eastmoney\.com/.test(all);
  })());
  check('产物不含 push2his，仅含允许的 push2 实时降级接口', (() => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    return !/push2his\.eastmoney\.com/.test(html) && /push2\.eastmoney\.com/.test(html);
  })());

  console.log('基本面体检（v2.10，离线纯函数）');
  const mkBalance = (date, ar, inv, assets, liab, equity) => ({
    REPORT_DATE: date, DATE_TYPE_CODE: '004',
    ACCOUNTS_RECE: ar, INVENTORY: inv, TOTAL_ASSETS: assets, TOTAL_LIABILITIES: liab, TOTAL_EQUITY: equity,
  });
  const mkIncome = (date, profit, rev) => ({
    REPORT_DATE: date, DATE_TYPE_CODE: '004', PARENT_NETPROFIT: profit, TOTAL_OPERATE_INCOME: rev,
  });
  const mkCash = (date, ocf, capex) => ({
    REPORT_DATE: date, DATE_TYPE_CODE: '004', NETCASH_OPERATE: ocf, CONSTRUCT_LONG_ASSET: capex,
  });

  /* 现金流含金量：净现比 1.2 → 高分；利润为负时不计算 */
  const cashGood = cashQualityCheck({
    income: [mkIncome('2025-09-30', 100, 1000), mkIncome('2026-09-30', 110, 1100)],
    cash: [mkCash('2025-09-30', 120, 30), mkCash('2026-09-30', 132, 40)],
  });
  const cashWeak = cashQualityCheck({
    income: [mkIncome('2026-09-30', 110, 1100)],
    cash: [mkCash('2026-09-30', 22, 10)],
  });
  check('净现比 1.2 得高分且识别连续达标期数', cashGood && cashGood.ratio === 1.2 && cashGood.streak === 2 && cashGood.score >= 90);
  check('净现比 0.2 显著低于达标线', cashWeak && cashWeak.score < 40 && cashWeak.level === 'weak');
  check('缺现金流序列时现金流子项不伪造', cashQualityCheck({ income: [], cash: [] }) === null);

  /* 资产质量：应收增速远超营收且占比达标 → 预警；无应收存货科目 → 无数据 */
  const assetRisk = assetQualityCheck({
    balance: [mkBalance('2025-09-30', 100, 300, 5000, 2000, 3000), mkBalance('2026-09-30', 180, 310, 5200, 2100, 3100)],
    income: [mkIncome('2025-09-30', 100, 1000), mkIncome('2026-09-30', 100, 1100)],
  });
  const assetNone = assetQualityCheck({
    balance: [mkBalance('2025-09-30', null, null, 5000, 2000, 3000), mkBalance('2026-09-30', null, null, 5200, 2100, 3100)],
    income: [mkIncome('2025-09-30', 100, 1000), mkIncome('2026-09-30', 100, 1100)],
  });
  check('应收增速 80% 远超营收 10% 触发预警', assetRisk && assetRisk.level === 'risk' && assetRisk.warnings.length === 1);
  check('无应收存货科目时资产质量判定为无数据', assetNone === null);

  /* 杜邦：净利率 10% × 周转 0.5 × 乘数 4 = 20%，判定杠杆驱动 */
  const dup = dupontCheck({
    balance: [mkBalance('2026-09-30', 10, 20, 1000, 750, 250)],
    income: [{ REPORT_DATE: '2026-09-30', DATE_TYPE_CODE: '001', PARENT_NETPROFIT: 50, TOTAL_OPERATE_INCOME: 500 }],
  });
  check('杜邦三因子乘积等于还原 ROE', dup && Math.abs(dup.roe - 20) < 0.01 && dup.driver === '杠杆驱动');

  /* 估值分位：当前 PE 为样本最高 → 100 分位；PEG = PE ÷ 净利增速 */
  const valHi = valuationCheck(
    { valuation: [
      { TRADE_DATE: '2022-01-04', PE_TTM: 10, PB_MRQ: 1 },
      { TRADE_DATE: '2023-01-04', PE_TTM: 20, PB_MRQ: 2 },
      { TRADE_DATE: '2026-12-03', PE_TTM: 30, PB_MRQ: 3 },
    ] },
    { profitYoY: 20 }
  );
  check('PE 处于样本最高位时历史分位为 100', valHi && valHi.pePercentile === 100 && valHi.samples === 3);
  check('PEG 由 PE ÷ 净利增速自算', valHi && Math.abs(valHi.peg - 1.5) < 1e-9);

  /* 一致预期修正：上调 1 / 下调 1 / 持平 1 → 中性 55 分 */
  const rev = consensusCheck([
    { ratingPrev: 2, ratingCur: 3, eps: 1, epsNext: 1.2 },
    { ratingPrev: 3, ratingCur: 2, eps: 1, epsNext: 1.2 },
    { ratingPrev: 2, ratingCur: 2, eps: 1, epsNext: 1.2 },
  ]);
  const revUp = consensusCheck([{ ratingPrev: 1, ratingCur: 3, eps: 1, epsNext: 1.2 }]);
  check('评级上调下调各一时预期修正回到中性', rev && rev.up === 1 && rev.down === 1 && rev.score === 55);
  check('评级上调时预期修正子项高于中性', revUp && revUp.score > 55);
  check('只有首次覆盖时不计入预期修正', ((consensusCheck([{ ratingPrev: null, ratingCur: 3 }]) || {}).score || null) === null);

  /* Altman Z''（非金融版）：四项系数与分区阈值 */
  const zSafeDeep = {
    gbalance: [
      {
        REPORT_DATE: '2025-12-31', DATE_TYPE_CODE: '001', TOTAL_ASSETS: 1000, TOTAL_CURRENT_ASSETS: 600,
        TOTAL_CURRENT_LIAB: 300, TOTAL_LIABILITIES: 400, TOTAL_PARENT_EQUITY: 600, SURPLUS_RESERVE: 100, UNASSIGN_RPOFIT: 200,
      },
    ],
    income: [{ REPORT_DATE: '2025-12-31', DATE_TYPE_CODE: '001', OPERATE_PROFIT: 150, FINANCE_EXPENSE: 10 }],
  };
  const zSafe = altmanZCheck(zSafeDeep);
  check('Altman Z 四项按年报口径合成', zSafe
    && Math.abs(zSafe.x1 - 0.3) < 1e-9
    && Math.abs(zSafe.x2 - 0.3) < 1e-9
    && Math.abs(zSafe.x3 - 0.16) < 1e-9
    && Math.abs(zSafe.x4 - 1.5) < 1e-9
    && Math.abs(zSafe.z - 5.5962) < 1e-3);
  check('高 Z 值落入安全区并给高分', zSafe.zone === 'safe' && zSafe.score >= 88);
  const zBad = altmanZCheck({
    gbalance: [{
      REPORT_DATE: '2025-12-31', DATE_TYPE_CODE: '001', TOTAL_ASSETS: 1000, TOTAL_CURRENT_ASSETS: 100,
      TOTAL_CURRENT_LIAB: 400, TOTAL_LIABILITIES: 900, TOTAL_PARENT_EQUITY: 100, SURPLUS_RESERVE: 0, UNASSIGN_RPOFIT: -100,
    }],
    income: [{ REPORT_DATE: '2025-12-31', DATE_TYPE_CODE: '001', OPERATE_PROFIT: -50, FINANCE_EXPENSE: 10 }],
  });
  check('负营运资本与资不抵债落入困境区', zBad.zone === 'distress' && zBad.score <= 42);
  check('金融股无 GBALANCE 时 Z 值不计算（只做非金融版）', altmanZCheck({ gbalance: [], income: zSafeDeep.income }) === null);
  check('缺留存收益科目时 Z 值不计算', altmanZCheck({
    gbalance: [{ REPORT_DATE: '2025-12-31', DATE_TYPE_CODE: '001', TOTAL_ASSETS: 1000, TOTAL_CURRENT_ASSETS: 600, TOTAL_CURRENT_LIAB: 300, TOTAL_LIABILITIES: 400, TOTAL_PARENT_EQUITY: 600 }],
    income: zSafeDeep.income,
  }) === null);
  const zQuarter = altmanZCheck({
    gbalance: [{
      REPORT_DATE: '2026-03-31', DATE_TYPE_CODE: '002', TOTAL_ASSETS: 1000, TOTAL_CURRENT_ASSETS: 600,
      TOTAL_CURRENT_LIAB: 300, TOTAL_LIABILITIES: 400, TOTAL_PARENT_EQUITY: 600, SURPLUS_RESERVE: 100, UNASSIGN_RPOFIT: 200,
    }],
    income: [{ REPORT_DATE: '2026-03-31', DATE_TYPE_CODE: '002', OPERATE_PROFIT: 40, FINANCE_EXPENSE: 0 }],
  });
  check('半年报 EBIT 按 2 倍年化后再算 X3', zQuarter && Math.abs(zQuarter.x3 - 0.08) < 1e-9);
  check('Z 值缺失时盈利维度不因防雷子项降级', scoreFinancial({
    financials: { supported: true, revenueYoY: 10, profitYoY: 12, roe: 12, period: '2026三季报', deep: { income: [], balance: [], cash: [], gbalance: [] } },
  }).available);

  /* 接入评分：有现金流数据时盈利维度出现现金流依据 */
  const finWithDeep = scoreFinancial({
    financials: {
      supported: true, revenueYoY: 10, profitYoY: 12, roe: 12, period: '2026三季报',
      deep: {
        income: [mkIncome('2025-09-30', 100, 1000), mkIncome('2026-09-30', 110, 1100)],
        cash: [mkCash('2025-09-30', 120, 30), mkCash('2026-09-30', 132, 40)],
        balance: [mkBalance('2025-09-30', 100, 300, 5000, 2000, 3000), mkBalance('2026-09-30', 180, 310, 5200, 2100, 3100)],
      },
    },
  });
  check('盈利维度接入现金流与资产质量子项', finWithDeep.available && /现金流含金量/.test(finWithDeep.reasons.join('')) && /资产质量/.test(finWithDeep.reasons.join('')));
  check('无深度数据时盈利维度沿用原口径不降级', scoreFinancial({
    financials: { supported: true, revenueYoY: 10, profitYoY: 12, roe: 12, period: '2026三季报' },
  }).available);

  /* ---------- 指标说明（v2.13）---------- */
  check('词条可取且含一句话释义', !!glossOf('macd') && !!glossOf('macd').plain && /MACD/.test(glossOf('macd').term));
  check('未知词条返回 null 不造空壳', glossOf('not-exist') === null);
  const twoTerms = glossTermsHTML(['macd', 'not-exist', 'kdj']);
  check('词典只渲染命中词条', (twoTerms.match(/<dt>/g) || []).length === 2 && !/not-exist/.test(twoTerms));
  check('空 key 列表不产生折叠块', glossDetailsHTML([], '怎么看') === '' && glossDetailsHTML(['nope']) === '');
  const glossBlock = glossDetailsHTML(['macd'], '这个指标怎么看？', '先看方向，再看柱体');
  check('折叠块含标题、导语与细则', /<summary>这个指标怎么看？<\/summary>/.test(glossBlock) && /gloss-lead/.test(glossBlock) && /<dt>MACD<\/dt>/.test(glossBlock));
  check('维度缺 detail 与 terms 时不渲染说明', dimGlossHTML({ key: 'x' }) === '' && dimGlossHTML(null) === '');
  const allDimTerms = [...DIM_META, ...ETF_DIM_META, ...CRYPTO_DIM_META].flatMap((m) => m.terms || []);
  const missingTerms = allDimTerms.filter((k) => !glossOf(k));
  check('五维/ETF/加密维度引用的词条全部有释义', missingTerms.length === 0 && allDimTerms.length >= 20);
  check('每个维度都有一句话白话说明', [...DIM_META, ...ETF_DIM_META, ...CRYPTO_DIM_META].every((m) => typeof m.plain === 'string' && m.plain.length >= 10));
  const techTermsOk = TECH_DIMS.every((t) => (t.terms || []).every((k) => glossOf(k)));
  check('技术五维引用的指标词条齐全', techTermsOk);
  const rowHtml = dimRow({ name: '技术面动量', short: '技术', weight: 20, score: 62, available: true, note: '均线多头', plain: '看股价自己走得强不强' });
  check('维度行下方渲染一句话说明', /class="dim-plain"/.test(rowHtml) && /看股价自己走得强不强/.test(rowHtml));
  check('维度行缺少 plain 时不渲染空说明', !/class="dim-plain"/.test(dimRow({ name: 'x', weight: 1, score: 1, available: true, note: 'n' })));
  check('指标说明文案随分析页产物输出', /class="gloss-inline"/.test(renderFactorCard({
    dimCount: 1, availableCount: 1, coverage: 100, missing: [],
    dims: [{ key: 'reports', name: '研报', short: '研报', weight: 26, available: true, score: 70, note: 'n', reasons: ['r'], plain: '一句话', detail: '怎么算', terms: ['rating'] }],
  })));

  /* ---------- 品种简介（v2.16）---------- */
  const catlProfile = buildProfile(
    { market: 'A', code: '300750', name: '宁德时代' },
    {
      quote: { currency: '人民币' },
      profile: {
        companyName: '宁德时代新能源科技股份有限公司',
        industryName: '储能设备',
        orgProfile: '宁德时代新能源科技股份有限公司是全球领先的零碳新能源科技公司。',
        mainBusiness: '从事动力电池、储能电池的研发、生产、销售',
        businessScope: '锂离子电池、电池管理系统及可充电电池包、风光电储能系统的开发、生产和销售',
        listingDate: '2018-06-11 00:00:00',
        website: 'www.catl.com',
      },
    }
  );
  check('个股简介取 F10 公司简介作为导语', /全球领先的零碳新能源科技公司/.test(catlProfile.intro));
  check('个股简介展示业务模式与主要产品', /动力电池/.test(catlProfile.model) && /锂离子电池/.test(catlProfile.products));
  check('个股简介附公司全称与上市日期', catlProfile.facts.some((f) => f.label === '公司全称') && catlProfile.facts.some((f) => /^20\d\d-/.test(f.value)));
  const noF10 = buildProfile({ market: 'A', code: '600000', name: '浦发银行' }, { profile: { industryName: '银行' } });
  check('F10 缺字段时保留行业说明与引导', /银行/.test(noF10.intro) && /个股研报/.test(noF10.model));
  const catlHtml = renderProfileCard(catlProfile);
  check('简介卡含业务模式与主要产品两块', /id="profileSlot"/.test(catlHtml) && /业务模式 \/ 运作方式/.test(catlHtml) && /主要产品 \/ 服务/.test(catlHtml));
  const injected = renderProfileCard(buildProfile({ market: 'A', code: 'x', name: '<img src=x onerror=alert(1)>' }));
  check('简介卡对名称做 HTML 转义', /&lt;img/.test(injected) && !/<img/i.test(injected));
  const etfProfile = buildProfile({ market: 'A', kind: 'etf', code: '512480', name: '半导体ETF' }, { fundamentals: { theme: '半导体', mapped: { name: '电子' } } });
  check('ETF 简介按主题说明运作方式与持仓', /开放式基金/.test(etfProfile.intro) && /半导体/.test(etfProfile.products) && /电子/.test(etfProfile.products));
  const btcProfile = buildProfile({ market: 'CRYPTO', kind: 'coin', code: 'BTC', name: '比特币' }, { meta: { rank: 1 } });
  check('加密简介含主流币专属资料与成交额排名', /工作量证明/.test(btcProfile.intro) && /矿工/.test(btcProfile.model) && btcProfile.facts.some((f) => f.value === '#1' && /成交额排名/.test(f.label)));
  const altcoin = buildProfile({ market: 'CRYPTO', kind: 'coin', code: 'ZZZ', name: '测试币' }, {});
  check('未收录币种使用通用说明且不编造用途', /通用说明/.test(altcoin.source) && /项目官方文档为准/.test(altcoin.products));
  const goldProfile = buildProfile({ market: 'COMMODITY', kind: 'commodity', code: 'gold', name: '黄金' }, {});
  check('商品简介含业务驱动、主要用途与合约口径', /实际利率/.test(goldProfile.model) && /珠宝首饰/.test(goldProfile.products) && goldProfile.facts.some((f) => /COMEX/.test(f.value)));
  check('简介文案清洗空白且长文本截断', profileClean('  宁德\n时代  ') === '宁德 时代' && profileClip('很长的经营范围内容'.repeat(30), 20).endsWith('…'));
  const prevQuery = document.querySelector;
  const profileAnchor = { pos: '', html: '', insertAdjacentHTML(pos, html) { this.pos = pos; this.html = html; } };
  document.querySelector = (sel) => (sel === '#stockMeta' ? profileAnchor : null);
  mountProfile({ market: 'A', code: '600000', name: '测试股份' }, {});
  document.querySelector = prevQuery;
  check('简介卡挂载在头部指标之后且不依赖骨架改动', profileAnchor.pos === 'afterend' && /id="profileSlot"/.test(profileAnchor.html));

  /* 选股台（v3.2）：一句话条件 → 结构化过滤器 */
  console.log('选股台条件解析与筛选（离线纯函数）');
  const pq = parsePickerQuery('量比>3, 非北交所, 非ST, 突破10日平台, 涨幅大于3');
  check('解析出量比与涨幅两个数值条件', pq.filters.some((f) => f.key === 'volumeRatio' && f.op === 'gt' && f.value === 3) && pq.filters.some((f) => f.key === 'changePct' && f.op === 'gt' && f.value === 3));
  check('解析出非北交所与非 ST 开关', pq.flags.noBse === true && pq.flags.noSt === true);
  check('解析出突破 10 日平台为创 10 日新高', pq.history.newHighDays === 10);
  check('示例条件无未识别片段', pq.unknown.length === 0);
  const pqUnit = parsePickerQuery('成交额>5亿, 流通市值<100亿, 换手率>5, 股价<20, 市盈率<30');
  check('金额单位换算为元、市值换算为亿', pqUnit.filters.some((f) => f.key === 'amount' && f.value === 5e8) && pqUnit.filters.some((f) => f.key === 'floatCap' && f.op === 'lt' && f.value === 100));
  check('换手率/股价/市盈率按原值解析', pqUnit.filters.some((f) => f.key === 'turnover' && f.value === 5) && pqUnit.filters.some((f) => f.key === 'price' && f.value === 20) && pqUnit.filters.some((f) => f.key === 'pe' && f.value === 30));
  check('「流通市值」不会被「市值」截胡', !pqUnit.filters.some((f) => f.key === 'marketCap'));
  const pqAllow = parsePickerQuery('涨幅>2, 包含ST');
  check('写「包含 ST」可放开默认剔除', pqAllow.flags.noSt === false && pqAllow.flags.noBse === true);
  const pqUnknown = parsePickerQuery('涨幅>3, 最近很猛');
  check('未识别片段原样报出', pqUnknown.unknown.includes('最近很猛'));
  const plan = buildPickerPlan(pq);
  check('计划识别需要量比与历史两阶段', plan.needsRatio === true && plan.needsHistory === true);
  check('排序键取涨幅、早停阈值取涨幅下界', plan.sortKey === 'changePct' && plan.bound === 3);
  const rowSt = { code: '600519', name: 'ST某某', price: 10, changePct: 5, volumeRatio: 4, turnover: 6, amount: 6e8, floatCap: 50, marketCap: 60, pe: 20 };
  check('默认剔除 ST', pickerPassBase(rowSt, plan) === false);
  check('默认剔除北交所', pickerPassBase({ ...rowSt, code: '832000', name: '某北交' }, plan) === false);
  check('涨幅不足被剔除', pickerPassBase({ ...rowSt, name: '某股', changePct: 1 }, plan) === false);
  check('量比条件在基础阶段跳过、量比阶段生效', pickerPassBase({ ...rowSt, name: '某股', volumeRatio: null }, plan) === true && pickerPassRatio({ ...rowSt, name: '某股', volumeRatio: 1 }, plan) === false && pickerPassRatio({ ...rowSt, name: '某股', volumeRatio: 4 }, plan) === true);
  const points = [];
  for (let i = 0; i < 30; i++) points.push({ date: '2026-01-' + String(i + 1).padStart(2, '0'), open: 10, high: 10 + (i % 3), low: 9, close: 10 });
  points[points.length - 1] = { date: '2026-02-01', open: 10, high: 12.6, low: 10, close: 12.5 };
  const hitHigh = pickerHistoryCheck(points, 10, false);
  check('收盘价创 10 日新高判定为真', hitHigh.ok === true && hitHigh.newHigh === true && hitHigh.prevHigh === 12);
  points[points.length - 1] = { date: '2026-02-01', open: 10, high: 10.2, low: 9.9, close: 10.1 };
  const missHigh = pickerHistoryCheck(points, 10, false);
  check('收盘价未创新高判定为假', missHigh.ok === false && missHigh.newHigh === false);
  const shortPts = points.slice(0, 5);
  check('历史不足时明确不通过而不是报错', pickerHistoryCheck(shortPts, 10, false).ok === false && /历史不足/.test(pickerHistoryCheck(shortPts, 10, false).reason));
  const maUp = [];
  for (let i = 0; i < 30; i++) maUp.push({ date: 'd' + i, open: 10, high: 11, low: 9, close: 10 + i * 0.2 });
  check('均线多头：MA5>MA10>MA20 且收盘在 MA5 之上', pickerHistoryCheck(maUp, null, true).maBull === true);
  const maDown = [];
  for (let i = 0; i < 30; i++) maDown.push({ date: 'd' + i, open: 10, high: 11, low: 9, close: 20 - i * 0.2 });
  check('均线空头被判定为假', pickerHistoryCheck(maDown, null, true).maBull === false);
  const pqBottom = parsePickerQuery('价格<20, 换手率>3, 底部转强, 非ST');
  check('解析出底部转强条件且无未识别片段', pqBottom.history.bottomTurn === true && pqBottom.unknown.length === 0 && buildPickerPlan(pqBottom).needsHistory === true);
  const bottomPts = techDays(Array.from({ length: 140 }, (_, i) => (i < 120 ? 20 - (12 * i) / 119 : 8 * Math.pow(1.008, i - 119))));
  const btChk = pickerHistoryCheck(bottomPts, null, false, true);
  check('选股台底部转强与个股评分共用判定', btChk.ok === true && btChk.bottomTurn === true && bottomTurnSignal(bottomPts).hit === true);
  const downPts = techDays(Array.from({ length: 140 }, (_, i) => 100 * Math.pow(0.996, i)));
  const btDownChk = pickerHistoryCheck(downPts, null, false, true);
  check('单边下跌不通过底部转强筛选', btDownChk.ok === false && btDownChk.bottomTurn === false);
  check('底部转强历史不足时明确不通过', pickerHistoryCheck(maDown, null, false, true).ok === false && /历史不足/.test(pickerHistoryCheck(maDown, null, false, true).reason));
  const pkBottomRow = pickerRowHTML({ ...rowSt, name: '某股', bottomTurn: true }, buildPickerPlan(pqBottom), 0);
  check('结果行展示底部转强标记与条件回显', /底部转强/.test(pkBottomRow) && /底部转强/.test(pickerParsedHTML(buildPickerPlan(pqBottom))));
  const pkRow = pickerRowHTML({ ...rowSt, name: '某股', volumeRatio: 3.456, prevHigh: 12, newHigh: true, maBull: true }, buildPickerPlan(parsePickerQuery('量比>3, 创10日新高')), 0);
  check('结果行展示量比、换手、成交额与新高标记', /3\.46/.test(pkRow) && /6\.00 亿/.test(pkRow) && /新高/.test(pkRow) && /data-market="A"/.test(pkRow));
  check('结果行按新标签打开（复用 openStockTab 的 data 属性）', /data-code="600519"/.test(pkRow));
  check('成交额按亿/万格式化', pickerAmountText(6e8) === '6.00 亿' && pickerAmountText(5e4) === '5.0 万' && pickerAmountText(null) === '—');

  /* 列表点击改为新标签页打开（v3.1）：入口不得再把当前页顶掉 */
  console.log('股票点击在新标签页打开（离线源码断言）');
  const mainSrc = fs.readFileSync(path.join(root, 'src', 'js', '50-main.js'), 'utf8');
  check('新增 openStockTab 且用 window.open 打开 _blank', /function openStockTab\(input, e\)/.test(mainSrc) && /window\.open\(url, '_blank'\)/.test(mainSrc));
  check('列表入口统一走 openStockTab', (mainSrc.match(/goStock\(/g) || []).length === 2 && /if \(stockEl\) openStockTab\(/.test(mainSrc) && /openStockTab\(item, e\)/.test(mainSrc));
  check('Alt / Shift 点击留在当前页', /function wantsSameTab\(e\)/.test(mainSrc) && /e\.altKey \|\| e\.shiftKey/.test(mainSrc));
  check('点击当前正在看的标的不重复开标签', /location\.hash === hash/.test(mainSrc) && /window\.scrollTo\(/.test(mainSrc));
  check('弹窗被拦截时回退当前页跳转', /if \(!win\) \{[\s\S]{0,160}inPlace\(\)/.test(mainSrc));
  check('新标签打开带一次性提示', /announceNewTabOnce/.test(mainSrc) && /已在新标签页打开/.test(mainSrc));

  console.log(failures ? `\n${failures} 项失败` : '\n全部通过');
  process.exit(failures ? 1 : 0);
})();
