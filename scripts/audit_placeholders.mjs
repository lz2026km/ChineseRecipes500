#!/usr/bin/env node
/** 审计敷衍占位菜名，生成 reports/placeholder_audit.json */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes_data.json'), 'utf8'));
const GENERIC = /(炖菜|小炒|蒸菜|汤羹|卤味|烧烤|面食|糕点|凉拌|焖菜|腌菜|炸货)\d*$/;
const bad = data.filter(d => GENERIC.test(d.name || ''));
const byProv = {};
for (const d of bad) (byProv[d.province] = byProv[d.province] || []).push({ id:d.id, name:d.name, city:d.city, county:d.county, town:d.town });
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'reports/placeholder_audit.json'), JSON.stringify({
  total: bad.length,
  byProvince: Object.fromEntries(Object.entries(byProv).map(([k,v]) => [k, v.length])),
  zhaotong: byProv['云南']?.filter(x => x.city === '昭通') || [],
  items: bad,
}, null, 2) + '\n', 'utf8');
console.log('占位菜名总数:', bad.length);
console.log('云南:', byProv['云南']?.length || 0, '昭通:', (byProv['云南']||[]).filter(x=>x.city==='昭通').length);
