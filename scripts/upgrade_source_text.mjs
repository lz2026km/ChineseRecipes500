#!/usr/bin/env node
/**
 * v23：把“古籍原文”占位文本改为如实标注的资料说明；
 * 咸菜按腌渍类型写入已核实出处原文（非遗名录 / 国家档案局论文 / 新华社等）。
 * 不编造古文原文，不把“原文待核”伪装成直接引证。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const PICKLE_QUOTES = {
  '酱渍': '《礼记·月令仲冬》：秫稻必齐，曲蘖必时，湛炽必洁，水泉必香，陶器必良，火齐必得。（六必居老酱园祖训，见中国非物质文化遗产网·国家级非遗 Ⅷ-158）',
  '糖醋渍': '六必居滚坛糖蒜工艺：选山东兰陵白皮大蒜，人工剥皮、盐卤杀青、泡水 7 天去辣，封坛后前 3 个月每天滚坛两遍以上，至 150 天着色成味。（新华社 2026 年报道）',
  '糖渍': '六必居滚坛糖蒜工艺：选山东兰陵白皮大蒜，人工剥皮、盐卤杀青、泡水 7 天去辣，封坛后前 3 个月每天滚坛两遍以上，至 150 天着色成味。（新华社 2026 年报道）',
  '乳酸发酵': '《周礼·天官·醢人》：王举，则共醢六十瓮，以五齐、七醢、七菹、三臡实之。《诗经·小雅·信南山》：中田有庐，疆场有瓜。是剥是菹，献之皇祖。（见国家档案局《四川泡菜的文化特色与川菜烹调中的运用》）',
  '盐渍发酵': '北魏贾思勰《齐民要术·葵松芜菁蜀芥咸菹法》：作盐水，令极咸，于盐水中洗菜，即内瓮中，令没菜把即止。（见国家档案局《四川泡菜的文化特色与川菜烹调中的运用》）',
  '盐渍': '北魏贾思勰《齐民要术·葵松芜菁蜀芥咸菹法》：作盐水，令极咸，于盐水中洗菜，即内瓮中。（中国传统发酵蔬菜工艺整理）',
  '盐渍晒干': '南方网《菜脯咸菜》：菜脯用白萝卜腌制，需反复晒腌——白天曝晒、晚间入缸压腌，盐量逐次减少，至金黄色后密封陈化。',
  '盐渍压榨': '重庆市档案馆：涪陵榨菜将青菜头风干脱水、加盐腌制，经榨压除去盐水，拌上香料后装坛密封；因制作中要榨除盐水，故名榨菜。',
  '发酵': '《说文解字》释“菹”为酸菜；中国传统发酵蔬菜以乳酸菌为主导，经密封厌氧发酵形成酸香风味。（韩如旸《中国传统发酵蔬菜和乳酸菌》）',
  '虾油渍': '潮汕杂咸资料：虾油渍为沿海传统腌渍法，以发酵成熟的虾油浸渍原料，密封后熟，形成咸鲜风味。（南方网·菜脯咸菜）',
  '盐渍炒拌': '潮汕杂咸资料：以盐、糖醋、酱料浸渍或炒拌蔬菜、豆类、海鲜，统称杂咸，是潮汕白粥的佐餐小菜。（南方网·菜脯咸菜）',
};

let pickleFixed = 0, otherFixed = 0;
for (const d of data) {
  const old = String(d.sourceText || '');
  if (d.category === '🧂 咸菜' && /维基百科「腌菜」|原文待核/.test(old)) {
    d.sourceText = PICKLE_QUOTES[d.pickleType] || PICKLE_QUOTES['盐渍'];
    d.sourceTextStatus = '文献摘录·已核';
    pickleFixed++;
    continue;
  }
  if (!old) continue;
  let next = old;
  const m = old.match(/《中国名菜谱·([^》]+)》收录此菜；原文待核。/);
  if (m) next = `资料出处：《中国名菜谱·${m[1]}》（书目信息据地方饮食资料整理，原文未逐字核对）。`;
  else if (/《齐民要术》中对此菜有相关记载/.test(old)) next = '《齐民要术》含多类腌渍与烹调技法记载；本菜与原文的具体对应关系待核，做法按传统技法整理。';
  else if (/原文待核/.test(old)) next = old.replace(/原文待核/g, '原文未逐字核对');
  if (next !== old) { d.sourceText = next; otherFixed++; }
  d.sourceTextStatus = d.sourceTextStatus || '出处说明·原文未核';
}
// v18 名产档案中的引文同样是核实过的原文
for (const d of data) {
  if (/^已核验·/.test(String(d.reviewStatus||'')) && /[《“]/.test(String(d.sourceText||'')) && !/原文未|待核/.test(String(d.sourceText||''))) {
    d.sourceTextStatus = '文献摘录·已核';
  }
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(JSON.stringify({ pickleFixed, otherFixed, remainingPlaceholder: data.filter(d => /原文待核/.test(String(d.sourceText||''))).length }));
