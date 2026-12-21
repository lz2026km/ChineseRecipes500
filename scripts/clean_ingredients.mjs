#!/usr/bin/env node
/** v26：清理食材字段中的 Markdown / 反引号 / 章节标记，生成规范“食材:用量”列表。幂等。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const UNITS = 'g|kg|克|千克|毫升|ml|l|升|个|只|条|块|片|勺|汤匙|茶匙|斤|两|杯|碗';
const clean = s => String(s || '').replace(/\*\*/g, '').replace(/`/g, '').replace(/#/g, '')
  .replace(/^\s*[-*+]\s+/gm, '').replace(/[（(][^)）]*[)）]/g, '').replace(/\s+/g, ' ').trim();

function parseSegments(d) {
  const raw = String(d.standardizedIngredients || d.ingredients || '');
  const parts = raw.split(/[；;\n]+/).map(clean).filter(Boolean);
  const out = []; const seen = new Set();
  for (const part of parts) {
    let s = part.replace(/^(主料|辅料|调料|主要食材|配料)[:：]\s*/, '').trim();
    s = s.replace(/^[:：]\s*/, '');
    if (!s) continue;
    const m = s.match(new RegExp(`^(.+?)[\\s:：]*(\\d+(?:\\.\\d+)?)\\s*(${UNITS})?$`, 'i'));
    let name, amount = '', unit = '';
    if (m) {
      name = clean(m[1]); amount = m[2]; unit = (m[3] || '').toLowerCase();
    } else {
      const c = s.match(/^(.*?)[:：](.*)$/);
      name = clean(c ? c[1] : s);
      amount = c ? clean(c[2]) : '';
    }
    name = name.replace(/[，,、]+$/, '').trim();
    // 去掉误入食材名的“30克 / 5枚”等量词，保留规范 amount 字段
    name = name.replace(new RegExp(`\\s*\\d+(?:\\.\\d+)?\\s*(${UNITS}|枚|根|头|瓣|颗|粒)$`, 'i'), '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, amount, unit });
  }
  return out;
}

let n = 0, changed = 0;
for (const d of data) {
  const segs = parseSegments(d);
  if (!segs.length) continue;
  const nextStd = segs.map(s => `${s.name}:${s.amount}${s.unit}`).join('；');
  const nextIng = segs.map(s => `${s.name}${s.amount ? ' ' + s.amount + s.unit : ''}`).join('、');
  const nextItems = segs.map(s => ({ name: s.name, amount: s.amount || '适量', unit: s.unit }));
  const nextShop = segs.map(s => s.name);
  if (JSON.stringify(d.standardizedIngredients) !== JSON.stringify(nextStd) ||
      JSON.stringify(d.ingredientItems) !== JSON.stringify(nextItems)) changed++;
  d.standardizedIngredients = nextStd;
  d.ingredients = nextIng;
  d.ingredientItems = nextItems;
  d.shoppingItems = nextShop;
  for (const f of ['description', 'history', 'tips', 'sourceText', 'story']) {
    if (typeof d[f] === 'string') d[f] = clean(d[f]);
  }
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ processed: n, changed, stillMarkdown: data.filter(d => /\*\*|`/.test(String(d.ingredients || '') + String(d.standardizedIngredients || ''))).length }));
