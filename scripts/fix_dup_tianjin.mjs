#!/usr/bin/env node
/** 删除改名后与既有“天津八宝菜”重复的记录。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const seen = new Set();
const out = [];
let removed = 0;
for (const d of data) {
  const key = d.name;
  if (key === '天津八宝菜' && seen.has(key)) { removed++; continue; }
  seen.add(key);
  out.push(d);
}
fs.writeFileSync(FILE, JSON.stringify(out) + '\n', 'utf8');
console.log('删除重复:', removed, '总数:', out.length);
