#!/usr/bin/env node
/**
 * v37：统一计量单位为中文（g→克、kg→千克、ml→毫升、l→升），并重建
 * standardizedIngredients / ingredients。幂等。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const MAP = { g: '克', kg: '千克', ml: '毫升', l: '升', G: '克', KG: '千克', ML: '毫升', L: '升' };
let changed = 0;
for (const d of data) {
  const items = d.ingredientItems || [];
  if (!items.length) continue;
  let touched = false;
  for (const it of items) {
    const u = String(it.unit || '');
    if (MAP[u]) { it.unit = MAP[u]; touched = true; }
  }
  if (!touched) continue;
  d.ingredientItems = items;
  d.standardizedIngredients = items.map(i => `${i.name}:${i.amount}${i.unit || ''}`).join('；');
  d.ingredients = items.map(i => `${i.name}${i.amount && i.amount !== '适量' ? ' ' + i.amount + (i.unit || '') : ''}`).join('、');
  changed++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
const left = data.filter(d => (d.ingredientItems || []).some(i => /^(g|kg|ml|l)$/i.test(String(i.unit || '')))).length;
console.log(JSON.stringify({ changed, remainingLatinUnits: left }));
