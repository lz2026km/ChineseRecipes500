#!/usr/bin/env node
/**
 * v10 数据补全：结构化字段 + 别名/拼音 + 来源元数据 + 质量评分。
 * 幂等：重复运行只补缺失/重算派生字段。
 * 用法：node scripts/enrich_v10.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const ALIASES = {
  '宫保鸡丁':['宫爆鸡丁','gbjd','gongbaojiding'],'麻婆豆腐':['mpdf','mapodoufu'],
  '佛跳墙':['ftq','fotiaoqiang'],'东坡肉':['dpr','dongporou'],
  '北京烤鸭':['bjky','beijingkaoya'],'红烧肉':['hsr','hongshaorou'],
  '糖醋里脊':['tclj','tangculiji'],'鱼香肉丝':['yxrs','yuxiangrousi'],
  '清蒸鲈鱼':['qzly','qingzhengluyu'],'小笼包':['xlb','xiaolongbao'],
  '水煮鱼':['szy','shuizhuyu'],'毛血旺':['mxw','maoxuewang'],
  '剁椒鱼头':['djyt','duojiaoyutou'],'松鼠桂鱼':['ssgy','songshuguiyu'],
  '臭鳜鱼':['cgy','chouguiyu'],'白切鸡':['bqj','baiqieji'],
  '虾饺':['xj','xiajiao'],'双皮奶':['spn','shuangpinai'],
  '过桥米线':['gqmx','guoqiaomixian'],'热干面':['rgm','reganmian'],
  '螺蛳粉':['lsf','luosifen'],'羊肉泡馍':['yrm','yangroupaomo'],
  '肉夹馍':['rjm','roujiamo'],'煎饼馃子':['jbgz','jianbingguozi'],
  '锅包肉':['gbr','guobaorou'],'地三鲜':['dsx','disanxian'],
  '小鸡炖蘑菇':['xjdmg','xiaojidunmogu'],'酸菜鱼':['scy','suancaiyu'],
  '回锅肉':['hgr','huiguorou'],'夫妻肺片':['fqfp','fuqifeipian'],
  '担担面':['ddm','dandanmian'],'钟水饺':['zsj','zhongshuijiao'],
  '龙抄手':['lcs','longchaoshou'],'赖汤圆':['lty','laitangyuan'],
  '西湖醋鱼':['xhcy','xihucuyu'],'龙井虾仁':['ljxr','longjingxiaren'],
  '叫花鸡':['jhj','jiaohuaji'],'盐水鸭':['ysy','yanshuiya'],
  '扬州炒饭':['yzcf','yangzhouchaoofan'],'文思豆腐':['wsdf','wensidoufu'],
  '白灼虾':['bzx','baizhuoxia'],'烧鹅':['se','shaoe'],
  '叉烧':['cs','chashao'],'肠粉':['cf','changfen'],
  '煲仔饭':['bzf','baozaifan'],'干炒牛河':['gc nh','ganchaoniuhe'],
};
const han = s => String(s||'');
const splitIng = v => String(v||'').split(/[；;\n]+/).map(s=>s.trim()).filter(Boolean);
const parseAmount = s => {
  const m = String(s).match(/^([\d.]+)\s*(g|kg|克|千克|斤|两|毫升|ml|l|升|个|只|条|块|片|勺|汤匙|茶匙|适量|少许)?/i);
  if (!m) return { amount: '', unit: '' };
  return { amount: m[1] || '', unit: m[2] || '' };
};
const sourceType = s => {
  if (/《|志|记|谱|经|典|录|书/.test(s)) return '古籍/文献';
  if (/网|百科|公众号|博客/.test(s)) return '网络资料';
  if (/协会|标准|非遗/.test(s)) return '机构/标准';
  return '待考';
};
const templateHistory = s => /此菜历经千年|古往今来|据"/.test(s || '');
const genericTips = s => /《周礼》《礼记》记载|《诗经》《楚辞》可证|周人祭祀之遗|先秦礼食之典范/.test(s || '');

let stat = { duration:0, ingredients:0, steps:0, source:0, aliases:0, score:0 };
for (const d of data) {
  // 时长（分钟）
  const dm = String(d.duration||'').match(/(\d+(?:\.\d+)?)\s*(小时|分钟|分)?/);
  d.durationMinutes = dm ? Math.round(parseFloat(dm[1]) * (dm[2]==='小时'?60:1)) : null;
  if (d.durationMinutes) stat.duration++;

  // 份量
  d.servings = d.servings || 2;

  // 食材结构化
  const items = splitIng(d.standardizedIngredients || d.ingredients);
  d.ingredientItems = items.map(seg => {
    const m = seg.match(/^(.*?)[:：]\s*(.*)$/);
    const name = (m ? m[1] : seg).trim();
    const amountText = m ? m[2].trim() : '';
    const { amount, unit } = parseAmount(amountText);
    return { name, amount: amount || amountText || '适量', unit: unit || '' };
  });
  if (d.ingredientItems.length) stat.ingredients++;

  // 步骤结构化
  d.stepDetails = (d.steps||[]).map((text,i) => ({ index:i+1, text:String(text).replace(/^\d+\.\s*/,''), heat:d.heat||'', tip:'' }));
  if (d.stepDetails.length) stat.steps++;

  // 来源元数据
  d.sourceMeta = { title: d.source || '待考', type: sourceType(d.source||''), confidence: /《|志|记|谱|典|录/.test(d.source||'') ? '高' : '中' };
  stat.source++;

  // 别名 / 拼音
  const key = Object.keys(ALIASES).find(k => d.name.includes(k));
  d.aliases = key ? ALIASES[key] : (Array.isArray(d.aliases)?d.aliases:[]);
  if (d.aliases.length) stat.aliases++;

  // 质量评分（0-100）
  const required = ['name','era','category','cuisine','difficulty','heat','duration','ingredients','steps','history','description','source'];
  const base = required.filter(k => d[k] && (!Array.isArray(d[k]) || d[k].length)).length / required.length * 40;
  const ing = d.ingredientItems?.length ? 10 : 0;
  const steps = d.stepDetails?.length >= 4 ? 10 : (d.stepDetails?.length ? 6 : 0);
  const hist = d.history && !templateHistory(d.history) ? 15 : (d.history ? 7 : 0);
  const tips = d.tips && !genericTips(d.tips) ? 10 : (d.tips ? 4 : 0);
  const src = d.sourceMeta?.confidence === '高' ? 10 : 4;
  const img = d.image ? 5 : 0;
  d.qualityScore = Math.round(base + ing + steps + hist + tips + src + img);
  d.contentVersion = '10.0';
  stat.score++;
}
fs.writeFileSync(FILE, JSON.stringify(data)+'\n','utf8');
const avg = (data.reduce((s,d)=>s+d.qualityScore,0)/data.length).toFixed(1);
console.log('v10 补全：', JSON.stringify(stat));
console.log(`平均质量分：${avg}`);
console.log('质量分 <70：', data.filter(d=>d.qualityScore<70).length);
