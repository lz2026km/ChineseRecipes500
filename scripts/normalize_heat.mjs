#!/usr/bin/env node
/**
 * v29：规范化火候字段。
 * “平 / 温”并非火候描述（疑似混入药性用词），按步骤关键词与分类推断真实火候。
 * 幂等：只处理 heat 为 平 / 温 / 空 的记录。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

function inferHeat(d) {
  const text = [...(d.steps || []), d.tips || '', d.name || ''].join(' ');
  if (/蒸|上锅|笼屉/.test(text)) return '足汽蒸制';
  if (/烤|烤箱|炉中/.test(text)) return '中高温烤';
  if (/油炸|炸至|六成油温/.test(text)) return '六成油温';
  if (/爆炒|旺火|大火快炒/.test(text)) return '旺火快炒';
  if (/煎/.test(text)) return '中小火煎';
  if (/卤/.test(text)) return '卤水小火';
  if (/炖|煨|慢火|小火/.test(text)) return '小火慢炖';
  if (/焖/.test(text)) return '中火焖煮';
  if (/凉拌|拌入|拌匀/.test(text)) return '冷拌';
  if (/腌|酱渍|浸泡/.test(text)) return '常温腌制';
  if (/煮|汤|羹|烧开|煮沸/.test(text)) return '中火煮制';
  if (/炒/.test(text)) return '中火翻炒';
  const cat = String(d.category || '');
  if (/甜点/.test(cat)) return '中火煮制';
  if (/酒饮/.test(cat)) return '常温调制';
  if (/蔬菜/.test(cat)) return '旺火快炒';
  if (/水产|肉禽|蛋奶/.test(cat)) return '中火煮制';
  return '中火煮制';
}

let changed = 0;
const dist = {};
for (const d of data) {
  if (!['平', '温', '', null, undefined].includes(d.heat)) continue;
  d.heat = inferHeat(d);
  dist[d.heat] = (dist[d.heat] || 0) + 1;
  changed++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
const all = {};
for (const d of data) all[d.heat] = (all[d.heat] || 0) + 1;
console.log(JSON.stringify({ changed, newHeat: dist, distinctHeat: Object.keys(all).length }));
