/* ============================================================
   Picker renderer — 选股台（一句话条件选股）
   ============================================================ */
'use strict';

function pickerFormHTML() {
  const p = state.picker;
  return `
  <div class="picker-form card">
    <div class="picker-input-row">
      <label class="picker-input-shell">
        <span class="ico" data-icon="target"></span>
        <input id="pickerQuery" type="text" autocomplete="off" spellcheck="false"
          placeholder="例如：量比>3, 涨幅>3, 突破10日平台, 非北交所, 非ST"
          value="${esc(p.query)}" aria-label="选股条件">
      </label>
      <button class="btn primary" type="button" data-action="picker-run" id="pickerRunBtn">
        ${ico('spark', 'sm')}<span class="btn-text">${p.running ? '筛选中…' : '开始选股'}</span>
      </button>
      <button class="btn ghost" type="button" data-action="picker-stop" id="pickerStopBtn" ${p.running ? '' : 'hidden'}>
        ${ico('x', 'sm')}<span>停止</span>
      </button>
    </div>
    <div class="picker-chips">
      <span class="picker-chips-label">示例</span>
      ${PICKER_PRESETS.map(
        (preset, i) =>
          `<button class="picker-chip" type="button" data-action="picker-chip" data-chip="${i}" title="${esc(preset.query)}">${esc(preset.label)}</button>`
      ).join('')}
    </div>
    <div class="picker-parsed" id="pickerParsed">${pickerParsedHTML()}</div>
    <div class="picker-progress" id="pickerProgress" ${p.running ? '' : 'hidden'}>
      <div class="screener-progress-track"><i id="pickerProgressBar" style="width:${p.progressPct}%"></i></div>
      <span id="pickerProgressText">${esc(p.progressText)}</span>
    </div>
  </div>`;
}

/* 条件回显：把解析结果摊开，让人确认「机器理解成了什么」 */
function pickerParsedHTML(plan) {
  let p = plan || state.picker.plan;
  if (!p && state.picker && state.picker.query) p = buildPickerPlan(parsePickerQuery(state.picker.query));
  if (!p || !p.source) return '';
  const chips = (p.filters || []).map((f) => `<span class="picker-token">${esc(pickerFilterLabel(f))}</span>`);
  const flags = p.flags || {};
  if (flags.noSt) chips.push('<span class="picker-token muted">剔除 ST</span>');
  if (flags.noBse) chips.push('<span class="picker-token muted">剔除北交所</span>');
  if (flags.noStar) chips.push('<span class="picker-token muted">剔除科创板</span>');
  if (flags.noChiNext) chips.push('<span class="picker-token muted">剔除创业板</span>');
  if (flags.mainOnly) chips.push('<span class="picker-token muted">仅主板</span>');
  if (p.history && p.history.newHighDays) chips.push(`<span class="picker-token gold">创 ${p.history.newHighDays} 日新高</span>`);
  if (p.history && p.history.maBull) chips.push('<span class="picker-token gold">均线多头</span>');
  if (p.history && p.history.bottomTurn) chips.push('<span class="picker-token gold">底部转强</span>');
  const unknown = (p.unknown || []).length
    ? `<span class="picker-unknown">${ico('alert', 'sm')}未识别：${esc(p.unknown.join(' / '))}</span>`
    : '';
  const stage = p.needsHistory
    ? '分两阶段：先按行情字段粗筛，再对候选逐只拉日线判定新高 / 均线 / 底部转强'
    : '只走行情字段，秒级出结果';
  return `
    <div class="picker-parsed-head">识别到 ${chips.length} 个条件 <span class="picker-stage">${esc(stage)}</span></div>
    <div class="picker-tokens">${chips.join('') || '<span class="muted">没有可执行条件</span>'}</div>
    ${unknown}`;
}

function pickerPageHTML() {
  return `
  <div class="picker-page">
    <section class="picker-hero">
      <span class="eyebrow"><i class="dot"></i>条件选股 · 全市场即时扫描</span>
      <h1>说一句话，<br><span>把股票筛出来。</span></h1>
      <p class="lede">用中文写条件、逗号分隔：量比、涨幅、换手率、成交额、流通市值、股价、市盈率都能比；再叠加「非 ST」「非北交所」「突破 10 日平台」「均线多头」「底部转强」。按涨幅降序翻页，翻到阈值以下就停，不做全市场无谓请求。</p>
      <div class="picker-hero-note">${ico('info', 'sm')}默认已剔除 ST 与北交所；要放开就写「包含 ST」「包含北交所」。「底部转强」复用个股技术面评分的同一判定（低位站上 MA20、MA5 > MA10、20 日涨幅 0~25%、乖离 ≤ 12%、走势效率 ≥ 0.4）。涉及新高 / 均线 / 底部转强的条件需要逐只拉日线，几十只约 10–20 秒。</div>
    </section>

    ${pickerFormHTML()}

    <section id="pickerResult">${pickerIdleHTML()}</section>

    <div class="source-note picker-disclaimer">
      ${sourceBadgeHTML('全市场快照', '新浪财经', ['新浪财经'])}<span class="dot"></span>沪深 A 股全市场行情（按条件字段降序分页，越界即停）；量比取自腾讯批量行情；新高 / 均线由日线本地计算。<br>
      筛选结果只是公开数据在给定条件下的机械匹配，不含任何买卖建议；盘中数据随行情变动，请以最新成交为准。
    </div>
  </div>`;
}

function pickerIdleHTML() {
  return `<div class="card screener-empty">${emptyState({
    icon: 'target',
    title: '写下条件，或点一个示例',
    desc: '支持：量比 > 3、涨幅 > 3、换手率 > 5、成交额 > 5亿、流通市值 < 100亿、价格 < 20、市盈率 < 30、非 ST、非北交所、突破 10 日平台、创 20 日新高、均线多头、底部转强。',
  })}</div>`;
}

function pickerAmountText(amount) {
  const v = Number(amount);
  if (!Number.isFinite(v) || v <= 0) return '—';
  if (v >= 1e8) return `${(v / 1e8).toFixed(2)} 亿`;
  if (v >= 1e4) return `${(v / 1e4).toFixed(1)} 万`;
  return `${Math.round(v)} 元`;
}

function pickerRowHTML(row, plan, index) {
  const stock = { market: 'A', code: row.code, name: row.name, quoteKey: row.symbol, klineCode: row.symbol, rawCode: row.code };
  const showHistory = plan && plan.needsHistory;
  const historyCell = showHistory
    ? `<td class="pk-hist">${
        row.newHigh === true
          ? `<span class="badge teal" title="收盘价高于前 ${plan.history.newHighDays} 日最高价 ${fmtPrice(row.prevHigh)}">新高</span>`
          : '<span class="muted">—</span>'
      }${row.maBull === true ? '<span class="badge gold">多头</span>' : ''}${row.bottomTurn === true ? '<span class="badge gold" title="低位站上 MA20、MA5 > MA10、20 日涨幅 0~25%、乖离 ≤ 12%、走势效率 ≥ 0.4">底部转强</span>' : ''}</td>`
    : '';
  return `
  <tr class="picker-row" ${stockDataset(stock)}>
    <td class="sr-rank"><span class="rank-num">${index + 1}</span></td>
    <td class="sr-name">
      ${stockButton(stock, 'sr-stock-btn')}
      <span class="sr-meta">${esc(row.code)}</span>
    </td>
    <td class="sr-price">
      <b class="${pctClass(row.changePct)}">${fmtPrice(row.price)}</b>
      <span class="${pctClass(row.changePct)}">${fmtPct(row.changePct)}</span>
    </td>
    <td class="pk-num ${Number.isFinite(row.volumeRatio) ? '' : 'muted'}">${Number.isFinite(row.volumeRatio) ? row.volumeRatio.toFixed(2) : '—'}</td>
    <td class="pk-num">${Number.isFinite(row.turnover) ? row.turnover.toFixed(2) + '%' : '—'}</td>
    <td class="pk-num">${pickerAmountText(row.amount)}</td>
    <td class="pk-num">${Number.isFinite(row.floatCap) ? row.floatCap.toFixed(1) + ' 亿' : '—'}</td>
    ${historyCell}
    <td class="sr-action"><button class="btn sm" type="button" data-action="picker-open">查看研判 ${ico('arrow', 'sm')}</button></td>
  </tr>`;
}

function pickerResultsHTML(result, plan) {
  const rows = (result && result.rows) || [];
  const scanned = (result && result.scanned) || 0;
  const pages = (result && result.pages) || 0;
  const stopped = result && result.stopped;
  const truncated = result && result.truncated;
  const summary = `
    <div class="screener-summary">
      <div class="ss-card"><span>扫描标的</span><b>${scanned}</b><small>只 / ${pages} 页</small></div>
      <div class="ss-card gold"><span>命中</span><b>${rows.length}</b><small>只</small></div>
      <div class="ss-card teal"><span>条件</span><b>${(plan.filters || []).length + (plan.history ? ['newHighDays', 'maBull', 'bottomTurn'].filter((k) => plan.history[k]).length : 0)}</b><small>项</small></div>
      <div class="ss-card"><span>阶段</span><b>${plan.needsHistory ? '行情 + 日线' : '仅行情'}</b><small>${plan.needsHistory ? '较慢' : '秒级'}</small></div>
    </div>`;
  if (!rows.length) {
    return `${summary}<div class="card screener-empty">${emptyState({
      icon: 'alert',
      title: '没有标的满足全部条件',
      desc: '可以放宽某个数值（比如把量比 3 降到 2、涨幅 3 降到 2），或去掉「突破 10 日平台」这类历史条件再试。',
    })}</div>`;
  }
  const capped = result && result.scanCapped
    ? `<div class="screener-notice warn">${ico('info', 'sm')}条件里没有「涨幅 / 换手 / 成交额」的下界，无法提前停止，只扫描了排序靠前的 ${scanned} 只。加上这类下界可以覆盖全市场。</div>`
    : '';
  const notice = stopped
    ? `<div class="screener-notice warn">${ico('info', 'sm')}已手动停止，下面是停止前已筛出的结果。</div>`
    : truncated
      ? `<div class="screener-notice warn">${ico('info', 'sm')}候选超过 ${PICKER_HISTORY_LIMIT} 只，日线阶段只判定量比最高的 ${PICKER_HISTORY_LIMIT} 只；收紧条件可看到全部。</div>`
      : `<div class="screener-notice ok">${ico('check', 'sm')}共 <b>${rows.length}</b> 只满足全部条件，按${plan.needsRatio ? '量比' : '涨幅'}降序排列。</div>`;
  const ranAt = result && result.ranAt ? fmtClock(result.ranAt, true) : '';
  return `
    ${summary}
    <div class="screener-meta">${ico('clock', 'sm')}更新于 ${esc(ranAt)} · ${esc(plan.source)}</div>
    ${notice}
    ${capped}
    <div class="card screener-table-card">
      <div class="screener-table-scroll">
        <table class="screener-table picker-table">
          <thead><tr>
            <th>#</th><th>股票</th><th>现价 / 涨跌</th><th>量比</th><th>换手</th><th>成交额</th><th>流通市值</th>
            ${plan.needsHistory ? '<th>日线信号</th>' : ''}<th></th>
          </tr></thead>
          <tbody>${rows.map((r, i) => pickerRowHTML(r, plan, i)).join('')}</tbody>
        </table>
      </div>
    </div>`;
}

function renderPickerPage() {
  setViewHTML(pickerPageHTML());
  document.title = '选股台 · 一句话条件选股 · 研值 StockLens';
  syncTopbar('picker');
  scrollTopSmooth();
}

function refreshPickerResult() {
  const box = $('#pickerResult');
  if (!box) return;
  const p = state.picker;
  if (p.running && !p.result) {
    box.innerHTML = `<div class="card screener-empty">${loadingCard('正在按条件扫描全市场…', 4)}</div>`;
  } else if (p.error) {
    box.innerHTML = `<div class="card screener-empty">${emptyState({
      icon: 'alert',
      title: '筛选失败',
      desc: p.error,
    })}</div>`;
  } else if (p.result) {
    box.innerHTML = pickerResultsHTML(p.result, p.plan);
  } else {
    box.innerHTML = pickerIdleHTML();
  }
  hydrateIcons(box);
}

function refreshPickerParsed() {
  const box = $('#pickerParsed');
  if (!box) return;
  box.innerHTML = pickerParsedHTML();
  hydrateIcons(box);
}

function updatePickerProgress(info) {
  const p = state.picker;
  const bar = $('#pickerProgressBar');
  const text = $('#pickerProgressText');
  const wrap = $('#pickerProgress');
  if (wrap) wrap.hidden = false;
  let pct = 0;
  let label = '';
  if (info.phase === 'scan') {
    pct = Math.min(95, Math.round(((info.pages || 1) / 8) * 100));
    label = `已扫描 ${info.scanned} 只（第 ${info.pages} 页）· 命中 ${info.hits} 只`;
  } else if (info.phase === 'ratio') {
    pct = 70;
    label = `补齐量比中 · 粗筛命中 ${info.hits} 只`;
  } else {
    pct = 70 + Math.round(((info.done || 0) / Math.max(info.total || 1, 1)) * 30);
    label = `日线判定 ${info.done} / ${info.total} 只 · 已保留 ${info.hits} 只`;
  }
  p.progressPct = pct;
  p.progressText = label;
  if (bar) bar.style.width = `${pct}%`;
  if (text) text.textContent = label;
}
