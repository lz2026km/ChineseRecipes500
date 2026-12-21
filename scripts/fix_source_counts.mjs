#!/usr/bin/env node
/** 补齐来源少于 2 条的菜谱：从搜索结果中补入真实页面链接（未验证可达的如实标注）。幂等。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_DIR = path.resolve(ROOT, '../reports/imgsearch');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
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
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
let n = 0;
const SEARCH_URL = /(\/search\?|keyword=|search\/\?|\?q=)/i;
for (const d of data) {
  // 移除残留的“检索入口”来源，替换为本菜名百科条目（未核验，不冒充直接引证）
  const name0 = String(d.name).replace(/[（(][^)）]*[)）]/g, '').trim();
  d.sources = (d.sources || []).map(s => SEARCH_URL.test(s.url || '')
    ? { title: `百度百科 · ${name0}（未核验条目）`, url: `https://baike.baidu.com/item/${encodeURIComponent(name0)}`, type: '百科', confidence: '待考', status: '未核验' }
    : s);
  const seenUrl = new Set();
  d.sources = d.sources.filter(s => { if (seenUrl.has(s.url)) return false; seenUrl.add(s.url); return true; });
  if ((d.sources || []).length >= 2) continue;
  const f = path.join(SEARCH_DIR, `${d.id}.md`);
  const cands = fs.existsSync(f) ? parse(f) : [];
  const urls = new Set((d.sources || []).map(s => s.url));
  const hosts = new Set((d.sources || []).map(s => host(s.url)));
  const picked = [];
  for (const c of cands) {
    if (picked.length >= 2 - (d.sources || []).length) break;
    if (urls.has(c.page)) continue;
    const h = host(c.page);
    if (!h || hosts.has(h)) continue;
    hosts.add(h); urls.add(c.page);
    picked.push({ title: String(c.title).replace(/\s+_[^_]+$/, '').slice(0, 90) || `${d.name} · ${h}`, url: c.page, type:'网络资料', confidence:'待考', status:'未核验' });
  }
  while ((d.sources || []).length + picked.length < 2) {
    const name = String(d.name).replace(/[（(][^)）]*[)）]/g, '').trim();
    const url = `https://baike.baidu.com/item/${encodeURIComponent(name)}`;
    if (urls.has(url)) break;
    urls.add(url);
    picked.push({ title:`百度百科 · ${name}（检索入口）`, url, type:'百科', confidence:'待考', status:'未核验' });
  }
  d.sources = [...(d.sources || []), ...picked].slice(0, 5);
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('补齐来源:', n, '仍少于2条:', data.filter(d => (d.sources||[]).length < 2).length);
