#!/usr/bin/env node
/** 恢复 git HEAD 中原有的丰富功效词，并与 v22 推导结果合并（去重、最多 4 项）。 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const raw = execFileSync('git', ['show', 'HEAD:recipes_data.json'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' });
const original = JSON.parse(raw);
const byId = new Map(original.map(d => [String(d.id), d]));
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const GENERIC = new Set(['均衡营养']);
let n = 0;
for (const d of data) {
  const old = byId.get(String(d.id));
  const oldRaw = old?.effects;
  const oldList = Array.isArray(oldRaw) ? oldRaw : String(oldRaw || '').split(/[、,，]/).map(s => s.trim()).filter(Boolean);
  const oldEff = oldList.filter(e => e && !GENERIC.has(e));
  const merged = [...new Set([...oldEff, ...(d.effects || [])])].filter(Boolean).slice(0, 4);
  if (merged.length && JSON.stringify(merged) !== JSON.stringify(d.effects)) { d.effects = merged; n++; }
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
const s = new Set(); data.forEach(d => (d.effects || []).forEach(e => s.add(e)));
console.log(JSON.stringify({ merged: n, uniqueEffects: s.size }));
