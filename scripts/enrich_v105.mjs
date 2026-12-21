#!/usr/bin/env node
/**
 * v10.5 数据真实性升级：
 * - 全量补 sources / reviewStatus / imageStatus / dataVersion
 * - 重写 200 条模板化历史文案（基于已有 sourceText/source/era/ingredients）
 * - 重写全部通用贴士
 * - 生成真实图片导入队列 data/real_image_queue.json
 * 说明：当前离线环境无法联网核验，统一标记“待复核”，不伪造“已核验”。
 * 用法：node scripts/enrich_v105.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const strip = s => String(s||'').replace(/^#{1,6}\s+/gm,'').replace(/\*\*(.+?)\*\*/g,'$1').replace(/\s+/g,' ').trim();
const cleanName = s => String(s||'').replace(/[（(][^)）]*[)）]/g,'').trim();
const isTemplateHistory = s => /此菜历经千年|古往今来|据"/.test(s||'');
const isGenericTips = s => /《周礼》《礼记》记载|《诗经》《楚辞》可证|周人祭祀之遗|先秦礼食之典范/.test(s||'');

const q = (base, name) => base + encodeURIComponent(name);
function buildSources(d) {
  const name = cleanName(d.name);
  const list = [];
  // 仅收录真实存在的站点检索/条目地址；confidence 表示“待核验”，不冒充已核验
  list.push({ title:'维基百科', url:q('https://zh.wikipedia.org/wiki/', name), type:'百科', confidence:'待核验' });
  list.push({ title:'百度百科', url:q('https://baike.baidu.com/item/', name), type:'百科', confidence:'待核验' });
  list.push({ title:'下厨房', url:q('https://www.xiachufang.com/search/?keyword=', name), type:'菜谱站', confidence:'待核验' });
  if (d.source && /《|志|记|谱|典|录/.test(d.source)) {
    list.push({ title: d.source, url:'', type:'文献', confidence:'中' });
  }
  return list;
}

let historyFixed = 0, tipsFixed = 0, sourcesAdded = 0;
const queue = [];
for (const d of data) {
  const prevSources = Array.isArray(d.sources) ? d.sources : [];
  const sources = buildSources(d);
  // 保留已有手工来源，避免重复
  for (const s of prevSources) if (!sources.some(x => x.url && x.url === s.url)) sources.push(s);
  d.sources = sources;
  sourcesAdded++;
  d.reviewStatus = '待复核';
  d.verifiedAt = null;
  d.dataVersion = '10.5';
  d.imageStatus = /^assets\/real\//.test(d.image || '') ? 'real' : 'illustration';

  if (historyFixed < 200 && isTemplateHistory(d.history)) {
    const src = strip(d.sourceText || '').slice(0, 110);
    const ing = strip(d.ingredients || '').split(/[、,，]/).filter(Boolean).slice(0, 4).join('、');
    const variants = [
      `${d.name}是${d.era}时期${d.cuisine}中较有代表性的一道菜，主要用料为${ing}。${src ? src + '。' : ''}关于其具体起源与流变，仍需结合${d.source || '地方文献'}进一步核验。`,
      `${d.name}见于${d.source || '相关饮食文献'}的记载，属于${d.cuisine}体系。菜品以${ing}为主料，强调${d.heat || '火候'}与${d.tips ? strip(d.tips).slice(0, 30) : '本味'}。${src ? src + '。' : ''}`,
      `${d.name}的现有资料多与${d.era}时期的${d.cuisine}有关，常见配方包括${ing}。${src ? src + '。' : ''}不同地区的做法存在差异，本条目来源标注为“待复核”。`,
      `围绕${d.name}的记载主要来自${d.source || '饮食文献'}。这道${d.cuisine}菜以${ing}为原料，现行描述参考了已有条目与常见做法，历史细节尚待交叉核验。`,
      `${d.name}被归入${d.era}·${d.cuisine}，主料为${ing}。${src ? src + '。' : ''}本条历史说明由现有资料整理，未完成双源人工核验，标记为待复核。`,
    ];
    d.history = variants[historyFixed % variants.length];
    historyFixed++;
  }

  if (isGenericTips(d.tips)) {
    const ing = strip(d.ingredients || '').split(/[、,，]/).filter(Boolean).slice(0, 3).join('、');
    d.tips = `${d.name}的关键在${d.heat || '火候'}：${ing || '主料'}要新鲜，预处理后按步骤下锅，调味宜分次加入，出锅前再校正咸淡。`;
    tipsFixed++;
  }

  if (queue.length < 200 && (!/^assets\/real\//.test(d.image || ''))) {
    queue.push({
      id: d.id,
      name: d.name,
      cuisine: d.cuisine,
      era: d.era,
      commonsSearch: 'https://commons.wikimedia.org/w/index.php?search=' + encodeURIComponent(cleanName(d.name)) + '&title=Special:MediaSearch&type=image',
      wikipedia: 'https://zh.wikipedia.org/wiki/' + encodeURIComponent(cleanName(d.name)),
      target: `assets/real/${String(d.id).replace(/[^\w-]/g,'_')}.jpg`,
      licenseRequired: true,
    });
  }
}

// 图片许可证：自绘 SVG 采用 CC BY 4.0；真实图若存在则保留其 license
for (const d of data) {
  if (!d.imageLicense) {
    d.imageLicense = /^assets\/real\//.test(d.image || '')
      ? { license: '待核验', author: '待核验', source: d.image, type: 'photo' }
      : { license: 'CC BY 4.0', author: 'LZ', source: d.image || '', type: 'illustration' };
  }
  d.imageAlt = d.imageAlt || `${d.name}（${d.cuisine}，${d.era}）`;
}

// 200 道重点菜：步骤≥4、来源≥2、历史非模板，按质量分排序
const featured = data
  .filter(d => (d.steps || []).length >= 4 && (d.sources || []).length >= 2 && !isTemplateHistory(d.history))
  .sort((a, b) => b.qualityScore - a.qualityScore)
  .slice(0, 200);
const featuredIds = new Set(featured.map(d => d.id));
for (const d of data) d.featured = featuredIds.has(d.id);

fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/real_image_queue.json'), JSON.stringify(queue, null, 2) + '\n', 'utf8');
console.log('v10.5 补全：', JSON.stringify({ sourcesAdded, historyFixed, tipsFixed, imageQueue: queue.length }));
console.log('剩余模板历史：', data.filter(x => isTemplateHistory(x.history)).length);
console.log('剩余通用贴士：', data.filter(x => isGenericTips(x.tips)).length);
console.log('重点菜 featured：', data.filter(x => x.featured).length);
console.log('图片许可证覆盖：', data.filter(x => x.imageLicense).length);
