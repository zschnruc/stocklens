/* ============================================================
   Profile layer — 品种简介（业务模式 / 主要产品）
   个股：复用 F10 公司资料请求，零新增网络调用
   ETF / 加密 / 商品：内置轻量资料 + 已有元数据，离线可用
   ============================================================ */
'use strict';

/* 大宗商品通用资料：仅覆盖本工具支持的 6 个连续合约品种 */
const PROFILE_COMMODITIES = {
  gold: {
    intro: '黄金是兼具金融与商品属性的贵金属，国际报价以美元/盎司计。本页展示 COMEX 黄金连续合约，与伦敦现货存在基差。',
    model: '价格主要受实际利率、美元强弱、央行购金与避险需求影响；期货为保证金交易，需关注展期成本与杠杆风险。',
    products: '珠宝首饰、央行与私人储备、电子工业用金；常见投资载体包括金条金币、黄金 ETF 与黄金期货。',
  },
  silver: {
    intro: '白银兼具贵金属与工业金属属性，价格波动通常大于黄金。本页展示 COMEX 白银连续合约。',
    model: '同时受贵金属避险情绪与工业需求驱动，实际利率和金银比是常用观察角度；期货含杠杆与展期成本。',
    products: '光伏银浆、电子电气触点、珠宝银器与摄影材料；投资载体包括银条、白银 ETF 与白银期货。',
  },
  wti: {
    intro: 'WTI 是北美轻质低硫原油的基准油价，以美元/桶计价，本页对应 NYMEX WTI 连续合约。',
    model: '价格由 OPEC+ 产量、美国页岩油供给、全球需求与商业库存共同决定，对地缘事件和美元走势较敏感。',
    products: '原油经炼制产出汽油、柴油、航空煤油、石脑油与沥青等；其本身也是全球最重要的能源定价商品之一。',
  },
  brent: {
    intro: '布伦特原油是全球流动性最强的原油基准之一，本页对应 ICE 布伦特连续合约，报价单位为美元/桶。',
    model: '供需、库存与海运地缘风险是主要驱动；与 WTI 的价差反映区域供需与运输条件差异。',
    products: '作为国际原油贸易的定价基准，衍生出远期、期货、期权及大量炼化产品定价挂钩合约。',
  },
  copper: {
    intro: '铜是重要的工业金属，具有良好的导电导热性，需求与全球制造业景气高度相关。本页为 COMEX 铜连续合约，按美元/磅报价。',
    model: '上游矿山供给、冶炼产能与下游电力、建筑、家电、新能源需求共同定价；库存与贸易政策会放大短期波动。',
    products: '电线电缆、变压器与电机绕组、建筑管道、汽车零部件及新能源电站与电动车用铜。',
  },
  gas: {
    intro: '美国天然气以亨利港价格为代表基准，本页展示 NYMEX 天然气连续合约，单位为美元/百万英热。',
    model: '价格受天气、发电与供暖需求、页岩气产量及库存水平主导，季节性与短期波动都很明显。',
    products: '主要用于发电、居民与商业供暖、工业燃料及化肥等化工原料，液化后可出口。',
  },
};

/* 加密资产通用资料：仅列常见主流币，其余按链/名称生成通用说明 */
const PROFILE_CRYPTOS = {
  BTC: {
    intro: '比特币是首个去中心化数字资产，依托工作量证明与固定总量 2100 万枚的规则运行，通常被视为加密市场的基准资产。',
    model: '通过全球节点与矿工维护账本，安全性来自算力和经济激励；价格为 7×24 小时全球买卖盘形成，无现金流与分红。',
    products: '原生资产 BTC 用于链上转账、价值储存与结算；衍生品包括现货 ETF、期货、期权及各类托管产品。',
  },
  ETH: {
    intro: '以太坊是支持智能合约的开放区块链平台，ETH 是其原生资产，也是生态内支付手续费与参与质押的核心资产。',
    model: '采用权益证明，验证者通过质押 ETH 出块并获得奖励；生态由 DeFi、NFT 与 Layer2 应用构成，网络活动决定手续费需求。',
    products: 'ETH 用于 gas 费、质押与治理；衍生出稳定币、借贷、交易、NFT 与各类代币化应用。',
  },
  SOL: {
    intro: 'Solana 是高性能公链，主打高吞吐与低手续费，SOL 为其原生资产。',
    model: '采用权益证明与历史证明机制，验证者质押 SOL 参与出块；生态以高频交易、支付与消费级应用为主。',
    products: 'SOL 用于手续费、质押与治理；生态覆盖 DEX、NFT 市场、支付与链上游戏。',
  },
  BNB: {
    intro: 'BNB 最初由币安发行，现为 BNB Chain 生态的原生资产，用于支付链上费用与参与生态治理。',
    model: '依托权益证明授权验证机制运行，BNB 承担 gas 费、质押与生态激励职能，价值与链上活跃度相关。',
    products: 'BNB 用于 BSC 链手续费、链上治理、生态项目消耗与销毁机制。',
  },
  XRP: {
    intro: 'XRP 是 Ripple 生态的原生资产，定位为跨境支付与结算的桥接货币。',
    model: '基于共识机制运行，不依赖传统挖矿；需求主要来自支付机构对流动性和结算效率的采用，同时受监管进展影响。',
    products: 'XRP 用于跨境汇款流动性、支付桥接与生态内结算。',
  },
  DOGE: {
    intro: '狗狗币是社区驱动的 meme 币，采用工作量证明机制，最初以轻松的社区文化和小额打赏场景流行。',
    model: '价格高度依赖社区热度与社交媒体情绪，链上确认快、手续费低，缺乏明确现金流支撑。',
    products: 'DOGE 主要用于小额支付、打赏与社区活动，衍生出各类周边与支付接入。',
  },
  ADA: {
    intro: '艾达币是 Cardano 公链的原生资产，采用同行评审与渐进式升级的研究驱动路线。',
    model: '基于权益证明，ADA 可用于质押与治理；生态发展依赖协议升级节奏与应用落地。',
    products: 'ADA 用于链上手续费、质押、投票治理及生态 DApp 的价值载体。',
  },
  TRX: {
    intro: '波场（TRON）是主打内容分发与高频转账的公链，TRX 为其原生资产。',
    model: '采用权益证明机制，TRX 用于带宽与能量资源、质押投票；链上稳定币转账活跃度较高。',
    products: 'TRX 用于网络资源消耗、治理投票，并支撑 TRC20 稳定币与链上应用。',
  },
  AVAX: {
    intro: 'Avalanche 是支持自定义子网的公链，AVAX 为其原生资产，用于费用、质押与安全验证。',
    model: '采用权益证明与子网架构，验证者需质押 AVAX；生态覆盖 DeFi、NFT 与机构级应用链。',
    products: 'AVAX 用于 gas 费、质押、治理及创建子网的押金。',
  },
  LINK: {
    intro: 'Chainlink 是去中心化预言机网络，LINK 是其原生资产，用于向智能合约提供链外数据与服务。',
    model: '节点运营商质押 LINK 提供价格、随机数与跨链消息等服务，需求与 DeFi 等链上应用规模相关。',
    products: 'LINK 用于节点质押、服务费支付，服务涵盖价格喂价、VRF、自动化与跨链通信。',
  },
};

function profileClean(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
}

function profileClip(v, max) {
  const s = profileClean(v);
  return s.length > max ? s.slice(0, max).trimEnd() + '…' : s;
}

function profileFact(label, value) {
  const v = profileClean(value);
  return v ? { label, value: v } : null;
}

/* 纯函数：按市场与上下文生成简介对象，不触碰 DOM、不发请求 */
function buildProfile(stock, ctx = {}) {
  const s = stock || {};
  const name = profileClean(s.name || s.code) || '该品种';
  const code = profileClean(s.code);
  const quote = ctx.quote || {};
  const market = s.market || (s.kind === 'commodity' ? 'COMMODITY' : s.kind === 'etf' ? 'A' : '');

  if (market === 'COMMODITY' || s.kind === 'commodity') {
    const def = typeof commodityByKey === 'function' ? commodityByKey(code) : null;
    const info = PROFILE_COMMODITIES[s.code] || PROFILE_COMMODITIES[(def && def.key) || ''];
    if (!info) {
      return {
        kindLabel: '大宗商品', title: name, intro: `${name} 为境外期货连续合约品种。`,
        model: '本页仅提供公开行情与技术研判，商品供需与宏观数据暂未接入。',
        products: '具体合约标的与交割规则以交易所公告为准。',
        source: '通用说明', note: '未收录该品种的专属资料。', facts: [],
      };
    }
    return {
      kindLabel: '大宗商品 · ' + profileClean((def && def.group) || '期货'),
      title: name,
      intro: info.intro,
      model: info.model,
      products: info.products,
      facts: [
        profileFact('报价单位', (def && def.unit) || quote.unit),
        profileFact('合约口径', (def && def.contract) || quote.contract),
      ].filter(Boolean),
      source: '内置品种资料',
      note: '连续合约非现货，报价与现货存在基差。',
    };
  }

  if (s.kind === 'etf' || market === 'ETF') {
    const f = ctx.fundamentals || {};
    const theme = profileClean(f.theme) || '特定指数或行业主题';
    const mapped = profileClean(f.mapped && f.mapped.name);
    return {
      kindLabel: '交易型开放式指数基金',
      title: name,
      intro: `${name}（${code}）是场内交易的开放式基金，主要跟踪「${theme}」相关指数或主题，通过持有一篮子证券反映目标市场表现。`,
      model:
        '基金按指数成分与权重配置资产，追求跟踪目标指数而非主动选股；投资者可在二级市场像股票一样买卖，也可按基金合同约定申赎。成本主要包括管理费、托管费、跟踪误差与买卖价差。',
      products: `主要产品为跟踪「${theme}」的基金份额，底层持仓为相关上市公司证券${mapped ? `，行业归属为「${mapped}」` : ''}；具体成分以基金定期报告为准。`,
      facts: [
        profileFact('基金类型', '场内 ETF'),
        profileFact('跟踪主题', theme),
        profileFact('报价货币', quote.currency || (s.market === 'A' ? '人民币' : '')),
      ].filter(Boolean),
      source: '基金名称主题识别 + 公开规则',
      note: '主题由名称关键词推断，实际跟踪标的以基金合同与定期报告为准。',
    };
  }

  if (s.kind === 'coin' || market === 'CRYPTO') {
    const symbol = String(code || '').toUpperCase();
    const info = PROFILE_CRYPTOS[symbol];
    const cn = typeof CRYPTO_NAMES !== 'undefined' ? CRYPTO_NAMES[symbol] : '';
    const chain = typeof CRYPTO_CHAINS !== 'undefined' ? CRYPTO_CHAINS[symbol] : '';
    const meta = ctx.meta || {};
    const rank = Number(meta.rank);
    const label = cn || profileClean(meta.name) || symbol;
    if (info) {
      return {
        kindLabel: '加密资产',
        title: `${label} · ${symbol}`,
        intro: info.intro,
        model: info.model,
        products: info.products,
        facts: [
          Number.isFinite(rank) && rank > 0 ? profileFact('成交额排名', '#' + rank) : null,
          profileFact('所属生态', chain),
          profileFact('计价与时段', 'USD · 7×24 小时'),
        ].filter(Boolean),
        source: '内置币种资料 + Binance 成交数据',
        note: '加密资产波动大，境内虚拟货币相关业务活动属于非法金融活动。',
      };
    }
    return {
      kindLabel: '加密资产',
      title: `${label} · ${symbol}`,
      intro: `${label} 是一种依托公开区块链网络运行的加密资产，价格由全球 7×24 小时买卖盘形成。`,
      model:
        chain
          ? `属于 ${chain} 生态资产，链上转账与智能合约活动决定其使用场景；供应机制、社区共识与市场情绪共同影响价格。`
          : '供应机制、社区共识与市场情绪共同影响价格；本工具未提供该币种的链上基本面数据。',
      products: '通常用于生态内支付、手续费、质押或治理，具体用途以项目官方文档为准。',
      facts: [Number.isFinite(rank) && rank > 0 ? profileFact('成交额排名', '#' + rank) : null].filter(Boolean),
      source: '通用说明 + Binance 成交数据',
      note: '该币种未收录专属资料，以上为通用描述，不构成项目背书。',
    };
  }

  /* 个股：优先使用 F10 原生字段，缺失时给出有信息量的降级说明 */
  const p = ctx.profile || {};
  const intro = profileClean(p.orgProfile);
  const model = profileClean(p.mainBusiness);
  const scope = profileClean(p.businessScope);
  if (!intro && !model && !scope) {
    const industry = profileClean(p.industryName);
    return {
      kindLabel: market ? market + ' 股' : '上市公司',
      title: name + (code ? ` · ${code}` : ''),
      intro: industry
        ? `${name} 属于「${industry}」行业，本页汇总其行情、研报、财务与新闻等公开信息。`
        : `${name} 的公开公司资料接口暂未返回简介，本页汇总其行情、研报、财务与新闻等公开信息。`,
      model: '公司资料接口本次未返回主营业务说明，可结合「个股研报」与「财务与成长」章节了解业务与盈利结构。',
      products: '接口未返回经营范围，请以上市公司公告与定期报告为准。',
      facts: [profileFact('行业', industry)].filter(Boolean),
      source: '东方财富 F10（字段缺失）',
      note: '接口字段可能临时缺失，刷新后可重试。',
    };
  }
  return {
    kindLabel: market ? market + ' 股' : '上市公司',
    title: name + (code ? ` · ${code}` : ''),
    intro: intro || model,
    model: model || 'F10 未提供独立的主营业务描述，以下为工商登记经营范围。',
    products: scope || model || 'F10 未提供经营范围字段。',
    facts: [
      profileFact('公司全称', p.companyName),
      profileFact('所属行业', p.industryName),
      profileFact('上市日期', p.listingDate ? String(p.listingDate).slice(0, 10) : ''),
      profileFact('公司网站', p.website),
    ].filter(Boolean),
    source: '东方财富 F10 · 公司资料',
    note: '公司自述与工商经营范围可能未及时更新，仅作快速了解。',
  };
}

/* 纯函数：简介卡 HTML；所有文本均转义 */
function renderProfileCard(p) {
  if (!p) return '';
  const facts = (p.facts || [])
    .map((f) => `<span class="profile-fact"><em>${esc(f.label)}</em>${esc(f.value)}</span>`)
    .join('');
  return `<section class="card profile-card" id="profileSlot" aria-label="品种简介">
    <div class="profile-head">
      <div>
        <div class="profile-kicker">品种简介 · ${esc(p.kindLabel)}</div>
        <h2>${esc(p.title)}</h2>
      </div>
      <span class="profile-tag">${ico('info', 'sm')}快速了解</span>
    </div>
    <p class="profile-intro">${esc(p.intro)}</p>
    <div class="profile-grid">
      <article class="profile-item">
        <h3>业务模式 / 运作方式</h3>
        <p>${esc(p.model)}</p>
      </article>
      <article class="profile-item">
        <h3>主要产品 / 服务</h3>
        <p>${esc(p.products)}</p>
      </article>
    </div>
    ${facts ? `<div class="profile-facts">${facts}</div>` : ''}
    <div class="profile-source">资料来源：${esc(p.source)} · ${esc(p.note)}</div>
  </section>`;
}

/* 挂载：四类详情页共用 #stockMeta 锚点，卡片插在头部指标下方 */
function mountProfile(stock, ctx = {}) {
  const anchor = $('#stockMeta');
  if (!anchor || !stock) return;
  const old = $('#profileSlot');
  if (old) old.remove();
  anchor.insertAdjacentHTML('afterend', renderProfileCard(buildProfile(stock, ctx)));
}
