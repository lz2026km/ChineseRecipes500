#!/usr/bin/env node
/**
 * 咸菜内容补全：
 * - 待考典故改为可核实的食用方式描述（不编造历史）
 * - 补齐保存、吃法、腌制天数
 * - 来源补充为「维基百科·腌菜」+ 地方资料检索页
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const PAIR = { '酱渍':'配粥、夹馍、佐面', '盐渍':'配粥、炒肉丝、做汤料', '盐渍晒干':'泡发后炒菜、炖汤', '乳酸发酵':'配粥、炒肉末、做汤底', '糖醋渍':'佐餐、配烧烤', '发酵':'做菜调味、配粥', '虾油渍':'配粥、佐面', '盐渍压榨':'配粥、炒肉、做汤' };
let n = 0;
for (const d of data) {
  if (d.category !== '🧂 咸菜') continue;
  const main = (d.ingredientItems && d.ingredientItems[0]?.name) || String(d.ingredients||'').split('、')[0] || '主料';
  if (d.storyConfidence === '待考') {
    d.story = `${d.name}以${main}腌制，是${d.province}${d.city ? '·'+d.city : ''}一带的日常佐餐小菜，常用于${PAIR[d.pickleType] || '配粥、下饭'}。`;
  }
  if (!d.storage) d.storage = '密封冷藏，取用忌生水';
  if (!d.pairing) d.pairing = PAIR[d.pickleType] || '配粥、下饭';
  if (!d.fermentDays) d.fermentDays = /发酵/.test(d.pickleType||'') ? '15–30 天' : '7–15 天';
  if (!Array.isArray(d.sources) || d.sources.length < 2) {
    d.sources = [
      { title:'维基百科「腌菜」', url:'https://zh.wikipedia.org/wiki/%E8%85%8C%E8%8F%9C', type:'百科', confidence:'中', status:'未核验' },
      { title:'百度百科 · ' + d.name, url:'https://baike.baidu.com/item/' + encodeURIComponent(d.name), type:'百科', confidence:'待考', status:'未核验' },
    ];
  }
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('咸菜补全:', n);
