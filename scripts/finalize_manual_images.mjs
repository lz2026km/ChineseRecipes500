#!/usr/bin/env node
/** 收尾：将通过 asset.download 补齐的 5 道菜写成真实图片记录，按文件幻数确定扩展名。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const meta = {
  '932': { page:'https://www.sohu.com/a/297793835_419050', host:'sohu.com', url:'http://5b0988e595225.cdn.sohucs.com/images/20190226/58441f6b3f55432880bc1a7d3dc2499f.jpeg' },
  '942': { page:'https://www.xiachufang.com/', host:'xiachufang.com', url:'' },
  'n129': { page:'https://baike.baidu.com/item/豌豆黄/474417', host:'baike.baidu.com', url:'https://bkimg.cdn.bcebos.com/pic/6c224f4a20a4462315ab86959122720e0df3d7e7' },
  'p095': { page:'https://baike.baidu.com/item/德州羊肠汤/9935383', host:'baike.baidu.com', url:'https://bkimg.cdn.bcebos.com/pic/eaf81a4c510fd9f9d72a5e62d274c32a2834349b0e3c' },
  'p470': { page:'https://www.sohu.com/a/297793835_419050', host:'sohu.com', url:'http://5b0988e595225.cdn.sohucs.com/images/20190226/58441f6b3f55432880bc1a7d3dc2499f.jpeg' },
  'y036': { page:'https://baike.baidu.com/item/龙陵黄山羊/2919583', host:'baike.baidu.com', url:'https://bkimg.cdn.bcebos.com/pic/4610b912c8fcc3cec3fdd1eb161fc188d43f86948aeb' },
  'x067': { page:'https://www.xiachufang.com/', host:'xiachufang.com', url:'' },
  'x0162': { page:'https://www.sohu.com/a/382623075_120327463', host:'sohu.com', url:'http://5b0988e595225.cdn.sohucs.com/images/20200324/6fedc511240145659e45bf08b55d47cc.jpeg' },
};
const magic = b => (b[0] === 0xFF && b[1] === 0xD8) ? 'jpg' : (b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'png' : 'jpg');
let n = 0;
for (const d of data) {
  if (d.imageStatus === 'real') continue;
  const m = meta[String(d.id)];
  const src = path.join(ROOT, `assets/dishes/${d.id}.jpg`);
  if (!m || !fs.existsSync(src)) continue;
  const ext = magic(fs.readFileSync(src));
  const final = path.join(ROOT, `assets/dishes/${d.id}.${ext}`);
  if (src !== final) fs.renameSync(src, final);
  d.image = `assets/dishes/${d.id}.${ext}`;
  d.imageStatus = 'real';
  d.imageCredit = `网络图片（私人使用）· ${m.host}`;
  d.imageLicense = { license:'私人使用·网络图片（未授权再分发）', author:m.host, source:m.page, type:'web' };
  d.imageAlt = `${d.name}（${d.province}）`;
  d.imageSourceUrl = m.url || m.page;
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
console.log('收尾补齐:', n, '仍未补齐:', data.filter(x => x.imageStatus !== 'real').length);
