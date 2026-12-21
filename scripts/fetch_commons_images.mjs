#!/usr/bin/env node
/**
 * 从 Wikimedia Commons 批量抓取授权菜品图片。
 * 用法：
 *   node scripts/fetch_commons_images.mjs          # 处理 data/real_image_queue.json
 *   node scripts/fetch_commons_images.mjs --all    # 处理全部 955 道
 * 仅接受 CC0 / Public domain / CC BY / CC BY-SA，并写入作者、许可证、来源。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'recipes_data.json');
const QUEUE_FILE = path.join(ROOT, 'data/real_image_queue.json');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'ChineseRecipes500/10.5 (https://github.com/lz2026km/ChineseRecipes500; image import)';
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const queue = process.argv.includes('--all')
  ? data.map(d => ({ id: d.id, name: d.name }))
  : process.argv.includes('--pickles')
    ? data.filter(d => d.category === '🧂 咸菜' && d.imageStatus !== 'real').map(d => ({ id: d.id, name: d.name }))
    : process.argv.includes('--new')
      ? data.filter(d => /^p\d+$/.test(String(d.id)) && d.imageStatus !== 'real').map(d => ({ id: d.id, name: d.name }))
      : JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const decode = s => String(s||'')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'")
  .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
const baseName = s => String(s||'').replace(/[（(][^)）]*[)）]/g,'').trim();
const allowed = l => /^(CC0|Public domain|CC BY|CC BY-SA)/i.test(l || '');
const badTitle = t => /(menu|sign|logo|map|drawing|illustration|poster|packaging|restaurant front|storefront)/i.test(t || '');

async function retry(fn, n = 3) {
  let last;
  for (let i = 0; i < n; i++) {
    try { return await fn(); } catch (e) { last = e; await sleep(800 * (i + 1)); }
  }
  throw last;
}
async function searchOnce(query, name) {
  const q = new URLSearchParams({
    action:'query', format:'json', generator:'search', gsrsearch:query,
    gsrnamespace:'6', gsrlimit:'20', prop:'imageinfo',
    iiprop:'url|mime|size|extmetadata', iiurlwidth:'960',
  });
  const r = await retry(() => fetch(`${API}?${q}`, { headers: { 'User-Agent': UA } }));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const pages = Object.values(j.query?.pages || {});
  const n = baseName(name);
  return pages.map(p => {
    const ii = p.imageinfo?.[0] || {};
    const md = ii.extmetadata || {};
    const title = p.title || '';
    const desc = decode(md.ImageDescription?.value || '');
    const lic = decode(md.LicenseShortName?.value || '');
    let score = 0;
    if (title.includes(n)) score += 6;
    if (desc.includes(n)) score += 3;
    if (allowed(lic)) score += 2;
    if ((ii.width || 0) >= 1000) score += 1;
    if (badTitle(title)) score -= 8;
    return {
      title, desc, license: lic, artist: decode(md.Artist?.value || ''),
      credit: decode(md.Credit?.value || ''), licenseUrl: decode(md.LicenseUrl?.value || ''),
      mime: ii.mime || '', width: ii.width || 0, height: ii.height || 0,
      thumburl: ii.thumburl || ii.url || '', url: ii.url || '',
      page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/^File:/,''))}`,
      score,
    };
  }).filter(x => /^image\/(jpeg|png|webp)$/.test(x.mime) && x.width >= 400 && allowed(x.license) && x.thumburl && x.score >= 5)
    .sort((a,b) => b.score - a.score);
}
async function search(name) {
  const n = baseName(name);
  const variants = [`${n} food`, n, `${n} Chinese food`, `${n} dish`];
  for (const q of variants) {
    try {
      const r = await searchOnce(q, name);
      if (r.length) return r;
    } catch (e) { /* 继续尝试下一个关键词 */ }
    await sleep(250);
  }
  return [];
}

let ok = 0, fail = 0, skipped = 0;
const MANIFEST_FILE = path.join(ROOT, 'data/real_image_manifest.json');
const manifest = fs.existsSync(MANIFEST_FILE) ? JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8')) : [];
const manifestIds = new Set(manifest.map(x => String(x.id)));
for (let i = 0; i < queue.length; i++) {
  const item = queue[i];
  const d = data.find(x => String(x.id) === String(item.id));
  if (!d) { skipped++; continue; }
  if (d.imageStatus === 'real') { skipped++; continue; }
  try {
    const results = await search(baseName(item.name));
    const best = results[0];
    if (!best) { fail++; if (i % 20 === 0) console.log(`[${i+1}/${queue.length}] 未找到: ${item.name}`); await sleep(150); continue; }
    const ext = best.mime === 'image/png' ? '.png' : best.mime === 'image/webp' ? '.webp' : '.jpg';
    const rel = `assets/real/${String(d.id).replace(/[^\w-]/g,'_')}${ext}`;
    const abs = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const img = await retry(() => fetch(best.thumburl, { headers: { 'User-Agent': UA } }));
    if (!img.ok) throw new Error('image HTTP ' + img.status);
    const buf = Buffer.from(await img.arrayBuffer());
    if (buf.length < 5000) throw new Error('image too small');
    fs.writeFileSync(abs, buf);
    d.image = rel;
    d.imageStatus = 'real';
    d.imageCredit = `${best.artist || '未知作者'} · ${best.license}`;
    d.imageLicense = { license: best.license, author: best.artist || '未知作者', source: best.page, licenseUrl: best.licenseUrl, type: 'photo', width: best.width, height: best.height };
    d.imageAlt = d.imageAlt || `${d.name}（${d.cuisine}，${d.era}）`;
    if (!manifestIds.has(String(d.id))) {
      manifest.push({ id: d.id, name: d.name, file: rel, title: best.title, license: best.license, author: best.artist, sourceUrl: best.page });
      manifestIds.add(String(d.id));
    }
    ok++;
    console.log(`[${i+1}/${queue.length}] ✓ ${item.name} → ${best.title} (${best.license})`);
  } catch (e) {
    fail++;
    console.log(`[${i+1}/${queue.length}] ✗ ${item.name}: ${e.message}`);
  }
  await sleep(350);
}

fs.writeFileSync(DATA_FILE, JSON.stringify(data) + '\n', 'utf8');
fs.writeFileSync(path.join(ROOT, 'data/real_image_manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`\n完成：成功 ${ok}，失败 ${fail}，跳过 ${skipped}，总队列 ${queue.length}`);
