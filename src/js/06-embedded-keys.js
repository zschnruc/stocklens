/* ============================================================
   内置凭据（构建期注入，v2.14）
   —— 明文 Key 只存在于本地 keys.local.json（.gitignore 忽略），
      build.js 在打包时逐字节 XOR + Base64 混淆后注入 EMBEDDED_KEY_BLOBS，
      源码与 Git 历史里都只有密文。
   —— 必须清楚：这是「混淆」不是「加密」。单文件产物公开分发，任何拿到
      页面的人都能还原出 Key，只能挡住随手 grep 与爬虫扫描，挡不住有心人。
      因此只适合可随时吊销的免费层 Key；高权限 Key 请走服务端代理。
   ============================================================ */
'use strict';

/* 构建时替换为真实密文；未注入时是空数组，功能自动降级为「未配置」 */
const EMBEDDED_KEY_BLOBS = JSON.parse('__SL_EMBEDDED_KEYS__');

function base64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* 单条密文：salt 与 data 同长循环异或，再按 UTF-8 还原 */
function decodeKeyBlob(entry) {
  if (!entry || !entry.s || !entry.d) return '';
  try {
    const salt = base64ToBytes(entry.s);
    const data = base64ToBytes(entry.d);
    if (!salt.length || !data.length) return '';
    const bytes = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) bytes[i] = data[i] ^ salt[i % salt.length];
    const text = typeof TextDecoder !== 'undefined'
      ? new TextDecoder('utf-8').decode(bytes)
      : Array.prototype.map.call(bytes, (b) => String.fromCharCode(b)).join('');
    return String(text || '').trim();
  } catch (e) {
    return '';
  }
}

/* 取内置 Key；同一会话内只解一次 */
const decodedKeyMemo = {};
function embeddedVendorKey(id) {
  if (!id) return '';
  if (Object.prototype.hasOwnProperty.call(decodedKeyMemo, id)) return decodedKeyMemo[id];
  let value = '';
  if (Array.isArray(EMBEDDED_KEY_BLOBS)) {
    const hit = EMBEDDED_KEY_BLOBS.find((e) => e && e.id === id);
    if (hit) value = decodeKeyBlob(hit);
  }
  decodedKeyMemo[id] = value;
  return value;
}
