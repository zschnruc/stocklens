/* ============================================================
   Analysis page renderers
   ============================================================ */
'use strict';

const SECTION_NAV = [
  ['overview', '综合研判'],
  ['technical', '技术研判'],
  ['reports', '个股研报'],
  ['industry', '行业研报'],
  ['peers', '同业对照'],
  ['financial', '财务成长'],
  ['news', '新闻舆情'],
];

function loadingCard(text = '正在获取数据…', rows = 3) {
  return `<div class="loading-card">
    <div class="loading-row"><span class="spinner"></span><span>${esc(text)}</span></div>
    ${Array.from({ length: rows }, (_, i) => `<div class="skeleton sk-line ${i % 2 ? 'w85' : 'w70'}"></div>`).join('')}
  </div>`;
}

function emptyState({ icon = 'info', title, desc, links = [], action = '' }) {
  return `<div class="empty-state">
    <div class="empty-icon">${ico(icon, 'lg')}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(desc || '')}</p>
    ${action || ''}
    ${
      links.length
        ? `<div class="empty-links">${links
            .map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`)
            .join('')}</div>`
        : ''
    }
  </div>`;
}

function errorBox(title, message, retry = '') {
  return `<div class="error-box">
    ${ico('alert')}
    <div>
      <h4>${esc(title)}</h4>
      <p>${esc(message)}</p>
      ${retry ? `<button class="btn sm" type="button" data-retry="${esc(retry)}">${ico('refresh', 'sm')}重试</button>` : ''}
    </div>
  </div>`;
}

function sectionHead(num, title, desc, tools = '') {
  return `<div class="section-head">
    <div class="section-title">
      <span class="section-num">${num}</span>
      <div><h2>${esc(title)}</h2><p>${esc(desc)}</p></div>
    </div>
    ${tools ? `<div class="section-tools">${tools}</div>` : ''}
  </div>`;
}

function crumbHTML(stock) {
  return `<div class="crumb">
    <a href="#" data-action="home">首页</a><span class="sep">/</span>
    <span>${marketLabel(stock.market)}</span><span class="sep">/</span>
    <span>${esc(stock.name || stock.code)}</span>
    <span class="badge ${marketBadgeClass(stock.market)}">${marketLabel(stock.market)}</span>
  </div>`;
}

function stockHeaderSkeleton(stock) {
  return `<header class="stock-head">
    <div class="stock-title">
      <div class="stock-tags"><span class="badge ${marketBadgeClass(stock.market)}">${marketLabel(stock.market)}</span></div>
      <h1>${esc(stock.name || stock.code)} <span class="code">${esc(stock.code)}</span></h1>
      <div class="stock-sub"><span class="spinner" style="width:13px;height:13px;border-width:1.5px"></span>正在获取行情与公司信息…</div>
    </div>
    <div class="stock-price">
      <div class="skeleton" style="width:160px;height:38px;margin-left:auto"></div>
      <div class="skeleton" style="width:110px;height:12px;margin:10px 0 0 auto"></div>
    </div>
  </header>
  <div class="metric-strip">
    ${Array.from({ length: 6 }, () => '<div class="metric"><div class="skeleton" style="height:10px;width:52px"></div><div class="skeleton" style="height:16px;width:78px;margin-top:6px"></div></div>').join('')}
  </div>`;
}

function analysisShell(stock) {
  return `<div class="analysis-wrap" id="analysisWrap">
    ${crumbHTML(stock)}
    <div id="stockMeta">${stockHeaderSkeleton(stock)}</div>
    <nav class="section-nav" aria-label="页面章节">
      ${SECTION_NAV.map(([id, label]) => `<a href="#${id}" data-scroll="${id}">${label}</a>`).join('')}
      <span class="nav-live"><i></i>数据实时拉取</span>
    </nav>

    <div id="overviewArea">
      <div class="overview-grid">
        <aside class="card score-card">${loadingCard('正在汇总五维评分…', 5)}</aside>
        <article class="card factor-card">${loadingCard('正在建立因子雷达…', 5)}</article>
      </div>
      <div id="chartSection" style="margin-top:16px">${loadingCard('正在绘制近一年走势…', 2)}</div>
    </div>

    <section class="section-block" id="technical">
      ${sectionHead('02', '技术研判', '趋势、动量、随机、波动与量价五维度分析')}
      <div id="technicalSlot">${loadingCard('正在计算多维技术信号…', 4)}</div>
    </section>

    <section class="section-block" id="reports">
      ${sectionHead('03', '个股研报', '近 6 个月最新 20 篇，含机构评级、盈利预测与目标价')}
      <div id="reportsBody">${loadingCard('正在检索个股研报…', 4)}</div>
    </section>

    <section class="section-block" id="industry">
      ${sectionHead('04', '行业研报', '按所属行业聚合近 6 个月行业研报')}
      <div id="industryBody">${loadingCard('正在识别行业并检索行业研报…', 3)}</div>
    </section>

    <section class="section-block" id="peers">
      ${sectionHead('05', '同业对照', '行业市值前三与利润前三，并附同行最新研报')}
      <div id="peersBody">${loadingCard('正在获取行业成分股与同行数据…', 4)}</div>
    </section>

    <section class="section-block" id="financial">
      ${sectionHead('06', '财务与成长', '最近报告期核心指标，用于盈利与成长维度评分')}
      <div id="financialBody">${loadingCard('正在获取财务指标…', 3)}</div>
    </section>

    <section class="section-block" id="news">
      ${sectionHead('07', '新闻舆情', '公开资讯与关键词情绪，仅代表文本倾向，不代表股价方向')}
      <div id="newsBody">${loadingCard('正在检索相关新闻…', 4)}</div>
    </section>

    <p class="analysis-foot">本页数据来自腾讯财经与东方财富公开接口，可能存在延迟、限流或字段缺失。评分用于研究整理，不构成投资建议。</p>
  </div>`;
}

function renderAnalysisSkeleton(stock) {
  setViewHTML(analysisShell(stock));
  document.title = `${stock.name || stock.code} · 研值 StockLens`;
  syncTopbar('analysis');
}

function metricCell(label, value, cls = '', small = '') {
  return `<div class="metric"><label>${esc(label)}</label><strong class="${cls}">${value}${
    small ? `<small>${esc(small)}</small>` : ''
  }</strong></div>`;
}

function peText(v) {
  if (!Number.isFinite(v)) return '—';
  if (v <= 0) return '亏损';
  return v.toFixed(2);
}

function pbText(v) {
  return Number.isFinite(v) && v > 0 ? v.toFixed(2) : '—';
}

function amountText(quote) {
  if (!Number.isFinite(quote.amount)) return '—';
  const yi = quote.amount / 1e8;
  const unit = quote.currency === 'HKD' ? '港元' : quote.currency === 'USD' ? '美元' : '元';
  return fmtBig(yi) + unit;
}

function renderStockHeader(stock, quote, profile) {
  const box = $('#stockMeta');
  if (!box) return;
  const industry = (profile && profile.industryName) || '';
  const amp =
    quote.prevClose > 0 && Number.isFinite(quote.high) && Number.isFinite(quote.low)
      ? ((quote.high - quote.low) / quote.prevClose) * 100
      : null;
  const html = `<header class="stock-head">
    <div class="stock-title">
      <div class="stock-tags">
        <span class="badge ${marketBadgeClass(stock.market)}">${marketLabel(stock.market)}</span>
        <span id="industryBadge">${industry ? `<span class="badge">${esc(industry)}</span>` : ''}</span>
        <span class="badge">${esc(exchangeLabel(stock, quote))}</span>
      </div>
      <h1>${esc(quote.name || stock.name)} <span class="code">${esc(quote.rawCode || stock.code)}</span></h1>
      <div class="stock-sub">
        <span>${esc(exchangeLabel(stock, quote))}</span>
        <span class="mini-sep"></span>
        <span>${marketLabel(stock.market)} · ${esc(quote.currency)}</span>
        <span class="mini-sep"></span>
        <span class="source-note" style="margin:0">${sourceBadgeHTML(
          '行情',
          quote.source || '腾讯财经',
          ['腾讯财经', '东方财富', '新浪财经']
        )} · ${esc(quote.time)}</span>
      </div>
      <div class="data-status" id="dataStatus">
        ${statusPill('reports', 'loading', '研报 加载中')}
        ${statusPill('financial', 'loading', '财务 加载中')}
        ${statusPill('news', 'loading', '舆情 加载中')}
        ${statusPill('peers', 'loading', '同业 加载中')}
      </div>
    </div>
    <div class="stock-price">
      <div class="price-row">
        <span class="price-main ${pctClass(quote.changePct)}">${fmtPrice(quote.price, quote.price < 10 ? 3 : 2)}</span>
        <span class="price-change ${pctClass(quote.changePct)}">${fmtSigned(quote.change)} · ${fmtPct(quote.changePct)}</span>
      </div>
      <div class="price-time">${esc(quote.time)} · 前收 ${fmtPrice(quote.prevClose)}</div>
      <div class="stock-actions no-print">
        <button class="btn sm watch-btn ${watchlistHas(stock) ? 'on' : ''}" type="button" data-action="watch-toggle" aria-pressed="${watchlistHas(stock)}">${ico(
          'star',
          'sm'
        )}${watchlistHas(stock) ? '已自选' : '加自选'}</button>
        <button class="btn sm" type="button" data-action="copy-link">${ico('share', 'sm')}分享</button>
        <button class="btn sm" type="button" data-action="refresh">${ico('refresh', 'sm')}刷新</button>
      </div>
    </div>
  </header>
  <div class="metric-strip">
    ${metricCell('总市值', fmtCap(quote.marketCap, quote.currency))}
    ${metricCell('市盈率 TTM', peText(quote.pe))}
    ${metricCell('市净率', pbText(quote.pb))}
    ${metricCell('成交额', amountText(quote))}
    ${metricCell('52 周高', fmtPrice(quote.high52))}
    ${metricCell('52 周低', fmtPrice(quote.low52))}
  </div>`;
  box.innerHTML = html;
  hydrateIcons(box);
}

function statusPill(key, state, label) {
  return `<span class="status-pill ${state}" data-status="${key}"><i></i>${esc(label)}</span>`;
}

function updateStatus(key, state, label) {
  const el = document.querySelector(`[data-status="${key}"]`);
  if (!el) return;
  el.className = `status-pill ${state}`;
  el.innerHTML = `<i></i>${esc(label)}`;
}

function renderFatal(stock, message) {
  setViewHTML(`<div class="analysis-wrap">
    ${crumbHTML(stock)}
    <div class="empty-state" style="margin-top:34px">
      <div class="empty-icon">${ico('alert', 'lg')}</div>
      <h3>无法完成分析</h3>
      <p>${esc(message)}<br>请确认标的代码或网络连接后重试。</p>
      <div class="empty-links" style="margin-top:16px">
        <a href="#" data-action="home">返回首页</a>
        <a href="#" data-action="refresh">重新获取</a>
      </div>
    </div>
  </div>`);
  syncTopbar('analysis');
}

/* ---------------- overview ---------------- */
function dimRow(d) {
  return `<div class="dim-row ${d.available ? '' : 'unavailable'}">
    <div class="dim-top"><span>${esc(d.name)} <em>${d.weight}%</em></span><span class="dim-score"><b>${
    d.available ? d.score : '—'
  }</b>/100</span></div>
    <div class="dim-bar ${d.available ? '' : 'unavailable'}"><i style="width:${d.available ? d.score : 100}%"></i></div>
    <div class="dim-note" title="${esc(d.note)}">${esc(d.available ? d.note : '不可用 · ' + d.note)}</div>
    ${d.plain ? `<p class="dim-plain">${esc(d.plain)}</p>` : ''}
  </div>`;
}

function renderFactorCard(score) {
  const dimCount = Number.isFinite(score.dimCount) ? score.dimCount : score.dims.length;
  const availCount = Number.isFinite(score.availableCount)
    ? score.availableCount
    : score.dims.filter((d) => d.available).length;
  const explain = score.dims
    .map(
      (d) => `<div class="explain-item ${d.available ? '' : 'unavailable'}">
        <h4>${esc(d.name)} <span>权重 ${d.weight}% · ${d.available ? d.score + ' 分' : '不可用'}</span></h4>
        ${
          d.available
            ? `<ul>${d.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`
            : `<p>${esc(d.note)}，该维度不计入综合分，剩余维度按权重归一化。</p>`
        }
        ${dimGlossHTML(d)}
      </div>`
    )
    .join('');
  const weightLine = score.dims.map((d) => `${d.short} ${d.weight}%`).join(' / ');
  return `<article class="card factor-card">
    <div class="card-kicker">${ico('target')}五维因子 · 权重与依据</div>
    <div class="factor-grid">
      <div class="radar-wrap">${renderRadar(score.dims)}</div>
      <div class="dims">${score.dims.map(dimRow).join('')}</div>
    </div>
    <details class="score-explain" open>
      <summary>评分依据 <span>可用 ${availCount}/${dimCount} 维 · 权重覆盖 ${score.coverage}% · ${score.missing.length ? `缺失 ${esc(score.missing.join('、'))}` : '五维齐全'}</span></summary>
      <div class="explain-grid">${explain}</div>
      <p class="inline-note">综合分 = 可用维度加权平均（${esc(weightLine)}），缺失维度从权重中剔除，再乘以覆盖度折算系数（0.6 + 0.4 × 覆盖度）。评级、目标价、财务与情绪均来自公开数据；风险维度由日线本地计算，不做主观填充。</p>
      ${glossDetailsHTML(['compositeScore', 'coverage'], '综合分和覆盖度是怎么算的？')}
    </details>
  </article>`;
}

function renderScoreCard(score, createdAt) {
  const dimCount = Number.isFinite(score.dimCount) ? score.dimCount : score.dims.length;
  const availCount = Number.isFinite(score.availableCount)
    ? score.availableCount
    : score.dims.filter((d) => d.available).length;
  const coverageText =
    score.coverage === 100
      ? `${dimCount} 维数据齐全`
      : `可用 ${availCount}/${dimCount} 维 · 缺失 ${score.missing.join('、')} · 已按覆盖度折算`;
  return `<aside class="card score-card">
    <div class="card-kicker">${ico('spark')}综合研判</div>
    ${renderGauge(score.total, score.verdict, score.coverage)}
    <p class="score-desc">${esc(score.desc)}</p>
    <div class="score-foot">
      <span class="confidence">${ico('shield', 'sm')}<span>权重覆盖 <b>${score.coverage}%</b><br>${esc(coverageText)}</span></span>
      <span class="score-mini-bars" title="${score.coverage === 100 ? '权重覆盖 100%' : `权重覆盖 ${score.coverage}% · 综合分已按覆盖度折算`}">${renderScoreMiniBars(score.coverage)}</span>
    </div>
    <div class="score-updated">更新于 ${esc(
      createdAt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    )} · 评分不构成投资建议</div>
  </aside>`;
}

/* 周期切换：没有免费分钟源的市场（外盘期货商品 / 港股 / 美股 / 北交所）把分钟档位置灰，
   避免点了才报错、还把已有 K 线清掉。 */
function klinePeriodBlocked(period) {
  if (!isIntradayPeriod(period)) return '';
  const s = state.stock || {};
  const market = s.market || '';
  if (s.kind === 'commodity' || market === 'COMMODITY') return '外盘期货日线免费源不提供分钟线';
  if (market === 'HK' || market === 'US') return '港美股暂无免费分钟线';
  if (s.kind !== 'coin' && aSharePrefix(s.code || '') === 'bj') return '北交所暂无免费分钟线';
  return '';
}

function chartPeriodTabs() {
  const cur = state.klinePeriod || 'day';
  return `<div class="kline-tabs" role="tablist" aria-label="K 线周期">${KLINE_PERIODS
    .map((p) => {
      const blocked = klinePeriodBlocked(p);
      return `<button class="kline-tab ${cur === p ? 'active' : ''}" type="button" role="tab" aria-selected="${cur === p}" ${
        blocked ? `disabled title="${blocked}"` : `title="${KLINE_PERIOD_META[p] || p}"`
      } data-action="kline-period" data-period="${p}">${KLINE_PERIOD_LABELS[p] || p}</button>`;
    })
    .join('')}</div>`;
}

/* 缩放工具条（FR-13.2）：数据不足 CANDLE_MIN_BARS 时隐藏 */
function chartZoomControls(rowsCount) {
  if (rowsCount <= CANDLE_MIN_BARS) return '';
  return `<span class="kline-zoom" role="group" aria-label="K 线缩放">
    <button class="kline-tab" type="button" data-action="kline-zoom" data-dir="out" title="缩小（滚轮向下 / 双指捏合）">−</button>
    <button class="kline-tab" type="button" data-action="kline-reset" title="复位到默认视图（也可双击图表）">复位</button>
    <button class="kline-tab" type="button" data-action="kline-zoom" data-dir="in" title="放大（滚轮向上 / 双指张开）">＋</button>
  </span>`;
}

/* 副图档位 + BOLL 开关（FR-4.1 / FR-4.5 / FR-4.7）
   hasVolume=false（外盘期货日线等无量数据源）时成交量档位置灰，默认改看 MACD */
function chartSubControls(rowsCount, hasVolume = true) {
  const cur = effectiveSubChart(hasVolume);
  const tabs = KLINE_SUBS.map((s) => {
    const ok = subAvailable(s.key, rowsCount) && (s.key !== 'volume' || hasVolume);
    const why = s.key === 'volume' && !hasVolume ? '该数据源不提供成交量' : '数据不足，无法计算';
    return `<button class="kline-tab sub-tab ${cur === s.key ? 'active' : ''}" type="button" ${
      ok ? '' : `disabled title="${why}"`
    } aria-pressed="${cur === s.key}" data-action="kline-sub" data-sub="${s.key}">${s.label}</button>`;
  }).join('');
  const bollOk = rowsCount >= 20;
  const boll = `<button class="kline-tab boll-tab ${state.bollOn ? 'active' : ''}" type="button" ${
    bollOk ? '' : 'disabled title="数据不足，无法计算"'
  } aria-pressed="${!!state.bollOn}" data-action="kline-boll">BOLL</button>`;
  return `<div class="kline-subhead">
    <span class="sub-label">副图</span>${tabs}${boll}
    ${subLegendHTML(cur)}
  </div>`;
}

/* 当前副图：用户选的档位优先；选了成交量但没有成交量时自动退回 MACD */
function effectiveSubChart(hasVolume = true) {
  const want = state.subChart || (hasVolume ? 'volume' : 'macd');
  return want === 'volume' && !hasVolume ? 'macd' : want;
}

function subLegendHTML(sub) {
  if (sub === 'macd') return `<span class="kline-legend" aria-hidden="true"><i class="a"></i>DIF<i class="b"></i>DEA</span>`;
  if (sub === 'kdj') return `<span class="kline-legend" aria-hidden="true"><i class="a"></i>K<i class="b"></i>D<i class="c"></i>J</span>`;
  if (sub === 'rsi') return `<span class="kline-legend" aria-hidden="true"><i class="a"></i>RSI6<i class="b"></i>RSI12</span>`;
  if (sub === 'volume') return `<span class="kline-legend" aria-hidden="true"><i class="vol"></i>成交量</span>`;
  return '';
}

/* FR-5.1：从研报数据提取目标价 高/中/低 三档锚点 */
function targetAnchors() {
  const list = Array.isArray(state.reports)
    ? state.reports.map((r) => num(r.target)).filter((v) => Number.isFinite(v) && v > 0)
    : [];
  /* FR-18.6：港美股研报为对象结构，从 FMP 目标价（低/中/高）生成锚点 */
  if (!list.length && state.reports && state.reports.fmpTarget && state.reports.fmpTarget.supported) {
    const ft = state.reports.fmpTarget;
    [ft.low, ft.consensus, ft.high].forEach((v) => {
      if (Number.isFinite(v) && v > 0) list.push(v);
    });
  }
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  return {
    low: sorted[0],
    mid: sorted[Math.floor((sorted.length - 1) / 2)],
    high: sorted[sorted.length - 1],
    count: list.length,
  };
}

function renderChartSection(kline) {
  /* 指标事实区始终基于日线数据（周/月线仅用于蜡烛展示） */
  const dayK = (state.periodKlines && state.periodKlines.day) || (state.core && state.core.kline) || null;
  const m = dayK && dayK.metrics;
  const pts = kline.points;
  const period = kline.period || 'day';
  const intraday = isIntradayPeriod(period);
  const periodLabel = KLINE_PERIOD_META[period] || '日K';
  const first = pts[0];
  const last = pts[pts.length - 1];
  /* FR-3.6：蜡烛渲染条件不满足时降级为原有 sparkline */
  const anchors = targetAnchors();
  const chartKey = `${(state.stock && state.stock.market) || 'X'}_${(state.stock && state.stock.code) || 'x'}_${period}`;
  const isCoin = !!(state.stock && (state.stock.kind === 'coin' || state.stock.market === 'CRYPTO'));
  const isCommodity = !!(state.stock && (state.stock.kind === 'commodity' || state.stock.market === 'COMMODITY'));
  const isEtf = !!(state.stock && (state.stock.kind === 'etf' || isEtfCode(state.stock.code || '')));
  /* 兜底数据源（腾讯不复权 / 新浪日线）不是前复权序列，标签需如实标注；
     分钟线是原始成交价、不复权，标成「前复权」会误导除权日的观察 */
  const adjusted = !isCoin && !isEtf && !isCommodity && !intraday && !/不复权/.test(String(kline.source || ''));
  /* 有无成交量：外盘期货日线（新浪）整列为 0，成交量副图与量价维度都无从计算 */
  const hasVolume = pts.some((p) => Number.isFinite(p.volume) && p.volume > 0);
  const candles = renderCandlestick(pts, {
    key: chartKey,
    period,
    window: KLINE_WINDOW[period] || 240,
    sub: effectiveSubChart(hasVolume),
    boll: !!state.bollOn,
    targets: anchors,
  });
  const chartBody = candles
    ? `<div class="kline-wrap">${candles}</div>`
    : `<div class="spark-wrap">${renderSparkline(pts)}</div>`;
  const facts = m
    ? `<div class="chart-facts">
    <div class="chart-fact"><label>近 20 日</label><strong class="${pctClass(m.r20)}">${fmtPct(m.r20)}</strong></div>
    <div class="chart-fact"><label>近 60 日</label><strong class="${pctClass(m.r60)}">${fmtPct(m.r60)}</strong></div>
    <div class="chart-fact"><label>近 120 日</label><strong class="${pctClass(m.r120)}">${fmtPct(m.r120)}</strong></div>
    <div class="chart-fact"><label>最大回撤</label><strong class="down">${fmtPct(m.maxDrawdown)}</strong></div>
    <div class="chart-fact"><label>均线形态</label><strong>${esc(m.trend)}</strong></div>
    <div class="chart-fact"><label>年化波动</label><strong>${ratioText(m.volatility)}</strong></div>
    <div class="chart-fact"><label>区间位置</label><strong>${fmtPrice(m.last)}</strong></div>
  </div>`
    : '';
  return `<article class="card chart-card">
    <div>
      <div class="chart-head"><strong>${isCoin || isCommodity ? '价格 K 线' : '股价 K 线'}</strong>${chartPeriodTabs()}${chartZoomControls(pts.length)}
        <span class="kline-legend" aria-hidden="true"><i class="ma20"></i>MA20<i class="ma60"></i>MA60</span>
        <span class="kline-meta" data-role="kline-range">${esc(fmtDate(first.date, intraday))} — ${esc(fmtDate(last.date, intraday))} · ${pts.length} 根</span>
        <span class="kline-meta">${adjusted ? '前复权 · ' : ''}${periodLabel}${isCoin ? ' · UTC' : ''}</span>
        ${sourceBadgeHTML('K 线', kline.source || '—', isCommodity ? [] : ['腾讯财经', '新浪财经'])}</div>
      ${chartSubControls(pts.length, hasVolume)}
      ${anchors ? '<span class="kline-note">目标价为研报发布口径，前复权 K 线在最新交易日与实际价格基本一致</span>' : ''}
      ${chartBody}
    </div>
    ${facts}
    <div class="chart-gloss">${glossDetailsHTML(
      ['rangeReturn', 'maxDrawdown', 'volatility', 'trendShape', 'ma', 'macd', 'kdj', 'rsi', 'boll'],
      '这些数字和图上的线是什么意思？'
    )}</div>
  </article>`;
}

function renderOverview(score, kline) {
  const overview = $('#overviewArea');
  if (!overview) return;
  overview.innerHTML = `<div class="overview-grid">
    ${renderScoreCard(score, score.createdAt)}
    ${renderFactorCard(score)}
  </div><div id="chartSlot">${
    kline
      ? renderChartSection(kline)
      : emptyState({
          icon: 'chart',
          title: '历史行情不足',
          desc: klineEmptyDesc(state.klineError, '无法绘制近一年走势，技术面与风险调整两维已按不可用处理。'),
        })
  }</div>`;
  hydrateIcons(overview);
  hydrateCandles(overview);
}

/* 空态说明：把接口失败原因直接写给用户看，避免「维度不可用但不知为何」。
   技术面与风险调整收益都只依赖日 K，一处失败会同时打空两维，所以原因必须可见。 */
function klineEmptyDesc(error, tail) {
  const reason = String(error || '').trim();
  if (!reason) return tail;
  const s = state.stock || {};
  const isCommodity = s.kind === 'commodity' || s.market === 'COMMODITY';
  const isCoin = s.kind === 'coin' || s.market === 'CRYPTO';
  const impact = isCommodity || isCoin ? '技术研判已按不可用处理' : '技术面与风险调整两维均已按不可用处理';
  return `K 线获取失败：${reason}。${impact}，可点右上角刷新重试。`;
}

function updateHeaderIndustry(profile) {
  const el = $('#industryBadge');
  if (!el) return;
  const industry = (profile && profile.industryName) || '';
  el.innerHTML = industry ? `<span class="badge">${esc(industry)}</span>` : '';
}

function updateChart(kline, loading = false, errorMsg = '') {
  const slot = $('#chartSlot') || $('#chartSection');
  if (!slot) return;
  if (!kline) {
    slot.innerHTML = loading
      ? `<article class="card chart-card"><div class="kline-loading"><span class="spinner"></span>正在获取 K 线数据…</div></article>`
      : emptyState({
          icon: 'chart',
          title: '历史行情不足',
          desc: klineEmptyDesc(errorMsg, '无法绘制近一年走势，技术面与风险调整两维将按不可用处理。'),
        });
    return;
  }
  slot.innerHTML = renderChartSection(kline);
  hydrateCandles(slot);
}

/* ---------------- reports ---------------- */
function reportItemHTML(r, showStock = false) {
  const title = r.pdf
    ? `<a href="${esc(r.pdf)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>`
    : esc(r.title);
  const meta = [];
  if (r.org) meta.push(`<span class="org">${esc(r.org)}</span>`);
  if (showStock && r.stockName) meta.push(`<span>覆盖 ${esc(r.stockName)}</span>`);
  if (r.analyst) meta.push(`<span class="analyst">${esc(r.analyst)}</span>`);
  if (Number.isFinite(r.eps)) meta.push(`<span>预测 EPS ${fmtPrice(r.eps, 2)}</span>`);
  if (Number.isFinite(r.pe)) meta.push(`<span>预测 PE ${fmtPrice(r.pe, 1)}</span>`);
  if (Number.isFinite(r.target)) meta.push(`<span class="target">目标价 ${fmtPrice(r.target)}</span>`);
  const days = daysSince(r.rawDate);
  return `<div class="report-item" data-search="${esc(
    `${r.title} ${r.org} ${r.analyst} ${r.rating} ${r.stockName}`.toLowerCase()
  )}">
    <div class="report-date"><b>${esc(r.date)}</b><span>${days !== null && days >= 0 ? `${days} 天前` : ''}</span></div>
    <div class="report-main">
      <div class="report-title">${title}</div>
      <div class="report-meta">${meta.join('<span class="dot"></span>')}</div>
    </div>
    <div class="report-side">
      ${r.rating ? `<span class="rating-badge ${r.ratingCls}">${esc(r.ratingLabel)}</span>` : ''}
      ${
        r.pdf
          ? `<a class="pdf-link" href="${esc(r.pdf)}" target="_blank" rel="noopener noreferrer">${ico(
              'file',
              'sm'
            )}PDF${r.pages ? ' ' + r.pages + '页' : ''}</a>`
          : ''
      }
    </div>
  </div>`;
}

function reportsTools(count, market = 'A') {
  const source = market === 'A' ? '东方财富研报中心' : 'Finnhub / FMP';
  return `<span class="badge">${count} 篇</span>
    <input class="filter-input" type="search" placeholder="筛选标题 / 机构" data-filter-target="reportsBody" aria-label="筛选研报">
    ${sourceBadgeHTML('研报', source)}`;
}

function renderStockReports(data, market) {
  const body = $('#reportsBody');
  if (!body) return;
  if (market !== 'A') {
    const fh = data && data.finnhub;
    if (fh && fh.supported && fh.latest && fh.latest.total > 0) {
      /* FR-18.5：以 Finnhub 分析师评级分布替代中文研报展示 */
      const l = fh.latest;
      const total = l.total;
      const seg = (n, cls, label) =>
        n > 0
          ? `<span class="fh-seg ${cls}" style="flex:${n}" title="${label} ${n} 位"></span>`
          : '';
      const bar = `<div class="fh-bar" style="display:flex;height:12px;border-radius:6px;overflow:hidden;background:var(--line);margin:10px 0 8px">${seg(
        l.strongBuy + l.buy,
        'up',
        '买入'
      )}${seg(l.hold, '', '中性')}${seg(l.sell + l.strongSell, 'down', '卖出')}</div>`;
      const row = (label, n, cls) =>
        `<div class="fh-row"><span>${label}</span><span class="${cls || ''}">${n} 位</span></div>`;
      const links =
        market === 'HK'
          ? `<a href="https://www.hkexnews.hk/" target="_blank" rel="noopener">港交所披露易 ↗</a>`
          : `<a href="https://www.sec.gov/edgar/searchedgar/companysearch" target="_blank" rel="noopener">SEC EDGAR ↗</a>`;
      /* FR-18.6：美股 FMP 目标价一致预期 */
      const ft = data && data.fmpTarget;
      const price = state.quote && num(state.quote.price);
      let targetBlock = '';
      if (ft && ft.supported && Number.isFinite(ft.consensus)) {
        const upside = price > 0 ? (ft.consensus / price - 1) * 100 : null;
        const targetRow = (label, val, cls) =>
          `<div class="fh-row"><span>${label}</span><span class="${cls || ''}">${fmtPrice(val)}</span></div>`;
        targetBlock = `<div class="fh-target">
          <div class="fh-head" style="margin-top:14px">目标价一致预期 · FMP</div>
          <div class="fh-grid">
            ${targetRow('一致预期', ft.consensus, 'up')}
            ${targetRow('目标高位', ft.high, '')}
            ${targetRow('目标低位', ft.low, 'down')}
          </div>
          ${
            upside !== null
              ? `<div class="source-note" style="margin-top:8px">一致预期较现价 ${fmtPct(upside)}${
                  Number.isFinite(ft.median) ? ` · 中位数 ${fmtPrice(ft.median)}` : ''
                }</div>`
              : ''
          }
        </div>`;
      }
      const sourceNote =
        ft && ft.supported
          ? `${total} 位分析师 · 覆盖 ${fh.months} 个月 · 评级来自 Finnhub、目标价来自 FMP · ${links}`
          : `${total} 位分析师 · 覆盖 ${fh.months} 个月 · 数据来自 Finnhub（免费层不含目标价）· ${links}`;
      body.innerHTML = `<div class="fh-ratings">
        <div class="fh-head">分析师评级汇总 · ${esc(fh.displaySymbol || fh.symbol)} <span class="badge">${
        l.period ? esc(String(l.period).slice(0, 7)) : '最近'
      }</span></div>
        ${bar}
        <div class="fh-grid">
          ${row('买入 / 增持', l.strongBuy + l.buy, 'up')}
          ${row('中性', l.hold, '')}
          ${row('减持 / 卖出', l.sell + l.strongSell, 'down')}
        </div>
        ${targetBlock}
        <div class="source-note" style="margin-top:10px">${sourceNote}</div>
      </div>`;
      updateStatus('reports', 'ok', `评级 ${total} 位${ft && ft.supported ? ' + 目标价' : ''}`);
      return;
    }
    const links =
      market === 'HK'
        ? [
            { label: '港交所披露易', url: 'https://www.hkexnews.hk/' },
            { label: '东方财富研报中心', url: 'https://data.eastmoney.com/report/' },
          ]
        : [
            { label: 'SEC EDGAR', url: 'https://www.sec.gov/edgar/searchedgar/companysearch' },
            { label: '东方财富研报中心', url: 'https://data.eastmoney.com/report/' },
          ];
    body.innerHTML = emptyState({
      icon: 'lock',
      title: '暂无可用的海外分析师评级',
      desc: fh && fh.reason
        ? `${fh.reason}。${marketLabel(market)}个股暂无可映射的 Finnhub 评级标的；行情、K 线、新闻、同业与技术评分仍可使用。`
        : `东方财富免费研报接口只覆盖 A 股，当前标的暂无可用的 Finnhub 分析师评级。行情、K 线、新闻、同业与技术评分仍可使用；下方提供官方披露渠道供进一步查阅。`,
      links,
    });
    updateStatus('reports', 'empty', '研报 暂无海外源');
    return;
  }
  if (!data || !data.supported) {
    body.innerHTML = errorBox('研报接口暂不可用', '当前网络无法访问东方财富研报接口，请稍后重试。', 'reports');
    updateStatus('reports', 'error', '研报 获取失败');
    return;
  }
  if (!data.list.length) {
    body.innerHTML = emptyState({
      icon: 'book',
      title: '近 6 个月暂无个股研报',
      desc: '研报接口可用，但没有检索到覆盖该股票的最新研报。可能是标的关注度较低，或近期无机构发布报告。',
      links: [{ label: '东方财富研报中心', url: 'https://data.eastmoney.com/report/' }],
    });
    updateStatus('reports', 'empty', '研报 0 篇');
    return;
  }
  const section = $('#reports');
  const head = section && section.querySelector('.section-head');
  if (head) {
    const tools = head.querySelector('.section-tools');
    if (tools) tools.innerHTML = reportsTools(data.list.length, market);
    else head.insertAdjacentHTML('beforeend', `<div class="section-tools">${reportsTools(data.list.length, market)}</div>`);
  }
  body.innerHTML = `<div class="report-list">${data.list.slice(0, 20).map((r) => reportItemHTML(r)).join('')}</div>
    <div class="source-note" style="margin-top:10px">共 ${data.list.length} 篇 · 数据来自东方财富研报中心 · 点击标题或 PDF 查看原文${
    data.hits > data.list.length ? ` · 接口命中 ${data.hits} 篇，仅展示最新 ${data.list.length} 篇` : ''
  }</div>`;
  updateStatus('reports', 'ok', `研报 ${data.list.length} 篇`);
}

/* ---------------- industry ---------------- */
function renderIndustrySection(industry, market, industryName, refInfo) {
  const body = $('#industryBody');
  if (!body) return;
  if (!industryName) {
    body.innerHTML = emptyState({
      icon: 'building',
      title: '未能识别所属行业',
      desc: '公司资料接口未返回行业字段，无法匹配行业研报与同业列表。个股研报、行情与新闻仍可查看。',
    });
    updateStatus('peers', 'error', '同业 行业未知');
    return;
  }
  if (!industry || !industry.supported) {
    body.innerHTML = errorBox('行业研报获取失败', '行业映射成功，但行业研报接口未返回数据。', 'industry');
    return;
  }
  const note =
    market === 'A'
      ? `行业分类：${industryName}${industry.industryName && industry.industryName !== industryName ? `（接口口径：${industry.industryName}）` : ''}`
      : `行业分类：${industryName} · 免费行业研报以 A 股同名/近似行业作参考${refInfo ? `（对应「${refInfo}」）` : ''}`;
  const section = $('#industry');
  const head = section && section.querySelector('.section-head');
  if (head) {
    const desc = head.querySelector('p');
    if (desc) desc.textContent = note;
    const tools = head.querySelector('.section-tools');
    const toolsHTML = `<span class="badge">${industry.list.length} 篇</span>
      <input class="filter-input" type="search" placeholder="筛选标题 / 机构" data-filter-target="industryBody" aria-label="筛选行业研报">
      ${sourceBadgeHTML('行业研报', '东方财富')}`;
    if (tools) tools.innerHTML = toolsHTML;
    else head.insertAdjacentHTML('beforeend', `<div class="section-tools">${toolsHTML}</div>`);
  }
  if (!industry.list.length) {
    body.innerHTML = emptyState({
      icon: 'layers',
      title: '近 6 个月暂无行业研报',
      desc: `${note}。该行业近期可能没有新的行业报告，或接口分类与公司行业名称未完全匹配。`,
      links: [{ label: '东方财富研报中心', url: 'https://data.eastmoney.com/report/' }],
    });
    return;
  }
  body.innerHTML = `<div class="report-list">${industry.list.map((r) => reportItemHTML(r, true)).join('')}</div>
    <div class="source-note" style="margin-top:10px">${esc(note)} · 共 ${industry.list.length} 篇 · 数据来自东方财富</div>`;
}

/* ---------------- peers ---------------- */
function peerKey(p) {
  return `${p.market}_${String(p.code).replace(/[^\w]/g, '_')}`;
}

function peerCardHTML(peer, rank, metricKey, market) {
  const metricLabel = metricKey === 'cap' ? '总市值' : '归母净利';
  const metricValue =
    metricKey === 'cap'
      ? fmtCap(peer.marketCap, peer.market === 'HK' ? 'HKD' : peer.market === 'US' ? 'USD' : 'CNY')
      : peerMoney(peer.profit, peer.currency || (peer.market === 'HK' ? 'HKD' : peer.market === 'US' ? 'USD' : 'CNY'));
  return `<div class="peer-card">
    <div class="peer-top">
      <span class="peer-rank">${rank}</span>
      <div style="min-width:0">
        <button class="peer-name" type="button" ${stockDataset(peer)}>${esc(peer.name)}</button>
        <span class="peer-code">${esc(peer.code)}</span>
      </div>
      <div class="peer-stat"><label>${metricLabel}</label><span>${metricValue}</span></div>
    </div>
    <div class="peer-reports" data-peer-reports="${peerKey(peer)}">
      <div class="peer-empty"><span class="spinner" style="width:10px;height:10px;border-width:1.5px"></span> 同行研报加载中…</div>
    </div>
  </div>`;
}

function renderPeersSection(peers, market) {
  const body = $('#peersBody');
  if (!body) return;
  if (!peers || !peers.supported) {
    body.innerHTML = errorBox('同业数据暂不可用', '行业板块或市场列表接口未返回数据，可能被限流。', 'peers');
    updateStatus('peers', 'error', '同业 获取失败');
    return;
  }
  const note = peers.note || '按行业成分股排序';
  const source = peers.source || '东方财富行业板块';
  const profitNote = peers.profitPeriod
    ? `按 ${peers.profitPeriod} 归母净利从高到低`
    : '按各公司最新报告期归母净利从高到低';
  const reportNote = market === 'A' ? '同行研报取近 6 个月最新 3 篇' : '同行研报仅覆盖 A 股';
  body.innerHTML = `<div class="peer-columns">
    <div class="peer-group">
      <div class="peer-group-head">${ico('trendUp')}<h3>行业市值前三</h3><span class="badge gold">${esc(peers.boardName || '')}</span></div>
      ${
        peers.cap.length
          ? peers.cap.map((p, i) => peerCardHTML(p, i + 1, 'cap', market)).join('')
          : `<div class="empty-state" style="padding:24px 16px"><div class="empty-icon">${ico(
              'users',
              'lg'
            )}</div><h3>暂无市值数据</h3><p>该行业未返回可用的市值排序结果。</p></div>`
      }
      <div class="peer-foot"><span>按最新总市值从高到低</span><span>${esc(source)}</span></div>
    </div>
    <div class="peer-group">
      <div class="peer-group-head">${ico('chart')}<h3>行业利润前三</h3><span class="badge teal">${esc(peers.boardName || '')}</span></div>
      ${
        peers.profit.length
          ? peers.profit.map((p, i) => peerCardHTML(p, i + 1, 'profit', market)).join('')
          : `<div class="empty-state" style="padding:24px 16px"><div class="empty-icon">${ico(
              'chart',
              'lg'
            )}</div><h3>暂无利润数据</h3><p>${
              market === 'A'
                ? '该行业未返回可用的归母净利排序结果。'
                : '港股 / 美股免费接口的利润字段不完整，无法稳定排出前三。'
            }</p></div>`
      }
      <div class="peer-foot"><span>${peers.profit.length ? profitNote : '利润数据暂不可用'}</span><span>${reportNote}</span></div>
    </div>
  </div>
  <div class="source-note" style="margin-top:10px">${sourceBadgeHTML('同业', source)}<span class="dot"></span>${esc(
    note
  )} · 已剔除本股 · 点击公司名可查看完整分析</div>`;
  const count = new Set([...peers.cap, ...peers.profit].map((p) => `${p.market}_${p.code}`)).size;
  updateStatus('peers', 'ok', `同业 ${count} 家`);
}

function updatePeerReports(peer, reports) {
  const boxes = document.querySelectorAll(`[data-peer-reports="${peerKey(peer)}"]`);
  if (!boxes.length) return;
  let html;
  if (peer.market !== 'A') {
    html = `<div class="peer-empty">研报源仅覆盖 A 股，暂无同行研报</div>`;
  } else if (!reports || !reports.length) {
    html = `<div class="peer-empty">近 6 个月暂无同行研报</div>`;
  } else {
    html = reports
      .map(
        (r) => `<div class="peer-report-line"><time>${esc(compactDate(r.rawDate))}</time>${
          r.pdf
            ? `<a href="${esc(r.pdf)}" target="_blank" rel="noopener noreferrer" title="${esc(r.title)}">${esc(r.title)}</a>`
            : `<span>${esc(r.title)}</span>`
        }${r.rating ? `<span class="mini-rating">${esc(r.ratingLabel)}</span>` : ''}</div>`
      )
      .join('');
  }
  boxes.forEach((box) => {
    box.innerHTML = html;
  });
}

/* ---------------- financial ---------------- */
function finMoney(n, currency) {
  if (!Number.isFinite(n)) return '—';
  const yi = n / 1e8;
  if (currency === 'HKD') return fmtBig(yi) + '港元';
  if (currency === 'USD') return fmtBig(yi) + '美元';
  return fmtBig(yi) + '元';
}

function renderFinancialSection(f, market) {
  const body = $('#financialBody');
  if (!body) return;
  if (!f || !f.supported) {
    body.innerHTML = emptyState({
      icon: 'database',
      title: market === 'US' ? '美股财务数据暂不可用' : '财务数据暂不可用',
      desc:
        (f && f.reason) ||
        '当前接口未返回可用的财务数据。盈利与成长维度会标记为不可用，评分按剩余维度折算，不会用估值字段替代成长数据。',
    });
    updateStatus('financial', 'empty', '财务 暂无数据');
    return;
  }
  if (f.empty) {
    body.innerHTML = emptyState({
      icon: 'database',
      title: '财务接口未返回有效指标',
      desc: '可能是报告期字段缺失或接口限流，稍后可重试。盈利与成长维度暂不计分。',
    });
    updateStatus('financial', 'empty', '财务 无有效数据');
    return;
  }
  const currency = f.currency || (market === 'HK' ? 'HKD' : market === 'US' ? 'USD' : 'CNY');
  const periodLabel = f.period || f.reportDate || '最近报告期';
  const history = (f.history || []).slice(0, 4);
  const f10Label = market === 'A' ? 'A 股 F10' : market === 'HK' ? '港股 F10' : '美股 F10';
  const sourceNote =
    market === 'US'
      ? '美股为年报口径；ROE = 归母净利 ÷ 平均股东权益，BPS 以加权股数近似计算'
      : market === 'HK'
        ? '港股为年报 / 中报口径，指标来自东财港股 F10'
        : '财务口径可能与公司公告存在差异';
  body.innerHTML = `<div class="card financial-card">
    <div class="fin-head">
      <div>
        <span class="card-kicker">${ico('database')}核心财务指标</span>
        <div class="fin-period">${esc(periodLabel)} <span>· ${esc(f.reportDate || '')}</span></div>
      </div>
      <span class="badge">${f10Label} · ${esc(currency)}</span>
      ${sourceBadgeHTML('财务', f.source || '东方财富 F10')}
    </div>
    <div class="fin-grid">
      <div class="fin-item"><label>营业收入</label><strong>${finMoney(f.revenue, currency)}</strong>${
        Number.isFinite(f.revenueYoY) ? `<span class="${pctClass(f.revenueYoY)}">同比 ${fmtPct(f.revenueYoY)}</span>` : ''
      }</div>
      <div class="fin-item"><label>${market === 'A' ? '归母净利润' : '股东应占溢利'}</label><strong>${finMoney(
        f.profit,
        currency
      )}</strong>${
        Number.isFinite(f.profitYoY) ? `<span class="${pctClass(f.profitYoY)}">同比 ${fmtPct(f.profitYoY)}</span>` : ''
      }</div>
      <div class="fin-item"><label>毛利率</label><strong>${ratioText(f.grossMargin)}</strong><span>盈利质量参考</span></div>
      <div class="fin-item"><label>ROE</label><strong>${ratioText(f.roe)}</strong><span>净资产收益率</span></div>
      <div class="fin-item"><label>每股收益</label><strong>${fmtEps(f.eps, currency)}</strong><span>${esc(periodLabel)}</span></div>
      <div class="fin-item"><label>每股净资产</label><strong>${fmtEps(f.bps, currency)}</strong><span>${
        Number.isFinite(f.debtRatio) ? `资产负债率 ${ratioText(f.debtRatio)}` : 'F10 指标'
      }</span></div>
    </div>
    ${
      history.length
        ? `<div class="fin-history"><table>
            <thead><tr><th>报告期</th><th>营收同比</th><th>净利同比</th><th>ROE</th></tr></thead>
            <tbody>${history
              .map(
                (h) => `<tr><td>${esc(h.period)}</td><td class="${pctClass(h.revenueYoY)}">${fmtPct(
                  h.revenueYoY
                )}</td><td class="${pctClass(h.profitYoY)}">${fmtPct(h.profitYoY)}</td><td>${ratioText(h.roe)}</td></tr>`
              )
              .join('')}</tbody>
          </table></div>`
        : ''
    }
    <div class="source-note" style="margin-top:12px">${esc(f.source || '东方财富 F10')} · ${esc(sourceNote)}，请以正式报告为准</div>
  </div>${renderFundamentalDeep(f)}`;
  updateStatus('financial', 'ok', `财务 ${f.period || '已获取'}`);
}

/* FR-23 基本面体检卡：现金流含金量 / 资产质量 / 杜邦拆解 / Altman Z'' / 估值分位
   只在拿到三表或估值序列时出现；港美股无对应数据集，整卡隐藏。 */
function renderFundamentalDeep(f) {
  if (!f || !f.deep) return '';
  const cash = cashQualityCheck(f.deep);
  const asset = assetQualityCheck(f.deep);
  const dupont = dupontCheck(f.deep);
  const altman = altmanZCheck(f.deep);
  const val = valuationCheck(f.deep, f);
  if (!cash && !asset && !dupont && !altman && !val) return '';
  const levelBadge = { ok: '正常', watch: '关注', risk: '预警' };
  const levelCls = { ok: 'ok', watch: 'warn', risk: 'bad' };
  const zBadge = { safe: '安全区', grey: '灰色区', distress: '困境区' };
  const zCls = { safe: 'ok', grey: 'warn', distress: 'bad' };
  const items = [];
  if (cash) {
    items.push(`<div class="fin-item"><label>净现比</label><strong>${cash.ratio.toFixed(2)}</strong><span>${
      cash.ratio >= 1 ? '利润基本变成现金' : cash.ratio >= 0.8 ? '与利润基本匹配' : cash.ratio >= 0.6 ? '现金含量偏低' : '现金含量明显偏弱'
    } · 连续 ${cash.streak} 期 ≥ 0.8</span></div>`);
    items.push(`<div class="fin-item"><label>自由现金流</label><strong>${fmtMoneyCNY(cash.fcf)}</strong><span>经营现金流 − 购建长期资产（${esc(cash.date)}）</span></div>`);
  }
  if (asset) {
    const head = asset.arWeight >= asset.invWeight ? { k: '应收占营收', v: asset.arWeight } : { k: '存货占营收', v: asset.invWeight };
    items.push(`<div class="fin-item"><label>${head.k} <em class="deep-tag ${levelCls[asset.level]}">${levelBadge[asset.level]}</em></label><strong>${
      head.v.toFixed(1)
    }%</strong><span>应收同比 ${Number.isFinite(asset.arGrowth) ? fmtPct(asset.arGrowth) : '—'} · 存货 ${
      Number.isFinite(asset.invGrowth) ? fmtPct(asset.invGrowth) : '—'
    } · 营收 ${fmtPct(asset.revGrowth)}</span></div>`);
  }
  if (dupont) {
    items.push(`<div class="fin-item"><label>杜邦拆解 <em class="deep-tag">${esc(dupont.driver)}</em></label><strong>${
      Number.isFinite(dupont.roe) ? ratioText(dupont.roe) : '—'
    }</strong><span>净利率 ${ratioText(dupont.netMargin)} × 周转 ${dupont.turnover.toFixed(2)} 次 × 权益乘数 ${
      Number.isFinite(dupont.leverage) ? dupont.leverage.toFixed(2) : '—'
    }</span></div>`);
  }
  if (altman) {
    items.push(`<div class="fin-item"><label>Altman Z'' <em class="deep-tag ${zCls[altman.zone]}">${zBadge[altman.zone]}</em></label><strong>${altman.z.toFixed(
      2
    )}</strong><span>${/12-31$/.test(altman.date) ? '年报口径' : '累计口径'} · 营运资本 ${(altman.x1 * 100).toFixed(1)}% · 留存收益 ${(
      altman.x2 * 100
    ).toFixed(1)}% · EBIT ${(altman.x3 * 100).toFixed(1)}% · 权益/负债 ${altman.x4.toFixed(2)}</span></div>`);
  }
  if (val) {
    items.push(`<div class="fin-item"><label>估值分位</label><strong>${
      Number.isFinite(val.pePercentile) ? `PE ${val.pePercentile}%` : '—'
    }</strong><span>${Number.isFinite(val.pbPercentile) ? `PB ${val.pbPercentile}%` : ''} · ${
      val.samples ? `近 5 年 ${val.samples} 个交易日样本` : '样本不足'
    }</span></div>`);
    items.push(`<div class="fin-item"><label>PEG</label><strong>${
      Number.isFinite(val.peg) ? val.peg.toFixed(2) : '—'
    }</strong><span>${esc(val.note)}</span></div>`);
  }
  const warns = [];
  if (asset && asset.warnings.length) asset.warnings.forEach((w) => warns.push(w));
  if (cash && cash.ratio < 0.6) warns.push(`净现比 ${cash.ratio.toFixed(2)}，账面利润的现金支撑偏弱`);
  if (altman && altman.zone === 'distress') {
    warns.push(
      `Altman Z'' ${altman.z.toFixed(2)}，落入财务困境区（< 1.1）；重资产 / 高杠杆行业（汽车、航空、地产、建筑）受供应链占款与租赁负债影响天然偏低，请与同业对照`
    );
  }
  if (altman && altman.zone === 'grey') warns.push(`Altman Z'' ${altman.z.toFixed(2)}，处于灰色区（1.1 ~ 2.6），需关注杠杆与营运资本`);
  return `<div class="card financial-card fundamental-card">
    <div class="fin-head">
      <div>
        <span class="card-kicker">${ico('shield')}基本面体检 · 三表与估值</span>
        <div class="fin-period">${esc((dupont && dupont.date) || (cash && cash.date) || '最近报告期')} <span>· 数据来自东财数据中心</span></div>
      </div>
      <span class="badge">${warns.length ? `风险提示 ${warns.length} 项` : '未见明显异常'}</span>
    </div>
    <div class="fin-grid">${items.join('')}</div>
    ${
      warns.length
        ? `<ul class="deep-warn">${warns.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`
        : '<p class="inline-note">现金流、应收存货与杠杆均未触发预警阈值。阈值仅基于公开报表，不构成审计意见。</p>'
    }
    <div class="source-note" style="margin-top:8px">数据来自东方财富数据中心 · 三表 8 个报告期 + 近 5 年估值日频 · 请以正式报告为准</div>
    ${glossDetailsHTML(
      ['cashRatio', 'fcf', 'assetQuality', 'dupont', 'altmanZ', 'pePercentile', 'peg'],
      '这些指标怎么算、怎么看？',
      '计分口径：净现比（权重 11%）与资产质量（7%）计入「盈利与成长」维度，Altman Z\'\'（8%）仅对非金融企业计算；杜邦拆解只解释 ROE 来源、不重复计分；估值分位与 PEG 目前只展示，不参与打分。银行 / 保险的经营现金流含存贷款与保费，净现比不宜与工商业直接比较。'
    )}
  </div>`;
}

/* ---------------- news ---------------- */
function renderNewsSection(news, market, opts = {}) {
  const body = $('#newsBody');
  if (!body) return;
  if (!news || !news.length) {
    body.innerHTML = emptyState({
      icon: 'news',
      title: '暂未获取到相关新闻',
      desc:
        opts.emptyDesc ||
        '新闻接口未返回可展示的结果，新闻舆情维度将标记为不可用。行情、研报与财务不受影响。',
    });
    updateStatus('news', 'empty', '舆情 0 条');
    return;
  }
  const s = analyzeSentiment(news);
  const label = sentimentLabel(s.score);
  body.innerHTML = `<div class="news-grid">
    <aside class="card sentiment-card">
      <div class="sentiment-title">${ico('pulse')}新闻情绪 · 关键词法</div>
      <div class="sentiment-big"><strong>${Number.isFinite(s.score) ? Math.round(s.score) : '—'}</strong><span>/ 100</span></div>
      <div class="sentiment-label">${esc(label)} · 共 ${s.total} 条相关资讯</div>
      ${renderSentimentBar(s)}
      <div class="senti-note">按标题与摘要命中正面 / 负面关键词计数，无法识别反讽、否定与语境，属于粗略文本指标。新闻情绪不等于股价方向。</div>
    </aside>
    <div class="news-list">
      ${s.details
        .slice(0, 15)
        .map(
          (n) => `<div class="news-item">
            <div>
              <div class="news-title">${
                n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a>` : esc(n.title)
              }</div>
              <div class="news-meta"><span>${esc(n.source || '东方财富资讯')}</span><span class="dot"></span><span>${esc(
                timeAgo(n.date)
              )}</span><span class="dot"></span><span>${esc(fmtDate(n.date))}</span></div>
            </div>
            <div class="news-tags"><span class="senti-tag ${n.senti}">${
              n.senti === 'pos' ? '正面' : n.senti === 'neg' ? '负面' : '中性'
            }</span></div>
          </div>`
        )
        .join('')}
    </div>
  </div>
  <div class="source-note" style="margin-top:10px">${sourceBadgeHTML(
    '新闻',
    '东方财富资讯搜索'
  )}<span class="dot"></span>展示最新 ${Math.min(s.total, 15)} 条 · ${marketLabel(market)}关键词匹配</div>`;
  updateStatus('news', 'ok', `舆情 ${s.total} 条`);
}

function updateFilter(input) {
  const id = input.dataset.filterTarget;
  const root = document.getElementById(id);
  if (!root) return;
  const q = input.value.trim().toLowerCase();
  root.querySelectorAll('.report-item').forEach((item) => {
    const text = item.dataset.search || '';
    item.hidden = !!q && !text.includes(q);
  });
}
