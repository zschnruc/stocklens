/* ============================================================
   Vendor settings — 第三方 API Key 本机配置
   凭据只写入当前浏览器 localStorage，不随源码与单文件产物分发。
   ============================================================ */
'use strict';

function renderVendorSettings() {
  const fh = getLocalVendorKey('fh');
  const fmp = getLocalVendorKey('fmp');
  const status = (id) => {
    const src = vendorKeySource(id);
    if (src === 'local') return '<b>已配置（本机，优先生效）</b>';
    if (src === 'builtin') return '已内置（构建期注入，可在本机覆盖）';
    return '<b>未配置</b>';
  };
  return `<div class="modal-backdrop" id="vendorSettingsModal" data-action="settings-backdrop">
    <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="vendorSettingsTitle">
      <div class="modal-head">
        <div>
          <div class="card-kicker">${ico('lock')} 本机设置</div>
          <h2 id="vendorSettingsTitle">第三方数据凭据</h2>
        </div>
        <button class="icon-btn" type="button" data-action="settings-close" aria-label="关闭设置">${ico('x')}</button>
      </div>
      <p class="modal-lede">港美股分析师评级来自 Finnhub，美股目标价一致预期来自 FMP。构建版本已内置一组<strong>混淆后</strong>的免费层 Key（仓库与源码中无明文），开箱即可用；如需换成自己的 Key，在下方填写即可<strong>仅覆盖当前浏览器</strong>。这里输入的内容只存 localStorage，不会回写产物。</p>
      <form id="vendorSettingsForm" class="vendor-form">
        <label class="vendor-field" for="vendorFh">
          <span class="vendor-label">Finnhub API Key <em>港美股评级</em></span>
          <span class="vendor-input-row">
            <input type="password" id="vendorFh" name="fh" value="${esc(fh)}" placeholder="留空则使用内置 Key" autocomplete="off" spellcheck="false">
            <button class="vendor-eye" type="button" data-action="vendor-toggle-visible" data-target="vendorFh">显示</button>
          </span>
          <small>免费申请：<a href="https://finnhub.io/register" target="_blank" rel="noopener noreferrer">finnhub.io/register</a> · ${status('fh')}</small>
        </label>
        <label class="vendor-field" for="vendorFmp">
          <span class="vendor-label">FMP API Key <em>美股目标价</em></span>
          <span class="vendor-input-row">
            <input type="password" id="vendorFmp" name="fmp" value="${esc(fmp)}" placeholder="留空则使用内置 Key" autocomplete="off" spellcheck="false">
            <button class="vendor-eye" type="button" data-action="vendor-toggle-visible" data-target="vendorFmp">显示</button>
          </span>
          <small>免费申请：<a href="https://site.financialmodelingprep.com/developer/docs" target="_blank" rel="noopener noreferrer">financialmodelingprep.com</a> · ${status('fmp')}</small>
        </label>
        <p class="vendor-note">${ico('info')} 内置 Key 只做了混淆、不是加密——页面公开分发，懂技术的人仍可还原，因此只放可随时吊销的免费层 Key。请求会以明文 Key 直连服务商；要彻底隐藏请改用服务端代理。保存后会立即清理相关缓存，让新 Key 生效。</p>
        <div class="modal-actions">
          <button class="btn ghost" type="button" data-action="settings-close">取消</button>
          <button class="btn primary" type="submit">${ico('check', 'sm')}保存到本机</button>
        </div>
      </form>
    </div>
  </div>`;
}

function openVendorSettings() {
  if (document.getElementById('vendorSettingsModal')) return;
  const host = document.createElement('div');
  host.id = 'vendorSettingsHost';
  host.innerHTML = renderVendorSettings();
  document.body.appendChild(host);
  const input = host.querySelector('#vendorFh');
  if (input) input.focus();
}

function closeVendorSettings() {
  const host = document.getElementById('vendorSettingsHost');
  if (host) host.remove();
}

function toggleVendorVisible(btn) {
  const input = document.getElementById(btn.dataset.target);
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.textContent = show ? '隐藏' : '显示';
}

function handleVendorSettingsSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const fhInput = String(form.elements.fh.value || '').trim();
  const fmpInput = String(form.elements.fmp.value || '').trim();
  setVendorKey('fh', fhInput);
  setVendorKey('fmp', fmpInput);
  closeVendorSettings();
  const fallback = (!fhInput && vendorKeySource('fh') === 'builtin') || (!fmpInput && vendorKeySource('fmp') === 'builtin');
  toast(fallback ? '已清空本机覆盖，改用内置凭据' : '凭据已保存到本机浏览器', 'success');
}
