#!/usr/bin/env node
/**
 * v22：营养 / 过敏原 / 适宜人群精准化。
 * 依据 ingredients、ingredientItems、standardizedIngredients、菜名与 category 推导，
 * 修正 1200+ 道“无已知常见过敏原”与“人人皆宜”的错误标注。
 * 幂等：只覆盖推导结果，不编造医学功效。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const ALLERGEN_RULES = [
  ['花生', /(花生|落花生)/],
  ['芝麻', /(芝麻|麻酱|麻仁)/],
  ['坚果', /(核桃|杏仁|腰果|榛子|开心果|碧根果|夏威夷果|松子)/],
  ['牛奶', /(牛奶|奶油|奶酪|乳酪|黄油|酸奶|奶粉|鲜奶)/],
  ['鸡蛋', /(鸡蛋|蛋清|蛋黄|蛋液|鸭蛋|鹅蛋|皮蛋|咸蛋)/],
  ['大豆', /(大豆|黄豆|豆腐|豆豉|豆瓣|酱油|豆浆|腐乳|豆干|素鸡|腐竹|豆皮|豆芽)/],
  ['鱼类', /(鱼|鱼露|鱼酱|明太鱼|鲅鱼|咸鱼)/],
  ['甲壳类/贝类', /(虾|蟹|贝|蚝|蛤|扇贝|蛏|鱿鱼|墨鱼|章鱼|海参|海蜇)/],
  ['麸质', /(面粉|小麦|面条|馒头|包子|饺子|馄饨|面筋|面皮|春卷皮|烧麦皮|大饼|油条|面包|糕粉)/],
];
const HIGH_PROTEIN = /(猪肉|牛肉|羊肉|鸡肉|鸭肉|鸡胸|排骨|五花肉|里脊|猪肝|鱼|虾|蟹|海参|鲍鱼|鸡蛋|蛋清|豆腐|腐竹|瘦肉|蹄筋)/;
const HIGH_CARB = /(大米|糯米|米粉|面粉|面条|馒头|包子|米饭|粥|土豆|红薯|山药|莲子|粉丝|年糕|糕点|糖|冰糖|红糖|蜂蜜)/;
const HIGH_FIBER = /(白菜|萝卜|青菜|芹菜|菠菜|韭菜|笋|木耳|香菇|蘑菇|海带|豆角|蕨菜|莴笋|苦瓜|冬瓜|南瓜|玉米|杂粮|燕麦)/;
const HIGH_CALCIUM = /(牛奶|奶酪|豆腐|虾皮|小鱼|芝麻酱|黑芝麻|芥蓝|油菜)/;
const SWEET = /(白糖|红糖|冰糖|蜂蜜|糖浆|甜味|蜜汁|蜜饯|甜面酱)/;
const SALTY = /(腌|酱菜|盐渍|咸菜|腊|火腿|香肠|酱瓜|榨菜|梅干菜|雪里蕻|泡菜|豆瓣酱)/;
const HIGH_PURINE = /(动物内脏|猪肝|鸡肝|鸭肝|脑|浓汤|肉汤|海鲜|沙丁鱼|凤尾鱼|啤酒)/;
const STIMULANT = /(辣椒|花椒|咖啡|浓茶|烈酒|白酒|大量生姜)/;

const textOf = d => [
  d.name, d.ingredients, d.standardizedIngredients,
  ...(d.ingredientItems || []).map(i => i && i.name),
  ...(d.shoppingItems || []),
  ...(d.searchKeywords || []).slice(0, 4),
].filter(Boolean).join(' ');

let n = 0;
const changed = { allergens: 0, nutritionTags: 0, effects: 0, suitable: 0 };
for (const d of data) {
  const t = textOf(d);
  const cat = String(d.category || '');

  // 过敏原
  const allergens = ALLERGEN_RULES.filter(([, re]) => re.test(t)).map(([a]) => a);
  const finalAllergens = allergens.length ? allergens.slice(0, 6) : ['无已知常见过敏原'];
  if (JSON.stringify(d.allergens) !== JSON.stringify(finalAllergens)) changed.allergens++;
  d.allergens = finalAllergens;

  // 营养标签
  const tags = [];
  if (HIGH_PROTEIN.test(t)) tags.push('高蛋白');
  if (cat === '🧂 咸菜' || SALTY.test(t)) tags.push('高盐');
  if (HIGH_CARB.test(t)) tags.push('高碳水');
  if (HIGH_FIBER.test(t)) tags.push('高纤维');
  if (HIGH_CALCIUM.test(t)) tags.push('高钙');
  if (SWEET.test(t) && !HIGH_CARB.test(t)) tags.push('甜味');
  if (/^(🥬 蔬菜|🍲 汤羹)/.test(cat) && !HIGH_PROTEIN.test(t)) tags.push('低脂肪');
  if (!tags.length) tags.push('均衡营养');
  const finalTags = tags.slice(0, 4);
  if (JSON.stringify(d.nutritionTags) !== JSON.stringify(finalTags)) changed.nutritionTags++;
  d.nutritionTags = finalTags;

  // 功效（传统食养角度，保守描述）
  const eff = [];
  if (SALTY.test(t) || cat === '🧂 咸菜' || /(醋|酸菜|山楂|辣椒|生姜|大蒜)/.test(t)) eff.push('开胃');
  if (/(山药|莲子|小米|南瓜|红枣|薏米|芡实)/.test(t)) eff.push('健脾');
  if (HIGH_PROTEIN.test(t)) eff.push('高蛋白');
  if (HIGH_FIBER.test(t)) eff.push('助消化');
  if (/(百合|银耳|梨|蜂蜜|芝麻|核桃)/.test(t)) eff.push('润燥');
  if (/(绿豆|苦瓜|冬瓜|黄瓜|菊花|茶叶)/.test(t)) eff.push('清热');
  if (/(冬瓜|薏米|赤小豆|玉米须)/.test(t)) eff.push('利水');
  if (/(红枣|桂圆|猪肝|菠菜|黑木耳)/.test(t)) eff.push('养血');
  if (!eff.length) eff.push('均衡营养');
  const finalEff = [...new Set(eff)].slice(0, 3);
  if (JSON.stringify(d.effects) !== JSON.stringify(finalEff)) changed.effects++;
  d.effects = finalEff;

  // 适宜人群：默认一般人群，按风险加提示，不再默认孕妇儿童老年人
  const suitable = ['一般人群'];
  if (cat === '🧂 咸菜' || SALTY.test(t)) suitable.push('高血压、肾病人群慎食');
  if (HIGH_CARB.test(t) && SWEET.test(t)) suitable.push('糖尿病人群慎食');
  if (HIGH_PURINE.test(t)) suitable.push('痛风人群慎食');
  if (/(辣椒|花椒)/.test(t) && !/(少量|少许)/.test(t)) suitable.push('消化道敏感人群慎食');
  if (suitable.length === 1 && HIGH_PROTEIN.test(t)) suitable.push('儿童、老年人');
  if (JSON.stringify(d.suitable) !== JSON.stringify(suitable)) changed.suitable++;
  d.suitable = suitable;

  d.sourceMeta = { ...(d.sourceMeta || {}), nutritionDerivedAt: '2026-12-11' };
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ total: n, ...changed }));
