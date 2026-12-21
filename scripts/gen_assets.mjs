#!/usr/bin/env node
/**
 * v10 配图生成：分层 SVG 菜品插画（碗盘/食物/蒸汽/筷子/纹样）。
 * 用法：node scripts/gen_assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

const CAT_ICON = {
  '🥩 肉禽':'🥩','🐟 水产':'🐟','🥚 蛋奶':'🥚','🧈 豆制品':'🧈',
  '🥬 蔬菜':'🥬','🍚 主食':'🍚','🍲 汤羹':'🍲','🍰 甜点':'🍰',
  '🍶 酒饮':'🍶','🌿 药膳':'🌿','🏛️ 官府菜':'🏛️','🍽️ 其他':'🍽️',
};
const CUISINE_COLOR = {
  '鲁菜':['#C8553D','#F2C14E'],'苏菜':['#B8860B','#F7E7B4'],'粤菜':['#D97742','#F6D6A8'],
  '闽菜':['#2D6A4F','#A8D5BA'],'浙菜':['#5B8C3E','#CDE6B5'],'湘菜':['#C0392B','#F5B7A8'],
  '徽菜':['#7B5E57','#D9C7B8'],'京菜':['#546E7A','#CFD8DC'],'津菜':['#00796B','#B2DFDB'],
  '陕菜':['#A93226','#F2C6B4'],'川菜':['#B03A2E','#F5B7A8'],'东北菜':['#1F618D','#AED6F1'],
  '湖北菜':['#6E4B3A','#E0C9A6'],'河南菜':['#7B5E3B','#E6D3A8'],'江西菜':['#00897B','#B2DFDB'],
  '云南菜':['#3E7C4A','#C8E6C9'],'广西菜':['#00838F','#B2EBF2'],'贵州菜':['#6A1B9A','#E1BEE7'],
  '官府菜':['#6B4C11','#E8C87A'],'宫廷菜':['#641E34','#E8B4C8'],
};
const safe = s => String(s||'').replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const hash = s => { let h=0; for (const c of String(s)) h=(h*31+c.codePointAt(0))>>>0; return h; };
const clampName = s => { const a=[...String(s)]; return a.length>13 ? a.slice(0,12).join('')+'…' : a.join(''); };
const file = p => { fs.mkdirSync(path.dirname(p), { recursive:true }); return p; };

function palette(seed, base) {
  const h = hash(seed);
  const [c1,c2] = base || ['#C8553D','#F2C14E'];
  const accents = ['#E74C3C','#F39C12','#27AE60','#8E44AD','#D35400','#16A085','#C0392B','#2E86C1'];
  return { c1, c2, a1: accents[h%accents.length], a2: accents[(h>>3)%accents.length], a3: accents[(h>>6)%accents.length] };
}

function dishSvg({ id, name, cuisine, era, category }) {
  const p = palette(id, CUISINE_COLOR[cuisine]);
  const icon = CAT_ICON[category] || '🍜';
  const h = hash(id);
  const cx = 240 + (h%20-10);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" role="img" aria-label="${safe(name)}">
  <defs>
    <linearGradient id="bg${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.c1}"/><stop offset="1" stop-color="${p.c2}"/></linearGradient>
    <radialGradient id="glow${id}" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="bowl${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF9F0"/><stop offset="1" stop-color="#E8D5C4"/></linearGradient>
    <linearGradient id="food${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.a1}"/><stop offset="1" stop-color="${p.c1}"/></linearGradient>
    <filter id="soft${id}"><feGaussianBlur stdDeviation="3"/></filter>
  </defs>
  <rect width="480" height="320" rx="18" fill="url(#bg${id})"/>
  <circle cx="392" cy="55" r="140" fill="url(#glow${id})"/>
  <path d="M0 250 Q120 220 240 245 T480 240 V320 H0Z" fill="#000" opacity=".10"/>
  <g opacity=".16" stroke="#fff" stroke-width="1.5" fill="none">
    <path d="M20 70 q18-16 36 0 t36 0"/><path d="M20 88 q18-16 36 0 t36 0"/>
  </g>
  <ellipse cx="${cx}" cy="238" rx="128" ry="30" fill="#000" opacity=".18" filter="url(#soft${id})"/>
  <ellipse cx="${cx}" cy="220" rx="124" ry="34" fill="url(#bowl${id})"/>
  <ellipse cx="${cx}" cy="214" rx="108" ry="26" fill="#FFFDF8"/>
  <ellipse cx="${cx}" cy="208" rx="96" ry="24" fill="url(#food${id})" opacity=".95"/>
  <path d="M${cx-86} 206 q20-30 46-22 q16-26 44-14 q26-18 44 8 q24-4 32 28 q-80 20-166 0Z" fill="${p.a2}" opacity=".9"/>
  <g>
    <circle cx="${cx-54}" cy="196" r="9" fill="${p.c2}" opacity=".95"/>
    <circle cx="${cx-18}" cy="188" r="7" fill="${p.a3}" opacity=".9"/>
    <circle cx="${cx+24}" cy="198" r="8" fill="${p.c2}" opacity=".95"/>
    <circle cx="${cx+58}" cy="190" r="6" fill="${p.a1}" opacity=".9"/>
    <path d="M${cx-34} 182 q10-8 20 0" stroke="#2C1810" stroke-opacity=".25" stroke-width="2" fill="none"/>
    <path d="M${cx+6} 178 q10-8 20 0" stroke="#2C1810" stroke-opacity=".25" stroke-width="2" fill="none"/>
  </g>
  <g stroke="#fff" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round">
    <path d="M${cx-30} 172 q-10-24 4-44"/><path d="M${cx} 168 q-8-28 6-52"/><path d="M${cx+30} 172 q-6-22 8-40"/>
  </g>
  <g stroke="#3E2723" stroke-width="4" stroke-linecap="round" opacity=".85">
    <path d="M372 116 L420 196"/><path d="M384 108 L430 190"/>
  </g>
  <circle cx="58" cy="54" r="24" fill="#fff" opacity=".20"/>
  <text x="58" y="64" font-size="24" text-anchor="middle">${safe(icon)}</text>
  <text x="240" y="276" font-size="27" font-weight="700" fill="#fff" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif">${safe(clampName(name))}</text>
  <text x="240" y="300" font-size="14" fill="#fff" opacity=".85" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif">${safe(cuisine || '中华菜')} · ${safe(era)}</text>
  <rect x="1" y="1" width="478" height="318" rx="18" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
</svg>`;
}

function abstractSvg({ id, title, subtitle, emoji, color, accent }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320" role="img" aria-label="${safe(title)}">
  <defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>
  <rect width="480" height="320" rx="18" fill="url(#g${id})"/>
  <g opacity=".18" stroke="#fff" fill="none" stroke-width="2"><circle cx="240" cy="160" r="105"/><circle cx="240" cy="160" r="82"/><circle cx="240" cy="160" r="59"/></g>
  <text x="240" y="140" font-size="82" text-anchor="middle">${safe(emoji)}</text>
  <text x="240" y="214" font-size="30" font-weight="700" fill="#fff" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif">${safe(title)}</text>
  <text x="240" y="250" font-size="15" fill="#fff" opacity=".85" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif">${safe(subtitle)}</text>
  <rect x="1" y="1" width="478" height="318" rx="18" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>
</svg>`;
}

let n=0;
for (const d of data) {
  const id = String(d.id).replace(/[^\w-]/g,'_');
  // 保留已下载的真实图片，不覆盖
  if (d.imageStatus === 'real' && d.image && fs.existsSync(path.join(ROOT, d.image))) continue;
  fs.writeFileSync(file(path.join(ROOT,'assets/dishes',`${id}.svg`)), dishSvg({ id, name:d.name, cuisine:d.cuisine, era:d.era, category:d.category }), 'utf8');
  d.image = `assets/dishes/${id}.svg`;
  d.imageStatus = 'illustration';
  d.imageCredit = 'v10 自绘 SVG · © LZ';
  n++;
}
for (const [cat, icon] of Object.entries(CAT_ICON)) {
  const id='cat_'+cat.replace(/[^\w\u4e00-\u9fa5]/g,'_');
  fs.writeFileSync(file(path.join(ROOT,'assets/categories',`${id}.svg`)), abstractSvg({id,title:cat,subtitle:'中华美食千百道',emoji:icon,color:'#7B3F2E',accent:'#D9A441'}),'utf8');
}
const ERAS=['先秦·汉·魏晋','唐代','宋代','元代','明代','清代','近代·现代'];
ERAS.forEach((era,i)=>{ const id='era_'+i;
  fs.writeFileSync(file(path.join(ROOT,'assets/eras',`${id}.svg`)), abstractSvg({id,title:era,subtitle:'朝代风味',emoji:'🏮',color:['#6b4c11','#8b4513','#2d6a4f','#2f5d62','#1d3557','#641e34','#c8553d'][i],accent:'#F0D9A8'}),'utf8');
});
const tools=['炒锅','砂锅','蒸锅','高压锅','电饭煲','微波炉','烤箱','空气炸锅','料理机','铁锅','煎锅','汤锅','竹笼','蒸屉','瓦罐','铜锅','石锅','蒸柜','烤炉','叉'];
const TOOL_ICON={'炒锅':'🍳','砂锅':'🍲','蒸锅':'♨️','高压锅':'⏱️','电饭煲':'🍚','微波炉':'📡','烤箱':'🔥','空气炸锅':'💨','料理机':'🥤','铁锅':'🍳','煎锅':'🍳','汤锅':'🍲','竹笼':'🎋','蒸屉':'♨️','瓦罐':'🏺','铜锅':'🍲','石锅':'🍲','蒸柜':'♨️','烤炉':'🔥','叉':'🍢'};
tools.forEach((t,i)=>{ const id='tool_'+i;
  fs.writeFileSync(file(path.join(ROOT,'assets/utensils',`${id}.svg`)), abstractSvg({id,title:t,subtitle:'厨具图鉴',emoji:TOOL_ICON[t]||'🍳',color:'#6E4B3A',accent:'#D9C7B8'}),'utf8');
});

// Hero 插画
const hero = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 700" role="img" aria-label="中华美食插画">
<defs><linearGradient id="hb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2C1810"/><stop offset="1" stop-color="#7B3F2E"/></linearGradient>
<radialGradient id="hg"><stop offset="0" stop-color="#F2C14E" stop-opacity=".55"/><stop offset="1" stop-color="#F2C14E" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="700" fill="url(#hb)"/>
<circle cx="880" cy="220" r="330" fill="url(#hg)"/>
<g opacity=".18" stroke="#F5EDE3" fill="none" stroke-width="2">
<path d="M0 520 Q200 450 400 510 T800 500 T1200 480"/><path d="M0 560 Q200 490 400 550 T800 540 T1200 520"/><path d="M0 600 Q200 530 400 590 T800 580 T1200 560"/>
</g>
<g transform="translate(760 300)">
<ellipse cx="0" cy="190" rx="260" ry="52" fill="#000" opacity=".25"/>
<ellipse cx="0" cy="150" rx="245" ry="70" fill="#F5EDE3"/>
<ellipse cx="0" cy="140" rx="205" ry="50" fill="#FFFDF8"/>
<ellipse cx="0" cy="132" rx="180" ry="42" fill="#C8553D"/>
<path d="M-160 128 q30-58 80-40 q26-46 78-22 q36-38 82 10 q44-6 54 46 q-150 34-294 6Z" fill="#E8A87C"/>
<g stroke="#fff" stroke-opacity=".55" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-60 88 q-18-46 8-84"/><path d="M10 80 q-14-52 12-92"/><path d="M80 88 q-10-42 16-72"/></g>
<g stroke="#2C1810" stroke-width="7" stroke-linecap="round" opacity=".8"><path d="M250 40 L340 190"/><path d="M275 25 L365 178"/></g>
</g>
</svg>`;
fs.writeFileSync(file(path.join(ROOT,'assets/hero.svg')), hero, 'utf8');

fs.writeFileSync(DATA_FILE, JSON.stringify(data)+'\n','utf8');
console.log(`v10 配图：${n} 菜谱图 + 12 分类 + 7 朝代 + ${tools.length} 厨具 + 1 Hero`);
