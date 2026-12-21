#!/usr/bin/env node
/**
 * v8 数据校验脚本（零依赖）
 * 用法：node scripts/validate.mjs [数据文件]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.resolve(process.argv[2] || path.join(ROOT, 'recipes_data.json'));
const CATEGORIES = [
  '🥚 蛋奶', '🍶 酒饮', '🍰 甜点', '🌿 药膳', '🏛️ 官府菜', '🍲 汤羹',
  '🐟 水产', '🍚 主食', '🧈 豆制品', '🥩 肉禽', '🥬 蔬菜', '🍽️ 其他', '🧂 咸菜',
];
const ERAS = ['先秦·汉·魏晋', '唐代', '宋代', '元代', '明代', '清代', '近代·现代'];
const REQUIRED = ['id','name','province','city','era','category','author','source','tips','cuisine','difficulty','heat','duration','utensils','sourceText','effects','ingredients','steps','history','description','standardizedIngredients','nutritionTags','allergens','suitable'];

let data;
try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); }
catch (e) { console.error('JSON 解析失败:', e.message); process.exit(1); }
if (!Array.isArray(data)) { console.error('顶层必须是数组'); process.exit(1); }

const errors = [];
const counts = { category: {}, era: {}, difficulty: {} };
const ids = new Set();
for (const [i, d] of data.entries()) {
  const tag = `第${i + 1}项 [${d?.id}]`;
  for (const k of REQUIRED) if (!(k in d)) errors.push(`${tag} 缺字段 ${k}`);
  if (typeof d.id !== 'string') errors.push(`${tag} id 不是字符串`);
  if (ids.has(d.id)) errors.push(`${tag} id 重复`);
  ids.add(d.id);
  if (!d.name || !String(d.name).trim()) errors.push(`${tag} name 为空`);
  if (!Number.isInteger(d.difficulty) || d.difficulty < 1 || d.difficulty > 5) errors.push(`${tag} difficulty 非法: ${d.difficulty}`);
  if (!Array.isArray(d.effects)) errors.push(`${tag} effects 不是数组`);
  if (!Array.isArray(d.steps) || !d.steps.length) errors.push(`${tag} steps 不是非空数组`);
  if (!Array.isArray(d.utensils)) errors.push(`${tag} utensils 不是数组`);
  if (!CATEGORIES.includes(d.category)) errors.push(`${tag} category 非法: ${d.category}`);
  if (!ERAS.includes(d.era)) errors.push(`${tag} era 非法: ${d.era}`);
  if (/\*\*|\ufffd|原料\*\*|步骤\*\*/.test(String(d.author || ''))) errors.push(`${tag} author 仍含 Markdown/乱码`);
  for (const k of Object.keys(d)) if (typeof d[k] === 'string' && d[k].includes('\ufffd')) errors.push(`${tag} ${k} 含乱码`);
  counts.category[d.category] = (counts.category[d.category] || 0) + 1;
  counts.era[d.era] = (counts.era[d.era] || 0) + 1;
  counts.difficulty[d.difficulty] = (counts.difficulty[d.difficulty] || 0) + 1;
}

console.log('菜谱总数:', data.length);
console.log('分类分布:', JSON.stringify(counts.category));
console.log('朝代分布:', JSON.stringify(counts.era));
console.log('难度分布:', JSON.stringify(counts.difficulty));
console.log('带图片:', data.filter(d => !!d.image).length);
console.log('带诗词字段:', data.filter(d => !!d.poem).length);
if (errors.length) {
  console.error(`\n校验失败，共 ${errors.length} 项错误：`);
  errors.slice(0, 40).forEach(e => console.error('  - ' + e));
  if (errors.length > 40) console.error(`  ... 另有 ${errors.length - 40} 项`);
  process.exit(1);
}
console.log('\n校验通过 ✓');
