/* ============================================================
   Strategy Playbook renderer — 融合策略速查手册
   四层分工（道氏 / 威科夫 / SMC / Al Brooks）在三个品种上的落地：
   gold=亚盘黄金、futures=国内商品期货、stock=A 股股票。
   内容整理自用户笔记《策略.txt》，gold/futures 为原手册口径；
   stock 为同一四层框架在 A 股语境下的推演，界面明确标注，非原始规则。
   本模块只做结构化呈现与清单交互，不产生任何交易信号或投资建议。
   ============================================================ */
'use strict';

const STRATEGY_CHECKS_KEY = 'strategyChecks_v1';
const STRATEGY_VARIANT_KEY = 'strategyVariant_v1';

/* 三品种的时段框架。gold/futures 摘自原手册；stock 为框架推演。 */
const STRATEGY_VARIANTS = {
  gold: {
    label: '亚盘黄金',
    badge: 'b-blue',
    note: 'XAUUSD / 上海金 · 亚盘为积累与观察窗口',
    derived: false,
    windows: [
      { time: '07:00–12:00', role: '亚盘积累／观察', desc: '标记亚盘高低点，等待欧盘前的测试；不追单', tone: 'blue' },
      { time: '12:00–15:00', role: '亚盘尾段／欧盘前过渡', desc: '观察亚盘极值是否被「测试但无法延续」', tone: 'gray' },
      { time: '15:00 之后', role: '欧盘接管 · 验证窗口', desc: '亚盘 SMC setup 的验证窗口；若区间被反向突破，亚盘偏向失效', tone: 'amber' },
    ],
    rangeLabel: '亚盘区间（07:00–12:00 高低点）',
    confirm: '亚盘低点被扫后，欧盘开盘前（15:00 前）收回：15min 收盘价回区间、实体 ≥ 50% 在区间内',
    target: '第一目标亚盘区间对侧（减仓 50%/60%），第二目标前日高点／等高点；跟踪用 15min 结构或 ATR(14,15min)×2',
    stop: '扫荡极值之外；若距入场 < 0.5R 则放弃',
    model: '模型 A · 黄金「防御性积累」',
    modelTone: 'b-blue',
    modelSteps: [
      '标记亚盘区间：07:00–12:00 高低点；宽度小于 ATR(14,D1)×0.3 视为窄区间，倾向等待欧盘。',
      '等待单侧扫荡：扫掉亚盘低点后，15min 收盘价在 15:00 前收回区间内且实体 ≥ 50% 在区间内；持续在下方＝真突破，放弃多头。',
      '低周期结构确认：15min／5min 等 CHoCH 或 BOS，最好伴随收盘回区间、实体饱满的看涨 K 线。',
      '阿布触发：Failed Breakout 底部做多或 H2；Stop Entry 在信号 K 高点上方的跳动单位；止损放扫荡极值之外；距入场 < 0.5R 放弃。',
      '目标与隔夜约束：第一目标区间对侧减仓 50%/60%，第二目标前日高点／等高点；突破后剩余仓位跟踪止损，欧盘开盘至少在第一目标减仓。',
    ],
  },
  futures: {
    label: '国内商品期货',
    badge: 'b-amber',
    note: '以黑色系为例 · 夜盘积累 / 日盘开盘操纵',
    derived: false,
    windows: [
      { time: '夜盘 21:00–23:00', role: '积累', desc: '形成区间，记录夜盘高／低点，作为流动性池', tone: 'blue' },
      { time: '08:55–09:00', role: '集合竞价 · 消化隔夜信息', desc: '观察开盘价相对夜盘区间的位置', tone: 'gray' },
      { time: '09:00–09:30', role: '操纵', desc: '假突破夜盘区间，等待 5–15 分钟内的收回确认', tone: 'amber' },
      { time: '09:30–15:00', role: '派发', desc: '真方向运行，回踩 FVG／OB 入场，目标区间宽度 2–3 倍', tone: 'green' },
    ],
    rangeLabel: '夜盘区间（21:00–23:00 高低点＝亚洲区间）',
    confirm: '日盘开盘假突破后 5–15 分钟内收回：5min 收盘价回夜盘区间、成交量较前 5 根均值萎缩',
    target: '第一目标 1 倍区间宽度（减仓 50%/60%），第二目标 2–3 倍宽度；跟踪用 15min 结构或 ATR(14,15min)×2',
    stop: 'max(假突破极值、开盘首根 5min K 极值) + 1–2 tick；跳空越过且无收回则当日模型失效',
    model: '模型 B · 国内期货「PO3 / 操纵」',
    modelTone: 'b-amber',
    modelSteps: [
      '记录夜盘区间：夜盘高／低点＝当日亚洲区间＝积累区；夜盘收盘在区间内的位置仅作弱先验，不作入场依据。',
      '观察日盘开盘的操纵：09:00 后突破夜盘一侧不追；等 5–15 分钟看是否反转收回——5min 收盘价回区间且成交量较前 5 根均值萎缩。',
      '确认真方向：上破夜盘高后回落区间内→偏空；下破夜盘低后收回→偏多；叠加阿布信号 K 线质量。',
      '回踩入场：等价格回踩区间内 FVG／OB，用 Stop 或 Limit Entry；止损＝max(假突破极值、开盘首根 5min K 极值)+1–2 tick。',
      '威科夫叠加验证：若假突破同时构成 Spring／Upthrust，随后放量 > 1.5 倍且持仓增加，置信度显著提升；「弹簧→SOS→低量回踩 LPS」为标准结构。',
    ],
  },
  stock: {
    label: 'A 股股票',
    badge: 'b-ok',
    note: '框架推演 · 非原始笔记规则，仅作方法论映射',
    derived: true,
    windows: [
      { time: '09:15–09:25', role: '集合竞价 · 隔夜信息消化', desc: '观察竞价价相对前日区间的位置；不据此入场', tone: 'gray' },
      { time: '09:30–10:00', role: '开盘操纵／方向试探', desc: '前日高低点被假突破后，看 5–15min 是否收回；T+1 下尤其避免追高', tone: 'amber' },
      { time: '10:00–11:30 / 13:00–14:30', role: '趋势派发／主运行段', desc: '真方向运行，回踩 FVG／OB 或前日区间边界入场', tone: 'green' },
      { time: '14:30–15:00', role: '尾盘 · 次日持仓决策', desc: 'T+1 约束下决定是否留仓过夜，控制隔夜跳空风险', tone: 'blue' },
    ],
    rangeLabel: '前日区间（前日高低点＝流动性池，可叠加箱体／密集成交区）',
    confirm: '开盘假突破前日区间后 5–15min 收回：5min 收盘价回区间内、量能较开盘首根回落（映射原「成交量萎缩」口径）',
    target: '第一目标前日区间对侧或 1 倍区间宽度（减仓 50%/60%），第二目标 2–3 倍宽度；跟踪用 15min 结构或 ATR(14,15min)×2',
    stop: 'max(假突破极值、开盘首根 5min K 极值) + 1–2 tick；受涨跌停与 T+1 约束，止损可能无法即时成交，需按可成交价重算 R',
    model: '映射模型 · A 股「开盘操纵 / 真方向」',
    modelTone: 'b-ok',
    modelSteps: [
      '道氏骨架（日线）：先判 HH/HL 或 LH/LL；日线在区间中部则降仓或当日不做——这一步与品种无关，原样沿用。',
      '威科夫阶段：标注吸筹／派发／趋势中继；A 股的 Spring／Upthrust 常以「假破前日高低点 + 快速收回」呈现，需放量 SOS 确认。',
      'SMC 位置：前日高低点、箱体上下沿、密集成交区作为流动性池与 OB／FVG；亚盘的「积累区」在 A 股映射为「前日区间／开盘半小时区间」。',
      '触发层：Failed Breakout／Breakout Pullback／H2-L2 同样适用；止损按 A 股可成交价与涨跌停约束重算，距入场 < 0.5R 放弃。',
      'T+1 与隔夜约束：当日买入不可当日卖出，须把「能否当日止损」纳入可否交易的前置判断；尾盘做次日持仓决策。',
    ],
  },
};

/* 下单清单：13 项（盘前 4 + 下单 9），结构与原手册一致 */
const STRATEGY_CHECK_ITEMS = [
  { id: 'p1', group: '盘前', tone: 'b-blue', text: '日线道氏方向是否明确？不明确 → 不做。' },
  { id: 'p2', group: '盘前', tone: 'b-blue', text: '威科夫阶段是否支持「积累后向上」或「派发后向下」？不支持 → 降仓或放弃。' },
  { id: 'p3', group: '盘前', tone: 'b-blue', text: '积累区间宽度 ≥ ATR(14,D1)×0.3？不足 → 盈亏比不达标，放弃。' },
  { id: 'p4', group: '盘前', tone: 'b-blue', text: '今日是否有重大数据／隔夜外盘映射？黄金看美国数据预期，期货看隔夜外盘，A 股看政策与外围。' },
  { id: 'c1', group: '下单', tone: 'b-blue', text: '日线／60 分钟是 HH/HL 还是 LH/LL？方向是否允许当前交易？' },
  { id: 'c2', group: '下单', tone: 'b-blue', text: '当前处于吸筹／派发／趋势中继哪个阶段？是否有 Spring／Upthrust 或 SOS／SOW 证据？若涉及放量：成交量较前 5 根 5min K 均值 > 1.5 倍且持仓量增加？' },
  { id: 'c3', group: '下单', tone: 'b-blue', text: '积累区间（亚盘／夜盘／前日）高低点在哪里？FVG／OB 是否在区间内部或边缘？' },
  { id: 'c4', group: '下单', tone: 'b-amber', text: '是否已出现对区间一侧的扫荡／假突破并在规定时间内收回？黄金：15min 收盘回区间且实体 ≥ 50%；期货/股票：5min 收盘回区间且量能萎缩。' },
  { id: 'c5', group: '下单', tone: 'b-amber', text: '这是 Failed Breakout、Breakout Pullback 还是 H2／L2？信号 K 质量是否合格（实体/振幅 ≥ 0.35，收盘位置 ≥ 30% 振幅）？' },
  { id: 'c6', group: '下单', tone: 'b-ok', text: 'Stop Entry 的具体价格是多少？Limit Entry 挂在哪个 FVG／OB？' },
  { id: 'c7', group: '下单', tone: 'b-warn', text: '止损设置是否合规？黄金：扫荡极值之外且距入场 ≥ 0.5R；期货：max(假突破极值、首根 5min K 极值)+1–2 tick；A 股：按可成交价与 T+1 重算。' },
  { id: 'c8', group: '下单', tone: 'b-ok', text: '第一目标（区间对侧／1 倍宽度，减仓 50–60%）、第二目标（前日极值／2–3 倍宽度，ATR×2 跟踪）？扣除点差后是否仍有 ≥1R？' },
  { id: 'c9', group: '下单', tone: 'b-warn', text: '失效条件是什么？Early Exit 触发条件：黄金欧盘连续 3 根 15min 收阴或连续 2 根跌破中轴？' },
];

/* 模块内状态：品种 + 清单勾选。所有 JS 在同一作用域，事件处理函数可直接访问。 */
const STRATEGY = {
  variant: 'gold',
  checks: {},
};

function strategyLoadState() {
  const v = store.get(STRATEGY_VARIANT_KEY, 'gold');
  STRATEGY.variant = STRATEGY_VARIANTS[v] ? v : 'gold';
  const saved = store.get(STRATEGY_CHECKS_KEY, null);
  STRATEGY.checks = saved && typeof saved === 'object' ? saved : {};
}

function strategyVariantHTML() {
  const tabs = Object.keys(STRATEGY_VARIANTS)
    .map((key) => {
      const v = STRATEGY_VARIANTS[key];
      const active = key === STRATEGY.variant;
      return `<button type="button" class="sg-tab ${active ? 'active' : ''}" data-action="strategy-variant" data-variant="${key}" aria-pressed="${active}">${esc(v.label)}</button>`;
    })
    .join('');
  return `<div class="sg-tabs" role="tablist" aria-label="选择品种">${tabs}</div>`;
}

function strategyTimelineHTML(v) {
  return `<div class="sg-timeline">${v.windows
    .map(
      (w) => `<div class="sg-seg ${w.tone}">
        <span class="sg-tm">${esc(w.time)}</span>
        <span class="sg-role">${esc(w.role)}</span>
        <span class="sg-desc">${esc(w.desc)}</span>
      </div>`
    )
    .join('')}</div>`;
}

function strategyDerivedNoteHTML(v) {
  return v.derived
    ? `<div class="sg-derived">${ico('info', 'sm')}<span>此品种为<strong>框架推演</strong>：把原手册的四层分工映射到 A 股语境，时段、阈值与 T+1 约束为方法论类比，<strong>非用户笔记原始规则，未经回测验证</strong>。</span></div>`
    : '';
}

function strategyModelHTML(v) {
  return `<article class="sg-model card">
    <span class="badge ${v.modelTone}">${esc(v.model)}</span>
    <h3>${esc(v.label)} · 执行步骤</h3>
    <ol class="sg-steps">${v.modelSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  </article>`;
}

function strategyChecklistHTML() {
  const done = STRATEGY_CHECK_ITEMS.filter((it) => STRATEGY.checks[it.id]).length;
  const total = STRATEGY_CHECK_ITEMS.length;
  const items = STRATEGY_CHECK_ITEMS.map((it) => {
    const on = !!STRATEGY.checks[it.id];
    return `<li class="${on ? 'done' : ''}">
      <input type="checkbox" data-strategy-check="${it.id}" ${on ? 'checked' : ''} aria-label="${esc(it.text)}">
      <span class="sg-check-txt"><span class="badge ${it.tone}">${esc(it.group)}</span> ${esc(it.text)}</span>
    </li>`;
  }).join('');
  return `<section class="sg-section" aria-labelledby="sgCheckTitle">
    <div class="sg-sec-head"><div class="section-kicker">下单前 · 逐项核对</div><h3 id="sgCheckTitle">检查清单</h3></div>
    <div class="sg-progress">
      <span class="sg-progress-lab" id="sgProgressLabel">${done} / ${total} 项已确认</span>
      <span class="sg-progress-bar"><span id="sgProgressBar" style="width:${(done / total) * 100}%"></span></span>
      <button type="button" class="sg-reset" data-action="strategy-reset-checks">重置本次检查</button>
    </div>
    <p class="sg-hint">勾选状态保存在本机浏览器；每次交易前点「重置本次检查」重新核对。</p>
    <ul class="sg-checklist" id="sgChecklist">${items}</ul>
  </section>`;
}

function strategyPageHTML() {
  strategyLoadState();
  const v = STRATEGY_VARIANTS[STRATEGY.variant];
  return `
  <div class="sg-page">
    <section class="sg-hero">
      <span class="eyebrow"><i class="dot"></i>融合策略速查 · 四层分工 · 非投资建议</span>
      <h1>在积累中标记，<br><span>在操纵中验证，在派发中执行。</span></h1>
      <p class="lede">道氏决定「做不做」，威科夫决定「做哪一类」，SMC 决定「在哪里等」，Al Brooks 决定「什么时候扣扳机」。本页把同一套四层框架落到亚盘黄金、国内商品期货与 A 股股票三个品种上，供盘前查阅与下单核对。</p>
      <div class="sg-risk">${ico('alert', 'sm')}<span>核心统计（3%–14%、30%、5–15 分钟、2–3 倍、1R）均为笔记原有口径，未经独立回测验证；实盘前请自行确认。</span></div>
    </section>

    ${strategyVariantHTML()}

    <section class="sg-section" aria-labelledby="sgFrameTitle">
      <div class="sg-sec-head"><div class="section-kicker">结论先行</div><h3 id="sgFrameTitle">四层分工：各管一段</h3></div>
      <div class="sg-tldr tldr">
        <div class="motto">标记 → 验证 → 执行</div>
        <p>亚盘／夜盘（或 A 股的前日区间）只负责<strong>积累和标记</strong>，真正的操纵确认发生在<strong>黄金欧盘开盘前后</strong>、<strong>国内期货日盘开盘后的 5–15 分钟</strong>，A 股则映射为<strong>开盘半小时内的假突破与收回</strong>。耐心等待操纵窗口确认，比在积累窗口中提前入场更符合制度特征。</p>
      </div>
      <div class="sg-grid4">
        <div class="sg-layer kpi"><span class="badge b-blue">道氏 · 骨架</span><div class="val">做不做</div><div class="note">日线／60min 高低点序列，方向偏多／偏空／中性；方向不明则不做。</div></div>
        <div class="sg-layer kpi"><span class="badge b-amber">威科夫 · 阶段</span><div class="val">做哪一类</div><div class="note">吸筹／派发／趋势中继；Phase C 的 Spring 与 SMC 扫流动性近义。</div></div>
        <div class="sg-layer kpi"><span class="badge b-ok">SMC · 位置</span><div class="val">在哪里等</div><div class="note">区间高低点、订单块、FVG 作为观察清单，不单独构成入场。</div></div>
        <div class="sg-layer kpi"><span class="badge b-warn">阿布 · 触发</span><div class="val">何时扣扳机</div><div class="note">信号 K 质量、触发价、结构止损、失效条件。</div></div>
      </div>
    </section>

    <section class="sg-section" aria-labelledby="sgTimeTitle">
      <div class="sg-sec-head">
        <div><div class="section-kicker">${esc(v.badge === 'b-blue' ? '黄金 · 亚盘语境' : v.badge === 'b-amber' ? '期货 · 夜盘语境' : 'A 股 · 框架推演')}</div><h3 id="sgTimeTitle">${esc(v.label)} · 时段框架</h3></div>
        <span class="badge ${v.badge}">${esc(v.note)}</span>
      </div>
      ${strategyDerivedNoteHTML(v)}
      ${strategyTimelineHTML(v)}
      <div class="sg-keyline">
        <div><span>积累区</span><b>${esc(v.rangeLabel)}</b></div>
        <div><span>操纵确认</span><b>${esc(v.confirm)}</b></div>
        <div><span>目标口径</span><b>${esc(v.target)}</b></div>
        <div><span>止损</span><b>${esc(v.stop)}</b></div>
      </div>
    </section>

    <section class="sg-section" aria-labelledby="sgModelTitle">
      <div class="sg-sec-head"><div class="section-kicker">核心交易模型</div><h3 id="sgModelTitle">两套模型与映射</h3></div>
      <div class="sg-grid2">
        ${strategyModelHTML(v)}
        <article class="sg-model card">
          <span class="badge b-gray">对照 · 另一品种</span>
          <h3>${STRATEGY.variant === 'futures' ? '黄金亚盘「防御性积累」' : '国内期货「PO3 / 操纵」'}</h3>
          <p class="sg-mini">同一四层框架在不同制度窗口下的差别，主要在<strong>积累区取哪一段高低点</strong>、<strong>操纵后多久内要收回</strong>、以及<strong>目标按几倍区间宽度</strong>计算。</p>
          <ul class="sg-compare">
            <li>积累窗口：${STRATEGY.variant === 'futures' ? '黄金＝亚盘 07:00–12:00' : '期货＝夜盘 21:00–23:00'}</li>
            <li>收回确认：${STRATEGY.variant === 'futures' ? '黄金＝15min 收盘回区间、实体 ≥ 50%' : '期货＝5min 收盘回区间、量能萎缩'}</li>
            <li>止损口径：${STRATEGY.variant === 'futures' ? '黄金＝扫荡极值外，<0.5R 放弃' : '期货＝max(两种极值)+1–2 tick'}</li>
          </ul>
          <p class="sg-hint">切换上方品种标签可查看完整的另一套模型。</p>
        </article>
      </div>
    </section>

    <section class="sg-section" aria-labelledby="sgAbreuTitle">
      <div class="sg-sec-head"><div class="section-kicker">触发层</div><h3 id="sgAbreuTitle">阿布 Setup：只保留三类</h3></div>
      <div class="sg-table-wrap"><table class="sg-table">
        <thead><tr><th>Setup</th><th>适用场景</th><th>触发规则</th></tr></thead>
        <tbody>
          <tr><td><strong>Failed Breakout</strong></td><td>扫区间一侧后收回；日盘／欧盘开盘假突破</td><td>收回后出反向信号 K，信号极值外触发</td></tr>
          <tr><td><strong>Breakout Pullback</strong></td><td>真方向确认后的回踩</td><td>回测区间边界／FVG／OB 失败，顺势触发</td></tr>
          <tr><td><strong>H2 / L2</strong></td><td>趋势明确时的两段回调</td><td>第二段回调后，信号 K 高低点外 Stop Entry</td></tr>
        </tbody>
      </table></div>
      <div class="sg-danger">${ico('alert', 'sm')}<span><strong>信号 K 最低要求</strong>：实体/全振幅 ≥ 0.35，收盘价在触发方向一侧 ≥ 30% 振幅位置。一根长影线十字星在订单块上<strong>不是</strong>合格触发信号——它说明多空都未接管。</span></div>
    </section>

    <section class="sg-section" aria-labelledby="sgRiskTitle">
      <div class="sg-sec-head"><div class="section-kicker">风控</div><h3 id="sgRiskTitle">三条纪律</h3></div>
      <div class="sg-grid3">
        <div class="sg-risk-card card"><span class="badge b-warn">纪律一</span><h4>点差／流动性成本计入</h4><p>黄金亚盘点差易走宽；任何 setup 先扣点差与滑点，扣除后剩余空间不足 1R 则放弃。A 股另计佣金与冲击成本。</p></div>
        <div class="sg-risk-card card"><span class="badge b-warn">纪律二</span><h4>跳空是结构性风险</h4><p>区间可能被开盘直接跳空越过；跳空越过且无收回迹象＝当日模型失效，观望。A 股受涨跌停约束，止损可能无法成交。</p></div>
        <div class="sg-risk-card card"><span class="badge b-warn">纪律三</span><h4>后续时段反向风险提前定价</h4><p>亚盘多头入场后，若欧盘连续 3 根 15min 收阴或连续 2 根跌破区间中轴，即使止损未触发也执行 Early Exit——交易逻辑已失效。</p></div>
      </div>
    </section>

    ${strategyChecklistHTML()}

    <section class="sg-section" aria-labelledby="sgSrcTitle">
      <div class="sg-sec-head"><div class="section-kicker">资料口径</div><h3 id="sgSrcTitle">来源与说明</h3></div>
      <div class="sg-card card">
        <ul>
          <li>黄金、国内期货内容整理自用户笔记《策略.txt》，仅做结构化呈现，未新增或改写规则。</li>
          <li>A 股股票为同一四层框架的推演映射，<strong>非笔记原始内容、未经回测</strong>，仅作方法论参考。</li>
          <li>时段、统计特征与阈值均为笔记原有口径，属非一手来源，未经独立核实；实盘前请按平台时区、合约规则与交易成本校准。</li>
          <li>不同品种交易时段、最小跳动单位、T+1 与涨跌停规则存在差异，本页不逐一展开。</li>
        </ul>
      </div>
    </section>

    <div class="sg-disclaimer">
      <p><strong>免责声明</strong>：本页内容是基于公开信息与个人笔记的研究整理，仅供参考，不构成任何投资建议、理财建议或交易邀约。市场有风险，投资需谨慎。文中所涉时段、阈值、价位与策略均仅供研究参考，不保证准确性或完整性，不代表对任何投资结果的承诺。过往表现不预示未来收益。</p>
    </div>
  </div>`;
}

/* 渲染整页（路由进入时由 50-main.js 调用） */
function renderStrategyPage() {
  setViewHTML(strategyPageHTML());
  document.title = '融合策略速查手册 · 研值 StockLens';
  syncTopbar('strategy');
  scrollTopSmooth();
}

/* 更新清单进度（事件处理后调用） */
function updateStrategyProgress() {
  const done = STRATEGY_CHECK_ITEMS.filter((it) => STRATEGY.checks[it.id]).length;
  const total = STRATEGY_CHECK_ITEMS.length;
  const label = $('#sgProgressLabel');
  const bar = $('#sgProgressBar');
  if (label) label.textContent = `${done} / ${total} 项已确认`;
  if (bar) bar.style.width = `${(done / total) * 100}%`;
}

/* 品种切换：只重绘内容区，保留滚动位置 */
function switchStrategyVariant(key) {
  if (!STRATEGY_VARIANTS[key] || key === STRATEGY.variant) return;
  STRATEGY.variant = key;
  store.set(STRATEGY_VARIANT_KEY, key);
  const page = $('.sg-page');
  if (page) page.outerHTML = strategyPageHTML();
}

/* 清单勾选切换 */
function toggleStrategyCheck(id, checked) {
  if (checked) STRATEGY.checks[id] = true;
  else delete STRATEGY.checks[id];
  store.set(STRATEGY_CHECKS_KEY, STRATEGY.checks);
  const li = document.querySelector(`[data-strategy-check="${id}"]`)?.closest('li');
  if (li) li.classList.toggle('done', !!checked);
  updateStrategyProgress();
}

/* 重置清单 */
function resetStrategyChecks() {
  STRATEGY.checks = {};
  store.remove(STRATEGY_CHECKS_KEY);
  document.querySelectorAll('[data-strategy-check]').forEach((cb) => {
    cb.checked = false;
    const li = cb.closest('li');
    if (li) li.classList.remove('done');
  });
  updateStrategyProgress();
  toast('已重置本次检查', 'info');
}
