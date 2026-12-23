#!/usr/bin/env node
/**
 * 零依赖回归测试：校验数据不变量与资产完整性。
 * 用法：node scripts/test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'recipes_data.json'), 'utf8'));
const CATEGORIES = ['🥚 蛋奶','🍶 酒饮','🍰 甜点','🌿 药膳','🏛️ 官府菜','🍲 汤羹','🐟 水产','🍚 主食','🧈 豆制品','🥩 肉禽','🥬 蔬菜','🍽️ 其他','🧂 咸菜'];
const ERAS = ['先秦·汉·魏晋','唐代','宋代','元代','明代','清代','近代·现代'];
const ARRAY_FIELDS = ['effects','steps','utensils','nutritionTags','allergens','suitable','cardBadges','logicTags','searchKeywords','shoppingItems','ingredientItems','stepDetails'];
const errors = [];
const ok = (cond, msg) => { if (!cond) errors.push(msg); };

ok(data.length >= 950, `菜谱数量不足: ${data.length}`);
const ids = new Set();
const names = new Set();
for (const d of data) {
  const tag = `[${d.id}] ${d.name}`;
  ok(typeof d.id === 'string' && d.id.length > 0, `${tag} id 必须为非空字符串`);
  ok(!ids.has(d.id), `${tag} id 重复`); ids.add(d.id);
  const n = String(d.name).replace(/[（(][^)）]*[)）]/g, '').replace(/\s/g, '');
  ok(!names.has(n), `${tag} 菜名重复`); names.add(n);
  ok(CATEGORIES.includes(d.category), `${tag} 分类非法: ${d.category}`);
  ok(ERAS.includes(d.era), `${tag} 朝代非法: ${d.era}`);
  ok(Number.isInteger(d.difficulty) && d.difficulty >= 1 && d.difficulty <= 5, `${tag} 难度非法`);
  for (const f of ARRAY_FIELDS) ok(Array.isArray(d[f]), `${tag} ${f} 不是数组`);
  ok(d.steps.length > 0, `${tag} steps 为空`);
  ok(d.ingredientItems.length > 0, `${tag} ingredientItems 为空`);
  ok(d.stepDetails.length === d.steps.length, `${tag} stepDetails 与 steps 数量不一致`);
  ok(d.sourceMeta && typeof d.sourceMeta === 'object', `${tag} sourceMeta 缺失`);
  ok(Number.isInteger(d.qualityScore) && d.qualityScore >= 0 && d.qualityScore <= 100, `${tag} qualityScore 非法`);
  ok(Array.isArray(d.sources) && d.sources.length >= 2, `${tag} 来源少于 2 条`);
  ok(typeof d.reviewStatus === 'string' && d.reviewStatus, `${tag} reviewStatus 缺失`);
  ok(!/[*`]/.test(String(d.ingredients||'')+String(d.standardizedIngredients||'')), `${tag} 食材字段残留 Markdown`);
ok((d.ingredientItems||[]).every(i => i && String(i.name||'').trim()), `${tag} ingredientItems 含空名称`);
ok((d.ingredientItems||[]).every(i => !/^(g|kg|ml|l)$/i.test(String(i.unit||''))), `${tag} 计量单位未统一为中文`);
ok(d.imageLicense && typeof d.imageLicense === 'object', `${tag} imageLicense 缺失`);
  ok(typeof d.featured === 'boolean', `${tag} featured 缺失`);
  ok(typeof d.province === 'string' && d.province, `${tag} province 缺失`);
  ok(typeof d.city === 'string' && d.city, `${tag} city 缺失`);
  ok(!/此菜历经千年|古往今来|据"/.test(d.history || ''), `${tag} 历史仍为模板文案`);
  ok(!/《周礼》《礼记》记载|《诗经》《楚辞》可证|周人祭祀之遗|先秦礼食之典范/.test(d.tips || ''), `${tag} 贴士仍为通用文案`);
  ok(!/原文待核/.test(String(d.sourceText||'')), `${tag} sourceText 仍为“原文待核”占位`);
ok(!!d.sourceTextStatus, `${tag} 缺 sourceTextStatus 标注`);
ok(!/\*\*|\ufffd/.test(String(d.author)), `${tag} author 含 Markdown/乱码`);
  ok(!/原料\*\*|步骤\*\*/.test(String(d.source)), `${tag} source 含混入字段`);
  for (const [k, v] of Object.entries(d)) {
    ok(!(typeof v === 'string' && v.includes('\ufffd')), `${tag} ${k} 含乱码`);
  }
  if (d.image) ok(fs.existsSync(path.join(ROOT, d.image)), `${tag} 配图不存在: ${d.image}`);
  ok(!!d.thumb && fs.existsSync(path.join(ROOT, d.thumb)), `${tag} 缩略图缺失`);
}

// 关键不变量：难度分桶覆盖全部菜谱
const buckets = { 1: 0, 2: 0, 3: 0 };
for (const d of data) buckets[d.difficulty <= 2 ? 1 : d.difficulty === 3 ? 2 : 3]++;
ok(buckets[1] + buckets[2] + buckets[3] === data.length, '难度分桶总数不一致');
ok(data.filter(d => d.featured).length >= 200, '重点菜数量不足 200');
const TARGET_PROVINCES = ['北京','天津','河北','山西','内蒙古','辽宁','吉林','黑龙江','上海','江苏','浙江','安徽','福建','江西','山东','河南','湖北','湖南','广东','广西','海南','重庆','四川','贵州','云南','西藏','陕西','甘肃','青海','宁夏','新疆','台湾','香港','澳门'];
for (const p of TARGET_PROVINCES) {
  const n = data.filter(d => d.province === p).length;
  ok(n >= 20, `${p} 菜谱不足 20 道：${n}`);
}
const FIXES = { '344':['四川','成都'],'358':['四川','成都'],'313':['江苏','扬州'],'415':['浙江','绍兴'],'450':['四川','宜宾'],'453':['云南','昆明'],'455':['湖南','长沙'],'r678':['福建','厦门'],'n057':['福建','厦门'],'818':['天津','河西'],'n148':['黑龙江','哈尔滨'],'p373':['黑龙江','大兴安岭'] };
for (const [id, [prov, city]] of Object.entries(FIXES)) {
  const d = data.find(x => String(x.id) === id);
  ok(d && d.province === prov && d.city === city, `[${id}] 城市错配未修复`);
}
const yn = data.filter(d => d.province === '云南');
ok(yn.length >= 200, `云南真实菜不足 200 道：${yn.length}`);
ok(yn.filter(d => d.county && d.county !== '待考').length >= 50, '云南县级覆盖不足 50');
// “腌菜”本身是咸菜类别的正式用词（如“弥渡酸腌菜”），不再视为敷衍名
const GENERIC = /(炖菜|小炒|蒸菜|汤羹|卤味|烧烤|面食|糕点|凉拌|焖菜|炸货)\d*$/;
ok(data.filter(d => GENERIC.test(d.name)).length === 0, '仍存在敷衍占位菜名');
ok(data.filter(d => !Array.isArray(d.steps) || d.steps.length < 4).length === 0, '仍有步骤不足 4 步的菜');
ok(data.filter(d => /待核|资料整理|收录|条目由|具体源流/.test(String(d.history||''))).length === 0, '仍有泛化历史文案');
ok(data.filter(d => !Array.isArray(d.allergens) || !d.allergens.length).length === 0, '仍有过敏原空值');
ok(data.filter(d => d.sourceStatus === '官方来源可访问' || d.reviewStatus === '已核验').length >= 50, '可核验来源过少');
const SEARCH_URL = /(\/search\?|keyword=|search\/\?|\?q=)/i;
ok(data.filter(d => (d.sources||[]).some(s => SEARCH_URL.test(s.url||''))).length === 0, '仍有来源指向关键词检索入口');
ok(data.filter(d => d.sourceStatus === '来源未核验').length === 0, '仍有来源未核验占位记录');
ok(data.filter(d => (d.sources||[]).some(s => s.status === '可访问')).length >= 1800, '可访问来源覆盖不足 1800 道');
// v45：来源不得指向搜索页、跳转页或 360 自家风控/聚合页
ok(data.filter(d => (d.sources||[]).some(s => /(so\.com\/link|sogou\.com\/link|baidu\.com\/link|zhanzhang\.so\.com|ai\.so\.com|image\.baidu|haokan\.baidu|wenku\.so\.com)/i.test(s.url||''))).length === 0, '来源包含跳转页/风控页');
// v46：可解析的 duration 文本必须与 durationMinutes 一致（天/小时/分钟）
const parseDurMin = text => {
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
const durMismatch = data.filter(d => { const v = parseDurMin(d.duration); return v !== null && v !== d.durationMinutes; });
ok(durMismatch.length === 0, `durationMinutes 与 duration 不一致：${durMismatch.slice(0, 5).map(d => d.id).join(', ')}`);
ok(data.filter(d => d.county && d.county === d.city).length === 0, '仍有县区等于城市');
ok(data.filter(d => d.cuisine === '滇菜').length === 0, '菜系未归一（滇菜）');
ok(data.filter(d => (d.allergens||[]).some(a => a === '花生/芝麻' || a === '海鲜')).length === 0, '过敏原词表未归一');
const zt = data.find(d => d.name === '昭通小肉串');
ok(zt && /黄牛里脊肉/.test(zt.ingredients), '昭通小肉串食材未修正为黄牛里脊肉');
ok(zt && zt.reviewStatus === '已核验', '昭通小肉串未标记已核验');
// 咸菜专题
const pickles = data.filter(d => d.category === '🧂 咸菜');
ok(pickles.length >= 200, `咸菜不足 200 道：${pickles.length}`);
const pickleByProv = {};
for (const d of pickles) pickleByProv[d.province] = (pickleByProv[d.province] || 0) + 1;
for (const [p, n] of Object.entries(pickleByProv)) ok(n >= 3, `${p} 咸菜不足 3 道：${n}`);
ok(Object.keys(pickleByProv).length >= 34, `咸菜覆盖省份不足 34：${Object.keys(pickleByProv).length}`);
const TEMPLATE_STEP = /摊开晾干表面水分|按比例加盐揉搓或入坛，压紧脱水|加入香料与调料，密封坛口/;
const AUTH_DOMAIN = /(ihchina\.cn|news\.cn|people\.com\.cn|gov\.cn|saac\.gov\.cn|xhu\.edu\.cn|chinanews\.com\.cn|southcn\.com)/;
for (const d of pickles) {
  ok(d.taste && String(d.taste).trim(), `[${d.id}] 咸菜缺口感`);
  ok(d.story && String(d.story).trim(), `[${d.id}] 咸菜缺典故/故事`);
  ok(d.pickleType && String(d.pickleType).trim(), `[${d.id}] 咸菜缺腌渍类型`);
  ok(d.sourceStatus && String(d.sourceStatus).trim(), `[${d.id}] 咸菜缺来源状态`);
  ok(!(d.steps||[]).some(s => TEMPLATE_STEP.test(s)), `[${d.id}] 咸菜仍为通用 5 步模板`);
  ok(d.steps.length >= 6, `[${d.id}] 咸菜步骤不足 6 步`);
}
ok(pickles.filter(d => (d.sources||[]).some(s => AUTH_DOMAIN.test(s.url||''))).length >= 250, '咸菜权威来源覆盖不足 250 道');
ok(pickles.filter(d => /已核验·(国家级|省级|权威|政府)/.test(d.reviewStatus||'')).length >= 25, '有名产档案的咸菜不足 25 道');
// v19：非咸菜通用步骤模板清理与复核状态如实标注
const DISH_TEMPLATE = /按技法完成|按成熟度依次下料|按食材成熟时间依次下料|按大小控制时间|翻面再烤至熟|油温六成热下锅|焯水后过凉|静置入味装盘|出锅前淋明油|热锅下油，爆香葱姜与香料|原料处理洗净，按菜式改刀|撇净浮沫，调中小火|热锅凉油，下主料滑散|加入配料大火翻炒|调味后快速翻匀|砂锅加足水与调料|原料处理干净，摆盘调味|预热烤箱或烤炉|放上烤架刷油/;
const dishTemplate = data.filter(d => d.category !== '🧂 咸菜' && (d.steps||[]).some(s => DISH_TEMPLATE.test(s)));
ok(dishTemplate.length === 0, `仍有 ${dishTemplate.length} 道非咸菜使用通用步骤模板`);
ok(data.filter(d => d.category !== '🧂 咸菜' && d.sourceStatus === '来源未核验' && d.reviewStatus === '待复核').length < 900, '仍有大量未标注工艺来源的待复核菜谱');
const sigMap = new Map();
for (const d of data) { const k = (d.steps||[]).map(s=>String(s).replace(/^\d+\.\s*/,'')).join('|'); sigMap.set(k,(sigMap.get(k)||0)+1); }
ok(Math.max(...sigMap.values()) <= 80, `仍有步骤模板覆盖超过 80 道：${Math.max(...sigMap.values())}`);
// v22：营养/过敏原/适宜人群不得再用“无过敏原”“人人皆宜”敷衍
const ALLERGEN_HINT = /(花生|芝麻|麻酱|核桃|杏仁|腰果|牛奶|奶油|奶酪|黄油|鸡蛋|蛋清|蛋黄|大豆|黄豆|豆腐|酱油|豆瓣|豆豉|鱼|虾|蟹|贝|蚝|蛤|面粉|小麦|面条|馒头|包子|饺子)/;
const allergenBad = data.filter(d => ALLERGEN_HINT.test(String(d.ingredients||'')) && (d.allergens||[]).includes('无已知常见过敏原'));
ok(allergenBad.length === 0, `仍有 ${allergenBad.length} 道含过敏原却标“无已知常见过敏原”`);
ok(data.filter(d => /孕妇/.test((d.suitable||[]).join(''))).length === 0, '仍有默认标注孕妇适宜的菜谱');
ok(data.filter(d => (d.nutritionTags||[]).includes('均衡营养') && /猪肉|牛肉|鸡肉|鱼肉|鸡蛋|豆腐/.test(String(d.ingredients||''))).length === 0, '高蛋白菜仍标“均衡营养”');
const glutenBad = data.filter(d => /面粉|小麦|面条/.test(String(d.ingredients||'')) && !(d.allergens||[]).includes('麸质'));
ok(glutenBad.length === 0, `含面粉但未标麸质：${glutenBad.length}`);
// v47：香油 / 芝麻 / 炼乳 / 毛豆 / 酱油类不得再标「无已知常见过敏原」
const EXTRA_ALLERGEN_HINT = /(香油|芝麻|麻油|麻酱|炼乳|毛豆|酱油|生抽|老抽|甜面酱|黄豆酱|豆瓣酱)/;
const extraAllergenBad = data.filter(d => (d.allergens||[]).includes('无已知常见过敏原') && EXTRA_ALLERGEN_HINT.test(String(d.ingredients||'')));
ok(extraAllergenBad.length === 0, `仍有 ${extraAllergenBad.length} 道含芝麻/奶/大豆却标“无已知常见过敏原”`);
// 行政区划映射校验
const adminFile = path.join(ROOT, 'data/administrative_divisions.json');
if (fs.existsSync(adminFile)) {
  const admin = JSON.parse(fs.readFileSync(adminFile, 'utf8'));
  const countyCodes = new Set(admin.counties.map(c => c.code));
  const badCode = data.filter(d => d.countyCode && !countyCodes.has(d.countyCode));
  ok(badCode.length === 0, `县区代码不在官方代码表：${badCode.length}`);
  const municipality = new Set(['北京','天津','上海','重庆','香港','澳门','台湾']);
  const provShort = p => String(p||'').replace(/(省|市|自治区|特别行政区)$/,'').replace(/(壮族|回族|维吾尔|藏族|蒙古)/,'');
  const countyOf = new Map(admin.counties.map(c => [c.code, c]));
  const provinceMismatch = data.filter(d => {
    if (!d.countyCode || municipality.has(d.province)) return false;
    const c = countyOf.get(d.countyCode);
    return c && provShort(c.province) !== provShort(d.province);
  });
  ok(provinceMismatch.length === 0, `县区与省份不符：${provinceMismatch.length}`);
}
const uniqueCities = new Set(data.map(d => d.city).filter(c => c && c !== '待考'));
ok(uniqueCities.size >= 200, `城市覆盖不足 200：${uniqueCities.size}`);
const dishDir = path.join(ROOT, 'assets/dishes');
const imgFiles = fs.readdirSync(dishDir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dishDir, f)).isFile());
ok(imgFiles.length === data.length, `菜品图片文件数异常：${imgFiles.length} vs ${data.length}`);
ok(imgFiles.every(f => /\.jpg$/i.test(f)), '仍存在非 JPEG 菜品图片（SVG/PNG 未清理）');
const imgBytes = imgFiles.reduce((s, f) => s + fs.statSync(path.join(ROOT, 'assets/dishes', f)).size, 0);
ok(imgBytes / imgFiles.length < 120 * 1024, `菜品图片平均体积过大：${Math.round(imgBytes / imgFiles.length / 1024)}KB`);
const realImages = data.filter(d => d.imageStatus === 'real');
ok(realImages.length >= 100, `真实图片不足 100 张：${realImages.length}`);
for (const d of realImages) {
  ok(/^(CC0|Public domain|CC BY|CC BY-SA|私人使用·网络图片)/i.test(d.imageLicense?.license || ''), `[${d.id}] 真实图片来源标注不合规`);
  ok(!!d.imageLicense?.author, `[${d.id}] 真实图片缺作者/来源站点`);
  ok(!!d.imageLicense?.source, `[${d.id}] 真实图片缺来源`);
  if (/私人使用/.test(d.imageLicense?.license || '')) ok(!!d.imageSourceUrl, `[${d.id}] 私人使用图片缺原始直链`);
  ok(fs.existsSync(path.join(ROOT, d.image)), `[${d.id}] 真实图片文件不存在`);
}

// v44：历史/摘录/贴士诚信清理后不得回退
const BAD_HISTORY = /传统名菜，流行于|据《[^》]+》记载，此菜以|孔子尝后赞曰|屈原作《楚辞》|齐桓公大宴管仲|刘邦微时|老子西出函谷|张学良|周恩来|鲁迅先生|梁启超|名伶|大亨|曾国藩|恭亲王|曹雪芹|纪晓岚|和珅|武则天|唐明皇|杨贵妃|东方朔|努尔哈赤|此品|某食材|以某味为|为该菜提供了资料依据/;
const BAD_STORY = /张学良|周恩来|鲁迅|梁启超|戊戌变法|名伶|大亨|曾国藩|恭亲王|曹雪芹|纪晓岚|和珅|武则天|唐明皇|杨贵妃|东方朔|努尔哈赤|丁宝桢|医食同源|此品|某食材|以某味为|周天子大宴诸侯|齐桓公大宴管仲|刘邦微时|老子西出函谷|孔子尝后/;
const GARBLED_TIP = /此品|某食材|以某味为|相生相克|须臾配平/;
ok(data.filter(d => BAD_HISTORY.test(String(d.history||''))).length === 0, '历史字段仍有编造轶事/机器模板');
ok(data.filter(d => d.sourceTextStatus === '出处说明·原文未核' && BAD_STORY.test(String(d.sourceText||''))).length === 0, 'sourceText 仍有编造故事');
ok(data.filter(d => GARBLED_TIP.test(String(d.tips||''))).length === 0, 'tips 仍有占位残句');
ok(data.filter(d => /https?:\/\//.test(String(d.history||''))).length === 0, 'history 仍内嵌 URL');
ok(data.filter(d => /。。/.test(String(d.history||'') + String(d.sourceText||'') + String(d.tips||''))).length === 0, '仍存在双句号');
// v25：高级筛选 UI 不得被回退
const html = fs.readFileSync(path.join(ROOT, 'chinese_recipes_500.html'), 'utf8');
for (const token of ['fltAlgBody','fltNutBody','fltVerBody','selExcludeAllergens','selNutrition','onlyVerified','dlyImg','v10Verified','cookTimerBtn','cookNote','lightbox','toTop','buildMdToc','__mdLastFocus','aria-labelledby="mdId"']) {
  ok(html.includes(token), `高级筛选缺少 ${token}`);
}
// v44：深链状态 / 多关键词相关度与高亮 / 复制筛选链接 / 去抖 / 键盘可达
for (const token of ['syncUrlState','restoreUrlState','buildFilterUrl','copyFltLink','termScore','scheduleApply','createDocumentFragment','era-card','aria-pressed']) {
  ok(html.includes(token), `v44 能力缺少 ${token}`);
}
// v45：数据概览 / 购物清单勾选 / 移动端笔记 tab / 空结果优化
for (const token of ['statsPanel','renderStats','statsTopBtn','mobNotes','mobNotesBdg','cbr_shopping_done','SHOP_DONE','shopClearDone','empClearQ']) {
  ok(html.includes(token), `v45 能力缺少 ${token}`);
}
// v46：分布条点击筛选 / 复制完整菜谱 / 清空我的记录 / 版本号
for (const token of ['copyRecipeBtn', 'dataWipe', 'data-stat-type', '恢复默认显示设置', 'data-stat-val']) {
  ok(html.includes(token), `v46 能力缺少 ${token}`);
}
// v46：详情内快捷加入购物清单按钮不得再与顶栏 shopBtn 重名
ok(html.includes("sb.id='mdShopBtn'") && !/sb\.id='shopBtn'/.test(html), '详情快捷购物按钮 id 仍与顶栏 shopBtn 重复');
// v47：已核引文筛选 / 可点击 KPI / 烹饪模式键盘与提示音
for (const token of ['onlyQuotes', 'quoteOnly', 'data-kpi', 'playTimerBeep']) {
  ok(html.includes(token), `v47 能力缺少 ${token}`);
}
ok(html.includes("{ v:'47.0.0'"), '版本日志缺少 v47.0.0 条目');
const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
ok(swJs.includes("ignoreSearch: true"), 'Service Worker 离线数据回退未忽略版本参数');
ok(swJs.includes("CACHE_NAME = 'cr-v51'"), 'Service Worker 缓存版本未更新到 cr-v51');
// v48：今日配餐 / 配一桌
for (const token of ['mealModal', 'v10Meal', 'mealTopBtn', 'mealGrid', 'mealRebuild', 'mealShop', 'MEAL_SLOTS', 'cbr_meal_plan', 'shopPushDish']) {
  ok(html.includes(token), `v48 配餐能力缺少 ${token}`);
}
// v49：高 DPI 卡片图（thumbs 1x + 原图 2x）
ok(html.includes('srcset='), '卡片未启用 srcset 高 DPI 图');
ok(html.includes('} 1x, ') && html.includes('} 2x'), 'srcset 未同时包含 1x / 2x 描述符');
// v49：图鉴资料库扩充
for (const token of ["name:'盐焗'", "name:'风干'", "name:'瓦煲'", "name:'砧板'", "name:'奶酪'", "name:'辣椒'", "name:'小米'"]) {
  ok(html.includes(token), `v49 图鉴资料缺少 ${token}`);
}
// v50：手绘 SVG 图标系统（分类 / 朝代 / 品牌），不再使用 emoji 图标
for (const token of ['id="i-bowl"', 'id="i-meat"', 'id="i-pickle"', 'id="i-era-ancient"', 'id="i-era-modern"', 'CAT_ICON_IDS', 'function svgIcon(']) {
  ok(html.includes(token), `v50 图标系统缺少 ${token}`);
}
ok(!/onerror="this\.parentElement/.test(html), '仍有内联 onerror 注入图标');
ok(!/const ERA_ICONS=\{[^}]*'🎋'/.test(html), '朝代图标仍为 emoji');
ok(!/const CAT_ICONS=\{[^}]*'🥩'/.test(html), '分类图标仍为 emoji');
// v51：徽章相框、工具栏与移动端导航图标
for (const token of ['id="i-star"', 'id="i-home"', 'id="i-filter"', 'id="i-chart"', 'id="i-book"', 'id="i-gear"', 'id="i-bento"', 'era-card .era-icon']) {
  ok(html.includes(token), `v51 图标缺少 ${token}`);
}
ok(!/class="tab-icon">[^<]/.test(html), '移动端 tab 仍有 emoji 图标');
// v45：静态 HTML 不得出现重复 id（新增面板时曾出现过重复挂载）
{
  const bodyStart = html.indexOf('<body>');
  const scriptStart = html.indexOf('<script', bodyStart);
  const bodyHtml = bodyStart >= 0 && scriptStart > bodyStart ? html.slice(bodyStart, scriptStart) : '';
  const staticIds = [...bodyHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const dupStatic = [...new Set(staticIds.filter((id, i) => staticIds.indexOf(id) !== i))];
  ok(dupStatic.length === 0, `静态 HTML 存在重复 id：${dupStatic.join(', ')}`);
}
if (errors.length) {
  console.error(`测试失败，共 ${errors.length} 项：`);
  errors.slice(0, 30).forEach(e => console.error('  - ' + e));
  process.exit(1);
}
console.log(`✓ ${data.length} 道菜谱全部通过回归测试`);
console.log(`✓ 难度分桶：简单 ${buckets[1]} / 中等 ${buckets[2]} / 困难 ${buckets[3]}`);
console.log('✓ 配图、字段、ID、菜名、乱码检查通过');
