#!/usr/bin/env node
/** 修正粉料为主的炸制点心被写成“洗净切配、腌制入味”的问题。幂等。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const DRY = /^(面粉|白糖|糖|糯米|米粉|糯米粉|淀粉|奶油|芝麻|花生)/;
let n = 0;
for (const d of data) {
  if (!/洗净切配，按需要腌制入味/.test((d.steps || [])[0] || '')) continue;
  const first = String(d.ingredients || '').split(/[、,，；;]/)[0].trim();
  if (!DRY.test(first)) continue;
  const all = String(d.ingredients || '');
  const fried = /油|炸/.test(all) || /六成/.test(String(d.heat || ''));
  const steps = fried ? [
    `按配方称取${all.split(/[、,，]/).slice(0, 4).join('、')}等原料`,
    '粉料与液体辅料混合，揉成面团或调成面糊，静置松弛',
    '按品类成形为糕、饼、麻花或小剂，表面按需沾芝麻或糖',
    '油温升至六成热，逐块下锅，炸至定型并上色',
    '捞出控油，必要时升高油温复炸至酥脆',
    '冷却后按需撒糖粉或裹糖，装盘食用',
  ] : [
    `按配方称取${all.split(/[、,，]/).slice(0, 4).join('、')}等原料`,
    '粉料混合均匀，加入液体辅料和面或调浆',
    '静置醒发或松弛，按品类成形',
    '上锅蒸制或入炉烘烤至熟（按品类控制时间）',
    '以体积膨松、色泽转黄为成熟标准',
    '出锅冷却后装盘食用',
  ];
  d.steps = steps.map((s, i) => `${i + 1}. ${s}`);
  d.stepDetails = steps.map((s, i) => ({ index: i + 1, text: s, heat: d.heat || '常温', tip: '' }));
  d.tips = '粉料配比要准确；油温过低易吸油、过高易外焦里生，炸后务必控油。';
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('修正粉料点心:', n);
