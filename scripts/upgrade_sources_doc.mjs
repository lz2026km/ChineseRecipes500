#!/usr/bin/env node
/**
 * v41：用文档搜索结果升级来源覆盖。
 * 读取 reports/docsearch/<id>.md，按相关度挑选候选，逐条 HTTP 验证可访问性后写入 sources。
 * 不虚构标题：标题来自搜索结果，且必须与菜名相关。
 * 用法：node scripts/upgrade_sources_doc.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_DIR = path.resolve(ROOT, '../reports/docsearch');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const AUTH = /(gov\.cn|people\.com\.cn|news\.cn|chinanews|cri\.cn|xinhuanet|ihchina|saac\.gov|xhu\.edu|yn\.gov\.cn|yunnan\.cn)/i;
const BAIKE = /(baike\.baidu|baike\.so\.com|baike\.sogou|zh\.wikipedia|wikipedia|baike\.com)/i;
const MEDIA = /(sina\.com|sina\.cn|sohu\.com|163\.com|qq\.com|thepaper|ifeng|zhihu|toutiao|yunnan\.cn|yndaily)/i;
const RECIPE = /(xiachufang|meishichina|douguo|haodou|dachu|food)/i;
const SHOP = /(jd\.com|taobao|tmall|alicdn|360buy|suning|pdd|1688|yangkeduo)/i;
// v46：拒绝 360/百度/搜狗自家站与风控/聚合页，拒绝图片脚本等资源链接
const BLOCKED_HOST = /(^|\.)(so\.com|sogou\.com|baidu\.com|360\.cn|360kuai\.com)$/i;
const ASSET_URL = /\.(ico|png|jpe?g|gif|svg|webp|css|js|woff2?)(\?|#|$)/i;
// 跳转链接 / 搜索页 / 视频图库等不作为来源
const BAD_URL = /(so\.com\/link|sogou\.com\/link|baidu\.com\/link|ai\.so\.com|image\.baidu|haokan\.baidu|baidu\.com\/sf\/|search\?|keyword=|[?&]wd=|\/web\?query|\?q=|\.mp4|\.m3u8|v\.qq\.com|bilibili\.com\/video|douyin\.com|ixigua\.com)/i;
const BAD_TITLE = /(图片|摄影|图库|壁纸|素材|视频|播放|排行榜|十大|盘点|攻略|\d+张)/;
// 去掉省名前缀后的菜名核心，提高检索词与标题匹配的准确度
function nameCore(name) {
  let s = String(name || '').replace(/[（(][^）)]*[）)]/g, '').trim();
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
    if (m && cur && !cur.page) cur.page = m[1].trim();
  }
  return out.filter(c => c.page);
}
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
function score(c, core) {
  let s = 0;
  if (AUTH.test(c.page)) s += 6;
  if (BAIKE.test(c.page)) s += 5;
  if (MEDIA.test(c.page)) s += 4;
  if (RECIPE.test(c.page)) s += 3;
  if (SHOP.test(c.page)) s -= 5;
  if (core && c.title.includes(core)) s += 3;
  if (/做法|制作|配方|步骤|食谱|烹饪/.test(c.title)) s += 1;
  return s;
}
const kind = host => AUTH.test(host) ? '权威来源' : BAIKE.test(host) ? '百科' : MEDIA.test(host) ? '媒体/社区' : RECIPE.test(host) ? '菜谱资料' : '网络资料';
const confidence = host => AUTH.test(host) ? '高' : (BAIKE.test(host) || MEDIA.test(host)) ? '中' : '待考';

async function accessible(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(new URL(url).href, {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
    });
    if (res.status < 200 || res.status >= 400) return false;
    const type = String(res.headers.get('content-type') || '');
    if (type && !/text\/html|application\/xhtml/i.test(type)) return false;
    const body = (await res.text()).slice(0, 20000);
    if (/页面不存在|该词条不存在|404 Not Found|访问受限|请输入验证码|百度安全验证|安全验证|禁止访问|humancheck|captcha|人机验证|滑动验证|访问过于频繁/.test(body)) return false;
    return true;
  } catch { return false; } finally { clearTimeout(timer); }
}

const files = fs.existsSync(SEARCH_DIR) ? fs.readdirSync(SEARCH_DIR).filter(f => /\.md$/.test(f)) : [];
let ok = 0, fail = 0, pages = 0;
const queue = files.map(f => ({ id: path.basename(f, '.md'), file: path.join(SEARCH_DIR, f) }));
await Promise.all(Array.from({ length: 20 }, async () => {
  while (queue.length) {
    const job = queue.shift();
    const d = data.find(x => String(x.id) === job.id);
    if (!d) continue;
    if ((d.sources || []).some(s => s.status === '可访问')) continue;
    const core = nameCore(d.name);
    const cands = parse(job.file)
      .filter(c => c.title.includes(core))
      .filter(c => !BAD_URL.test(c.page) && !SHOP.test(c.page) && !BAD_TITLE.test(c.title) && !ASSET_URL.test(c.page))
      .filter(c => { const h = hostOf(c.page); return h && !BLOCKED_HOST.test(h); })
      .sort((a, b) => score(b, core) - score(a, core));
    const verified = [];
    for (const c of cands) {
      if (verified.length >= 2) break;
      const host = hostOf(c.page);
      if (!host || verified.some(v => hostOf(v.url) === host)) continue;
      // 同一站点最多取 1 条；标题必须确实提到菜名核心词
      if (!c.title.includes(core)) continue;
      if (await accessible(c.page)) {
        verified.push({ title: c.title.replace(/\s+-\s+[^-]+$/, '').slice(0, 90), url: c.page, type: kind(host), confidence: confidence(host), status: '可访问' });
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
    d.sourceMeta = { ...(d.sourceMeta || {}), sourceUpgradedAt: '2026-12-19', verifiedPages: verified.length };
    ok++;
  }
}));
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ files: files.length, ok, fail, verifiedPages: pages, withAccessible: data.filter(d => (d.sources || []).some(s => s.status === '可访问')).length }));
