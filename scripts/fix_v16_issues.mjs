#!/usr/bin/env node
/** 修复 v16 审计问题：县区乱码、重复的通用咸菜名。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let fixed = 0;
for (const d of data) {
  if (String(d.id) === 'x052') {
    d.county = '天宁区';
    d.locality = [d.province, d.city, d.county, d.town].filter(Boolean).join('·');
    fixed++;
  }
  // 芜湖腌菜与已收录的“芜湖香菜”重复，删除后者更具体的通用项
  if (String(d.id) === 'x062') d._drop = true;
}
const out = data.filter(d => !d._drop);
for (const d of out) delete d._drop;
fs.writeFileSync(FILE, JSON.stringify(out) + '\n', 'utf8');
console.log('修复:', fixed, '删除:', data.length - out.length, '总数:', out.length);
