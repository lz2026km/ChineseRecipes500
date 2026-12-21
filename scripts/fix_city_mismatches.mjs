#!/usr/bin/env node
/** 修复 v13 城市回填造成的跨省错配（基于只读审计结果）。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const fixes = {
  '344':  { province:'四川', city:'成都' },
  '358':  { province:'四川', city:'成都' },
  '313':  { province:'江苏', city:'扬州' },
  '415':  { province:'浙江', city:'绍兴' },
  '450':  { province:'四川', city:'宜宾' },
  '453':  { province:'云南', city:'昆明' },
  '455':  { province:'湖南', city:'长沙' },
  'r678': { province:'福建', city:'厦门' },
  'n057': { province:'福建', city:'厦门' },
  '818':  { province:'天津', city:'河西' },
  'n148': { province:'黑龙江', city:'哈尔滨' },
  'p373': { province:'黑龙江', city:'大兴安岭地区' },
};
let n = 0;
for (const d of data) {
  const f = fixes[String(d.id)];
  if (!f) continue;
  d.province = f.province; d.city = f.city;
  d.cityStatus = '人工校正';
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('修正跨省错配:', n);
