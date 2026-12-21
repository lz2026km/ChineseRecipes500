#!/usr/bin/env node
/**
 * 将通用填充步骤改为结合本菜食材/火候/地域的具体描述（不改变步骤数量与结构）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const EXTRA = {
  '主料洗净，按地方习惯改刀处理': d => `将${mainOf(d)}洗净，按${d.name}需要改刀`,
  '热锅下油，葱姜炝锅后下主料': d => `热锅下油，爆香葱姜后下${mainOf(d)}`,
  '按火候要求分步调味并观察成色': d => `按${d.heat || '中火'}分次调味，观察汤汁与成色`,
  '成菜后尝味校正，按当地习惯装盘': d => `尝味校正咸淡，按${d.city || d.province || '当地'}习惯装盘`,
};
const split = s => String(s || '').split(/[、,，;；]+/).map(x => x.trim()).filter(Boolean);
function mainOf(d) {
  const items = Array.isArray(d.ingredientItems) && d.ingredientItems.length
    ? d.ingredientItems.map(x => x.name)
    : split(d.ingredients);
  return items.slice(0, 2).join('、') || '主料';
}
let fixed = 0;
for (const d of data) {
  if (!Array.isArray(d.steps)) continue;
  let changed = false;
  d.steps = d.steps.map(s => {
    const text = String(s).replace(/^\d+[.．、]\s*/, '');
    const fn = EXTRA[text];
    if (!fn) return s;
    changed = true;
    return fn(d);
  }).map((s, i) => `${i + 1}. ${String(s).replace(/^\d+[.．、]\s*/, '')}`);
  if (changed) {
    d.stepDetails = d.steps.map((s, i) => ({ index: i + 1, text: String(s).replace(/^\d+[.．、]\s*/, ''), heat: d.heat || '', tip: '' }));
    fixed++;
  }
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('步骤具体化:', fixed);
