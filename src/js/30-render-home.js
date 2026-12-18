/* ============================================================
   Home / landing renderer
   ============================================================ */
'use strict';

const HOT_STOCKS = [
  { market: 'A', code: '600519', name: '贵州茅台', quoteKey: 'sh600519', klineCode: 'sh600519', rawCode: '600519' },
  { market: 'A', code: '300750', name: '宁德时代', quoteKey: 'sz300750', klineCode: 'sz300750', rawCode: '300750' },
  { market: 'HK', code: '00700', name: '腾讯控股', quoteKey: 'hk00700', klineCode: 'hk00700', rawCode: '00700' },
  { market: 'HK', code: '01810', name: '小米集团-W', quoteKey: 'hk01810', klineCode: 'hk01810', rawCode: '01810' },
  {
    market: 'US',
    code: 'NVDA',
    name: '英伟达',
    quoteKey: 'usNVDA',
    klineCode: 'usNVDA.OQ',
    rawCode: 'NVDA.OQ',
  },
  {
    market: 'US',
    code: 'AAPL',
    name: '苹果',
    quoteKey: 'usAAPL',
    klineCode: 'usAAPL.OQ',
    rawCode: 'AAPL.OQ',
  },
];

const FEATURES = [
  {
    icon: 'book',
    title: '研报聚合',
    desc: '抓取近半年个股与行业研报，给出机构评级、目标价与盈利预测，最多展示最新 20 篇。',
    tags: ['个股研报', '行业研报', 'PDF 原文'],
  },
  {
    icon: 'target',
    title: '五维研判',
    desc: '把研报、盈利成长、技术动量与新闻舆情拆成四个可解释维度，缺失数据不臆造、不计分。',
    tags: ['研报评级', '盈利成长', '技术动量', '新闻舆情'],
  },
  {
    icon: 'users',
    title: '同业对照',
    desc: '自动识别所属行业，列出行业市值前三与利润前三，并附上同行最新研报，避免只看单一标的。',
    tags: ['市值榜', '利润榜', '同行研报'],
  },
  {
    icon: 'pulse',
    title: '行情与舆情',
    desc: '近一年前复权走势、均线趋势、区间涨跌与回撤，叠加公开新闻的正负面关键词情绪分布。',
    tags: ['前复权 K 线', '技术指标', '新闻情绪'],
  },
];

/* 首页数据源标注：source 为实际使用来源，chain 为降级顺序。
   榜单来源从数据层记录中读取，避免降级后仍显示主源造成误导。 */
const BOARD_SOURCE_META = {
  hot: { label: '榜单来源', scope: 'a', sort: 'amount', chain: ['新浪财经', '东方财富'] },
  inflow: { label: '榜单来源', scope: 'a', sort: 'changepercent', chain: ['新浪财经', '东方财富'] },
  limit: { label: '榜单来源', scope: 'limit', sort: 'pool', chain: ['东方财富涨停池', '同花顺涨停池'] },
  popularity: { label: '榜单来源', scope: 'popularity', sort: 'rank', chain: ['同花顺热榜', '东方财富股吧人气榜'] },
  etf: { label: '榜单来源', scope: 'etf', sort: 'amount', chain: ['新浪财经', '东方财富'] },
  crypto: { label: '行情来源', fixed: 'Binance', chain: [] },
  commodity: { label: '行情来源', fixed: '腾讯财经', chain: [] },
};
function boardSourceOf(kind) {
  const meta = BOARD_SOURCE_META[kind];
  if (!meta) return '';
  return meta.fixed || recallBoardSource(meta.scope, meta.sort) || meta.chain[0] || '待获取';
}
function boardSourceHTML(kind, id = '') {
  const meta = BOARD_SOURCE_META[kind];
  if (!meta) return '';
  const html = sourceBadgeHTML(meta.label, boardSourceOf(kind), meta.chain);
  return id ? `<span id="${id}" class="board-source-slot">${html}</span>` : html;
}
function setBoardSource(kind, source) {
  const id = { hot: 'hotBoardSource', inflow: 'inflowBoardSource', limit: 'limitBoardSource', popularity: 'popularityBoardSource', etf: 'etfBoardSource', crypto: 'cryptoBoardSource', commodity: 'commodityBoardSource' }[kind];
  const slot = id && $(id.startsWith('#') ? id : '#' + id);
  if (!slot) return;
  slot.innerHTML = sourceBadgeHTML(BOARD_SOURCE_META[kind].label, source || boardSourceOf(kind), BOARD_SOURCE_META[kind].chain);
}

/* 首页数据源对照：一次说明各模块的实际来源与降级链 */
const HOME_SOURCE_GROUPS = [
  { title: '搜索与行情', items: [
    ['搜索联想', '腾讯财经', '腾讯 SmartBox；加密 / 商品使用内置品种库'],
    ['股票 / ETF 行情', '腾讯财经', '腾讯财经 → 东方财富 → 新浪财经'],
    ['加密行情', 'Binance', 'Binance 公开数据镜像'],
    ['商品行情', '腾讯财经', '腾讯财经外盘期货报价'],
  ] },
  { title: '榜单与热点', items: [
    ['成交 / 涨幅榜', '新浪财经', '新浪财经 → 东方财富'],
    ['人气榜', '同花顺热榜', '同花顺小时热榜 → 东方财富股吧人气榜'],
    ['涨停板', '东方财富涨停池', '东方财富涨停池 → 同花顺涨停池；非交易日向前回退最多 7 天'],
    ['行业 ETF 榜', '新浪财经', '新浪财经 → 东方财富'],
    ['加密成交额榜', 'Binance', '24h 成交额排名，排除稳定币与杠杆币'],
  ] },
  { title: '研判数据', items: [
    ['K 线（A 股 / ETF）', '腾讯财经', '腾讯前复权 → 腾讯不复权 → 新浪日线兜底'],
    ['K 线（港美股）', '腾讯财经', '港美股无新浪日线兜底'],
    ['K 线（加密 / 商品）', 'Binance / 新浪财经 / 腾讯财经', '加密走 Binance；商品日/周/月走新浪日线，商品分钟线走腾讯 mkline'],
    ['个股研报', '东方财富', 'A 股东方财富；港美股 Finnhub + FMP'],
    ['财务与基本面', '东方财富 F10', 'A 股东财 F10 / 数据中心；港股 HSF10；美股 F10 年报'],
    ['新闻舆情', '东方财富资讯', '具体媒体见每条新闻署名'],
    ['同业对照', '东方财富数据中心', '港股部分指标来自港股 F10'],
  ] },
  { title: '加密与本地计算', items: [
    ['合约数据', 'Gate', 'USDT 永续合约资金费率与持仓量'],
    ['恐慌贪婪指数', 'alternative.me', '逆向情绪参考'],
    ['主链 TVL', 'DefiLlama', '仅映射具备独立主链的资产'],
    ['技术指标 / 评分', '本地计算', '基于已获取 K 线与财务数据，无额外网络请求'],
  ] },
];

function homeSourceDirectoryHTML() {
  return `<section class="card source-directory" aria-labelledby="sourceDirectoryTitle">
    <div class="source-directory-head">
      <div>
        <div class="section-kicker">数据溯源</div>
        <h3 id="sourceDirectoryTitle">每个数字来自哪里</h3>
      </div>
      <p>所有数据均来自公开接口；每张卡片也会标注本次实际命中的来源。主源不可用时自动降级，来源标签同步切换。</p>
    </div>
    <div class="source-directory-grid">
      ${HOME_SOURCE_GROUPS.map(
        (g) => `<div class="source-directory-group">
          <h4>${esc(g.title)}</h4>
          ${g.items
            .map(
              ([label, source, detail]) => `<div class="source-directory-row">
                <span class="sdr-label">${esc(label)}</span>
                ${sourceBadgeHTML('', source)}
                <small>${esc(detail)}</small>
              </div>`
            )
            .join('')}
        </div>`
      ).join('')}
    </div>
  </section>`;
}

function stockDataset(stock) {
  return [
    `data-market="${esc(stock.market)}"`,
    `data-code="${esc(stock.code)}"`,
    `data-name="${esc(stock.name)}"`,
    `data-quotekey="${esc(stock.quoteKey || '')}"`,
    `data-klinecode="${esc(stock.klineCode || '')}"`,
    `data-rawcode="${esc(stock.rawCode || '')}"`,
    `data-kind="${esc(stock.kind || 'stock')}"`,
  ].join(' ');
}

function stockButton(stock, cls, extra = '') {
  return `<button type="button" class="${cls}" ${stockDataset(stock)} ${extra}>${esc(stock.name)}<span class="hot-chg" data-chg="${esc(
    stock.quoteKey || ''
  )}">—</span></button>`;
}

function cryptoChipHTML(symbol) {
  const coin = normalizeCoinStock({ symbol });
  return `<button type="button" class="hot-chip crypto-chip" ${stockDataset(coin)}>${esc(coin.name)}<span class="hot-chg" data-cchg="${esc(
    symbol
  )}">—</span></button>`;
}

function recentStocks() {
  const list = store.get('recent', []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && s.market && s.code && s.name)
    .slice(0, 5)
    .map((s) => ({
      market: s.market,
      code: s.code,
      name: s.name,
      quoteKey: s.quoteKey || '',
      klineCode: s.klineCode || '',
      rawCode: s.rawCode || '',
    }));
}

/* ============================================================
   自选股 · 独立行情看板（FR-6）
   以卡片网格集中呈现用户收藏标的的实时行情，与市场榜单视觉区分。
   数据层（watchlistGet/Toggle/Remove）在 50-main.js 中复用，不在本区块改动。
   ============================================================ */
function watchBoardHTML() {
  const list = watchlistGet();
  if (!list.length) {
    return `<section class="watch-section" aria-labelledby="watchTitle">
      <div class="watch-head">
        <div>
          <div class="section-kicker">我的关注</div>
          <h2 id="watchTitle">自选股行情看板</h2>
          <p>在个股研判页点击右上角星标收藏，标的会集中出现在这里，实时跟踪价格与涨跌。</p>
        </div>
        <button type="button" class="watch-head-cta" data-action="screener">${ico('filter', 'sm')}去高分榜选股</button>
      </div>
      <div class="watch-empty card">
        <span class="watch-empty-ico">${ico('star', 'lg')}</span>
        <h3>还没有自选股</h3>
        <p>搜索任意股票进入研判页，点击标题旁的星标即可加入自选；也可以直接从上方热门股开始。</p>
        <button type="button" class="btn primary" data-action="demo">${ico('spark', 'sm')}先看一份示例研判</button>
      </div>
    </section>`;
  }

  const cards = list.map((s) => {
    const badge = marketBadgeClass(s.market);
    const label = marketLabel(s.market);
    return `<button type="button" class="watch-tile" ${stockDataset(s)} data-action="watch-goto" aria-label="查看 ${esc(s.name)} 研判">
      <span class="watch-tile-remove" data-action="watch-remove" data-market="${esc(s.market)}" data-code="${esc(s.code)}" aria-label="移除 ${esc(s.name)}" title="移除自选">${ico('x', 'sm')}</span>
      <span class="watch-tile-top">
        <span class="badge ${badge}">${label}</span>
        <span class="watch-tile-kind">${esc(s.code)}</span>
      </span>
      <span class="watch-tile-name">${esc(s.name)}</span>
      <span class="watch-tile-quote" data-wq="${esc(s.quoteKey || '')}">
        <b class="flat">—</b>
        <span class="watch-tile-delta flat">—</span>
      </span>
      <span class="watch-tile-foot">查看研判 ${ico('arrow', 'sm')}</span>
    </button>`;
  }).join('');

  return `<section class="watch-section" aria-labelledby="watchTitle">
    <div class="watch-head">
      <div>
        <div class="section-kicker">我的关注</div>
        <h2 id="watchTitle">自选股行情看板</h2>
        <p>共 ${list.length} 只 · 点击卡片进入五维研判。行情来自公开接口，仅供参考。</p>
      </div>
      <button type="button" class="watch-head-cta" data-action="timing-workbench">${ico('compass', 'sm')}跨周期共振分析</button>
    </div>
    <div class="watch-tiles" id="watchBoardBody">${cards}</div>
  </section>`;
}

function homeHTML() {
  const recent = recentStocks();
  const featureCards = FEATURES.map(
    (f, i) => `
    <article class="card feature-card">
      <span class="feature-num">0${i + 1}</span>
      <div class="feature-icon">${ico(f.icon, 'lg')}</div>
      <h3>${f.title}</h3>
      <p>${f.desc}</p>
      <div class="feature-tags">${f.tags.map((t) => `<span>${t}</span>`).join('')}</div>
    </article>`
  ).join('');

  return `
  <section class="home">
    <div class="hero">
      <span class="eyebrow"><i class="dot"></i>公开数据 · 实时行情 · 可解释评分</span>
      <h1>读懂研报，<br><span>把判断交给证据。</span></h1>
      <p class="lede">输入 A 股、港股、美股、加密货币或大宗商品，聚合研报、同行、财务、行情与舆情，用可解释的评分形成一张可追溯的研究底稿。</p>

      <div class="search-shell">
        <form class="search-box" id="searchForm" autocomplete="off">
          ${ico('search')}
          <input id="stockSearch" type="text" placeholder="输入股票名称、代码或品种，如 贵州茅台 / 600519 / NVDA / BTC / 黄金"
            aria-label="搜索股票、加密货币或大宗商品" spellcheck="false">
          <button class="search-submit" type="submit" aria-label="开始分析">
            <span>开始分析</span>${ico('arrow')}
          </button>
        </form>
        <div class="suggestions" id="suggestions" role="listbox" aria-label="股票搜索结果"></div>
      </div>

      <div class="hot-row" id="hotRow">
        <span class="hot-label">热门</span>
        ${HOT_STOCKS.map((s) => stockButton(s, 'hot-chip')).join('')}
        <span class="hot-source">${sourceBadgeHTML('行情', '腾讯财经', ['东方财富', '新浪财经'])}</span>
      </div>
      <div class="hot-row crypto-hot-row" id="cryptoHotRow">
        <span class="hot-label">加密</span>
        ${CRYPTO_HOT.map((sym) => cryptoChipHTML(sym)).join('')}
        <span class="hot-source">${sourceBadgeHTML('行情', 'Binance')}</span>
      </div>
      <div class="hot-row commodity-hot-row" id="commodityHotRow">
        <span class="hot-label">商品</span>
        ${COMMODITY_LIST.map((c) => commodityChipHTML(c.key)).join('')}
        <span class="hot-source">${sourceBadgeHTML('行情', '腾讯财经')}</span>
      </div>
      ${
        recent.length
          ? `<div class="hot-row recent-row" id="recentRow">
              <span class="hot-label">最近查看</span>
              ${recent.map((s) => stockButton(s, 'hot-chip recent-chip')).join('')}
            </div>`
          : ''
      }
      <div class="home-cta-row">
        <button class="btn primary" type="button" data-action="screener">${ico('filter', 'sm')}查看 80 分以上高分榜</button>
        <button class="btn primary etf-cta" type="button" data-action="etf-screener">${ico('layers', 'sm')}查看 80 分以上 ETF 榜</button>
        <button class="demo-link" type="button" data-action="demo">${ico('spark', 'sm')}没有目标？先看一份示例研判</button>
      </div>

      <div class="hero-stats">
        <div class="hero-stat"><strong>5 类市场</strong><span>A 股 · 港股 · 美股 · 加密 · 商品</span></div>
        <div class="hero-stat"><strong>5 个维度</strong><span>研报 · 盈利 · 技术 · 舆情 · 风险</span></div>
        <div class="hero-stat"><strong>多篇</strong><span>近半年最新个股研报</span></div>
      </div>
    </div>

    ${watchBoardHTML()}

    <section class="home-boards" aria-labelledby="boardsTitle">
      <div class="boards-head">
        <div class="section-kicker">市场动向</div>
        <h2 id="boardsTitle">当下热门 · 人气与涨停</h2>
        <p>点击任意一只，进入完整五维研判。人气榜按同花顺小时热度排序，涨停池为盘中快照、封板可能开板；数据来自公开接口，不构成投资建议。</p>
      </div>
      <div class="boards-grid">
        <article class="card board-card" id="hotBoardCard">
          <div class="board-card-head">
            <span class="board-ico">${ico('pulse', 'lg')}</span>
            <div class="board-head-main">
              <h3>成交热门 TOP 10</h3>
              <span>沪深 A 股 · 按当日成交额</span>
              ${boardSourceHTML('hot', 'hotBoardSource')}
            </div>
            <div class="board-update">
              <span class="board-time" id="hotBoardTime">更新中…</span>
              <button type="button" class="board-refresh" data-action="board-refresh" data-board="hot" aria-label="手动刷新成交热门榜" title="手动刷新">${ico('refresh', 'sm')}</button>
            </div>
          </div>
          <div class="board-list" id="hotBoardBody">${loadingCard('正在获取热门榜…', 4)}</div>
        </article>
        <article class="card board-card" id="popularityBoardCard">
          <div class="board-card-head">
            <span class="board-ico">${ico('users', 'lg')}</span>
            <div class="board-head-main">
              <h3>人气榜 TOP 10</h3>
              <span>沪深 A 股 · 同花顺小时热榜</span>
              ${boardSourceHTML('popularity', 'popularityBoardSource')}
            </div>
            <div class="board-update">
              <span class="board-time" id="popularityBoardTime">更新中…</span>
              <button type="button" class="board-refresh" data-action="board-refresh" data-board="popularity" aria-label="手动刷新人气榜" title="手动刷新">${ico('refresh', 'sm')}</button>
            </div>
          </div>
          <div class="board-list" id="popularityBoardBody">${loadingCard('正在获取人气榜…', 4)}</div>
        </article>
        <article class="card board-card" id="inflowBoardCard">
          <div class="board-card-head">
            <span class="board-ico inflow">${ico('trendUp', 'lg')}</span>
            <div class="board-head-main">
              <h3>今日涨幅 TOP 10</h3>
              <span>沪深 A 股 · 按当日涨跌幅</span>
              ${boardSourceHTML('inflow', 'inflowBoardSource')}
            </div>
            <div class="board-update">
              <span class="board-time" id="inflowBoardTime">更新中…</span>
              <button type="button" class="board-refresh" data-action="board-refresh" data-board="inflow" aria-label="手动刷新涨幅榜" title="手动刷新">${ico('refresh', 'sm')}</button>
            </div>
          </div>
          <div class="board-list" id="inflowBoardBody">${loadingCard('正在获取涨幅榜…', 4)}</div>
        </article>
        <article class="card board-card" id="limitBoardCard">
          <div class="board-card-head">
            <span class="board-ico star">${ico('star', 'lg')}</span>
            <div class="board-head-main">
              <h3>涨停板 TOP 10</h3>
              <span>沪深 A 股 · 按连板数与封单额</span>
              ${boardSourceHTML('limit', 'limitBoardSource')}
            </div>
            <div class="board-update">
              <span class="board-time" id="limitBoardTime">更新中…</span>
              <button type="button" class="board-refresh" data-action="board-refresh" data-board="limit" aria-label="手动刷新涨停板" title="手动刷新">${ico('refresh', 'sm')}</button>
            </div>
          </div>
          <div class="board-list" id="limitBoardBody">${loadingCard('正在获取涨停池…', 4)}</div>
        </article>
      </div>
    </section>

    <section class="home-boards etf-board" aria-labelledby="etfBoardTitle">
      <div class="boards-head">
        <div class="section-kicker">行业 ETF</div>
        <h2 id="etfBoardTitle">热门行业 ETF TOP 10</h2>
        <p>按当日成交额排序的场内基金。点击进入 ETF 专属研判：技术 / 规模流动性 / 行业景气 / 量能 / 舆情五维评分。</p>
      </div>
      <div class="boards-grid">
        <article class="card board-card" id="etfBoardCard">
          <div class="board-card-head">
            <span class="board-ico etf">${ico('layers', 'lg')}</span>
            <div class="board-head-main">
              <h3>行业 ETF 热门榜</h3>
              <span>沪深场内基金 · 按成交额 · 同行业仅保留最大</span>
              ${boardSourceHTML('etf', 'etfBoardSource')}
            </div>
            <div class="board-update">
              <span class="board-time" id="etfBoardTime">更新中…</span>
              <button type="button" class="board-refresh" data-action="board-refresh" data-board="etf" aria-label="手动刷新行业 ETF 榜" title="手动刷新">${ico('refresh', 'sm')}</button>
            </div>
          </div>
          <div class="board-list" id="etfBoardBody">${loadingCard('正在获取行业 ETF 榜…', 4)}</div>
        </article>
      </div>
    </section>

    <section class="home-boards crypto-board" aria-labelledby="cryptoBoardTitle">
      <div class="boards-head">
        <div class="section-kicker">加密资产</div>
        <h2 id="cryptoBoardTitle">加密热门 TOP 10</h2>
        <p>按 24h 成交额排名的加密资产（已排除稳定币与杠杆币）。点击进入独立研判页：趋势 / 流动 / 波动 / 合约 / 情绪五维评分。7×24 连续交易、无涨跌幅限制，仅作公开数据研究。</p>
      </div>
      <div class="boards-grid">
        <article class="card board-card" id="cryptoBoardCard">
          <div class="board-card-head">
            <span class="board-ico crypto">${ico('spark', 'lg')}</span>
            <div class="board-head-main">
              <h3>加密成交额 TOP 10</h3>
              <span>Binance 行情 · 24h 成交额排名 · USD 计价</span>
              ${boardSourceHTML('crypto', 'cryptoBoardSource')}
            </div>
            <div class="board-update">
              <span class="board-time" id="cryptoBoardTime">更新中…</span>
              <button type="button" class="board-refresh" data-action="board-refresh" data-board="crypto" aria-label="手动刷新加密热门榜" title="手动刷新">${ico('refresh', 'sm')}</button>
            </div>
          </div>
          <div class="board-list" id="cryptoBoardBody">${loadingCard('正在获取加密榜单…', 4)}</div>
        </article>
      </div>
    </section>

    ${commodityBoardHTML()}

    ${homeSourceDirectoryHTML()}

    <section class="features" aria-labelledby="featureTitle">
      <div class="features-head">
        <div>
          <div class="section-kicker">研究框架</div>
          <h2 id="featureTitle">一张页面，四层证据</h2>
        </div>
        <p>不堆指标，只呈现能解释结论的证据。每项评分都能在页面上找到对应原文、财务数字或行情区间。</p>
      </div>
      <div class="feature-grid">${featureCards}</div>
    </section>

    <section class="card coverage" aria-labelledby="coverageTitle">
      <div>
        <div class="section-kicker">数据边界</div>
        <h3 id="coverageTitle">覆盖范围与降级说明</h3>
        <p>东方财富免费研报接口目前只覆盖 A 股。港美股保留行情、K 线、新闻舆情、技术与估值打分、市值与利润同行榜；拿不到的数据会明确标注，不会用猜测补齐。</p>
        <div class="coverage-foot">所有数据来自公开接口，可能存在延迟、限流或字段缺失。评分仅用于研究整理，不构成任何投资建议。</div>
      </div>
      <div class="coverage-list">
        <div class="coverage-row">${ico('check', 'sm')}<span><strong>A 股 · 全功能</strong>：行情 / K 线 / 个股与行业研报 / 财务成长 / 同业双榜 / 新闻舆情。</span></div>
        <div class="coverage-row warn">${ico('info', 'sm')}<span><strong>港股 · 简版</strong>：行情 / K 线 / 财务指标 / 同业标签 / 新闻舆情；研报区显示暂无免费中文源。</span></div>
        <div class="coverage-row warn">${ico('info', 'sm')}<span><strong>美股 · 简版</strong>：行情 / K 线 / 同业标签 / 新闻舆情；盈利成长与中文研报暂缺，评分按可用维度折算。</span></div>
        <div class="coverage-row">${ico('spark', 'sm')}<span><strong>加密货币 · 独立口径</strong>：行情 / K 线 / 24h 成交额排名 / 合约资金费率与持仓 / 恐慌贪婪指数 / 主链 TVL；无财报、机构研报与市值数据，评分不与其他市场直接比较。</span></div>
        <div class="coverage-row">${ico('pulse', 'sm')}<span><strong>大宗商品 · 轻量版</strong>：6 个核心品种的行情、日/周/月与分钟 K 线、五维技术研判；期货连续合约与现货存在基差，不做综合评分、库存与持仓。</span></div>
        <div class="coverage-row">${ico('shield', 'sm')}<span><strong>可解释性</strong>：每个维度展示得分、权重、数据覆盖与理由；数据不足时直接标注「不可用」。</span></div>
      </div>
    </section>
  </section>`;
}

function renderHome() {
  setViewHTML(homeHTML());
  document.title = '研值 StockLens · 股票研报与研判';
  syncTopbar('home');
  loadHotQuotes();
  loadCryptoHotQuotes();
  loadCommodityHotQuotes();
  loadWatchQuotes();
  loadHomeBoards();
  loadEtfBoard();
  loadCryptoBoard();
  loadCommodityBoard();
}

/* ---------------- 首页双榜单（FR-9） ---------------- */
function boardRowHTML(stock, index, metric) {
  const chgCls = pctClass(stock.changePct);
  const metricCls = metric === 'inflow' ? pctClass(stock.changePct) : '';
  const sealFund = num(stock.sealFund);
  const metricText =
    metric === 'inflow'
      ? fmtPct(stock.changePct)
      : metric === 'limitup'
      ? (Number.isFinite(sealFund) ? `封单 ${fmtBig(sealFund / 1e8, '亿')}` : '—')
      : fmtBig(stock.amount != null ? stock.amount / 1e8 : null, '亿');
  return `
    <button type="button" class="board-row" ${stockDataset(stock)}>
      <span class="br-rank ${index < 3 ? 'top' : ''}">${index + 1}</span>
      <span class="br-name">
        <b>${esc(stock.name)}</b>
        <small>${esc(stock.codeLabel || stock.code)}</small>
      </span>
      <span class="br-quote">
        <b>${fmtPrice(stock.price)}</b>
        <small class="${chgCls}">${fmtPct(stock.changePct)}</small>
      </span>
      <span class="br-metric ${metricCls}">${esc(metricText)}</span>
    </button>`;
}

function boardEmptyHTML(kind) {
  const text = kind === 'inflow'
    ? '涨幅榜数据暂不可用，稍后刷新重试'
    : kind === 'popularity'
    ? '人气榜数据暂不可用，稍后刷新重试'
    : kind === 'limit'
    ? '非交易日或涨停池接口暂不可用，稍后刷新重试'
    : kind === 'etf'
    ? '行业 ETF 榜单暂不可用，稍后刷新重试'
    : kind === 'crypto'
    ? '加密榜单暂不可用，稍后刷新重试'
    : kind === 'commodity'
    ? '商品行情暂不可用，稍后刷新重试'
    : '热门榜单暂不可用，稍后刷新重试';
  return `<div class="board-empty">${ico('info', 'sm')}<span>${text}</span></div>`;
}

/* 榜单 UI 元信息：body/time 容器与可读名称（FR-15） */
const BOARD_UI = {
  hot: { body: '#hotBoardBody', time: '#hotBoardTime', label: '成交热门榜' },
  inflow: { body: '#inflowBoardBody', time: '#inflowBoardTime', label: '今日涨幅榜' },
  popularity: { body: '#popularityBoardBody', time: '#popularityBoardTime', label: '人气榜' },
  limit: { body: '#limitBoardBody', time: '#limitBoardTime', label: '涨停板' },
  etf: { body: '#etfBoardBody', time: '#etfBoardTime', label: '行业 ETF 榜' },
  crypto: { body: '#cryptoBoardBody', time: '#cryptoBoardTime', label: '加密热门榜' },
  commodity: { body: '#commodityBoardBody', time: '#commodityBoardTime', label: '大宗商品行情' },
};
const BOARD_LOADING = { hot: false, inflow: false, popularity: false, limit: false, etf: false, crypto: false, commodity: false };
const BOARD_LAST_OK = {}; /* kind → 最近一次成功更新的毫秒时间戳（用于失败时提示） */

/* 更新时间与刷新按钮的加载/成功/失败态 */
function setBoardStatus(kind, status, at) {
  const meta = BOARD_UI[kind];
  if (!meta) return;
  const timeEl = $(meta.time);
  if (timeEl) {
    timeEl.classList.toggle('error', status === 'error');
    if (status === 'loading') {
      timeEl.textContent = '更新中…';
      timeEl.removeAttribute('title');
    } else if (status === 'error') {
      const last = BOARD_LAST_OK[kind];
      timeEl.textContent = last ? `更新失败 · 上次 ${fmtClock(last)}` : '更新失败';
      if (last) timeEl.title = '上次成功更新 ' + fmtClock(last, true);
      else timeEl.removeAttribute('title');
    } else {
      const ts = Number.isFinite(Number(at)) ? Number(at) : Date.now();
      BOARD_LAST_OK[kind] = ts;
      timeEl.textContent = '最后更新 ' + fmtClock(ts);
      timeEl.title = '最后成功更新 ' + fmtClock(ts, true);
    }
  }
  const btn = document.querySelector(`.board-refresh[data-board="${kind}"]`);
  if (btn) {
    const loading = status === 'loading';
    btn.disabled = loading;
    btn.classList.toggle('loading', loading);
    btn.setAttribute('aria-busy', loading ? 'true' : 'false');
  }
}

async function loadRankBoard(kind, force = false) {
  const body = $(BOARD_UI[kind].body);
  if (!body) return; /* 用户已离开首页 */
  setBoardStatus(kind, 'loading');
  try {
    const rows =
      kind === 'inflow'
        ? await getInflowBoard(HOTLIST_SIZE, force)
        : await getHotBoard(HOTLIST_SIZE, force);
    if (!body.isConnected) return;
    if (!rows.length) throw new Error('empty');
    body.innerHTML = rows.map((s, i) => boardRowHTML(s, i, kind)).join('');
    body.dataset.loaded = '1';
    setBoardSource(kind, recallBoardSource('a', kind === 'inflow' ? 'changepercent' : 'amount'));
    setBoardStatus(kind, 'ok', Date.now());
  } catch (e) {
    if (!body.isConnected) return;
    /* 手动刷新失败时保留上一次成功列表，只标记时间失败 */
    if (!(force && body.dataset.loaded === '1')) body.innerHTML = boardEmptyHTML(kind);
    setBoardStatus(kind, 'error');
  }
}

function loadHomeBoards(force = false) {
  return Promise.all([
    loadRankBoard('hot', force),
    loadRankBoard('inflow', force),
    loadPopularityBoard(force),
    loadLimitUpBoard(force),
  ]);
}

/* 人气榜：同花顺小时热榜主源 → 东财股吧人气榜备援；指标列为热度值或排名变化 */
function popularityRowHTML(stock, index) {
  const chgCls = pctClass(stock.changePct);
  const heat = num(stock.popularity);
  const chg = num(stock.rankChg);
  const metricText = Number.isFinite(heat)
    ? `热度 ${fmtBig(heat / 1e4, '万')}`
    : Number.isFinite(chg)
    ? chg > 0
      ? `↑ ${chg} 位`
      : chg < 0
      ? `↓ ${Math.abs(chg)} 位`
      : '持平'
    : '—';
  return `
    <button type="button" class="board-row" ${stockDataset(stock)}>
      <span class="br-rank ${index < 3 ? 'top' : ''}">${index + 1}</span>
      <span class="br-name">
        <b>${esc(stock.name || stock.code)}</b>
        <small>${esc(stock.codeLabel || stock.code)}</small>
      </span>
      <span class="br-quote">
        <b>${fmtPrice(stock.price)}</b>
        <small class="${chgCls}">${fmtPct(stock.changePct)}</small>
      </span>
      <span class="br-metric">${esc(metricText)}</span>
    </button>`;
}

async function loadPopularityBoard(force = false) {
  const body = $(BOARD_UI.popularity.body);
  if (!body) return;
  setBoardStatus('popularity', 'loading');
  try {
    const result = await getPopularityBoard(HOTLIST_SIZE, force);
    if (!body.isConnected) return;
    if (!result || !result.list.length) throw new Error('empty');
    body.innerHTML = result.list.map((s, i) => popularityRowHTML(s, i)).join('');
    body.dataset.loaded = '1';
    setBoardSource('popularity', result.source);
    setBoardStatus('popularity', 'ok', Date.now());
  } catch (e) {
    if (!body.isConnected) return;
    if (!(force && body.dataset.loaded === '1')) body.innerHTML = boardEmptyHTML('popularity');
    setBoardStatus('popularity', 'error');
  }
}

/* 涨停板：东财涨停池按连板/封单排序，失败降级同花顺；数据日期与来源随结果返回 */
async function loadLimitUpBoard(force = false) {
  const body = $(BOARD_UI.limit.body);
  if (!body) return;
  setBoardStatus('limit', 'loading');
  try {
    const result = await getLimitUpBoard(HOTLIST_SIZE, force);
    if (!body.isConnected) return;
    if (!result || !result.list.length) throw new Error('empty');
    body.innerHTML = result.list.map((s, i) => boardRowHTML(s, i, 'limitup')).join('');
    body.dataset.loaded = '1';
    setBoardSource('limit', result.source || '东方财富涨停池');
    setBoardStatus('limit', 'ok', Date.now());
    const timeEl = $(BOARD_UI.limit.time);
    if (timeEl && result.date) {
      const d = String(result.date);
      timeEl.title = `涨停池数据日期 ${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    }
  } catch (e) {
    if (!body.isConnected) return;
    if (!(force && body.dataset.loaded === '1')) body.innerHTML = boardEmptyHTML('limit');
    setBoardStatus('limit', 'error');
  }
}

/* 手动刷新单张榜单：绕过该榜单缓存，不影响其他榜单 */
async function refreshHomeBoard(kind) {
  if (!BOARD_UI[kind] || BOARD_LOADING[kind]) return;
  BOARD_LOADING[kind] = true;
  try {
    if (kind === 'hot' || kind === 'inflow') await loadRankBoard(kind, true);
    else if (kind === 'popularity') await loadPopularityBoard(true);
    else if (kind === 'limit') await loadLimitUpBoard(true);
    else if (kind === 'etf') await loadEtfBoard(true);
    else if (kind === 'crypto') await loadCryptoBoard(true);
    else if (kind === 'commodity') await loadCommodityBoard(true);
  } finally {
    BOARD_LOADING[kind] = false;
  }
}

/* 行业 ETF 榜单：单行沿用 boardRowHTML，指标列为规模（复用 kind='etf' 路由直达） */
function etfRowHTML(stock, index) {
  const chgCls = pctClass(stock.changePct);
  const cap = num(stock.marketCap);
  const capText = Number.isFinite(cap) ? (cap >= 1e8 ? (cap / 1e8).toFixed(1) + '亿' : (cap / 1e4).toFixed(0) + '万') : '—';
  return `
    <button type="button" class="board-row" ${stockDataset(stock)}>
      <span class="br-rank ${index < 3 ? 'top' : ''}">${index + 1}</span>
      <span class="br-name">
        <b>${esc(stock.name)}</b>
        <small>${esc(stock.code)} · ETF</small>
      </span>
      <span class="br-quote">
        <b>${fmtPrice(stock.price, stock.price < 10 ? 3 : 2)}</b>
        <small class="${chgCls}">${fmtPct(stock.changePct)}</small>
      </span>
      <span class="br-metric">${esc(capText)}</span>
    </button>`;
}

async function loadEtfBoard(force = false) {
  const body = $(BOARD_UI.etf.body);
  if (!body) return;
  setBoardStatus('etf', 'loading');
  try {
    const rows = await getEtfIndustryBoard(ETF_BOARD_SIZE, force);
    if (!body.isConnected) return; /* 已离开首页 */
    if (!rows.length) throw new Error('empty');
    body.innerHTML = rows.map((s, i) => etfRowHTML(s, i)).join('');
    body.dataset.loaded = '1';
    setBoardSource('etf', recallBoardSource('etf', 'amount'));
    setBoardStatus('etf', 'ok', Date.now());
  } catch (e) {
    if (!body.isConnected) return;
    if (!(force && body.dataset.loaded === '1')) body.innerHTML = boardEmptyHTML('etf');
    setBoardStatus('etf', 'error');
  }
}

/* 加密热门榜：按 24h 成交额排名（Binance，已排除稳定币与杠杆币），点击直达 #/coin/{SYMBOL} */
function cryptoRowHTML(stock, index) {
  const chgCls = pctClass(stock.changePct);
  return `
    <button type="button" class="board-row" ${stockDataset(stock)}>
      <span class="br-rank ${index < 3 ? 'top' : ''}">${index + 1}</span>
      <span class="br-name">
        <b>${esc(stock.name)}</b>
        <small>${esc(stock.code)} · 加密</small>
      </span>
      <span class="br-quote">
        <b>${fmtCryptoPrice(stock.price)}</b>
        <small class="${chgCls}">${fmtPct(stock.changePct)}</small>
      </span>
      <span class="br-metric">${esc(fmtUsdCompact(stock.amount))}</span>
    </button>`;
}

async function loadCryptoBoard(force = false) {
  const body = $(BOARD_UI.crypto.body);
  if (!body) return;
  setBoardStatus('crypto', 'loading');
  try {
    const rows = await getCryptoBoard(CRYPTO_BOARD_SIZE, force);
    if (!body.isConnected) return;
    if (!rows.length) throw new Error('empty');
    body.innerHTML = rows.map((s, i) => cryptoRowHTML(s, i)).join('');
    body.dataset.loaded = '1';
    setBoardSource('crypto', 'Binance');
    setBoardStatus('crypto', 'ok', Date.now());
  } catch (e) {
    if (!body.isConnected) return;
    if (!(force && body.dataset.loaded === '1')) body.innerHTML = boardEmptyHTML('crypto');
    setBoardStatus('crypto', 'error');
  }
}

async function loadCryptoHotQuotes() {
  await Promise.all(
    CRYPTO_HOT.map(async (symbol) => {
      try {
        const q = await getCryptoQuote(normalizeCoinStock({ symbol }));
        $$(`[data-cchg="${symbol}"]`).forEach((el) => {
          el.textContent = fmtPct(q.changePct);
          el.classList.remove('up', 'down', 'flat');
          el.classList.add(pctClass(q.changePct));
        });
      } catch (e) {
        /* 单个币种失败不影响其他热词 */
      }
    })
  );
}

/* FR-6.2：自选股行情速览，批量接口一次拉取；加密自选单独走 Binance */
/* 把一条行情写入看板卡片：价格 + 涨跌额 + 涨跌幅（涨跌额随市场口径选择格式化） */
function paintWatchQuote(el, price, change, changePct, crypto) {
  const cls = pctClass(changePct);
  const priceText = crypto ? fmtCryptoPrice(price) : fmtPrice(price, price < 10 ? 3 : 2);
  el.innerHTML = `<b class="${cls}">${priceText}</b><span class="watch-tile-delta ${cls}">${fmtPct(changePct)} · ${fmtSigned(change)}</span>`;
}

async function loadWatchQuotes() {
  const list = watchlistGet();
  if (!list.length) return;
  const stocks = list.filter((s) => s.market !== 'CRYPTO');
  const coins = list.filter((s) => s.market === 'CRYPTO');
  if (stocks.length) {
    const keys = stocks.map((s) => s.quoteKey).filter(Boolean);
    try {
      const map = await getQuoteBatch(keys);
      stocks.forEach((s) => {
        const q = map.get(s.quoteKey);
        if (!q) return;
        $$(`[data-wq="${s.quoteKey}"]`).forEach((el) => {
          paintWatchQuote(el, q.price, q.change, q.changePct, false);
        });
      });
    } catch (e) {
      /* FR-6.5：失败显示占位，不阻塞其他标的 */
      keys.forEach((key) => {
        $$(`[data-wq="${key}"]`).forEach((el) => {
          el.innerHTML = '<b class="flat">—</b><span class="watch-tile-delta flat">行情暂不可用</span>';
        });
      });
    }
  }
  coins.forEach(async (s) => {
    try {
      const q = await getCryptoQuote(s);
      $$(`[data-wq="${s.quoteKey}"]`).forEach((el) => {
        paintWatchQuote(el, q.price, q.change, q.changePct, true);
      });
    } catch (e) {
      $$(`[data-wq="${s.quoteKey}"]`).forEach((el) => {
        el.innerHTML = '<b class="flat">—</b><span class="watch-tile-delta flat">行情暂不可用</span>';
      });
    }
  });
}

/* 热门股行情：复用批量接口一次拉取（与自选股一致），并回填内存缓存保持 getQuote 口径一致 */
async function loadHotQuotes() {
  const keys = HOT_STOCKS.map((s) => s.quoteKey).filter(Boolean);
  if (!keys.length) return;
  try {
    const map = await getQuoteBatch(keys);
    keys.forEach((key) => {
      const q = map.get(key);
      if (!q) return;
      memCache.set('quote:' + key, { t: Date.now(), d: q });
      $$(`[data-chg="${key}"]`).forEach((el) => {
        el.textContent = fmtPct(q.changePct);
        el.classList.remove('up', 'down', 'flat');
        el.classList.add(pctClass(q.changePct));
      });
    });
  } catch (e) {
    /* 首页热门行情失败不影响主流程 */
  }
}

function suggestionHTML(items) {
  if (!items.length) {
    return `<div class="sug-empty">没有匹配结果。试试股票代码、币种或商品，如 <span class="mono">600519</span> / <span class="mono">00700</span> / <span class="mono">NVDA</span> / <span class="mono">BTC</span> / <span class="mono">黄金</span></div>`;
  }
  return (
    items
      .map(
        (item, i) => `
    <button type="button" class="sug-item" role="option" data-sug-index="${i}" ${stockDataset(item)}>
      <span class="badge ${marketBadgeClass(item.market)}">${marketLabel(item.market)}</span>
      <span class="sug-name">${esc(item.name)}</span>
      <span class="sug-code">${esc(item.code)}</span>
      <span class="sug-pinyin">${esc(item.pinyin || '')}</span>
    </button>`
      )
      .join('') +
    `<div class="sug-hint"><span>↑ ↓ 选择 · Enter 打开</span><span>联想 腾讯财经 · 行情 腾讯 / 东财 / 新浪 · 加密 Binance</span></div>`
  );
}

function renderSuggestions(items, query) {
  const box = $('#suggestions');
  if (!box) return;
  if (!query) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = suggestionHTML(items || []);
}

function closeSuggestions() {
  const box = $('#suggestions');
  if (box) box.innerHTML = '';
}
