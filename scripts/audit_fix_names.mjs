#!/usr/bin/env node
/** 修正审计发现的菜名-归属错配。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'recipes_data.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const fix = {
  '420': { province:'上海', city:'上海', county:'黄浦区' },
  '451': { province:'北京', city:'北京', county:'东城区' },
};
let n = 0;
for (const d of data) {
  const f = fix[String(d.id)];
  if (!f) continue;
  Object.assign(d, f);
  d.locality = `${d.province}·${d.city}·${d.county}`;
  d.nameAudit = '归属已修正';
  n++;
}
fs.writeFileSync(FILE, JSON.stringify(data)+'\n','utf8');
console.log('归属修正:', n);
