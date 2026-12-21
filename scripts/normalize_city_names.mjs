#!/usr/bin/env node
/** 城市名归一：去除“自治州/地区/盟/市”及民族修饰，避免同城重复磁贴。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

function shortCity(c) {
  let s = String(c || '').trim();
  if (!s || s === '待考') return s;
  // 自治州：红河哈尼族彝族自治州 → 红河
  let m = s.match(/^(.+)(?:[\u4e00-\u9fa5]{1,3}族)+自治州$/);
  if (m) return m[1];
  // 地区 / 盟 / 市
  s = s.replace(/(地区|自治州|盟|市)$/, '');
  return s.length > 1 ? s : String(c);
}

const REPAIR = {
  '红河哈尼族彝族自治州':'红河', '文山壮族苗族自治州':'文山',
  '德宏傣族景颇族自治州':'德宏', '怒江傈僳族自治州':'怒江',
  '阿坝藏族羌族自治州':'阿坝', '甘孜藏族自治州':'甘孜',
  '凉山彝族自治州':'凉山', '临夏回族自治州':'临夏', '甘南藏族自治州':'甘南',
};
let changed = 0;
for (const d of data) {
  let old = d.cityFull || d.city;
  if (REPAIR[old]) old = REPAIR[old];
  const next = shortCity(old);
  if (next !== (d.city || '')) {
    d.cityFull = old;
    d.city = next;
    d.locality = [d.province, next, d.county, d.town].filter(x => x && x !== '待考').join('·');
    if (Array.isArray(d.searchKeywords)) d.searchKeywords = [...new Set(d.searchKeywords.map(k => k === old ? next : k))];
    changed++;
  }
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('归一城市名:', changed);
console.log('云南城市:', [...new Set(data.filter(d => d.province === '云南').map(d => d.city))].join(','));
