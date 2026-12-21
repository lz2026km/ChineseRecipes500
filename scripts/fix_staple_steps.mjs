#!/usr/bin/env node
/** 修正米面主食被按“煮菜”写成焯水撇沫的问题。幂等。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let n = 0;
for (const d of data) {
  if (d.category === '🧂 咸菜') continue;
  const text = (d.steps || []).join('');
  if (!/撇净浮沫|冷水下锅焯去血沫/.test(text)) continue;
  const name = String(d.name || '');
  let steps = null;
  if (/饺|馄饨|汤圆|粽子|包子|馒头/.test(name)) {
    steps = [
      '按配方调制面团或糯米粉团，静置松弛',
      '备好馅料，分成小剂并包制成形',
      '锅中水烧开，下入生坯，轻轻推动防粘',
      '中途点水一至两次，保持水微沸',
      '待生坯全部浮起、皮透亮即熟',
      '捞出沥水，按需蘸料或配汤食用',
    ];
  } else if (/粥|稀饭|饭|蒸饭/.test(name)) {
    steps = [
      '大米或小米淘洗干净，按口味加水浸泡',
      '米水入锅，大火烧开',
      '撇去浮沫后转小火，加盖慢熬',
      '熬至米粒开花、汤汁黏稠（米饭则焖至熟透）',
      '按口味加盐或糖调味，搅拌均匀',
      '盛碗，可配小菜或浇头食用',
    ];
  } else if (/米粉|米线|线面|面线/.test(name)) {
    steps = [
      '米粉或米线提前泡软，配菜洗净切好',
      '锅中烧水或高汤，加调料煮成汤底',
      '下入泡好的粉线，煮至柔软但仍保持完整',
      '加入配料与浇头，煮至熟透',
      '调味后连汤盛入碗中',
      '撒葱花或香料，趁热食用',
    ];
  } else if (/面/.test(name)) {
    steps = [
      '和面并静置醒发，擀切成条或按需使用鲜面',
      '准备浇头、卤汁或汤底配料',
      '锅中水烧开，下面条煮至断生，捞出过凉或直接使用',
      '另起锅调制浇头或烧开汤底',
      '面条盛碗，浇上汤底或拌入浇头',
      '调味拌匀，趁热食用',
    ];
  }
  if (!steps) continue;
  d.steps = steps.map((s, i) => `${i + 1}. ${s}`);
  d.stepDetails = steps.map((s, i) => ({ index: i + 1, text: s, heat: d.heat || '常温', tip: '' }));
  d.tips = '面条类以断生有嚼劲为宜，煮后过凉更爽滑；米粥需小火慢熬并时常搅动防糊底。';
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('修正米面主食:', n);
