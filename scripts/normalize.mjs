#!/usr/bin/env node
/**
 * v8 数据规范化脚本（零依赖，可重复运行）
 * 用法：node scripts/normalize.mjs
 * 输入/输出：同目录上一级 recipes_data.json（原地规范化，幂等）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.resolve(process.argv[2] || path.join(ROOT, 'recipes_data.json'));

const report = {
  total: 0,
  idToString: 0,
  difficultyNormalized: 0,
  effectsNormalized: 0,
  stepsNormalized: 0,
  utensilsNormalized: 0,
  categoryNormalized: 0,
  eraNormalized: 0,
  authorCleaned: 0,
  descriptionFixed: 0,
  mojibakeFixed: 0,
};

let raw;
try {
  raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
} catch (e) {
  console.error('读取 recipes_data.json 失败:', e.message);
  process.exit(1);
}
if (!Array.isArray(raw)) {
  console.error('recipes_data.json 顶层必须是数组');
  process.exit(1);
}

// ── 难度文本 -> 1..5 ──
const DIFFICULTY_TEXT = {
  '低': 1, '简单': 1, '易': 1, '容易': 1,
  '中': 2, '中等': 2, '一般': 2,
  '较难': 3, '偏高': 3,
  '高': 4, '困难': 4, '复杂': 4,
  '极高': 5, '极难': 5, '非常困难': 5,
};
function toDifficulty(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.min(5, Math.max(1, Math.round(v)));
  const key = String(v == null ? '' : v).trim();
  return DIFFICULTY_TEXT[key] || 2;
}

// ── 分类归一 ──
const CATEGORY_GROUPS = [
  '🥚 蛋奶', '🍶 酒饮', '🍰 甜点', '🌿 药膳', '🏛️ 官府菜', '🍲 汤羹',
  '🐟 水产', '🍚 主食', '🧈 豆制品', '🥩 肉禽', '🥬 蔬菜', '🍽️ 其他',
];
const CATEGORY_RULES = [
  [/蛋|奶制品|乳品/, '🥚 蛋奶'],
  [/酒|茶饮|饮品|饮料|宫廷酒/, '🍶 酒饮'],
  [/月饼|甜点|甜品|糖果|蜜饯|糕点|点心|汤圆|汤团|粽子|米糕|冰糖|甜食|糖水/, '🍰 甜点'],
  [/药膳|养生|滋补|食疗/, '🌿 药膳'],
  [/宫廷|官府|贵族|贾府|孔府|谭家|随园|满汉全席|礼仪料理|高档料理|高级料理|造型菜/, '🏛️ 官府菜'],
  [/汤|羹|炖汤|汤品|羹汤/, '🍲 汤羹'],
  [/鱼|虾|蟹|贝|海参|鲍鱼|鳗|鳝|甲鱼|鳖|鱼翅|螺|水产|海鲜|鱼丸|鱼皮|鱼头|小鱼|干贝/, '🐟 水产'],
  [/米|面|粥|饭|粉|饺|馄饨|馒头|蒸包|烧饼|夹馍|饼|粽|主食|面食|盖浇饭|米粉|米线|糕点/, '🍚 主食'],
  [/豆|腐|豆类/, '🧈 豆制品'],
  [/猪|牛|羊|鸡|鸭|鹅|鸽|鹿|兔|蛇|狗|野味|禽|肉|下水|肝|肚|肠|腊肉|排骨|荤菜|肉食|烧烤|火锅|蒸菜|煮菜|炒菜|凉菜|冷盘|凉盘/, '🥩 肉禽'],
  [/蔬|菜|瓜|茄|笋|菌|菇|辛香|葱|姜|蒜|椒|白菜|藕|薯|芋|玉米|萝卜|根茎|野菜|素食|素菜|腌菜|小菜|水果|野菜/, '🥬 蔬菜'],
];
function toCategory(rawCategory) {
  const s = String(rawCategory || '').replace(/^[^\p{Script=Han}\p{Script=Latin}\p{N}]+/u, '').trim();
  if (!s) return '🍽️ 其他';
  for (const [re, group] of CATEGORY_RULES) if (re.test(s)) return group;
  return '🍽️ 其他';
}

// ── 朝代归一 ──
const ERA_MAP = {
  '先秦·汉·魏晋': '先秦·汉·魏晋', '先秦': '先秦·汉·魏晋', '汉代': '先秦·汉·魏晋', '魏晋': '先秦·汉·魏晋',
  '唐代': '唐代', '唐代（续）': '唐代',
  '宋代': '宋代', '宋代（续）': '宋代',
  '元代': '元代', '明代': '明代', '清代': '清代',
  '近代': '近代·现代', '近代·现代': '近代·现代',
};
function toEra(v) {
  const s = String(v || '').trim();
  return ERA_MAP[s] || '近代·现代';
}

function splitList(v, splitter) {
  if (Array.isArray(v)) return v.map(x => String(x).trim()).filter(Boolean);
  if (v == null) return [];
  return String(v).split(splitter).map(x => x.trim()).filter(Boolean);
}
function stripNumber(s) {
  return String(s).replace(/^\s*\d+\s*[.．、)]\s*/, '').trim();
}
function cleanAuthor(v) {
  if (!v) return '不详';
  const first = String(v).split(/\n\*\*/)[0].replace(/^\*\*作者\*\*[:：]\s*/, '').trim();
  return first || '不详';
}
function fixText(v) {
  if (Array.isArray(v)) return v.map(fixText);
  if (typeof v !== 'string') return v;
  return v.replace(/蒸鱼\ufffder油/g, '蒸鱼豉油').replace(/\ufffd/g, '');
}

const seenIds = new Set();
const output = raw.map((d, i) => {
  const item = { ...d };

  // id 统一为字符串
  const id = String(item.id == null ? `unknown-${i}` : item.id).trim();
  if (typeof item.id !== 'string') report.idToString++;
  item.id = id;
  if (seenIds.has(id)) throw new Error(`重复 id: ${id}`);
  seenIds.add(id);

  // 难度
  const oldDiff = item.difficulty;
  item.difficulty = toDifficulty(oldDiff);
  if (oldDiff !== item.difficulty) report.difficultyNormalized++;

  // 功效 -> 数组
  if (!Array.isArray(item.effects)) {
    item.effects = splitList(item.effects, /[，,、;；]+/);
    report.effectsNormalized++;
  }

  // 步骤 -> 去序号字符串数组
  if (!Array.isArray(item.steps)) {
    item.steps = splitList(item.steps, /\r?\n/).map(stripNumber).filter(Boolean);
    report.stepsNormalized++;
  } else {
    item.steps = item.steps.map(stripNumber).filter(Boolean);
  }

  // 厨具 -> 数组
  if (!Array.isArray(item.utensils)) {
    item.utensils = splitList(item.utensils, /[,，、]+/);
    report.utensilsNormalized++;
  }

  // 分类：保留原值，新增归一字段
  item.categoryRaw = String(item.categoryRaw ?? item.category ?? '').trim();
  const group = toCategory(item.categoryRaw);
  if (item.category !== group) report.categoryNormalized++;
  item.category = group;

  // 朝代：保留原值，新增归一字段
  item.eraRaw = String(item.eraRaw ?? item.era ?? '').trim();
  const era = toEra(item.eraRaw);
  if (item.era !== era) report.eraNormalized++;
  item.era = era;

  // 作者字段清洗（移除混入的原料/步骤）
  const cleanedAuthor = cleanAuthor(item.author);
  if (cleanedAuthor !== item.author) report.authorCleaned++;
  item.author = cleanedAuthor;

  // 描述中数组被字符串化的修正
  if (/\[[^\]]*['"]/.test(item.description || '')) {
    const ing = Array.isArray(item.ingredients) ? item.ingredients.join('、') : String(item.ingredients || '');
    item.description = String(item.description).replace(/\[[^\]]*\]/, ing);
    report.descriptionFixed++;
  }

  // 乱码修复
  for (const k of Object.keys(item)) {
    const before = JSON.stringify(item[k]);
    const fixed = fixText(item[k]);
    if (JSON.stringify(fixed) !== before) {
      report.mojibakeFixed++;
      item[k] = fixed;
    }
  }

  report.total++;
  return item;
});

fs.writeFileSync(DATA_FILE, JSON.stringify(output) + '\n', 'utf8');
console.log('规范化完成：');
for (const [k, v] of Object.entries(report)) console.log(`  ${k}: ${v}`);
console.log(`输出: ${DATA_FILE} (${(fs.statSync(DATA_FILE).size / 1024).toFixed(1)} KB)`);
