#!/usr/bin/env node
/** 剔除明显与菜名不符的 Commons 图片，回退到自绘 SVG。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const revert = new Set([
  '裹蒸','蒸南瓜','煮菱角','腌笃鲜','熘肝尖','虾饺','凤爪','东坡肉','辣椒炒肉',
  '艾窝窝','菊花鱼','嘉兴粽子','鱼鲊','参鸡汤','紫薯','蒸物','千层油糕','姊妹团子',
  '烧鹅','炸酱面','昆布','百鸟朝凤','四菜一汤','肉骨茶','酪','西湖醋鱼','宜宾燃面','宣威火腿',
  // v10.9 新增图错配
  '茶汤','炒米','肉肠','奶酪','灌肠','炒米粉','碗粿','米糕','甜不辣','富豪雪糕',
  '老边饺子','文昌鸡','肉圆',
  // v15 新增图错配
  '裹蒸','煮菱角','烧鹅','香茶','四菜一汤','鹿脯','昆布','紫薯','荔枝','蒸物',
  '百鸟朝凤','桂花糕','艾窝窝','豌豆黄','辣椒炒肉','海葡萄','采石矶茶干',
  '平遥牛肉','甜茶','青苔','大姚核桃','东坡肉','千层油糕',
  // v17 咸菜图错配
  '咸酸菜','笋干',
]);
const baseName = s => String(s || '').replace(/[（(][^)）]*[)）]/g, '').trim();
let n = 0;
for (const d of data) {
  if (!revert.has(baseName(d.name)) || d.imageStatus !== 'real') continue;
  const old = d.image;
  d.image = `assets/dishes/${String(d.id).replace(/[^\w-]/g,'_')}.svg`;
  d.imageStatus = 'illustration';
  d.imageLicense = { license: 'CC BY 4.0', author: 'LZ', source: d.image, type: 'illustration' };
  d.imageCredit = 'v10 自绘 SVG · © LZ';
  if (old && fs.existsSync(path.join(ROOT, old))) fs.rmSync(path.join(ROOT, old));
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('回退错配图片:', n);
console.log('剩余真实图片:', data.filter(d => d.imageStatus === 'real').length);
