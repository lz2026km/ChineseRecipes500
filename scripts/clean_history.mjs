#!/usr/bin/env node
/**
 * v44：历史文案 / 摘录 / 贴士 诚信清理（幂等）
 * - A：机器拼接的「传统名菜，流行于…据《X》记载，此菜以…」→ 如实说明待考
 * - B：「待复核」条目删除编造的孔子/屈原等典故，保留来源状态说明
 * - C：「围绕…的记载」修正「官府菜菜」病句，改为如实表述
 * - 明显编造的名人轶事 / 残句 / 占位短语 → 由档案字段（菜系、时期、用料）生成如实说明
 * - D：历史末尾的「X为该菜提供了资料依据，体现当地饮食文化特色」→「资料出处：X」
 * - 正文中嵌入的 URL → 站点名
 * - sourceText 中的编造故事 → 「资料出处：来源（原文未核）」
 * - tips 中的「此品…」残句 → 按火候给出的实用要点
 * 用法：node scripts/clean_history.mjs [--dry]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const DRY = process.argv.includes('--dry');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const RE_A = /^(.*?)是(.+?)传统名菜，流行于(.+?)时期。据《(.+?)》记载，此菜以(.+?)为主料，讲究火候与调味，历经演变成为地方风味代表。$/;
const RE_B = /^(.+?)的现有资料多与(.+?)有关(?:，常见配方包括.+?)?。.*不同地区的做法存在差异，(?:具体)?源流待考，本条目来源标注为“待复核”。$/;
const RE_C = /^围绕(.+?)的记载主要来自(.+?)。.*?以(.+?)为原料，现行描述参考了已有条目与常见做法，历史细节尚待交叉核验。$/;
const RE_DTAIL = /^(.*?)([^。]+?)为该菜提供了资料依据，体现当地饮食文化特色。$/;

// 编造轶事 / 病句 / 占位残句标志（只匹配明显不可信的机器文案）
const SUSPECT = new RegExp([
  '周天子大宴诸侯', '孔子尝后赞曰', '屈原作《楚辞》', '齐桓公大宴管仲', '汉高祖刘邦微时', '刘邦微时',
  '老子西出函谷', '纪晓岚', '和珅', '武则天', '唐明皇', '杨贵妃', '李白于华阴', '斗酒诗百篇',
  '杜甫寓居', '玄奘西行', '曾国藩', '恭亲王', '曹雪芹', '贾府', '红楼', '张学良', '周恩来',
  '鲁迅先生', '绍兴会馆', '狂人日记', '梁启超', '戊戌变法', '名伶', '大亨', '状元',
  '乾隆皇帝', '乾隆南巡', '慈禧', '努尔哈赤', '东方朔', '丁宝桢', '医食同源', '文人墨客',
  '历代相传至今', '传为美谈', '某食材', '以某味为', '此品', '入骨入髓',
  '各有风味——', '风味——', '内敛而有实学', '——内敛',
].join('|'));

const DOMAIN_LABEL = {
  'www.163.com': '网易号', 'www.yndaily.com': '云南日报网', 'www.wenlvnews.com': '文旅头条',
  'baijiahao.baidu.com': '百家号', 'zhuanlan.zhihu.com': '知乎专栏', 'www.sohu.com': '搜狐',
  'www.thepaper.cn': '澎湃新闻', 'baike.baidu.com': '百度百科',
};

const BASE_NAME = d => String(d.name || '').replace(/[（(][^）)]*[）)]/g, '').trim() || String(d.name || '');

function cleanSourceLabel(s) {
  return String(s || '')
    .replace(/https?:\/\/\S+/g, '网络资料')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function cleanIngs(d) {
  const names = (d.ingredientItems || []).map(i => String(i.name || '').trim());
  const uniq = [];
  for (const n of names) {
    if (!n || n.length > 8) continue;
    if (/[0-9：:（）()]/.test(n)) continue;
    if (/^(主料|辅料|调料|适量|少许|其他)$/.test(n)) continue;
    if (!uniq.includes(n)) uniq.push(n);
    if (uniq.length >= 4) break;
  }
  return uniq.join('、');
}

function honestHistory(d) {
  const nm = BASE_NAME(d);
  const cuisine = d.cuisine || '地方菜';
  const era = d.era || '近代·现代';
  const ing = cleanIngs(d);
  return `${nm}属${cuisine}，本条目将其归入${era}时期。${ing ? `常见用料包括${ing}。` : ''}关于其起源与流变，现有网络资料说法不一，尚待进一步核验；本页做法按传统技法整理。`;
}

function fixPunct(s) {
  return String(s || '')
    .replace(/。。+/g, '。').replace(/，，+/g, '，').replace(/；；+/g, '；')
    .replace(/。；/g, '；').replace(/；。/g, '。')
    .replace(/\s+/g, ' ').trim();
}

function replaceDomains(s) {
  return String(s || '').replace(/https?:\/\/([^/\s]+)\S*/g, (m, dom) => DOMAIN_LABEL[dom] || dom.replace(/^www\./, ''));
}

function practicalTip(heat) {
  const h = String(heat || '');
  if (/蒸/.test(h)) return '水开上汽后再入锅，全程保持足汽，中途尽量少开盖，按食材厚薄控制时间。';
  if (/炸|浸炸/.test(h)) return '油温要稳，下料后先用中火定型再翻动，出锅前升高油温复炸几秒更酥脆。';
  if (/炖|煨|焖|煮|收汁/.test(h)) return '保持中小火慢烹，让调味与食材充分融合，收汁时勤翻动防止糊底。';
  if (/烤|炙/.test(h)) return '提前腌透并擦干表面，火候均匀，中途翻面刷油，避免外焦里生。';
  if (/拌|冷/.test(h)) return '食材焯水或煮熟后充分沥干放凉，调味料临吃前再淋入，口感更清爽。';
  return '锅要烧热再下油，油温到位后快速翻炒，动作利落，出锅前再校正咸淡。';
}

const stats = { historyRewritten: 0, historyTailCleaned: 0, historyPunct: 0, historyUrl: 0, sourceTextFixed: 0, tipsFixed: 0, descFixed: 0 };
const TAG = { A: 0, B: 0, C: 0, SUS: 0, TAIL: 0 };
const samples = [];

for (const d of data) {
  const nm = BASE_NAME(d);
  const oldH = String(d.history || '');
  let h = oldH.trim();
  let changed = false, tier = '';

  if (RE_A.test(h)) {
    h = honestHistory(d); tier = 'A'; changed = true;
  } else if (RE_B.test(h)) {
    const era = d.era || '近代·现代';
    const cuisine = d.cuisine || '地方菜';
    h = `${nm}的现有资料多与${era}时期的${cuisine}有关。不同地区的做法存在差异，源流待考，本条目来源标注为“待复核”。`;
    tier = 'B'; changed = true;
  } else if (RE_C.test(h)) {
    const m = h.match(RE_C);
    const book = m[2];
    const ing = cleanIngs(d);
    h = `围绕${nm}的记载主要来自${book}。此菜属${d.cuisine || '地方菜'}，${ing ? `常见用料包括${ing}。` : ''}现行描述综合已有条目与常见做法整理，历史细节尚待交叉核验。`;
    tier = 'C'; changed = true;
  } else if (RE_DTAIL.test(h)) {
    const m = h.match(RE_DTAIL);
    h = `${m[1]}资料出处：${m[2]}。`;
    tier = 'TAIL'; changed = true;
  } else if (SUSPECT.test(h)) {
    h = honestHistory(d); tier = 'SUS'; changed = true;
  } else {
    if (/https?:\/\//.test(h)) { h = replaceDomains(h); stats.historyUrl++; changed = true; }
    if (/。。|，，/.test(h)) { h = fixPunct(h); stats.historyPunct++; changed = true; }
  }
  if (changed) {
    const clean = fixPunct(h);
    if (clean !== oldH) {
      if (samples.length < 12) samples.push({ id: d.id, name: d.name, from: oldH.slice(0, 70), to: clean.slice(0, 90) });
      d.history = clean;
      if(tier) TAG[tier]++;
      stats.historyRewritten++;
    }
  }

  // description：把「代表菜」改为更稳妥的「常见菜式」（仅机器模板生成的 202 条）
  if (/代表菜，主要食材包括/.test(String(d.description || ''))) {
    d.description = d.description.replace(/^(.+?)是(.+?)代表菜，主要食材包括/, '$1是$2中的常见菜式，主要食材包括');
    stats.descFixed++;
  }

  // sourceText：清除编造的“摘录”
  const st = String(d.sourceText || '');
  if (d.sourceTextStatus === '出处说明·原文未核' && (SUSPECT.test(st) || /据《周礼·天官》记载，周天子/.test(st) || /《礼记·内侧》载/.test(st))) {
    const label = cleanSourceLabel(d.source) || '公开饮食资料';
    const fixed = `资料出处：${label}（原文未核，待进一步查证）。`;
    if (fixed !== st) {
      d.sourceText = fixed;
      d.sourceTextStatus = '出处说明·原文未核';
      stats.sourceTextFixed++;
    }
  } else if (/。。/.test(st)) {
    d.sourceText = fixPunct(st);
  }

  // tips：清除「此品…」占位残句
  const tp = String(d.tips || '');
  if (/此品|某食材|以某味为|相生相克|须臾配平|——/.test(tp)) {
    d.tips = `${nm}的关键在${d.heat || '火候'}：${practicalTip(d.heat)}`;
    stats.tipsFixed++;
  }
}

console.log(JSON.stringify({ mode: DRY ? 'dry' : 'write', stats, tiers: TAG }, null, 1));
for (const s of samples) console.log(`- [${s.id}] ${s.name}\n   旧: ${s.from}\n   新: ${s.to}`);

if (!DRY) fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
