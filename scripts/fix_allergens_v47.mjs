#!/usr/bin/env node
/**
 * v47：补齐「无已知常见过敏原」条目中漏标的常见过敏原（幂等）
 * - 香油 / 芝麻 / 麻油 / 麻酱 → 芝麻
 * - 炼乳 → 牛奶
 * - 毛豆 → 大豆
 * - 酱油 / 生抽 / 老抽 / 甜面酱 / 黄豆酱 / 豆瓣酱 → 大豆
 * - 甜面酱 / 黄豆酱 / 薄饼 → 麸质
 * 并把「无已知常见过敏原」替换为实际过敏原，补充「过敏体质者慎食」提示。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const RULES = [
  [/香油|芝麻酱|芝麻油|芝麻|麻油|麻酱/, '芝麻'],
  [/炼乳/, '牛奶'],
  [/毛豆/, '大豆'],
  [/酱油|生抽|老抽|甜面酱|黄豆酱|豆瓣酱/, '大豆'],
  [/甜面酱|黄豆酱|薄饼/, '麸质'],
];
let changed = 0;
const log = [];
for (const d of data) {
  const al = Array.isArray(d.allergens) ? d.allergens : [];
  if (!al.includes('无已知常见过敏原')) continue;
  const ing = String(d.ingredients || '');
  const add = [];
  for (const [re, name] of RULES) if (re.test(ing) && !add.includes(name)) add.push(name);
  if (!add.length) continue;
  d.allergens = [...al.filter(a => a !== '无已知常见过敏原'), ...add.filter(a => !al.includes(a))];
  d.suitable = Array.isArray(d.suitable) ? d.suitable : [];
  if (!d.suitable.some(s => /过敏/.test(s))) d.suitable.push('过敏体质者慎食');
  d.sourceMeta = { ...(d.sourceMeta || {}), allergenFixedAt: '2026-12-22' };
  changed++;
  log.push(`${d.id} ${d.name}: ${d.allergens.join('/')}`);
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ changed, total: data.length, remainingNoKnown: data.filter(d => (d.allergens || []).includes('无已知常见过敏原')).length }));
console.log(log.join('\n'));
