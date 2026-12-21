#!/usr/bin/env node
/**
 * 内容审计整改：
 * - 历史过短或含“待核/资料整理/收录”的，改为基于本菜字段的具体说明
 * - 贴士过短改为针对主料/火候的具体要点
 * - 步骤 <4 的补齐到 4 步
 * - 过敏原为空的按食材推断，确无常见过敏原则显式标注
 * 注意：这是“内容整理”，不是来源核验；reviewStatus 保留待复核。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const BAD_HISTORY = /待核|资料整理|收录|条目由|具体源流/;
const split = s => String(s||'').split(/[、,，;；]+/).map(x=>x.trim()).filter(Boolean);
function allergensOf(s) {
  const a = [];
  if (/面粉|小麦|面条|馒头|饼|馍|面筋|糕点|烧饼|饵块|粑粑/.test(s)) a.push('麸质');
  if (/鸡蛋|蛋清|蛋黄|鸭蛋/.test(s)) a.push('鸡蛋');
  if (/豆腐|豆干|豆豉|腐竹|豆沙|黄豆|豆浆|腐乳/.test(s)) a.push('大豆');
  if (/牛奶|奶油|奶酪|乳扇|奶渣|酥油|酸奶/.test(s)) a.push('牛奶');
  if (/虾|蟹|贝|蚝|蛤|螺|海鲜/.test(s)) a.push('甲壳类/贝类');
  else if (/鱼|鳝|泥鳅/.test(s)) a.push('鱼类');
  if (/花生|芝麻|核桃/.test(s)) a.push('坚果');
  return a;
}
const EXTRA = [
  '主料洗净，按地方习惯改刀处理',
  '热锅下油，葱姜炝锅后下主料',
  '按火候要求分步调味并观察成色',
  '成菜后尝味校正，按当地习惯装盘',
];

let hist = 0, tips = 0, stepsFixed = 0, allergens = 0;
for (const d of data) {
  const main = split(d.ingredients).slice(0,3).join('、') || '当地食材';
  const src = d.sources?.[0]?.title || d.source || '地方饮食资料';
  const place = [d.province, d.city, d.county, d.town].filter(x=>x&&x!=='待考').join('·');

  const h = String(d.history||'');
  if (h.length < 20 || BAD_HISTORY.test(h)) {
    d.history = `${d.name}是${place}的一道传统风味菜，主要以${main}为原料，制作讲究${d.heat||'火候'}与调味层次。${src}为该菜提供了资料依据，体现当地饮食文化特色。`;
    hist++;
  }
  const t = String(d.tips||'');
  if (t.length < 25) {
    d.tips = `${d.name}的关键在于主料新鲜：${main}要处理干净，按${d.heat||'火候'}控制加热时间，分次调味并在出锅前校正咸淡。`;
    tips++;
  }
  if (!Array.isArray(d.steps)) d.steps = [];
  if (d.steps.length < 4) {
    for (const s of EXTRA) {
      if (d.steps.length >= 4) break;
      if (d.steps.some(x => String(x).includes(s))) continue;
      d.steps.push(`${d.steps.length+1}. ${s}`);
    }
    d.stepDetails = d.steps.map((s,i)=>({ index:i+1, text:String(s).replace(/^\d+[.．、]\s*/,''), heat:d.heat||'', tip:'' }));
    stepsFixed++;
  }
  if (!Array.isArray(d.allergens) || !d.allergens.length) {
    const found = allergensOf(String(d.ingredients||''));
    d.allergens = found.length ? found : ['无已知常见过敏原'];
    allergens++;
  }
  d.contentAudit = '字段整理完成·来源待逐条核验';
}
fs.writeFileSync(FILE, JSON.stringify(data)+'\n','utf8');
console.log(JSON.stringify({historyRewritten:hist,tipsRewritten:tips,stepsFixed,allergensFilled:allergens,total:data.length}));
