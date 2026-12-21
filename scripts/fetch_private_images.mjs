#!/usr/bin/env node
/**
 * v20：私人使用场景下的配图补齐。
 * 读取reports/imgsearch/<id>.md 的搜索结果，按来源质量排序，下载真实图片并写入数据。
 * 明确标注“私人使用·网络图片（未授权再分发）”，不伪造 CC 授权或摄影者署名。
 * 用法：node scripts/fetch_private_images.mjs [数量上限]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_DIR = path.resolve(ROOT, '../reports/imgsearch');
const DATA_FILE = path.join(ROOT, 'recipes_data.json');
const ASSET_DIR = path.join(ROOT, 'assets/dishes');
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const byId = new Map(data.map(d => [String(d.id), d]));
const limit = Number(process.argv[2] || 0);

const SHOP_DOMAINS = /(360buyimg|jd\.com|alicdn|taobao|tmall|pdd|suning|yangkeduo|1688|jdimg|tbcdn|kaola|vip\.com|mi\.com|xiaomi)/i;
const GOOD_DOMAINS = /(baidu\.com|baike|sinaimg|sohu|163\.com|qq\.com|cri\.cn|people\.com\.cn|news\.cn|gov\.cn|zhihu|douban|meishichina|xiachufang|douguo|thepaper|ifeng|toutiao|byteimg|nipic|dashangu|zdmimg|csdn|blogchina)/i;

function parseSearchFile(file) {
  const s = fs.readFileSync(file, 'utf8');
  const lines = s.split(/\r?\n/);
  const out = [];
  let cur = null;
  for (const line of lines) {
    let m = line.match(/^\d+\.\s+(.*)$/);
    if (m) { cur = { title: m[1].trim() }; out.push(cur); continue; }
    m = line.match(/^\s*图片：(https?:\/\/\S+)/);
    if (m && cur) { cur.url = m[1].replace(/[),，。]+$/, ''); continue; }
    m = line.match(/^\s*页面：(https?:\/\/\S+)/);
    if (m && cur) { cur.page = m[1].trim(); }
  }
  return out.filter(c => c.url && c.page);
}

function rank(c) {
  let score = 0;
  if (GOOD_DOMAINS.test(c.url) || GOOD_DOMAINS.test(c.page)) score += 3;
  if (SHOP_DOMAINS.test(c.url) || SHOP_DOMAINS.test(c.page)) score -= 4;
  if (/baike\.baidu|bkimg/.test(c.url)) score += 2;
  if (/\.(jpg|jpeg|png|webp)(\?|$)/i.test(c.url)) score += 1;
  if (/阿里|京东|淘宝|拼多多|苏宁|价格|报价|￥/.test(c.title)) score -= 2;
  return score;
}

const magic = b => {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xFF && b[1] === 0xD8) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8,12).toString() === 'WEBP') return 'webp';
  if (b.subarray(0, 6).toString() === 'GIF87a' || b.subarray(0, 6).toString() === 'GIF89a') return 'gif';
  return null;
};

async function download(url, page, file) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36', 'Referer': page },
    });
    if (!res.ok) return false;
    const type = String(res.headers.get('content-type') || '');
    if (!/image\/(jpeg|png|webp|gif)/i.test(type)) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = magic(buf);
    if (!ext || buf.length < 6000) return false;
    fs.writeFileSync(file, buf);
    return ext;
  } catch { return false; } finally { clearTimeout(timer); }
}

fs.mkdirSync(ASSET_DIR, { recursive: true });
const files = fs.existsSync(SEARCH_DIR) ? fs.readdirSync(SEARCH_DIR).filter(f => /\.md$/.test(f)) : [];
const jobs = files.map(f => ({ id: path.basename(f, '.md'), file: path.join(SEARCH_DIR, f) }))
  .filter(j => byId.has(j.id) && byId.get(j.id).imageStatus !== 'real');
if (limit) jobs.length = Math.min(jobs.length, limit);

let ok = 0, fail = 0;
const results = [];
const queue = jobs.slice();
await Promise.all(Array.from({ length: 16 }, async () => {
  while (queue.length) {
    const job = queue.shift();
    const d = byId.get(job.id);
    if (!d || d.imageStatus === 'real') continue;
    const cands = parseSearchFile(job.file).sort((a, b) => rank(b) - rank(a)).slice(0, 4);
    let done = false;
    for (const c of cands) {
      const ext = await download(c.url, c.page, path.join(ASSET_DIR, `${job.id}.tmp`));
      if (!ext) continue;
      const finalName = `${job.id}.${ext}`;
      fs.renameSync(path.join(ASSET_DIR, `${job.id}.tmp`), path.join(ASSET_DIR, finalName));
      const host = (() => { try { return new URL(c.page).hostname.replace(/^www\./, ''); } catch { return '网络来源'; } })();
      d.image = `assets/dishes/${finalName}`;
      d.imageStatus = 'real';
      d.imageCredit = `网络图片（私人使用）· ${host}`;
      d.imageLicense = { license: '私人使用·网络图片（未授权再分发）', author: host, source: c.page, type: 'web' };
      d.imageAlt = `${d.name}（${d.province}）`;
      d.imageSourceUrl = c.url;
      d.sourceMeta = { ...(d.sourceMeta || {}), privateImageAt: '2026-12-11' };
      ok++; done = true;
      results.push({ id: job.id, name: d.name, url: c.url, page: c.page, host });
      break;
    }
    if (!done) { fail++; results.push({ id: job.id, name: d.name, status: 'failed' }); }
  }
}));
fs.writeFileSync(DATA_FILE, JSON.stringify(data) + '\n', 'utf8');
fs.writeFileSync(path.join(ROOT, 'reports/private_images.json'), JSON.stringify(results, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ jobs: jobs.length, ok, fail, totalReal: data.filter(x => x.imageStatus === 'real').length }));
