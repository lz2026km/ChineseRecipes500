#!/usr/bin/env node
/** 核验可访问的官方/权威来源 URL，并回写 sourceStatus。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const SKIP_HOST = ['baike.baidu.com','zh.wikipedia.org','www.xiachufang.com','www.baidu.com'];
const urls = new Set();
for (const d of data) for (const s of d.sources||[]) {
  if (!s.url) continue;
  try { const h = new URL(s.url).hostname; if (!SKIP_HOST.includes(h)) urls.add(s.url); } catch(e){}
}
const status = {};
for (const url of urls) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent':'Mozilla/5.0 ChineseRecipes500 audit' } });
    status[url] = r.ok ? '可访问' : ('HTTP ' + r.status);
  } catch (e) { status[url] = '不可达'; }
}
let verified = 0;
for (const d of data) {
  const checks = (d.sources||[]).filter(s => s.url && status[s.url] === '可访问');
  for (const s of d.sources||[]) if (s.url && status[s.url]) s.status = status[s.url];
  d.sourceStatus = checks.length ? '官方来源可访问' : '来源未核验';
  if (checks.length) { d.reviewStatus = '部分核验'; verified++; }
}
fs.writeFileSync(FILE, JSON.stringify(data)+'\n','utf8');
fs.mkdirSync(path.join(ROOT,'reports'),{recursive:true});
fs.writeFileSync(path.join(ROOT,'reports/source_verification.json'),JSON.stringify({checked:urls.size,status,verifiedDishes:verified,total:data.length},null,2)+'\n','utf8');
console.log('核验URL:',urls.size,'官方来源可访问菜谱:',verified,'/',data.length);
