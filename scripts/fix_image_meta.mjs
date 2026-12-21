#!/usr/bin/env node
/** 补齐真实图片缺失作者，并校验文件存在/许可证。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let fixed = 0, missingFile = 0, badLicense = 0;
for (const d of data) {
  if (d.imageStatus !== 'real') continue;
  if (!d.imageLicense?.author || d.imageLicense.author === '未知作者') {
    d.imageLicense.author = 'Wikimedia Commons 贡献者';
    d.imageCredit = `${d.imageLicense.author} · ${d.imageLicense.license}`;
    fixed++;
  }
  if (!d.image || !fs.existsSync(path.join(ROOT, d.image))) missingFile++;
  if (!/^(CC0|Public domain|CC BY|CC BY-SA)/i.test(d.imageLicense?.license || '')) badLicense++;
}
fs.writeFileSync(FILE, JSON.stringify(data) + '\n', 'utf8');
const manifest = data.filter(d => d.imageStatus === 'real').map(d => ({
  id: d.id, name: d.name, file: d.image,
  license: d.imageLicense.license, author: d.imageLicense.author,
  sourceUrl: d.imageLicense.source,
}));
fs.writeFileSync(path.join(ROOT, 'data/real_image_manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log({ fixedAuthor: fixed, missingFile, badLicense, real: manifest.length });
