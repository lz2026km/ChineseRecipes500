#!/usr/bin/env node
/** 收尾：为剩余 3 道菜补人工检索到的可访问来源。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const FIX = {
  '139': [
    { title:'百度百科·鲫鱼汤', url:'https://baike.baidu.com/item/鲫鱼汤/4373573', type:'百科', confidence:'中', status:'可访问' },
    { title:'大厨网·鲫鱼汤做法', url:'https://www.dachu.co/zh-hans/recipe/363302', type:'菜谱资料', confidence:'待考', status:'可访问' },
  ],
  '358': [
    { title:'快懂百科·棒棒鸡丝（四川省地方传统名菜）', url:'https://www.baike.com/wikiid/7195276279817592503', type:'百科', confidence:'中', status:'可访问' },
    { title:'重庆晨报·大名鼎鼎的棒棒鸡 用木棒敲出来的美味', url:'https://epaper.cqcb.com/attachment/202312/19/7bad6a08-662b-4d6f-a60c-606a82d595f4.pdf', type:'权威媒体', confidence:'高', status:'可访问' },
  ],
  '820': [
    { title:'大厨网·糯米饭做法', url:'https://www.dachu.co/zh-hans/recipe/197456', type:'菜谱资料', confidence:'待考', status:'可访问' },
    { title:'美食天下·温州糯米饭（炊饭）', url:'https://home.meishichina.com/recipe-271308.html', type:'菜谱资料', confidence:'中', status:'可访问' },
  ],
};
let n = 0;
for (const d of data) {
  const fix = FIX[String(d.id)];
  if (!fix || d.sourceStatus !== '来源未核验') continue;
  d.sources = fix;
  d.source = fix[0].title;
  d.sourceStatus = '检索命中·已验证可访问';
  d.reviewStatus = '来源已检索·待人工复核';
  d.sourceMeta = { ...(d.sourceMeta || {}), sourceUpgradedAt: '2026-12-11', verifiedPages: fix.length };
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('收尾来源:', n, '仍占位:', data.filter(x => x.sourceStatus === '来源未核验').length);
