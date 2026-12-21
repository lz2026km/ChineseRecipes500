#!/usr/bin/env node
/**
 * 数据质量报告：完整度、覆盖率、模板文案、重复、分布统计。
 * 用法：node scripts/quality.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes_data.json'), 'utf8'));
const FIELDS = ['name','province','era','category','author','source','tips','cuisine','difficulty','heat','duration','utensils','sourceText','effects','ingredients','steps','history','description','standardizedIngredients','nutritionTags','allergens','suitable','image','imageLicense','sources','reviewStatus','cardBadges','logicTags','searchKeywords','shoppingItems','ingredientItems','stepDetails'];
const completeness = {};
for (const f of FIELDS) {
  const n = data.filter(d => {
    const v = d[f];
    if (Array.isArray(v)) return v.length > 0;
    return v !== null && v !== undefined && String(v).trim() !== '';
  }).length;
  completeness[f] = { count: n, percent: +(n / data.length * 100).toFixed(1) };
}
const dist = key => Object.fromEntries(Object.entries(data.reduce((a, d) => {
  const k = d[key] || '(空)'; a[k] = (a[k] || 0) + 1; return a;
}, {})).sort((a, b) => b[1] - a[1]));
const norm = s => String(s||'').replace(/[（(][^)）]*[)）]/g,'').replace(/\s/g,'');
const nameMap = {};
data.forEach(d => { const n = norm(d.name); (nameMap[n] = nameMap[n] || []).push(d.id); });
const templateHistory = data.filter(d => /此菜历经千年|古往今来|据"/.test(d.history || '')).length;
const templateTips = data.filter(d => /《周礼》《礼记》记载|《诗经》《楚辞》可证|周人祭祀之遗|先秦礼食之典范/.test(d.tips || '')).length;
const effects = {};
data.forEach(d => (d.effects||[]).forEach(e => { effects[e] = (effects[e]||0)+1; }));
// v18：咸菜步骤模板化与来源可核验性专项审计
const pickles = data.filter(d => d.category === '🧂 咸菜');
const TEMPLATE_STEP = /摊开晾干表面水分|按比例加盐揉搓或入坛，压紧脱水|加入香料与调料，密封坛口/;
const AUTH_DOMAIN = /(ihchina\.cn|news\.cn|people\.com\.cn|gov\.cn|saac\.gov\.cn|xhu\.edu\.cn|chinanews\.com\.cn|southcn\.com)/;
const pickleTemplateSteps = pickles.filter(d => (d.steps||[]).some(s => TEMPLATE_STEP.test(s))).length;
const pickleVerifiedSources = pickles.filter(d => (d.sources||[]).some(s => AUTH_DOMAIN.test(s.url||''))).length;
const pickleNamedProfiles = pickles.filter(d => /已核验·(国家级|省级|权威|政府)/.test(d.reviewStatus||'')).length;
const DISH_TEMPLATE = /按技法完成|按成熟度依次下料|按食材成熟时间依次下料|按大小控制时间|翻面再烤至熟|油温六成热下锅|焯水后过凉|静置入味装盘|出锅前淋明油|热锅下油，爆香葱姜与香料|原料处理洗净，按菜式改刀|撇净浮沫，调中小火|热锅凉油，下主料滑散|加入配料大火翻炒|调味后快速翻匀|砂锅加足水与调料|原料处理干净，摆盘调味|预热烤箱或烤炉|放上烤架刷油/;
const dishes = data.filter(d => d.category !== '🧂 咸菜');
const dishTemplateSteps = dishes.filter(d => (d.steps||[]).some(s => DISH_TEMPLATE.test(s))).length;
const sigMap = new Map();
data.forEach(d => { const k = (d.steps||[]).map(s => String(s).replace(/^\d+\.\s*/, '')).join('|'); sigMap.set(k, (sigMap.get(k)||0)+1); });
const maxTemplateGroup = Math.max(...sigMap.values());
const report = {
  generatedAt: new Date().toISOString(),
  total: data.length,
  completeness,
  distributions: { province: dist('province'), category: dist('category'), era: dist('era'), difficulty: dist('difficulty'), cuisine: dist('cuisine') },
  imageCoverage: completeness.image,
  featuredCount: data.filter(d => d.featured).length,
  realImageCount: data.filter(d => d.imageStatus === 'real').length,
  reviewStatus: dist('reviewStatus'),
  imageLicense: Object.fromEntries(Object.entries(data.reduce((a,d)=>{const k=d.imageLicense?.license||'(空)';a[k]=(a[k]||0)+1;return a;},{})).sort((a,b)=>b[1]-a[1])),
  duplicateNames: Object.fromEntries(Object.entries(nameMap).filter(([,v]) => v.length > 1)),
  templateHistory,
  templateTips,
  pickleAudit: {
    total: pickles.length,
    templateSteps: pickleTemplateSteps,
    verifiedSources: pickleVerifiedSources,
    namedProfiles: pickleNamedProfiles,
  },
  dishAudit: {
    total: dishes.length,
    templateSteps: dishTemplateSteps,
    maxIdenticalStepGroup: maxTemplateGroup,
  },
  sourceStatus: dist('sourceStatus'),
  nutritionAudit: {
    noKnownAllergen: data.filter(d => (d.allergens||[]).includes('无已知常见过敏原')).length,
    withRiskNote: data.filter(d => /慎食/.test((d.suitable||[]).join(''))).length,
    genericNutritionTag: data.filter(d => (d.nutritionTags||[]).includes('均衡营养')).length,
    allergen: (() => { const m = {}; data.forEach(d => (d.allergens||[]).forEach(a => { m[a] = (m[a]||0)+1; })); return Object.fromEntries(Object.entries(m).sort((a,b)=>b[1]-a[1])); })(),
  },
  sourceTextAudit: {
    placeholder: data.filter(d => /原文待核/.test(String(d.sourceText||''))).length,
    verifiedQuotes: data.filter(d => d.sourceTextStatus === '文献摘录·已核').length,
  },
  durationAudit: (() => {
    const parse = text => {
      const s = String(text || '').trim();
      if (!s) return null;
      let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:[-~至到](\d+(?:\.\d+)?))?\s*天/);
      if (m) { const a = parseFloat(m[1]), b = m[2] ? parseFloat(m[2]) : a; return Math.round((a + b) / 2 * 1440); }
      m = s.match(/^(\d+(?:\.\d+)?)\s*个月/);
      if (m) return Math.round(parseFloat(m[1]) * 43200);
      m = s.match(/^(\d+(?:\.\d+)?)\s*(?:[-~至到](\d+(?:\.\d+)?))?\s*(分钟|小时)/);
      if (m) { const a = parseFloat(m[1]), b = m[2] ? parseFloat(m[2]) : a; return Math.round((a + b) / 2 * (m[3] === '小时' ? 60 : 1)); }
      return null;
    };
    return {
      mismatch: data.filter(d => { const v = parse(d.duration); return v !== null && v !== d.durationMinutes; }).length,
      unparsed: data.filter(d => d.durationMinutes == null).length,
    };
  })(),
  // v44：历史/摘录/贴士诚信审计（编造轶事、机器模板、残句、双句号）
  integrityAudit: (() => {
    const BAD_HISTORY = /传统名菜，流行于|据《[^》]+》记载，此菜以|孔子尝后赞曰|屈原作《楚辞》|齐桓公大宴管仲|刘邦微时|老子西出函谷|张学良|周恩来|鲁迅先生|梁启超|名伶|大亨|曾国藩|恭亲王|曹雪芹|纪晓岚|和珅|武则天|唐明皇|杨贵妃|东方朔|努尔哈赤|此品|某食材|以某味为|为该菜提供了资料依据/;
    const BAD_STORY = /张学良|周恩来|鲁迅|梁启超|戊戌变法|名伶|大亨|曾国藩|恭亲王|曹雪芹|纪晓岚|和珅|武则天|唐明皇|杨贵妃|东方朔|努尔哈赤|丁宝桢|医食同源|此品|某食材|以某味为|周天子大宴诸侯|齐桓公大宴管仲|刘邦微时|老子西出函谷|孔子尝后/;
    const GARBLED_TIP = /此品|某食材|以某味为|相生相克|须臾配平/;
    return {
      fabricatedHistory: data.filter(d => BAD_HISTORY.test(String(d.history||''))).length,
      placeholderSourceText: data.filter(d => d.sourceTextStatus === '出处说明·原文未核' && BAD_STORY.test(String(d.sourceText||''))).length,
      garbledTips: data.filter(d => GARBLED_TIP.test(String(d.tips||''))).length,
      embeddedUrlInHistory: data.filter(d => /https?:\/\//.test(String(d.history||''))).length,
      doublePeriod: data.filter(d => /。。/.test(String(d.history||'') + String(d.sourceText||'') + String(d.tips||''))).length,
    };
  })(),
  imageAssetAudit: (() => {
    const dir = path.join(ROOT, 'assets/dishes');
    const files = fs.readdirSync(dir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile());
    const bytes = files.reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
    return {
      files: files.length,
      totalMB: +(bytes / 1024 / 1024).toFixed(1),
      avgKB: +(bytes / files.length / 1024).toFixed(1),
      nonJpeg: files.filter(f => !/\.jpg$/i.test(f)).length,
      thumbnails: (() => { const td = path.join(dir, 'thumbs'); if (!fs.existsSync(td)) return 0; const tf = fs.readdirSync(td).filter(f => /\.jpg$/i.test(f)); return tf.length; })(),
    };
  })(),
  sourceAudit: {
    searchEntryLinks: data.filter(d => (d.sources||[]).some(s => /(\/search\?|keyword=|search\/\?|\?q=)/i.test(s.url||''))).length,
    withAccessibleSource: data.filter(d => (d.sources||[]).some(s => s.status === '可访问')).length,
  },
  topEffects: Object.entries(effects).sort((a,b) => b[1]-a[1]).slice(0,30),
  uniqueEffects: Object.keys(effects).length,
  lowCompleteness: Object.entries(completeness).filter(([,v]) => v.percent < 100).map(([k,v]) => `${k}:${v.percent}%`),
};
const dir = path.join(ROOT, 'reports');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'quality.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(`菜谱总数: ${report.total}`);
console.log(`配图覆盖: ${report.imageCoverage.percent}% (${report.imageCoverage.count})`);
console.log(`重复菜名: ${Object.keys(report.duplicateNames).length}`);
console.log(`模板化历史文案: ${templateHistory} / 模板化贴士: ${templateTips}`);
console.log(`咸菜模板步骤: ${pickleTemplateSteps} / 权威来源覆盖: ${pickleVerifiedSources}/${pickles.length} / 名产档案: ${pickleNamedProfiles}`);
console.log(`非咸菜模板步骤: ${dishTemplateSteps} / 最大同模板分组: ${maxTemplateGroup}`);
console.log(`来源审计: 检索入口 ${report.sourceAudit.searchEntryLinks} / 含可访问来源 ${report.sourceAudit.withAccessibleSource}/${data.length}`);
console.log(`营养审计: 无已知过敏原 ${report.nutritionAudit.noKnownAllergen} / 含慎食提示 ${report.nutritionAudit.withRiskNote} / 泛化营养标签 ${report.nutritionAudit.genericNutritionTag}`);
console.log(`文献摘录: 已核引文 ${report.sourceTextAudit.verifiedQuotes} / 原文待核占位 ${report.sourceTextAudit.placeholder}`);
console.log(`图片素材: ${report.imageAssetAudit.files} 张 / ${report.imageAssetAudit.totalMB}MB / 平均 ${report.imageAssetAudit.avgKB}KB / 非JPEG ${report.imageAssetAudit.nonJpeg} / 缩略图 ${report.imageAssetAudit.thumbnails}`);
const ia = report.integrityAudit;
console.log(`诚信审计: 编造/模板历史 ${ia.fabricatedHistory} / 占位摘录 ${ia.placeholderSourceText} / 残句贴士 ${ia.garbledTips} / 内嵌 URL ${ia.embeddedUrlInHistory} / 双句号 ${ia.doublePeriod}`);
console.log(`时长审计: durationMinutes 与文本不一致 ${report.durationAudit.mismatch} / 无明确时长 ${report.durationAudit.unparsed}`);
console.log(`功效词总数: ${report.uniqueEffects}`);
console.log(`完整度 <100% 字段: ${report.lowCompleteness.join(', ') || '无'}`);
console.log(`报告已写入 reports/quality.json`);
