#!/usr/bin/env node
/**
 * 从区划代码全表构建 县级 → 地级市 → 省级 映射，并回填菜谱的 province/city/county。
 * 来源：https://planetgis.cn/learn/china-admin-division-codes（依 GB/T 2260 与民政部代码整理）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = 'https://planetgis.cn/learn/china-admin-division-codes';
const FILE = path.join(ROOT, 'recipes_data.json');

const html = await (await fetch(URL, { headers: { 'User-Agent': 'Mozilla/5.0 ChineseRecipes500 admin-map' } })).text();
const text = html
  .replace(/<\/(td|th)>/gi, '\t').replace(/<\/tr>/gi, '\n')
  .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const municipalities = new Set(['北京市','天津市','上海市','重庆市']);
const provinces = {}; // name -> code
const cities = {};    // "province|city" -> code
const counties = [];  // { code, province, city, county }
for (const raw of text.split('\n')) {
  const line = raw.trim();
  const m = line.match(/^(\d{6})\t(.+)$/);
  if (!m) continue;
  const code = m[1];
  const cols = m[2].split('\t').map(s => s.trim()).filter(Boolean);
  if (code.endsWith('0000')) { provinces[cols[0]] = code; continue; }
  if (code.endsWith('00')) {
    const name = cols.length >= 2 ? cols[1] : cols[0];
    if (name && name !== '市辖区') cities[name] = code;
    continue;
  }
  if (cols.length >= 3) {
    const [prov, city, county] = cols;
    counties.push({ code, province: prov, city: city === '（直辖）' ? '' : city, county });
  }
}
const PROV_ALIAS = {
  '北京市':'北京','天津市':'天津','上海市':'上海','重庆市':'重庆',
  '河北省':'河北','山西省':'山西','辽宁省':'辽宁','吉林省':'吉林','黑龙江省':'黑龙江',
  '江苏省':'江苏','浙江省':'浙江','安徽省':'安徽','福建省':'福建','江西省':'江西','山东省':'山东',
  '河南省':'河南','湖北省':'湖北','湖南省':'湖南','广东省':'广东','海南省':'海南','四川省':'四川',
  '贵州省':'贵州','云南省':'云南','陕西省':'陕西','甘肃省':'甘肃','青海省':'青海','台湾省':'台湾',
  '内蒙古自治区':'内蒙古','广西壮族自治区':'广西','西藏自治区':'西藏','宁夏回族自治区':'宁夏','新疆维吾尔自治区':'新疆',
  '香港特别行政区':'香港','澳门特别行政区':'澳门',
};
const normProv = p => {
  const s = String(p || '').trim();
  if (PROV_ALIAS[s]) return PROV_ALIAS[s];
  for (const [full, short] of Object.entries(PROV_ALIAS)) {
    if (s.startsWith(short)) return short;
  }
  return s.replace(/[省市]$/, '');
};
const ETHNIC = ['土家族','苗族','彝族','白族','傣族','景颇族','哈尼族','壮族','布依族','侗族','瑶族','朝鲜族','蒙古族','回族','藏族','羌族','傈僳族','怒族','普米族','独龙族','基诺族','纳西族','拉祜族','佤族','德昂族','阿昌族','布朗族','维吾尔族','哈萨克族','柯尔克孜族','锡伯族','塔吉克族','乌孜别克族','俄罗斯族','达斡尔族','鄂温克族','鄂伦春族','赫哲族','满族','门巴族','珞巴族','撒拉族','东乡族','保安族','裕固族','土族','仫佬族','毛南族','仡佬族','水族','京族','高山族','黎族','畲族'].sort((a,b)=>b.length-a.length);
function shortCity(c) {
  let s = String(c || '').replace(/(市|地区|盟|林区)$/, '');
  const m = s.match(/^(.+?)自治州$/);
  if (m) {
    let base = m[1];
    let changed = true;
    while (changed) {
      changed = false;
      for (const e of ETHNIC) if (base.endsWith(e)) { base = base.slice(0, -e.length); changed = true; }
    }
    return base;
  }
  return s;
}

// 同一县级名可能重名（如“朝阳区”北京/长春），保留全部条目
const byCounty = {};
for (const c of counties) (byCounty[c.county] = byCounty[c.county] || []).push(c);

const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const stat = { matched: 0, filledCounty: 0, fixedCounty: 0, filledCity: 0, municipalities: 0, unmatched: 0 };
const changes = [];
for (const d of data) {
  if (['海外'].includes(d.province)) continue;
  const hay = d.name;
  const prov = normProv(d.province);
  let best = null;
  for (const [name, list] of Object.entries(byCounty)) {
    if (name.length < 3) continue;
    const base = name.replace(/(市辖区|市|区|县|旗|特区|林区)$/, '');
    if (base.length < 2 || !hay.includes(base)) continue;
    const cand = list.find(x => normProv(x.province) === prov) || (d.province === '全国' ? list[0] : null);
    // 已有城市时，县区必须属于该城市，避免“大兴安岭”误配“兴安区”
    if (cand && d.city && d.city !== '待考' && municipalities.has(cand.province) === false) {
      const candCity = shortCity(cand.city);
      if (candCity && candCity !== d.city) continue;
    }
    if (cand && (!best || name.length > best.county.length)) best = cand;
  }
  if (!best) { stat.unmatched++; continue; }
  stat.matched++;
  changes.push({ id: d.id, name: d.name, before: { province: d.province, city: d.city, county: d.county }, after: { province: best.province, city: best.city, county: best.county }, code: best.code });
  if (municipalities.has(best.province)) {
    const dist = best.county.replace(/(区|县)$/, '');
    if (!d.city || d.city === '待考' || d.city !== dist) { d.city = dist; stat.filledCity++; }
    d.county = ''; d.cityType = '市辖区';
    stat.municipalities++;
  } else {
    const city = shortCity(best.city);
    if (best.province && (d.province === '全国' || !d.province)) { d.province = normProv(best.province); stat.filledCity++; }
    if (!d.city || d.city === '待考') { d.city = city; stat.filledCity++; }
    else if (d.city !== city) { d.city = city; stat.fixedCounty++; }
    if (d.county !== best.county) { d.county = best.county; stat.filledCounty++; }
    d.countyCode = best.code; d.cityType = '地级行政区';
  }
  d.locality = [d.province, d.city, d.county, d.town].filter(x => x && x !== '待考').join('·');
}
// ── 修复被截断的城市名（如“湘”应为“湘西”、“怒”应为“怒江”）──
const cityByProv = {};
for (const c of counties) {
  const p = normProv(c.province);
  const sc = shortCity(c.city);
  if (sc) (cityByProv[p] = cityByProv[p] || new Set()).add(sc);
}
let cityRepaired = 0;
for (const d of data) {
  if (!d.city || d.city === '待考') continue;
  const pool = [...(cityByProv[normProv(d.province)] || [])];
  if (pool.includes(d.city)) continue;
  const cand = pool.find(x => x.startsWith(d.city) || d.city.startsWith(x));
  if (cand) { d.city = cand; cityRepaired++; }
}
stat.cityRepaired = cityRepaired;

// ── 省份名归一（如“宁夏自治区” → “宁夏”）──
const officialShort = [...new Set(Object.keys(provinces).map(normProv))];
let provFixed = 0;
for (const d of data) {
  if (!d.province || d.province === '全国' || d.province === '海外') continue;
  if (officialShort.includes(d.province)) continue;
  const hit = officialShort.find(p => String(d.province).startsWith(p) || p.startsWith(String(d.province)));
  if (hit) { d.province = hit; provFixed++; }
}
stat.provFixed = provFixed;

// ── 特例修正：大兴安岭蘑菇炖鸡属于大兴安岭地区 ──
for (const d of data) {
  if (d.name === '大兴安岭蘑菇炖鸡') {
    d.province = '黑龙江'; d.city = '大兴安岭'; d.county = ''; d.countyCode = '';
    d.locality = '黑龙江·大兴安岭';
  }
}

fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/administrative_divisions.json'), JSON.stringify({ source: URL, fetchedAt: new Date().toISOString(), provinces, cities, counties }, null, 1) + '\n', 'utf8');
fs.writeFileSync(path.join(ROOT, 'data/admin_mapping_changes.json'), JSON.stringify(changes, null, 1) + '\n', 'utf8');
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('省份', Object.keys(provinces).length, '地级', Object.keys(cities).length, '县级', counties.length);
console.log(JSON.stringify(stat));
