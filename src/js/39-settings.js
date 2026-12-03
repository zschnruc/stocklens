/* ============================================================
   Vendor settings — 第三方 API Key 本机配置
   凭据只写入当前浏览器 localStorage，不随源码与单文件产物分发。
   ============================================================ */
'use strict';

function renderVendorSettings() {
  const fh = getVendorKey('fh');
  const fmp = getVendorKey('fmp');
  return `<div class="modal-backdrop" id="vendorSettingsModal" data-action="settings-backdrop">
    <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="vendorSettingsTitle">
      <div class="modal-head">
        <div>
          <div class="card-kicker">${ico('lock')} 本机设置</div>
          <h2 id="vendorSettingsTitle">第三方数据凭据</h2>
        </div>
        <button class="icon-btn" type="button" data-action="settings-close" aria-label="关闭设置">${ico('x')}</button>
      </div>
      <p class="modal-lede">港美股分析师评级来自 Finnhub，美股目标价一致预期来自 FMP。这两个免费接口的 Key 由你自行申请并填写，<strong>只保存在当前浏览器</strong>，不会随程序分发。留空时相关项目会标注「未配置」，不影响 A 股及其他功能。</p>
      <form id="vendorSettingsForm" class="vendor-form">
        <label class="vendor-field" for="vendorFh">
          <span class="vendor-label">Finnhub API Key <em>港美股评级</em></span>
          <span class="vendor-input-row">
            <input type="password" id="vendorFh" name="fh" value="${esc(fh)}" placeholder="粘贴你的 Finnhub Key" autocomplete="off" spellcheck="false">
            <button class="vendor-eye" type="button" data-action="vendor-toggle-visible" data-target="vendorFh">显示</button>
          </span>
          <small>免费申请：<a href="https://finnhub.io/register" target="_blank" rel="noopener noreferrer">finnhub.io/register</a>${fh ? ' · 已配置（本机）' : ' · 未配置'}</small>
        </label>
        <label class="vendor-field" for="vendorFmp">
          <span class="vendor-label">FMP API Key <em>美股目标价</em></span>
          <span class="vendor-input-row">
            <input type="password" id="vendorFmp" name="fmp" value="${esc(fmp)}" placeholder="粘贴你的 FMP Key" autocomplete="off" spellcheck="false">
            <button class="vendor-eye" type="button" data-action="vendor-toggle-visible" data-target="vendorFmp">显示</button>
          </span>
          <small>免费申请：<a href="https://site.financialmodelingprep.com/developer/docs" target="_blank" rel="noopener noreferrer">financialmodelingprep.com</a>${fmp ? ' · 已配置（本机）' : ' · 未配置'}</small>
        </label>
        <p class="vendor-note">${ico('info')} 免费层 Key 仅在浏览器请求中明文传输，请勿填入高权限密钥。保存后会立即清理相关缓存，让新 Key 生效。</p>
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
  setVendorKey('fh', form.elements.fh.value);
  setVendorKey('fmp', form.elements.fmp.value);
  closeVendorSettings();
  toast('凭据已保存到本机浏览器', 'success');
}
