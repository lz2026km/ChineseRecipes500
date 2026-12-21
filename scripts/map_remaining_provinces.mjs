#!/usr/bin/env node
/** 将可明确归属的“全国”菜系映射到省份（孔府菜→山东、谭家菜→北京、随园菜→江苏）。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const MAP = {
  '孔府菜': { province:'山东', city:'济宁' },
  '谭家菜': { province:'北京', city:'北京' },
  '随园菜': { province:'江苏', city:'南京' },
};
let n = 0;
for (const d of data) {
  const m = MAP[d.cuisine];
  if (!m || d.province !== '全国') continue;
  d.province = m.province;
  if (!d.city || d.city === '待考') d.city = m.city;
  d.locality = [d.province, d.city, d.county, d.town].filter(x => x && x !== '待考').join('·');
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('省份归属补全:', n);
