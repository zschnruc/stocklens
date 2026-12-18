#!/usr/bin/env node
/**
 * 把 src 下的模板、CSS、JS 内联成单文件 index.html。
 * 运行：node scripts/build.js
 * check.js 复用 buildHtml() 做「源码 → 产物」一致性校验。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

/* ------------------------------------------------------------
   发布构建压缩（词法安全）
   仅去除注释与行首空白；字符串、模板字符串、正则字面量原样保留。
   源码文件保持可读，压缩只作用于内联产物；check.js 复用同一 buildHtml，
   因此源码与产物的一致性校验仍然成立。
   ------------------------------------------------------------ */
function compactJs(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  let pendingWS = false;

  function flushWS() {
    if (!pendingWS) return;
    pendingWS = false;
    const last = out.slice(-1);
    if ('{;}:,('.includes(last)) return;
    out += ' ';
  }

  function emitRaw(c) {
    out += c;
  }

  function scanString(q) {
    while (i < n) {
      const ch = code[i++];
      emitRaw(ch);
      if (ch === '\\') { if (i < n) emitRaw(code[i++]); continue; }
      if (ch === q) return;
    }
  }
  function scanTemplate() {
    while (i < n) {
      const ch = code[i];
      if (ch === '\\') { emitRaw(ch); i++; if (i < n) emitRaw(code[i++]); continue; }
      if (ch === '`') { emitRaw(ch); i++; return; }
      if (ch === '$' && code[i + 1] === '{') {
        emitRaw('$'); emitRaw('{'); i += 2;
        scanTemplateExpr();
        continue;
      }
      emitRaw(ch); i++;
    }
  }
  function scanTemplateExpr() {
    let depth = 1;
    while (i < n && depth > 0) {
      const ch = code[i];
      if (ch === "'" || ch === '"') { emitRaw(ch); i++; scanString(ch); continue; }
      if (ch === '`') { emitRaw(ch); i++; scanTemplate(); continue; }
      if (ch === '{') { depth++; emitRaw(ch); i++; continue; }
      if (ch === '}') { depth--; emitRaw(ch); i++; continue; }
      emitRaw(ch); i++;
    }
  }

  while (i < n) {
    const c = code[i];
    const c2 = code[i + 1];

    if (c === '/' && c2 === '*') {
      flushWS();
      const e = code.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === '/' && c2 === '/') {
      flushWS();
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (c === "'" || c === '"') {
      flushWS();
      emitRaw(c);
      i++;
      scanString(c);
      continue;
    }
    if (c === '`') {
      flushWS();
      emitRaw(c);
      i++;
      scanTemplate();
      continue;
    }

    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      pendingWS = true;
      i++;
      continue;
    }

    if (c === '}' || c === ';') {
      pendingWS = false;
      out += c;
      i++;
      continue;
    }

    if (c === '{') {
      pendingWS = false;
      out += c;
      i++;
      continue;
    }

    if (c === ':') {
      flushWS();
      out += c;
      pendingWS = false;
      i++;
      continue;
    }

    if (c === ',') {
      flushWS();
      out += c;
      pendingWS = false;
      i++;
      continue;
    }

    flushWS();
    out += c;
    i++;
  }
  return out;
}

function compactCss(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  let pendingWS = false;

  function flushWS() {
    if (!pendingWS) return;
    pendingWS = false;
    const last = out.slice(-1);
    if ('{;}:,'.includes(last)) return;
    out += ' ';
  }

  while (i < n) {
    const c = code[i];
    const c2 = code[i + 1];

    if (c === '/' && c2 === '*') {
      flushWS();
      const e = code.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }

    if (c === "'" || c === '"') {
      flushWS();
      const q = c;
      out += c;
      i++;
      while (i < n) {
        const ch = code[i++];
        out += ch;
        if (ch === '\\') { if (i < n) out += code[i++]; continue; }
        if (ch === q) break;
      }
      continue;
    }

    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      pendingWS = true;
      i++;
      continue;
    }

    if (c === '}' || c === ';') {
      pendingWS = false;
      out += c;
      i++;
      continue;
    }

    if (c === '{') {
      pendingWS = false;
      out += c;
      i++;
      continue;
    }

    if (c === ':') {
      flushWS();
      out += c;
      pendingWS = false;
      i++;
      continue;
    }

    if (c === ',') {
      flushWS();
      out += c;
      pendingWS = false;
      i++;
      continue;
    }

    flushWS();
    out += c;
    i++;
  }
  return out;
}

function readDir(dir, ext) {
  const full = path.join(src, dir);
  if (!fs.existsSync(full)) return '';
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => {
      const raw = fs.readFileSync(path.join(full, f), 'utf8');
      const body = ext === '.js' ? compactJs(raw) : compactCss(raw);
      return `/* ${dir}/${f} */\n${body}`;
    })
    .join('\n');
}

/* ------------------------------------------------------------
   内置凭据注入
   明文 Key 放在本地 keys.local.json（.gitignore 忽略），构建时逐字节
   XOR + Base64 混淆后写进产物；源码与 Git 历史中只有密文。
   盐由 sha256(id + 明文) 派生而非随机——保证同一份 Key 每次构建产物
   逐字节一致，否则 check.js 的「源码重建 = 产物」校验会永远失败。
   ------------------------------------------------------------ */
const KEY_FILE = path.join(root, 'keys.local.json');
function encodeKeyBlob(id, plain) {
  const text = String(plain || '').trim();
  if (!text) return null;
  const salt = crypto.createHash('sha256').update(`stocklens:${id}:${text}`).digest().subarray(0, 8);
  const data = Buffer.from(text, 'utf8');
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) out[i] = data[i] ^ salt[i % salt.length];
  return { id, s: salt.toString('base64'), d: out.toString('base64') };
}

/* 返回 { blobs, plains }；文件缺失或格式错误时按「未配置」处理，不阻断构建 */
function readEmbeddedKeys() {
  if (!fs.existsSync(KEY_FILE)) return { blobs: [], plains: [] };
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'));
  } catch (err) {
    throw new Error(`keys.local.json 不是合法 JSON：${err.message}`);
  }
  const blobs = [];
  const plains = [];
  Object.keys(raw || {}).forEach((id) => {
    const blob = encodeKeyBlob(id, raw[id]);
    if (!blob) return;
    blobs.push(blob);
    plains.push(String(raw[id]).trim());
  });
  return { blobs, plains };
}

/* 防呆：明文绝不能出现在产物里（含 base64 直接编码的弱等价形式） */
function assertNoPlainKeys(html, plains) {
  const leaks = plains.filter((p) => p.length >= 8 && html.includes(p));
  if (leaks.length) throw new Error('内置密钥以明文出现在产物中，构建已中止');
  plains.forEach((p) => {
    const b64 = Buffer.from(p, 'utf8').toString('base64');
    if (html.includes(b64)) throw new Error('内置密钥以未混淆 Base64 出现在产物中，构建已中止');
  });
}

/* favicon：源码保留 svg / png 两个文件，构建时内联成 data URI，产物仍是单文件。
   svg 需转义 " # < >，否则会截断 href 属性或破坏 URI。 */
function faviconUris() {
  const svgPath = path.join(src, 'assets', 'favicon.svg');
  const pngPath = path.join(src, 'assets', 'favicon-32.png');
  if (!fs.existsSync(svgPath) || !fs.existsSync(pngPath)) {
    throw new Error('缺少图标资源：src/assets/favicon.svg 与 src/assets/favicon-32.png');
  }
  const svg = fs.readFileSync(svgPath, 'utf8').replace(/>\s+</g, '><').trim();
  const svgUri =
    'data:image/svg+xml,' +
    svg
      .replace(/%/g, '%25')
      .replace(/"/g, '%22')
      .replace(/#/g, '%23')
      .replace(/</g, '%3C')
      .replace(/>/g, '%3E');
  const pngUri = 'data:image/png;base64,' + fs.readFileSync(pngPath).toString('base64');
  return { svgUri, pngUri };
}

function buildHtml(opts = {}) {
  const buildTime = opts.buildTime || new Date().toLocaleString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' });
  const template = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
  const css = readDir('css', '.css');
  const js = readDir('js', '.js');
  if (!css || !js) throw new Error('缺少 CSS 或 JS 源文件');

  /* 凭据注入：先把占位字符串换成密文 JSON，再用模板拼接 */
  const { blobs, plains } = readEmbeddedKeys();
  const payload = JSON.stringify(blobs);
  if (!js.includes("'__SL_EMBEDDED_KEYS__'")) {
    throw new Error("缺少内置凭据占位符 '__SL_EMBEDDED_KEYS__'（src/js/06-embedded-keys.js）");
  }
  const jsWithKeys = js.replace("'__SL_EMBEDDED_KEYS__'", () => JSON.stringify(payload));

  const fav = faviconUris();
  const html = template
    .replace('/*__STYLES__*/', () => css)
    .replace('/*__APP__*/', () => jsWithKeys)
    .replace(/__FAVICON_SVG__/g, () => fav.svgUri)
    .replace(/__FAVICON_PNG__/g, () => fav.pngUri)
    .replace(/__SL_VERSION__/g, 'v' + pkg.version)
    .replace(/__SL_BUILD_TIME__/g, () => buildTime);

  if (html.includes('__SL_VERSION__') || html.includes('__SL_BUILD_TIME__')) {
    throw new Error('模板中存在未替换的版本占位符');
  }
  if (html.includes('__FAVICON_SVG__') || html.includes('__FAVICON_PNG__')) {
    throw new Error('模板中存在未替换的图标占位符');
  }
  assertNoPlainKeys(html, plains);
  return html;
}

if (require.main === module) {
  try {
    const html = buildHtml();
    fs.writeFileSync(path.join(root, 'index.html'), html);
    const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
    console.log(`✓ index.html 已生成 (${kb} KB)`);
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}

module.exports = { buildHtml, root, src };
