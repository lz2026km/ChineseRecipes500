#!/usr/bin/env node
/**
 * v9.1 字段补全：为早期菜谱补齐 cardBadges / logicTags / searchKeywords /
 * shoppingItems / allergens（幂等，只填缺失项）。
 * 用法：node scripts/enrich_fields.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const stat = { badges: 0, logic: 0, keywords: 0, shopping: 0, allergens: 0 };
const split = v => String(v||'').split(/[、,，;；]+/).map(s=>s.trim()).filter(Boolean);

for (const d of data) {
  const ing = split(d.ingredients);
  if (!Array.isArray(d.cardBadges) || !d.cardBadges.length) {
    const first = /宫廷|官府|御|贵族/.test(d.cuisine||'') ? '宫廷名馔' : (/药膳|养生/.test(d.cuisine||'') ? '药膳养生' : '传统名菜');
    const second = d.difficulty <= 2 ? '家常快手' : d.difficulty >= 4 ? '宴客硬菜' : '地方风味';
    d.cardBadges = [first, second]; stat.badges++;
  }
  if (!Array.isArray(d.logicTags) || !d.logicTags.length) {
    d.logicTags = [d.difficulty <= 2 ? '家常' : d.difficulty >= 4 ? '宴客' : '节令', /汤|羹/.test(d.category) ? '汤羹' : '下饭'];
    stat.logic++;
  }
  if (!Array.isArray(d.searchKeywords) || !d.searchKeywords.length) {
    d.searchKeywords = [...new Set([d.name, d.cuisine, d.categoryRaw, ...ing.slice(0,5)].filter(Boolean))];
    stat.keywords++;
  }
  if (!Array.isArray(d.shoppingItems) || !d.shoppingItems.length) {
    d.shoppingItems = ing; stat.shopping++;
  }
  if (!Array.isArray(d.allergens) || !d.allergens.length) {
    const s = String(d.ingredients||'');
    const a = [];
    if (/面粉|小麦|面条|馒头|饼|面筋/.test(s)) a.push('麸质');
    if (/鸡蛋|蛋清|蛋黄|鸭蛋/.test(s)) a.push('鸡蛋');
    if (/豆腐|豆豉|黄豆|大豆|豆浆|腐竹/.test(s)) a.push('大豆');
    if (/花生/.test(s)) a.push('花生');
    if (/牛奶|奶油|奶酪|乳/.test(s)) a.push('牛奶');
    if (/虾|蟹|贝|蚝|螺/.test(s)) a.push('甲壳类/贝类');
    else if (/鱼/.test(s)) a.push('鱼类');
    d.allergens = a; stat.allergens++;
  }
}
fs.writeFileSync(FILE, JSON.stringify(data)+'\n', 'utf8');
console.log('字段补全：', JSON.stringify(stat));
