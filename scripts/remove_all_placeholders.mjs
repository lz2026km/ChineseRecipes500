#!/usr/bin/env node
/** 删除所有敷衍占位菜名（宁缺毋滥），并生成清理报告。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const GENERIC = /(炖菜|小炒|蒸菜|汤羹|卤味|烧烤|面食|糕点|凉拌|焖菜|腌菜|炸货)\d*$/;
const bad = data.filter(d => GENERIC.test(d.name || ''));
const out = data.filter(d => !GENERIC.test(d.name || ''));
fs.writeFileSync(FILE, JSON.stringify(out)+'\n','utf8');
fs.mkdirSync(path.join(ROOT,'reports'),{recursive:true});
fs.writeFileSync(path.join(ROOT,'reports/placeholder_cleanup_final.json'),JSON.stringify({removed:bad.length,remaining:out.length,byProvince:bad.reduce((a,d)=>{a[d.province]=(a[d.province]||0)+1;return a;},{})},null,2)+'\n','utf8');
console.log('删除敷衍占位:',bad.length,'剩余真实菜:',out.length);
