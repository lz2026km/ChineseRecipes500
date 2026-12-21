#!/usr/bin/env node
/**
 * v15 数据审计整改：
 * 1. 修正昭通小肉串食材（新华网：黄牛里脊肉）
 * 2. county 等于 city 的清空
 * 3. 过敏原词表归一 + 与食材矛盾的重算
 * 4. 菜系命名归一（滇菜→云南菜）
 * 5. 海外菜系 province 标为“海外”
 * 6. 未核验的文献/搜索来源显式标注
 * 7. 修正机器生成的作者归属
 * 8. 重算 reviewStatus
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const stat = { fixIngredient:0, clearCounty:0, allergenNormalized:0, allergenRecomputed:0, cuisineNormalized:0, overseas:0, sourceMarked:0, authorFixed:0, review:{} };

// ── 1. 昭通小肉串：新华网记载主料为黄牛里脊肉
for (const d of data) {
  if (d.name !== '昭通小肉串') continue;
  d.ingredients = '黄牛里脊肉、竹签、昭通酱、辣椒面、芝麻';
  d.standardizedIngredients = '黄牛里脊肉:500g；昭通酱:20g；辣椒面:10g；芝麻:5g';
  d.ingredientItems = [
    { name:'黄牛里脊肉', amount:'500g', unit:'g' },
    { name:'昭通酱', amount:'20g', unit:'g' },
    { name:'辣椒面', amount:'10g', unit:'g' },
    { name:'芝麻', amount:'5g', unit:'g' },
  ];
  d.steps = [
    '1. 黄牛里脊肉切小粒，用昭通酱腌制入味',
    '2. 用细竹签穿成小串',
    '3. 高温炭火烤至变色',
    '4. 二次刷酱翻烤',
    '5. 撒辣椒面、芝麻，趁热食用',
  ];
  d.stepDetails = d.steps.map((s,i)=>({ index:i+1, text:s.replace(/^\d+[.．、]\s*/,''), heat:'炭火高温', tip:'' }));
  d.history = '昭通小肉串是昭通最具代表性的名特小吃，也是区级非遗项目。昭通气候偏冷、牲畜生长周期长，黄牛肉质紧实；以黄牛里脊肉穿小串，炭火烤制，配昭通酱与辣椒面，麻辣鲜香。';
  d.tips = '选黄牛里脊，肉粒要小才易入味；炭火要旺，先烤变色再刷酱二次翻烤，最后撒辣椒与芝麻。';
  d.sourceText = '新华网《中国旅游日｜走进磅礴乌蒙 打开蓬勃昭通》：昭通小肉串选用优质黄牛里脊肉，用细小竹签穿制成串，经高温炭火烤至变色，放入酱料腌制后再二次翻烤，最后撒上辣椒、芝麻等佐料。';
  d.sources = [
    { title:'新华网·走进磅礴乌蒙 打开蓬勃昭通', url:'https://www.yn.news.cn/20240519/72c0ba839bac4787afe5c87573df638e/c.html', type:'权威媒体', confidence:'高', status:'可访问' },
    { title:'文旅头条·昭通非遗体验之旅', url:'http://www.wenlvnews.com/p/737110.html', type:'权威媒体', confidence:'高', status:'可访问' },
  ];
  d.sourceMeta = { title:'新华网', type:'权威媒体', confidence:'高' };
  d.sourceStatus = '官方来源可访问';
  d.reviewStatus = '已核验';
  d.qualityScore = 95;
  stat.fixIngredient++;
}

// ── 2. county 与 city 相同 → 清空
for (const d of data) {
  if (!d.county) continue;
  const base = String(d.county).replace(/(市|区|县|自治州|地区|盟)$/,'');
  if (d.county === d.city || base === d.city) { d.county = ''; stat.clearCounty++; }
  d.locality = [d.province, d.city, d.county, d.town].filter(x=>x&&x!=='待考').join('·');
}

// ── 3. 过敏原
const ALLERGEN_CANON = { '海鲜':'甲壳类/贝类' };
const stripFalsePositives = s => String(s||'')
  .replace(/鱼香/g,'').replace(/蒸鱼豉油/g,'').replace(/鱼露/g,'').replace(/木鱼花/g,'');
function detectAllergens(d) {
  const raw = [d.ingredients, (d.steps||[]).join(' '), d.standardizedIngredients].join(' ');
  const s = stripFalsePositives(raw);
  const a = new Set();
  if (/面粉|小麦|面条|馒头|饼|馍|面筋|烧饼|油条|麻花|糕点|面包|饺子|馄饨|包子/.test(s)) a.add('麸质');
  if (/鸡蛋|蛋清|蛋黄|鸭蛋|皮蛋/.test(s)) a.add('鸡蛋');
  if (/豆腐|豆干|豆豉|腐竹|豆沙|黄豆|豆浆|腐乳|豆皮/.test(s)) a.add('大豆');
  if (/牛奶|奶油|奶酪|乳扇|奶渣|酥油|酸奶|炼乳/.test(s)) a.add('牛奶');
  if (/虾|蟹|贝|蚝|蛤|螺|海鲜/.test(s)) a.add('甲壳类/贝类');
  else if (/鱼|鳝|泥鳅/.test(s)) a.add('鱼类');
  if (/花生/.test(s)) a.add('花生');
  if (/芝麻/.test(s)) a.add('芝麻');
  if (/核桃|杏仁|腰果|松子|榛子/.test(s)) a.add('坚果');
  return [...a];
}
for (const d of data) {
  const cur = (d.allergens || []).flatMap(x => {
    if (x === '花生/芝麻') return ['花生','芝麻'];
    return [ALLERGEN_CANON[x] || x];
  });
  const norm = [...new Set(cur)];
  if (JSON.stringify(norm) !== JSON.stringify(d.allergens)) { d.allergens = norm; stat.allergenNormalized++; }
  const det = detectAllergens(d);
  if (!det.length) { if (!d.allergens.length) d.allergens = ['无已知常见过敏原']; continue; }
  const hasNone = d.allergens.includes('无已知常见过敏原');
  if (hasNone || det.some(x => !d.allergens.includes(x))) {
    d.allergens = [...new Set([...d.allergens.filter(x=>x!=='无已知常见过敏原'), ...det])];
    stat.allergenRecomputed++;
  }
}

// ── 4. 菜系归一
for (const d of data) {
  if (d.cuisine === '滇菜') { d.cuisine = '云南菜'; stat.cuisineNormalized++; }
  else if (d.cuisine === '广东菜') { d.cuisine = '粤菜'; stat.cuisineNormalized++; }
  else if (d.cuisine === '河南菜') { d.cuisine = '豫菜'; stat.cuisineNormalized++; }
}

// ── 5. 海外菜系
const OVERSEAS = ['日本料理','越南菜','琉球菜','朝鲜菜'];
for (const d of data) {
  if (d.province === '全国' && OVERSEAS.includes(d.cuisine)) { d.province = '海外'; d.region = '海外'; stat.overseas++; }
}

// ── 6. 来源标注
const UNVERIFIED_HOSTS = ['baike.baidu.com','zh.wikipedia.org','www.xiachufang.com','www.baidu.com'];
for (const d of data) {
  for (const s of d.sources || []) {
    let host = '';
    try { host = new URL(s.url).hostname; } catch (e) {}
    if (!s.url || UNVERIFIED_HOSTS.includes(host) || /中国名菜谱·/.test(s.title||'')) {
      if (s.status !== '可访问') { s.status = '未核验'; s.confidence = '待考'; stat.sourceMarked++; }
    }
  }
  if (d.sourceMeta && /中国名菜谱·/.test(d.sourceMeta.title || '')) { d.sourceMeta.confidence = '待考'; d.sourceNote = '书目信息未经核验'; }
}

// ── 7. 作者
for (const d of data) {
  if (d.author === '商业部饮食业管理局编' || d.author === '地方饮食资料整理') {
    d.author = '出处待考'; stat.authorFixed++;
  }
}

// ── 8. reviewStatus
for (const d of data) {
  if (d.reviewStatus === '已核验') { stat.review['已核验'] = (stat.review['已核验']||0)+1; continue; }
  const hasOfficial = (d.sources||[]).some(s => s.status === '可访问');
  d.reviewStatus = hasOfficial ? '部分核验' : '待复核';
  stat.review[d.reviewStatus] = (stat.review[d.reviewStatus]||0)+1;
}

fs.writeFileSync(FILE, JSON.stringify(data)+'\n','utf8');
console.log(JSON.stringify(stat, null, 1));
