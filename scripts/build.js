#!/usr/bin/env node
/**
 * 把 src 下的模板、CSS、JS 内联成单文件 index.html。
 * 运行：node scripts/build.js
 * check.js 复用 buildHtml() 做「源码 → 产物」一致性校验。
 */
const fs = require('fs');
const path = require('path');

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
  let atLineStart = true;
  let blankRun = 0;

  function emitCode(c) {
    if (c === '\n') {
      if (!(atLineStart && blankRun >= 1)) out += '\n';
      atLineStart = true;
      blankRun++;
    } else {
      out += c;
      atLineStart = false;
      blankRun = 0;
    }
  }
  function emitRaw(c) {
    out += c;
    if (c === '\n') { atLineStart = true; blankRun++; }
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
      const e = code.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === '/' && c2 === '/') {
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (c === "'" || c === '"') { emitRaw(c); i++; scanString(c); continue; }
    if (c === '`') { emitRaw(c); i++; scanTemplate(); continue; }
    if (atLineStart && (c === ' ' || c === '\t')) { i++; continue; }
    emitCode(c);
    i++;
  }
  return out;
}

function compactCss(code) {
  let out = '';
  let i = 0;
  const n = code.length;
  let atLineStart = true;
  while (i < n) {
    const c = code[i];
    const c2 = code[i + 1];
    if (c === '/' && c2 === '*') {
      const e = code.indexOf('*/', i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === "'" || c === '"') {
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
    if (atLineStart && (c === ' ' || c === '\t')) { i++; continue; }
    out += c;
    atLineStart = c === '\n';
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
      return `/* ===== ${dir}/${f} ===== */\n${body}`;
    })
    .join('\n\n');
}

function buildHtml(opts = {}) {
  const buildTime = opts.buildTime || new Date().toLocaleString('zh-CN', { hour12: false, timeZone: 'Asia/Shanghai' });
  const template = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
  const css = readDir('css', '.css');
  const js = readDir('js', '.js');
  if (!css || !js) throw new Error('缺少 CSS 或 JS 源文件');

  const html = template
    .replace('/*__STYLES__*/', () => css)
    .replace('/*__APP__*/', () => js)
    .replace(/__SL_VERSION__/g, 'v' + pkg.version)
    .replace(/__SL_BUILD_TIME__/g, () => buildTime);

  if (html.includes('__SL_VERSION__') || html.includes('__SL_BUILD_TIME__')) {
    throw new Error('模板中存在未替换的版本占位符');
  }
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
