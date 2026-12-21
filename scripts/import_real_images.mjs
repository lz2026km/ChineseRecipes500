#!/usr/bin/env node
/**
 * 真实图片导入器（联网下载后执行）
 * 1. 准备 data/real_image_manifest.json：
 *    [{"id":"004","file":"C:/downloads/004.jpg","license":"CC BY-SA 4.0","author":"...","sourceUrl":"https://commons.wikimedia.org/..."}]
 * 2. 运行：node scripts/import_real_images.mjs
 * 3. 脚本会复制图片到 assets/real/ 并更新 recipes_data.json。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'recipes_data.json');
const MANIFEST = path.join(ROOT, 'data/real_image_manifest.json');
if (!fs.existsSync(MANIFEST)) {
  console.error('缺少 data/real_image_manifest.json，请先准备图片清单。');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const byId = new Map(data.map(d => [String(d.id), d]));
let imported = 0;
for (const item of manifest) {
  const d = byId.get(String(item.id));
  if (!d || !item.file || !fs.existsSync(item.file)) { console.warn('跳过', item.id, item.file); continue; }
  const ext = path.extname(item.file).toLowerCase() || '.jpg';
  const target = `assets/real/${String(item.id).replace(/[^\w-]/g,'_')}${ext}`;
  fs.mkdirSync(path.dirname(path.join(ROOT, target)), { recursive: true });
  fs.copyFileSync(item.file, path.join(ROOT, target));
  d.image = target;
  d.imageStatus = 'real';
  d.imageLicense = { license: item.license || '待核验', author: item.author || '待核验', source: item.sourceUrl || '', type: 'photo' };
  d.imageCredit = `${item.author || '待核验'} · ${item.license || '待核验'}`;
  imported++;
}
fs.writeFileSync(DATA_FILE, JSON.stringify(data) + '\n', 'utf8');
console.log(`已导入真实图片 ${imported} 张，全部写入 imageLicense。`);
