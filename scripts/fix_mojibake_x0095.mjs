#!/usr/bin/env node
/** 修复 x0095 的乱码置信度字段。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let n = 0;
for (const d of data) {
  if (String(d.id) !== 'x0095') continue;
  d.storyConfidence = '待考';
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('修复:', n);
