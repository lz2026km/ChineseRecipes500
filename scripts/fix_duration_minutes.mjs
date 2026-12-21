#!/usr/bin/env node
/**
 * v46：按 duration 文本重新计算可解析的 durationMinutes（幂等）
 * - 分钟 / 小时 → 分钟
 * - X天 / X-Y天 → 取中间值换算分钟（1 天 = 1440 分钟）
 * - X个月 → 1 个月按 30 天（43200 分钟）
 * - “数天 / 数日”等无数值文本保持 null
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

export function parseDurationMinutes(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:[-~至到](\d+(?:\.\d+)?))?\s*天/);
  if (m) { const a = parseFloat(m[1]), b = m[2] ? parseFloat(m[2]) : a; return Math.round((a + b) / 2 * 1440); }
  m = s.match(/^(\d+(?:\.\d+)?)\s*个月/);
  if (m) return Math.round(parseFloat(m[1]) * 43200);
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:[-~至到](\d+(?:\.\d+)?))?\s*(分钟|小时)/);
  if (m) {
    const a = parseFloat(m[1]), b = m[2] ? parseFloat(m[2]) : a;
    return Math.round((a + b) / 2 * (m[3] === '小时' ? 60 : 1));
  }
  return null;
}

let changed = 0;
for (const d of data) {
  const v = parseDurationMinutes(d.duration);
  if (v !== null && v !== d.durationMinutes) {
    d.durationMinutes = v;
    d.sourceMeta = { ...(d.sourceMeta || {}), durationFixedAt: '2026-12-21' };
    changed++;
  }
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ changed, total: data.length, durationNull: data.filter(d => d.durationMinutes == null).length }));
