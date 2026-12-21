#!/usr/bin/env node
/**
 * v21：来源可信度大规模升级。
 * 用已抓取的 reports/imgsearch/<id>.md 中的真实页面链接替换“搜索入口”占位来源。
 * 逐条 HTTP 验证可访问性；不虚构标题、不把检索入口伪装成直接引证。
 * 用法：node scripts/upgrade_sources.mjs [数量上限]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_DIR = path.resolve(ROOT, '../reports/imgsearch');
const DATA_FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const limit = Number(process.argv[2] || 0);

const AUTH = /(gov\.cn|people\.com\.cn|news\.cn|chinanews|cri\.cn|xinhuanet|ihchina|cq\.gov|saac\.gov|xhu\.edu)/i;
const BAIKE = /(baike\.baidu|baike\.so\.com|zh\.wikipedia|wikipedia)/i;
const MEDIA = /(sina\.com|sina\.cn|sohu\.com|163\.com|qq\.com|thepaper|ifeng|zhihu|cnr\.cn)|sh\.com|toutiao/i;
const RECIPE = /(xiachufang|meishichina|douguo|haodou|foodcome)/i;
const SHOP = /(jd\.com|taobao|tmall|alicdn|360buy|suning|pdd|1688|yangkeduo)/i;
const SEARCH_URL = /(\/search\?|keyword=|search\/\?|\?q=)/i;

function parse(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const out = []; let cur = null;
  for (const line of lines) {
    let m = line.match(/^\d+\.\s+(.*)$/);
    if (m) { cur = { title: m[1].trim() }; out.push(cur); continue; }
    m = line.match(/^\s*页面：(https?:\/\/\S+)/);
    if (m && cur) cur.page = m[1].trim();
  }
  return out.filter(c => c.page);
}
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }
function score(c, name) {
  let s = 0;
  if (AUTH.test(c.page)) s += 6;
  if (BAIKE.test(c.page)) s += 5;
  if (MEDIA.test(c.page)) s += 4;
  if (RECIPE.test(c.page)) s += 3;
  if (SHOP.test(c.page)) s -= 4;
  if (SEARCH_URL.test(c.page)) s -= 6;
  const n = String(name).replace(/[（(][^)）]*[)）]/g, '').slice(0, 6);
  if (n && c.title.includes(n)) s += 3;
  return s;
}
function kind(host) {
  if (AUTH.test(host)) return '权威来源';
  if (BAIKE.test(host)) return '百科';
  if (MEDIA.test(host)) return '媒体/社区';
  if (RECIPE.test(host)) return '菜谱资料';
  return '网络资料';
}
function confidence(host) {
  if (AUTH.test(host)) return '高';
  if (BAIKE.test(host) || MEDIA.test(host)) return '中';
  return '待考';
}
async function accessible(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(encodeURI(url), {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
    });
    if (res.status < 200 || res.status >= 400) return false;
    const type = String(res.headers.get('content-type') || '');
    if (type && !/text\/html|application\/xhtml/i.test(type)) return false;
    const body = (await res.text()).slice(0, 20000);
    if (/页面不存在|该词条不存在|404 Not Found|访问受限|请输入验证码/.test(body)) return false;
    return true;
  } catch { return false; } finally { clearTimeout(timer); }
}

const files = fs.existsSync(SEARCH_DIR) ? fs.readdirSync(SEARCH_DIR).filter(f => /\.md$/.test(f)) : [];
const targets = files.map(f => ({ id: path.basename(f, '.md'), file: path.join(SEARCH_DIR, f) }))
  .filter(j => {
    const d = data.find(x => String(x.id) === j.id);
    return d && (d.sourceStatus === '来源未核验' || (d.sources||[]).some(s => SEARCH_URL.test(s.url||'')));
  });
if (limit) targets.length = Math.min(targets.length, limit);

let ok = 0, fail = 0, pages = 0;
const report = [];
const queue = targets.slice();
await Promise.all(Array.from({ length: 24 }, async () => {
  while (queue.length) {
    const job = queue.shift();
    const d = data.find(x => String(x.id) === job.id);
    if (!d) continue;
    const cands = parse(job.file).sort((a, b) => score(b, d.name) - score(a, d.name)).slice(0, 5);
    const verified = [];
    for (const c of cands) {
      if (verified.length >= 2) break;
      const host = hostOf(c.page);
      if (!host || verified.some(v => v.host === host)) continue;
      if (await accessible(c.page)) {
        verified.push({ title: c.title.replace(/\s+_[^_]+$/, '').slice(0, 90) || `${d.name} · ${host}`, url: c.page, type: kind(host), confidence: confidence(host), status: '可访问' });
        pages++;
      }
    }
    if (!verified.length) { fail++; continue; }
    // 清除“搜索入口”占位来源，保留此前已可访问的非检索来源
    const kept = (d.sources || []).filter(s => !SEARCH_URL.test(s.url || '') && s.status === '可访问');
    const urls = new Set(kept.map(s => s.url));
    const added = verified.filter(v => !urls.has(v.url));
    d.sources = [...kept, ...added].slice(0, 5);
    d.source = verified[0].title;
    d.sourceStatus = '检索命中·已验证可访问';
    if (d.reviewStatus === '待复核' || d.reviewStatus === '来源未核验') d.reviewStatus = '来源已检索·待人工复核';
    d.sourceMeta = { ...(d.sourceMeta || {}), sourceUpgradedAt: '2026-12-11', verifiedPages: verified.length };
    ok++;
    report.push({ id: job.id, name: d.name, pages: verified.map(v => ({ title: v.title, url: v.url, status: v.status })) });
  }
}));
fs.writeFileSync(DATA_FILE, JSON.stringify(data) + '\n', 'utf8');
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'reports/source_upgrade.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ targets: targets.length, ok, fail, verifiedPages: pages, remainingPlaceholder: data.filter(x => x.sourceStatus === '来源未核验').length }));
