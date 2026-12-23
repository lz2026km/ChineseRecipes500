#!/usr/bin/env node
/**
 * v49：从原始图片直链重新下载高清原图（大图补强）。
 * 只下载到 assets/dishes/_orig，不改数据；随后由 reprocess_images.py 比较分辨率后决定是否替换。
 * 用法：node scripts/redownload_originals.mjs [--limit=N] [--workers=N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'recipes_data.json');
const OUT = path.join(ROOT, 'assets/dishes/_orig');
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const argOf = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? Number(a.split('=')[1]) : null; };
const WORKERS = Math.max(1, argOf('workers') || 10);
const LIMIT = argOf('limit') || 0;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
fs.mkdirSync(OUT, { recursive: true });

const magic = b => {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xFF && b[1] === 0xD8) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp';
  if (b.subarray(0, 6).toString() === 'GIF87a' || b.subarray(0, 6).toString() === 'GIF89a') return 'gif';
  return null;
};

async function download(url, referer, fileBase) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'User-Agent': UA, ...(referer ? { Referer: referer } : {}) },
    });
    if (!res.ok) return { ok: false, status: res.status };
    const type = String(res.headers.get('content-type') || '');
    const buf = Buffer.from(await res.arrayBuffer());
    const ext = magic(buf);
    if (!ext || buf.length < 6000) return { ok: false, reason: type || 'not-image' };
    if (type && !/image\//i.test(type) && ext === 'jpg') return { ok: false, reason: type };
    fs.writeFileSync(`${fileBase}.${ext}`, buf);
    return { ok: true, bytes: buf.length, ext };
  } catch (e) { return { ok: false, reason: e.name || 'fetch' }; } finally { clearTimeout(timer); }
}

const jobs = data.filter(d => /^https?:\/\//.test(String(d.imageSourceUrl || '')));
if (LIMIT) jobs.length = Math.min(jobs.length, LIMIT);
let ok = 0, fail = 0, skip = 0;
const reasons = {};
const queue = jobs.slice();
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (queue.length) {
    const d = queue.shift();
    const base = path.join(OUT, d.id);
    if (fs.existsSync(base + '.jpg') || fs.existsSync(base + '.png') || fs.existsSync(base + '.webp') || fs.existsSync(base + '.gif')) { skip++; continue; }
    const r = await download(d.imageSourceUrl, d.imageLicense?.source || d.imageSourceUrl, base);
    if (r.ok) ok++; else { fail++; reasons[r.reason || r.status || 'x'] = (reasons[r.reason || r.status || 'x'] || 0) + 1; }
  }
}));
console.log(JSON.stringify({ jobs: jobs.length, ok, fail, skip, reasons }));
