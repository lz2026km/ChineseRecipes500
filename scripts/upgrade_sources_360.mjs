#!/usr/bin/env node
/**
 * v45 / v46：用 360 搜索文档结果升级来源覆盖。
 * 读取 reports/docsearch_so、reports/docsearch_so46（或 --dir=目录）的 <id>.md
 * → 解析标题/链接 → 默认只接受结果里的直接链接；带 --resolve 时解析 so.com/link 跳转页
 * → 过滤视频/图库/搜索页/电商/360 自家跳转/风控/聚合页与标题不相关 → 逐条 HTTP 验证后写入 sources。
 * 只写入验证通过的最终页面 URL，不虚构标题。
 * 用法：node scripts/upgrade_sources_360.mjs [--dir=docsearch_so46] [--resolve] [--offset=N --limit=N] [--workers=N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const argOf = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : null; };
const DIR_ARG = argOf('dir');
const SEARCH_DIRS = (DIR_ARG
  ? [path.resolve(ROOT, '../reports', DIR_ARG)]
  : [path.resolve(ROOT, '../reports/docsearch_so'), path.resolve(ROOT, '../reports/docsearch_so46')]
).filter(d => fs.existsSync(d));
const OFFSET = Number(argOf('offset')) || 0;
const LIMIT = Number(argOf('limit')) || 0;
const WORKERS = Math.max(1, Number(argOf('workers')) || 3);
const RESOLVE = process.argv.includes('--resolve');

const AUTH = /(gov\.cn|people\.com\.cn|news\.cn|chinanews|cri\.cn|xinhuanet|ihchina|saac\.gov|xhu\.edu|yn\.gov\.cn|yunnan\.cn)/i;
const BAIKE = /(baike\.baidu|baike\.so\.com|baike\.sogou|zh\.wikipedia|wikipedia|baike\.com)/i;
const MEDIA = /(sina\.com|sina\.cn|sohu\.com|163\.com|qq\.com|thepaper|ifeng|zhihu|toutiao|yndaily|yn\.cn)/i;
const RECIPE = /(xiachufang|meishichina|douguo|haodou|dachu|food|xiangha|meishij)/i;
const SHOP = /(jd\.com|taobao|tmall|alicdn|360buy|suning|pdd|1688|yangkeduo)/i;
const BAD_URL = /(so\.com\/link|sogou\.com\/link|baidu\.com\/link|ai\.so\.com|image\.baidu|haokan\.baidu|baidu\.com\/sf\/|search\?|keyword=|[?&]wd=|\/web\?query|\?q=|\.mp4|\.m3u8|v\.qq\.com|bilibili\.com\/video|douyin\.com|ixigua\.com|wenku\.so\.com)/i;
const BAD_TITLE = /(图片|摄影|图库|壁纸|素材|视频|播放|排行榜|十大|盘点|攻略|\d+张|直播|下载)/;
const REDIRECT_HOST = /(^|\.)(so\.com|sogou\.com|baidu\.com)$/i;
// 360 跳转页在风控/异常时会落到站长平台或自家聚合站，这类目标一律不接受
const BLOCKED_TARGET = /(^|\.)(so\.com|sogou\.com|baidu\.com|360\.cn|360kuai\.com)$/i;

function nameCore(name) {
  const s = String(name || '').replace(/[（(][^）)]*[）)]/g, '').trim();
  const stripped = s.replace(/^(老北京|正宗|家常|北京|天津|河北|山西|内蒙古|辽宁|吉林|黑龙江|上海|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|广西|海南|重庆|四川|贵州|云南|西藏|陕西|甘肃|青海|宁夏|新疆|台湾|香港|澳门)/, '');
  return stripped.length >= 2 ? stripped : s;
}
function parse(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const out = []; let cur = null;
  for (const line of lines) {
    let m = line.match(/^\d+\.\s+(.*)$/);
    if (m) { cur = { title: m[1].trim() }; out.push(cur); continue; }
    m = line.match(/^\s+(https?:\/\/\S+)/);
    if (m && cur && !cur.page) { cur.page = m[1].trim(); continue; }
    if (cur && cur.page && !cur.hint) {
      const h = line.match(/([a-z0-9-]+\.(?:com|cn|net|org|com\.cn|edu\.cn|gov\.cn))反馈/i);
      if (h) cur.hint = h[1].toLowerCase();
    }
  }
  return out.filter(c => c.page);
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
function score(c, core) {
  const host = c.hint || hostOf(c.page);
  let s = 0;
  if (AUTH.test(host)) s += 6;
  if (BAIKE.test(host)) s += 5;
  if (MEDIA.test(host)) s += 4;
  if (RECIPE.test(host)) s += 3;
  if (SHOP.test(host)) s -= 5;
  if (core && c.title.includes(core)) s += 3;
  if (/做法|制作|配方|步骤|食谱|烹饪|家常/.test(c.title)) s += 1;
  return s;
}
const kind = host => AUTH.test(host) ? '权威来源' : BAIKE.test(host) ? '百科' : MEDIA.test(host) ? '媒体/社区' : RECIPE.test(host) ? '菜谱资料' : '网络资料';
const confidence = host => AUTH.test(host) ? '高' : (BAIKE.test(host) || MEDIA.test(host)) ? '中' : '待考';

async function fetchText(url, maxBytes = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(new URL(url).href, { signal: ctrl.signal, redirect: 'follow', headers: { 'User-Agent': UA } });
    if (res.status < 200 || res.status >= 400) return { ok: false, url: res.url, status: res.status };
    const type = String(res.headers.get('content-type') || '');
    if (type && !/text\/html|application\/xhtml/i.test(type)) return { ok: false, url: res.url, type };
    const body = (await res.text()).slice(0, maxBytes);
    return { ok: true, url: res.url, body };
  } catch { return { ok: false }; } finally { clearTimeout(timer); }
}
// 解析 so.com/link 跳转页中的最终 URL；只接受正常站点，拒绝 360 自家风控/聚合/站长页
async function resolveUrl(url) {
  const host = hostOf(url);
  if (REDIRECT_HOST.test(host)) {
    // 只有 /link? 是 360 跳转页；wenku/image/ai 等自家搜索页直接拒绝
    if (!/\/link\?/i.test(url)) return '';
    const r = await fetchText(url, 8000);
    if (!r.ok || !r.body) return '';
    const m = r.body.match(/location\.replace\(["']([^"']+)["']\)/) || r.body.match(/URL=['"]([^'"]+)['"]/i);
    if (!m) return '';
    url = m[1].replace(/\\\//g, '/').trim();
    if (!/^https?:\/\//i.test(url) || /\.(ico|png|jpe?g|gif|svg|webp|css|js|woff2?)(\?|#|$)/i.test(url)) return '';
    try {
      const h = new URL(url).hostname.replace(/^www\./, '');
      if (BLOCKED_TARGET.test(h)) return '';
    } catch { return ''; }
  }
  return url;
}
async function accessible(url) {
  const r = await fetchText(url, 20000);
  if (!r.ok || !r.body) return false;
  if (/页面不存在|该词条不存在|404 Not Found|访问受限|请输入验证码|百度安全验证|安全验证|禁止访问|humancheck|captcha|人机验证|滑动验证|访问过于频繁/.test(r.body)) return false;
  return true;
}

const idSet = new Set();
for (const dir of SEARCH_DIRS) for (const f of fs.readdirSync(dir)) if (/\.md$/.test(f)) idSet.add(path.basename(f, '.md'));
let files = [...idSet].sort();
if (LIMIT) files = files.slice(OFFSET, OFFSET + LIMIT);
else if (OFFSET) files = files.slice(OFFSET);
let ok = 0, fail = 0, pages = 0, empty = 0, blocked = 0;
const queue = files.slice();
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length) {
    const id = queue.shift();
    const d = data.find(x => String(x.id) === id);
    if (!d) continue;
    if ((d.sources || []).some(s => s.status === '可访问')) continue;
    const core = nameCore(d.name);
    const merged = SEARCH_DIRS.map(dir => path.join(dir, id + '.md')).filter(f => fs.existsSync(f)).flatMap(parse);
    const raw = merged.filter(c => c.title.includes(core) && !BAD_TITLE.test(c.title));
    if (!raw.length) { empty++; continue; }
    raw.sort((a, b) => score(b, core) - score(a, core));
    const resolved = [];
    const cands = RESOLVE ? raw.slice(0, 4) : raw;
    for (const c of cands) {
      if (c.hint && (SHOP.test(c.hint) || /(so\.com|sogou\.com|baidu\.com)$/i.test(c.hint))) continue;
      const initialHost = hostOf(c.page);
      if (REDIRECT_HOST.test(initialHost)) {
        if (!RESOLVE) { blocked++; continue; }
        const finalUrl = await resolveUrl(c.page);
        if (!finalUrl) { blocked++; continue; }
        c.page = finalUrl;
      }
      const finalUrl = c.page;
      if (BAD_URL.test(finalUrl) || SHOP.test(finalUrl)) continue;
      const host = hostOf(finalUrl);
      if (!host || BLOCKED_TARGET.test(host) || /(so\.com|sogou\.com|baidu\.com)$/i.test(host)) { blocked++; continue; }
      if (resolved.some(x => x.url === finalUrl)) continue;
      resolved.push({ ...c, url: finalUrl, score: score({ ...c, page: finalUrl }, core) });
    }
    resolved.sort((a, b) => b.score - a.score);
    const verified = [];
    for (const c of resolved) {
      if (verified.length >= 2) break;
      const host = hostOf(c.url);
      if (!host || verified.some(v => hostOf(v.url) === host)) continue;
      if (await accessible(c.url)) {
        verified.push({ title: c.title.replace(/\s+-\s+[^-]+$/, '').slice(0, 90), url: c.url, type: kind(host), confidence: confidence(host), status: '可访问' });
        pages++;
      }
    }
    if (!verified.length) { fail++; continue; }
    const kept = (d.sources || []).filter(s => !/(\/search\?|keyword=|search\/\?|\?q=)/i.test(s.url || ''));
    const urls = new Set(kept.map(s => s.url));
    d.sources = [...kept, ...verified.filter(v => !urls.has(v.url))].slice(0, 6);
    d.source = verified[0].title;
    d.sourceStatus = '检索命中·已验证可访问';
    if (!d.reviewStatus || d.reviewStatus === '待复核') d.reviewStatus = '来源已检索·待人工复核';
    d.sourceMeta = { ...(d.sourceMeta || {}), sourceUpgradedAt: new Date().toISOString().slice(0, 10), verifiedPages: verified.length, sourceMethod: '360搜索逐条验证' };
    ok++;
  }
}));
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ dirs: SEARCH_DIRS.map(d => path.basename(d)), files: files.length, offset: OFFSET, limit: LIMIT, resolve: RESOLVE, ok, fail, empty, blocked, verifiedPages: pages, withAccessible: data.filter(d => (d.sources || []).some(s => s.status === '可访问')).length }));
