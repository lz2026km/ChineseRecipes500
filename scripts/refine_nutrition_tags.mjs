#!/usr/bin/env node
/**
 * v29：细化剩余“均衡营养”标签，只改 nutritionTags，不动 effects / 过敏原 / 适宜人群。
 * 依据食材文本补充更具体的标签；确实无法判断时保留“均衡营养”。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const MEAT = /(肉(?!桂)|鸡|鸭|鹅|鱼|虾|蟹|贝|海参|鲍鱼|肝|排骨|蹄|肚|肠|蛋)/;
const DAIRY = /(牛奶|奶油|奶酪|黄油|酸奶|奶粉)/;
const PLANT = /(菜|瓜|豆|笋|菌|菇|木耳|海带|藕|萝卜|茄|椒|葱|蒜|姜|芹|韭|薯)/;

let changed = 0;
for (const d of data) {
  if (!(d.nutritionTags || []).includes('均衡营养')) continue;
  const t = [d.name, d.ingredients, ...(d.ingredientItems || []).map(i => i && i.name)].filter(Boolean).join(' ');
  const tags = (d.nutritionTags || []).filter(x => x !== '均衡营养');
  if (MEAT.test(t)) tags.push('高蛋白');
  if (DAIRY.test(t)) tags.push('高钙');
  if (PLANT.test(t)) tags.push('高纤维');
  if (/(糖|蜜|甜|酒酿|冰糖)/.test(t)) tags.push('甜味');
  if (!tags.length) continue;
  d.nutritionTags = [...new Set(tags)].slice(0, 4);
  changed++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ changed, remainingGeneric: data.filter(d => (d.nutritionTags || []).includes('均衡营养')).length }));
